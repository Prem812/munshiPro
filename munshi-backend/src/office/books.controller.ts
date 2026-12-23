import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { gstMode } from '../common/gst.js';
import { n, r2, sum } from '../common/num.js';
import { fyRange, fyStart, istDate } from '../common/time.js';
import { Me, MeParam, Roles } from '../core/http.js';
import { PrismaService } from '../core/prisma.service.js';

const OWNED_BEFORE = ['INITIAL', 'IMPORT', 'OPENING_STOCK'], DIGITAL = ['UPI', 'CARD', 'BANK', 'CHEQUE', 'RAZORPAY', 'ONLINE'];
const CRORE = 1e7;

/**
 * One financial year for the income tax return: trading account, profit and loss, and the figures a CA asks for.
 * The return itself is filled on incometax.gov.in; income from elsewhere, depreciation and own drawings are not known here.
 */
@Controller('reports')
export class BooksController {
  constructor(private db: PrismaService) {}

  /** What the stock was worth, at cost, at a moment in the past: today's value with every later movement taken back */
  private async stockAt(shopId: string, at: Date) {
    const [now] = await this.db.$queryRaw<{ v: unknown }[]>`SELECT COALESCE(SUM(quantity * cost), 0) AS v FROM "StockBatch" WHERE "adminId" = ${shopId}`;
    const [later] = await this.db.$queryRaw<{ v: unknown }[]>`SELECT COALESCE(SUM(CASE WHEN direction = 'IN' THEN qty ELSE -qty END * COALESCE("unitCost", 0)), 0) AS v FROM "StockMovement" WHERE "adminId" = ${shopId} AND "createdAt" >= ${at}`;
    // On a challan or on the way to the godown: out of the racks, but still ours
    const [away] = await this.db.$queryRaw<{ v: unknown }[]>`SELECT COALESCE(SUM(CASE WHEN direction = 'OUT' THEN qty ELSE -qty END * COALESCE("unitCost", 0)), 0) AS v FROM "StockMovement" WHERE "adminId" = ${shopId} AND "createdAt" < ${at} AND type IN ('TRANSFER_OUT', 'TRANSFER_IN', 'CHALLAN_OUT', 'CHALLAN_IN')`;
    return r2(n(now.v) - n(later.v) + n(away.v));
  }

  @Get('annual') @Roles('ADMIN')
  async annual(@MeParam() me: Me, @Query('fy') fy?: string) {
    const y = fy ? Number(fy) : fyStart();
    if (!Number.isInteger(y) || y < 2017 || y > fyStart()) throw new BadRequestException('Saal galat hai');
    const [gte, lt] = fyRange(y), date = { gte, lt }, shop = { adminId: me.shopId }, regular = gstMode(me.shop) === 'REGULAR', running = lt > new Date();
    const day = { gte: new Date(Date.UTC(y, 3, 1)), lt: new Date(Date.UTC(y + 1, 3, 1)) };   // date-only columns
    const [bills, notes, buys, back, spend, slips, pays, paidOut, moves, opening0, closing, owed, suppliers] = await Promise.all([
      this.db.invoice.aggregate({ where: { ...shop, date }, _count: true, _sum: { totalTaxable: true, roundOff: true, totalCgst: true, totalSgst: true, totalIgst: true, grandTotal: true } }),
      this.db.creditNote.findMany({ where: { ...shop, date }, select: { taxable: true, roundOff: true, cgst: true, sgst: true, igst: true, total: true, gstAdjust: true } }),
      this.db.purchase.findMany({ where: { ...shop, date }, include: { supplier: { select: { gstin: true } } } }),
      this.db.debitNote.findMany({ where: { ...shop, date }, include: { supplier: { select: { gstin: true } } } }),
      this.db.expense.groupBy({ by: ['category'], where: { ...shop, date: day }, _sum: { amount: true } }),
      this.db.salarySlip.findMany({ where: { employee: shop, OR: [{ year: y, month: { gte: 4 } }, { year: y + 1, month: { lte: 3 } }] }, include: { employee: { include: { user: { select: { name: true } } } } } }),
      this.db.invoicePayment.groupBy({ by: ['mode'], where: { ...shop, createdAt: date }, _sum: { amount: true } }),
      this.db.supplierPayment.findMany({ where: { ...shop, createdAt: date }, include: { supplier: { select: { name: true } } } }),
      this.db.$queryRaw<{ type: string; direction: string; v: unknown }[]>`SELECT type, direction, SUM(qty * COALESCE("unitCost", 0)) AS v FROM "StockMovement" WHERE "adminId" = ${me.shopId} AND "createdAt" >= ${gte} AND "createdAt" < ${lt} GROUP BY 1, 2`,
      this.stockAt(me.shopId, gte), this.stockAt(me.shopId, lt),
      this.db.invoice.aggregate({ where: shop, _sum: { dueAmount: true } }),
      this.db.supplier.findMany({ where: shop, select: { purchases: { select: { totalAmount: true } }, payments: { select: { amount: true } }, notes: { select: { total: true } } } }),
    ]);
    const moved = (...types: string[]) => sum(moves.filter(m => types.includes(m.type)), m => (m.direction === 'IN' ? 1 : -1) * n(m.v));
    // Tax that comes back as input credit is not a cost; tax that does not, is
    const cost = (p: { supplier: { gstin: string | null }; a: unknown; tax: number }) => n(p.a) + (regular && p.supplier.gstin ? 0 : p.tax);
    const sales = r2(n(bills._sum.totalTaxable) + n(bills._sum.roundOff)), returns = r2(sum(notes, c => n(c.taxable) + n(c.roundOff) + (c.gstAdjust ? 0 : n(c.cgst) + n(c.sgst) + n(c.igst)))), turnover = r2(sales - returns);
    const purchases = r2(sum(buys, p => cost({ supplier: p.supplier, a: p.taxableAmount, tax: n(p.cgst) + n(p.sgst) + n(p.igst) })) - sum(back, d => cost({ supplier: d.supplier, a: d.taxable, tax: n(d.cgst) + n(d.sgst) + n(d.igst) })));
    // Goods typed in as "purchase" without a supplier bill still cost money
    const billed = sum(buys, p => n(p.taxableAmount) + (regular ? 0 : n(p.cgst) + n(p.sgst) + n(p.igst)));
    const gap = r2(moved('PURCHASE_INWARD', 'PURCHASE_CANCEL') - billed), unbilled = gap > Math.max(5, billed * 0.001) ? gap : 0;
    const opening = r2(opening0 + moved(...OWNED_BEFORE));
    const grossProfit = r2(turnover + closing - opening - purchases - unbilled);
    const expenses = spend.map(e => ({ name: e.category || 'Bina category', amount: n(e._sum.amount) })).sort((a, b) => b.amount - a.amount), salary = r2(sum(slips, s => s.grossSalary) - sum(slips, s => s.deductions));
    const totalExpenses = r2(sum(expenses, e => e.amount) + salary), netProfit = r2(grossProfit - totalExpenses);
    const lost = r2(-moved('DAMAGE_WRITEOFF', 'SAMPLE_GIVEN', 'THEFT_LOSS', 'EXPIRY_WASTE'));

    const receipts = Object.fromEntries(pays.filter(p => !['REFUND_DUE'].includes(p.mode)).map(p => [p.mode, r2(n(p._sum.amount))])), cash = Math.max(0, receipts.CASH ?? 0), digital = Math.max(0, r2(sum(DIGITAL, k => receipts[k])));
    const cashShare = cash + digital > 0 ? r2(cash / (cash + digital) * 100) : 0, paidCash = sum(paidOut.filter(p => p.paymentMode === 'CASH'), p => p.amount), paidAll = sum(paidOut, p => p.amount), paidCashShare = paidAll ? paidCash / paidAll * 100 : 0;
    const digitalPart = cash + digital > 0 ? turnover * digital / (cash + digital) : 0, presumptive = r2(Math.max(0, digitalPart * 0.06 + (turnover - digitalPart) * 0.08));
    const limit = cashShare <= 5 ? 3 * CRORE : 2 * CRORE, auditLimit = cashShare <= 5 && paidCashShare <= 5 ? 10 * CRORE : CRORE, act = y >= 2026;

    // Cash above 10,000 a day to one person
    const perDay = new Map<string, { date: string; name: string; amount: number }>();
    const spent = (name: string, d: Date, amount: number) => { const k = `${istDate(d)}|${name}`, x = perDay.get(k) ?? { date: istDate(d), name, amount: 0 }; x.amount = r2(x.amount + amount); perDay.set(k, x); };
    paidOut.filter(p => p.paymentMode === 'CASH').forEach(p => spent(p.supplier.name, p.createdAt, n(p.amount)));
    slips.filter(s => s.isPaid && s.paymentMode === 'CASH' && s.paidAt).forEach(s => spent(`${s.employee.user.name} (salary)`, s.paidAt!, n(s.netPayable)));
    const bigCash = [...perDay.values()].filter(x => x.amount > 10000).sort((a, b) => b.amount - a.amount);

    const out = notes.filter(c => c.gstAdjust), gst = { output: r2(n(bills._sum.totalCgst) + n(bills._sum.totalSgst) + n(bills._sum.totalIgst) - sum(out, c => n(c.cgst) + n(c.sgst) + n(c.igst))), input: regular ? r2(sum(buys.filter(p => p.supplier.gstin), p => n(p.cgst) + n(p.sgst) + n(p.igst)) - sum(back.filter(d => d.supplier.gstin), d => n(d.cgst) + n(d.sgst) + n(d.igst))) : 0 };
    const issues: string[] = [];
    if (running) issues.push('Saal abhi chal raha hai. Aankde aaj tak ke hain.');
    if (unbilled) issues.push(`₹${unbilled} ka maal bina supplier bill ke stock me aaya. Uska purchase bill daalein, warna kharid ka saboot nahi hoga.`);
    if (salary && expenses.some(e => /salary|vetan|tankhwah|wage/i.test(e.name))) issues.push('Salary "Staff & Salary" me bhi hai aur kharche me bhi. Do baar to nahi likhi?');
    if (turnover > auditLimit) issues.push(`Turnover ₹${auditLimit / CRORE} crore se zyada hai: tax audit lag sakta hai.`);
    if (closing < 0 || opening < 0) issues.push('Stock ki value minus me aa rahi hai. Stock ginti karke theek karein.');
    if (bigCash.length) issues.push(`₹10,000 se zyada cash ${bigCash.length} baar diya gaya. Itna kharcha income tax me nahi mana jaata.`);
    return {
      fy: y, label: `FY ${y}-${String(y + 1).slice(2)}`, running, firmName: me.shop.firmName, gstin: me.shop.gstin, gstMode: gstMode(me.shop),
      trading: { opening, purchases, purchasesWithoutBill: unbilled, sales, returns, turnover, closing, grossProfit, grossPercent: turnover ? r2(grossProfit / turnover * 100) : 0, stockLost: lost },
      expenses, salary, totalExpenses, netProfit, receipts, cashShare,
      presumptive: { income: presumptive, eligible: turnover <= limit, limit, section: act ? '58' : '44AD', law: act ? 'Income-tax Act 2025' : 'Income-tax Act 1961' },
      audit: { limit: auditLimit, section: act ? '63' : '44AB', crossed: turnover > auditLimit }, bigCash, gst: { ...gst, net: r2(gst.output - gst.input) },
      today: { debtors: n(owed._sum.dueAmount), creditors: r2(sum(suppliers, s => Math.max(0, sum(s.purchases, p => p.totalAmount) - sum(s.notes, d => d.total) - sum(s.payments, p => p.amount)))) }, bills: bills._count, issues,
    };
  }
}
