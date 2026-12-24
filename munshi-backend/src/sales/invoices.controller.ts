import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, Query, Res } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';
import { z } from 'zod';
import { n, r2, sum } from '../common/num.js';
import { indianDate, istDate, istEnd, istMonth, istStart, thisMonth, addDays } from '../common/time.js';
import { can, Me, MeParam, Perm, Roles, Zod } from '../core/http.js';
import { NotifyService } from '../core/notify.service.js';
import { PrismaService } from '../core/prisma.service.js';
import { DueService } from './due.service.js';
import { BillingService, BillInput, billInput, invoiceInclude, invoiceView, optText, PAY_MODES, shopView } from './billing.service.js';

const payInput = z.object({ amount: z.coerce.number().positive('Sahi amount daalein'), paymentMode: z.enum(PAY_MODES as [string, ...string[]]).default('CASH'), referenceNo: optText(80) });
const returnInput = z.object({
  clientId: optText(80), reason: optText(), restock: z.boolean().default(true), withCharges: z.boolean().default(false), refundMode: z.enum(['CASH', 'UPI', 'BANK', 'CARD']).default('CASH'),
  items: z.array(z.object({ itemId: z.string(), qty: z.coerce.number().positive(), serials: z.array(z.string()).optional() })).min(1),
});

@Controller()
export class InvoicesController {
  constructor(private db: PrismaService, private billing: BillingService, private notify: NotifyService, private reminders: DueService) {}

  /** Newest first. At most 1000 at a time; the full number is in X-Total-Count. */
  @Get('invoices') @Perm('canBill', 'canViewReports')
  async list(@MeParam() me: Me, @Query() q: Record<string, string>, @Res({ passthrough: true }) res: Response) {
    const take = Math.min(Math.max(Number(q.limit) || 1000, 1), 1000);
    const s = q.search?.trim();
    const where: Prisma.InvoiceWhereInput = {
      adminId: me.shopId, ...(q.customerId && { partyId: q.customerId }), ...(q.due === 'true' && { dueAmount: { gt: 0 } }), ...(q.status && { paymentStatus: q.status }),
      ...((q.dateFrom || q.dateTo) && { date: { ...(q.dateFrom && { gte: istStart(q.dateFrom) }), ...(q.dateTo && { lt: istEnd(q.dateTo) }) } }),
      ...(s && { OR: [{ invoiceNumber: { contains: s, mode: 'insensitive' } }, { partyName: { contains: s, mode: 'insensitive' } }, { partyFirmName: { contains: s, mode: 'insensitive' } }, { party: { mobile: { contains: s } } }, { site: { contains: s, mode: 'insensitive' } }] }),
    };
    const [total, rows] = await Promise.all([this.db.invoice.count({ where }), this.db.invoice.findMany({ where, include: invoiceInclude, orderBy: [{ date: 'desc' }, { id: 'desc' }], take, skip: (Math.max(Number(q.page) || 1, 1) - 1) * take })]);
    res.setHeader('X-Total-Count', total);
    return rows.map(i => invoiceView(i, me.shop, me));
  }

  @Get('invoices/my-bills') @Roles('CUSTOMER')
  async mine(@MeParam() me: Me) {
    const rows = await this.db.invoice.findMany({ where: { party: { userId: me.id } }, include: invoiceInclude, orderBy: { date: 'desc' }, take: 500 });
    const shops = await this.db.user.findMany({ where: { id: { in: [...new Set(rows.map(r => r.adminId))] } } });
    return rows.map(r => invoiceView(r, shops.find(s => s.id === r.adminId)!));
  }

  /** What sold per product and day: Smart Inventory needs this, not every bill */
  @Get('invoices/sales-history') @Roles('ADMIN')
  async history(@MeParam() me: Me, @Query('days') days?: string) {
    const from = addDays(istStart(istDate()), -Math.min(Number(days) || 90, 400));
    const [rows, first] = await Promise.all([
      this.db.$queryRaw<{ productId: string; day: string; qty: unknown; amount: unknown; cost: unknown }[]>`
        SELECT i."productId", to_char(v.date + interval '330 minutes', 'YYYY-MM-DD') AS day, SUM((i.quantity - i."returnedQty") * i.factor) AS qty,
               SUM(i."taxableAmt" * (i.quantity - i."returnedQty") / i.quantity) AS amount,
               SUM(i."costAmt" * (i.quantity - i."returnedQty") / i.quantity) AS cost
        FROM "InvoiceItem" i JOIN "Invoice" v ON v.id = i."invoiceId"
        WHERE v."adminId" = ${me.shopId} AND v.date >= ${from} GROUP BY 1, 2`,
      this.db.invoice.findFirst({ where: { adminId: me.shopId }, orderBy: { date: 'asc' }, select: { date: true } }),
    ]);
    return { firstBill: first?.date ?? null, rows: rows.map(r => ({ productId: r.productId, day: r.day, qty: n(r.qty), amount: r2(n(r.amount)), cost: r2(n(r.cost)) })) };
  }

  @Get('invoices/search/:no') @Perm('canBill')
  async search(@MeParam() me: Me, @Param('no') no: string) {
    const row = await this.db.invoice.findFirst({ where: { adminId: me.shopId, invoiceNumber: { equals: no.trim(), mode: 'insensitive' } }, include: invoiceInclude });
    if (!row) throw new NotFoundException('Bill nahi mila');
    return invoiceView(row, me.shop, me);
  }
  @Get('invoices/:id') @Perm('canBill', 'canViewReports')
  get(@MeParam() me: Me, @Param('id') id: string) { return this.billing.find(me.shop, id, me); }

  @Post('invoices') @Perm('canBill')
  create(@MeParam() me: Me, @Body(new Zod(billInput)) b: BillInput) { return this.billing.create(me, b); }

  @Post('invoices/:id/pay') @Perm('canBill')
  pay(@MeParam() me: Me, @Param('id') id: string, @Body(new Zod(payInput)) b: z.infer<typeof payInput>) { return this.billing.pay(me, id, { amount: b.amount, mode: b.paymentMode, referenceNo: b.referenceNo }); }

  @Post('invoices/:id/return') @Perm('canBill')
  return(@MeParam() me: Me, @Param('id') id: string, @Body(new Zod(returnInput)) b: z.infer<typeof returnInput>) { return this.billing.returnGoods(me, id, b); }

  @Get('credit-notes') @Perm('canBill', 'canViewReports')
  async creditNotes(@MeParam() me: Me, @Query() q: Record<string, string>) {
    const rows = await this.db.creditNote.findMany({
      where: { adminId: me.shopId, ...((q.dateFrom || q.dateTo) && { date: { ...(q.dateFrom && { gte: istStart(q.dateFrom) }), ...(q.dateTo && { lt: istEnd(q.dateTo) }) } }) },
      include: { invoice: { include: { party: true } } }, orderBy: { date: 'desc' }, take: 500,
    });
    return rows.map(({ invoice: i, clientId: _, ...c }) => ({
      ...c, invoiceNumber: i.invoiceNumber, invoiceDate: i.date, partyName: i.partyName, admin: shopView(me.shop),
      party: { mobile: i.party.mobile, name: i.partyName, firmName: i.partyFirmName, gstin: i.partyGstin, state: i.partyState, address: i.partyAddress },
    }));
  }

  // ── Udhaar ──
  /** One line per customer who owes money */
  @Get('dues') @Perm('canBill', 'canViewCustomers')
  async dues(@MeParam() me: Me) {
    const rows = await this.db.invoice.findMany({ where: { adminId: me.shopId, dueAmount: { gt: 0 } }, include: { party: true }, orderBy: { date: 'asc' } });
    const by = new Map<string, any>();
    for (const i of rows) {
      const d = by.get(i.partyId) ?? { customerId: i.partyId, name: i.party.name, mobile: i.party.mobile, firmName: i.party.firmName, email: i.party.email, creditLimit: i.party.creditLimit, totalDue: 0, overdue: 0, oldest: i.date, lastReminderAt: null, invoices: [] };
      d.totalDue = r2(d.totalDue + n(i.dueAmount));
      if (i.dueDate && i.dueDate < new Date()) d.overdue = r2(d.overdue + n(i.dueAmount));
      if (i.lastReminderAt && (!d.lastReminderAt || i.lastReminderAt > d.lastReminderAt)) d.lastReminderAt = i.lastReminderAt;
      d.invoices.push({ id: i.id, invoiceNumber: i.invoiceNumber, date: i.date, grandTotal: i.grandTotal, dueAmount: i.dueAmount, dueDate: i.dueDate, site: i.site });
      by.set(i.partyId, d);
    }
    const list = [...by.values()].map(d => ({ ...d, link: this.notify.waLink(d.mobile, this.reminders.text(me, d)) })).sort((a, b) => b.totalDue - a.totalDue);
    const c = await this.notify.config(me.shopId);
    return { customers: list, total: r2(sum(list, d => d.totalDue)), whatsappReady: !!(c?.whatsappKey && c.whatsappPhoneId && c.whatsappTemplate), autoReminder: c?.autoDueReminder ?? false };
  }
  /** Oldest bill first, for money that is not for one particular bill */
  @Post('dues/:customerId/pay') @Perm('canBill')
  payAll(@MeParam() me: Me, @Param('customerId') partyId: string, @Body(new Zod(payInput)) b: z.infer<typeof payInput>) {
    return this.db.atomic(async tx => {
      const bills = await tx.invoice.findMany({ where: { adminId: me.shopId, partyId, dueAmount: { gt: 0 } }, orderBy: [{ date: 'asc' }, { id: 'asc' }] });
      const total = r2(sum(bills, i => i.dueAmount));
      if (b.amount > total + 0.004) throw new BadRequestException(`Sirf ₹${total} baaki hai`);
      let left = r2(b.amount);
      for (const i of bills) {
        if (left <= 0) break;
        const use = Math.min(left, n(i.dueAmount));
        await this.billing.pay(me, i.id, { amount: use, mode: b.paymentMode, referenceNo: b.referenceNo }, tx);
        left = r2(left - use);
      }
      return { message: `₹${b.amount} jama hue, ₹${r2(total - b.amount)} baaki` };
    });
  }

  @Post('dues/:customerId/remind') @Perm('canBill', 'canViewCustomers')
  remindOne(@MeParam() me: Me, @Param('customerId') id: string) { return this.reminders.remind(me, id); }

  @Post('invoices/:id/notify-due') @Perm('canBill')
  async notifyDue(@MeParam() me: Me, @Param('id') id: string) {
    const i = await this.db.invoice.findFirst({ where: { id, adminId: me.shopId } });
    if (!i) throw new NotFoundException('Bill nahi mila');
    return this.reminders.remind(me, i.partyId);
  }

  // ── Dashboard ──
  @Get('dashboard/summary') @Perm('canViewDashboard')
  async dashboard(@MeParam() me: Me) {
    const shop = { adminId: me.shopId };
    const today = istStart(istDate()), [m0, m1] = istMonth(thisMonth()), week = addDays(today, -6);
    const money = can(me, 'canBill') || can(me, 'canViewReports');
    const [month, all, count, status, days, products, low, soon, recent, spend, todayAgg] = await Promise.all([
      this.db.invoice.aggregate({ where: { ...shop, date: { gte: m0, lt: m1 } }, _sum: { grandTotal: true, returnedAmount: true } }),
      this.db.invoice.aggregate({ where: shop, _sum: { dueAmount: true } }),
      this.db.invoice.count({ where: shop }),
      this.db.invoice.groupBy({ by: ['paymentStatus'], where: shop, _count: true }),
      this.db.$queryRaw<{ day: string; sales: unknown }[]>`SELECT to_char(date + interval '330 minutes', 'YYYY-MM-DD') AS day, SUM("grandTotal" - "returnedAmount") AS sales FROM "Invoice" WHERE "adminId" = ${me.shopId} AND date >= ${week} GROUP BY 1`,
      this.db.product.count({ where: { ...shop, isActive: true } }),
      this.db.product.findMany({ where: { ...shop, isActive: true, minQuantity: { gt: 0 }, stock: { lte: this.db.product.fields.minQuantity } }, select: { id: true, name: true, stock: true, minQuantity: true, unit: true }, orderBy: { stock: 'asc' } }),
      this.db.stockBatch.count({ where: { ...shop, quantity: { gt: 0 }, product: { isActive: true }, expiryDate: { lte: addDays(new Date(), 30) } } }),
      money ? this.db.invoice.findMany({ where: shop, orderBy: { date: 'desc' }, take: 5, select: { id: true, invoiceNumber: true, date: true, partyName: true, grandTotal: true, dueAmount: true, paymentStatus: true } }) : [],
      this.db.expense.aggregate({ where: { ...shop, date: { gte: new Date(`${thisMonth()}-01T00:00:00Z`) } }, _sum: { amount: true } }),
      this.db.invoice.aggregate({ where: { ...shop, date: { gte: today } }, _count: true, _sum: { grandTotal: true, returnedAmount: true } }),
    ]);
    const net = (a: { grandTotal: any; returnedAmount: any }) => r2(n(a.grandTotal) - n(a.returnedAmount));
    return {
      totalProducts: products, lowStockCount: low.length, lowStockItems: low.slice(0, 10), expiringBatches: soon,
      ...(money && {
        totalInvoices: count, totalSalesMonth: net(month._sum), totalDueAmount: n(all._sum.dueAmount), todaySales: net(todayAgg._sum), todayBills: todayAgg._count, recentInvoices: recent,
        ...(me.role === 'ADMIN' && { expensesMonth: n(spend._sum.amount) }),
        paymentStatus: Object.fromEntries(status.map(s => [s.paymentStatus, s._count])),
        salesTrend: Array.from({ length: 7 }, (_, k) => { const d = istDate(addDays(week, k)); return { day: d, sales: n(days.find(x => x.day === d)?.sales) }; }),
      }),
    };
  }

  /** Money in the drawer today, by mode */
  @Get('daybook') @Perm('canBill')
  async dayBook(@MeParam() me: Me, @Query('date') date?: string) {
    const d = date || istDate();
    const range = { gte: istStart(d), lt: istEnd(d) };
    const [bills, pays, returns] = await Promise.all([
      this.db.invoice.aggregate({ where: { adminId: me.shopId, date: range }, _count: true, _sum: { grandTotal: true, dueAmount: true } }),
      this.db.invoicePayment.groupBy({ by: ['mode'], where: { adminId: me.shopId, createdAt: range }, _sum: { amount: true } }),
      this.db.creditNote.aggregate({ where: { adminId: me.shopId, date: range }, _count: true, _sum: { total: true } }),
    ]);
    const byMode = Object.fromEntries(pays.filter(p => p.mode !== 'ADVANCE').map(p => [p.mode, n(p._sum.amount)]));
    return { date: indianDate(istStart(d)), count: bills._count, totalSales: n(bills._sum.grandTotal), totalDue: n(bills._sum.dueAmount), totalReturns: n(returns._sum.total), byMode, totalCollected: r2(sum(Object.values(byMode), x => x)) };
  }
}
