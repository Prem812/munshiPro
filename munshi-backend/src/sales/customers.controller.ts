import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { Party } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { dealInclude, fairRate } from '../common/units.js';
import { isValidGstin, stateOfGstin, taxRate } from '../common/gst.js';
import { n, r2, r3, sum } from '../common/num.js';
import { newPassword } from '../common/secrets.js';
import { addDays } from '../common/time.js';
import { Feature, Me, MeParam, Perm, Roles, Zod, ZodPatch } from '../core/http.js';
import { NotifyService } from '../core/notify.service.js';
import { PlanService } from '../core/plan.service.js';
import { PrismaService } from '../core/prisma.service.js';
import { BillingService, invoiceInclude, invoiceView, mobile, optText } from './billing.service.js';
import { CouponService } from './coupon.service.js';
import { LoyaltyService, loyaltyView, TIERS, tierOf } from './loyalty.service.js';

const customer = z.object({ mobile, name: z.string().trim().min(1).max(120), email: optText(), firmName: optText(), gstin: optText(15), state: optText(60), address: optText(300), creditLimit: z.coerce.number().min(0).max(1e10).nullish(), creditDays: z.coerce.number().int().min(0).max(365).nullish() });
const couponIn = z.object({
  code: z.string().trim().min(3).max(30).transform(s => s.toUpperCase()), description: optText(300), discountType: z.enum(['PERCENTAGE', 'FLAT']).default('PERCENTAGE'), discountValue: z.coerce.number().positive(),
  minOrderValue: z.coerce.number().min(0).default(0), maxDiscountAmount: z.coerce.number().positive().nullish(), validFrom: optText(), validUntil: z.string().min(8), usageLimit: z.coerce.number().int().positive().nullish(),
  usageLimitPerUser: z.coerce.number().int().min(0).default(1), channel: optText(20), applicableFor: optText(10), customerStatus: optText(20), minLifetimeSpend: z.coerce.number().positive().nullish(), applicableState: optText(60),
  specificUserMobile: optText(10), isActive: z.boolean().default(true),
});
const orderIn = z.object({
  adminId: z.string(), items: z.array(z.object({ productId: z.string(), qty: z.coerce.number().positive().max(1e6) })).min(1).max(200), couponCode: optText(40), paymentMode: optText(20),
  transactionId: optText(80), paidAmount: z.coerce.number().min(0).default(0), notes: optText(500),
});
const endOfDay = (s: string) => new Date(s.length <= 10 ? `${s}T18:29:59Z` : s);

@Controller()
export class CustomersController {
  constructor(private db: PrismaService, private billing: BillingService, private coupons: CouponService, private loyalty: LoyaltyService, private plans: PlanService, private notify: NotifyService) {}

  private async party(me: Me, id: string) {
    const p = await this.db.party.findFirst({ where: { id, adminId: me.shopId } });
    if (!p) throw new NotFoundException('Customer nahi mila');
    return p;
  }

  // ── Customers of the shop ──
  @Get('customers/admin/all') @Perm('canViewCustomers')
  async all(@MeParam() me: Me) {
    const [parties, totals, over] = await Promise.all([
      this.db.party.findMany({ where: { adminId: me.shopId }, orderBy: { createdAt: 'desc' } }),
      this.db.invoice.groupBy({ by: ['partyId'], where: { adminId: me.shopId }, _count: true, _sum: { grandTotal: true, returnedAmount: true, dueAmount: true }, _max: { date: true } }),
      this.db.invoice.groupBy({ by: ['partyId'], where: { adminId: me.shopId, dueAmount: { gt: 0 }, dueDate: { lt: new Date() } }, _sum: { dueAmount: true } }),
    ]);
    const t = new Map(totals.map(x => [x.partyId, x]));
    return parties.map(({ userId, ...p }) => {
      const x = t.get(p.id);
      return { ...p, linkedAt: p.createdAt, hasLogin: !!userId, totalOrders: x?._count ?? 0, totalSpent: r2(n(x?._sum.grandTotal) - n(x?._sum.returnedAmount)), totalDue: n(x?._sum.dueAmount), overdue: n(over.find(o => o.partyId === p.id)?._sum.dueAmount), lastPurchase: x?._max.date ?? null };
    });
  }

  private clean(me: Me, b: Partial<z.infer<typeof customer>>, old?: Party) {
    // The one who gives udhaar must not be able to raise its limit
    if (me.role !== 'ADMIN' && ['creditLimit', 'creditDays'].some(k => k in b && n((b as any)[k]) !== n((old as any)?.[k]))) throw new ForbiddenException('Udhaar ki limit sirf malik badal sakta hai');
    const gstin = b.gstin?.toUpperCase();
    if (gstin && !isValidGstin(gstin)) throw new BadRequestException('GSTIN galat hai');
    return { ...b, ...('creditLimit' in b && { creditLimit: b.creditLimit || null }), ...('creditDays' in b && { creditDays: b.creditDays || null }), ...(gstin && { gstin, state: stateOfGstin(gstin) }) };
  }
  @Post('customers/admin/add') @Perm('canViewCustomers')
  async add(@MeParam() me: Me, @Body(new Zod(customer)) b: z.infer<typeof customer>) {
    if (await this.db.party.findUnique({ where: { adminId_mobile: { adminId: me.shopId, mobile: b.mobile } } })) throw new BadRequestException('Is mobile ka customer pehle se hai');
    return this.db.party.create({ data: { ...this.clean(me, b), mobile: b.mobile, name: b.name, adminId: me.shopId } });
  }
  @Put('customers/admin/:id') @Perm('canViewCustomers')
  async edit(@MeParam() me: Me, @Param('id') id: string, @Body(new ZodPatch(customer.partial())) b: Partial<z.infer<typeof customer>>) {
    return this.db.party.update({ where: { id }, data: this.clean(me, b, await this.party(me, id)) });
  }

  /** Lets a customer into the online shop. The password is shown once; an existing login keeps its own. */
  @Post('customers/admin/:id/login') @Roles('ADMIN')
  async login(@MeParam() me: Me, @Param('id') id: string) {
    const p = await this.party(me, id);
    const user = await this.db.user.findUnique({ where: { mobile: p.mobile } });
    if (user && user.role !== 'CUSTOMER') throw new BadRequestException('Ye mobile number staff ya dukaan ke login me use ho raha hai');
    if (user && !user.requiresPasswordReset) {
      await this.db.party.update({ where: { id }, data: { userId: user.id } });
      return { mobile: p.mobile, message: 'Customer ka login pehle se hai, aapki dukaan jud gayi' };
    }
    // Never used yet: a new password, so whoever knew the old one is out
    const password = newPassword(), passwordHash = await bcrypt.hash(password, 10);
    const u = user ? await this.db.user.update({ where: { id: user.id }, data: { passwordHash, sessions: { deleteMany: {} } } })
      : await this.db.user.create({ data: { role: 'CUSTOMER', mobile: p.mobile, name: p.name, email: p.email, state: p.state, passwordHash, requiresPasswordReset: true } });
    await this.db.party.update({ where: { id }, data: { userId: u.id } });
    return { mobile: p.mobile, password, message: 'Login ban gaya. Password sirf abhi dikhega.', link: this.notify.waLink(p.mobile, `${me.shop.firmName || 'munshiPro'}: aapka login\nMobile: ${p.mobile}\nPassword: ${password}\nPehli baar me naya password banayein.`) };
  }

  @Get('customers/:id/invoices') @Perm('canViewCustomers', 'canBill')
  async invoices(@MeParam() me: Me, @Param('id') id: string) {
    await this.party(me, id);
    const rows = await this.db.invoice.findMany({ where: { adminId: me.shopId, partyId: id }, include: invoiceInclude, orderBy: { date: 'desc' }, take: 500 });
    return { invoices: rows.map(i => invoiceView(i, me.shop, me)), totalOrders: rows.length, totalSpent: r2(sum(rows, i => n(i.grandTotal) - n(i.returnedAmount))), totalDue: r2(sum(rows, i => i.dueAmount)) };
  }
  /** Bills, payments and returns in one running account */
  @Get('customers/admin/ledger/:id') @Perm('canViewCustomers')
  async ledger(@MeParam() me: Me, @Param('id') id: string) {
    const p = await this.party(me, id);
    const rows = await this.db.invoice.findMany({ where: { adminId: me.shopId, partyId: id }, include: { payments: true, creditNotes: true } });
    const entries = rows.flatMap(i => [
      { date: i.date, type: 'BILL', ref: i.invoiceNumber, debit: n(i.grandTotal), credit: 0 },
      ...i.payments.map(x => ({ date: x.createdAt, type: n(x.amount) < 0 ? 'REFUND' : 'PAYMENT', ref: `${i.invoiceNumber} · ${x.mode}`, debit: Math.max(0, -n(x.amount)), credit: Math.max(0, n(x.amount)) })),
      ...i.creditNotes.map(c => ({ date: c.date, type: 'RETURN', ref: c.number, debit: 0, credit: n(c.total) })),
    ]).sort((a, b) => a.date.getTime() - b.date.getTime());
    let balance = 0;
    return { customer: p, entries: entries.map(e => ({ ...e, balance: (balance = r2(balance + e.debit - e.credit)) })), balance };
  }

  @Get('customers/search') @Perm('canBill', 'canViewCustomers')
  async search(@MeParam() me: Me, @Query('mobile') m = '') {
    const p = await this.db.party.findUnique({ where: { adminId_mobile: { adminId: me.shopId, mobile: m } }, include: dealInclude });
    if (!p) return null;
    const due = await this.db.invoice.aggregate({ where: { partyId: p.id }, _sum: { dueAmount: true } });
    const { userId: _u, adminId: _a, rates, brandDiscounts, ...rest } = p;
    const bookings = await this.db.booking.findMany({ where: { partyId: p.id, status: 'ACTIVE', expiryDate: { gt: new Date() } }, include: { product: { select: { name: true, unit: true } } } });
    return { ...rest, totalDue: n(due._sum.dueAmount), rates: Object.fromEntries(rates.map(r => [r.productId, r.rate])), brandDiscounts: brandDiscounts.map(d => ({ brand: d.brand, percent: d.percent })), bookings: bookings.map(b => ({ id: b.id, productId: b.productId, productName: b.product.name, quantity: b.quantity, bookedPrice: b.bookedPrice, advanceAmount: b.advanceAmount })) };
  }

  // ── Brand wise discount for a contractor or dealer ──
  @Get('brand-discounts/:partyId') @Perm('canViewCustomers', 'canBill')
  async brandList(@MeParam() me: Me, @Param('partyId') partyId: string) {
    await this.party(me, partyId);
    return this.db.partyBrandDiscount.findMany({ where: { partyId }, select: { brand: true, percent: true }, orderBy: { brand: 'asc' } });
  }
  @Put('brand-discounts/:partyId') @Roles('ADMIN')
  async setBrand(@MeParam() me: Me, @Param('partyId') partyId: string, @Body(new Zod(z.object({ brand: z.string().trim().min(1).max(100), percent: z.coerce.number().min(0).max(90) }))) b: { brand: string; percent: number }) {
    await this.party(me, partyId);
    const old = await this.db.partyBrandDiscount.findFirst({ where: { partyId, brand: { equals: b.brand, mode: 'insensitive' } } });
    if (!b.percent) { if (old) await this.db.partyBrandDiscount.delete({ where: { id: old.id } }); return { message: `${b.brand} ki chhoot hata di` }; }
    if (old) await this.db.partyBrandDiscount.update({ where: { id: old.id }, data: { percent: b.percent } });
    else await this.db.partyBrandDiscount.create({ data: { adminId: me.shopId, partyId, ...b } });
    return { message: `${b.brand}: ${b.percent}% chhoot` };
  }

  // ── Party wise rates ──
  @Get('rates/:partyId') @Perm('canViewCustomers', 'canBill')
  async rates(@MeParam() me: Me, @Param('partyId') id: string) {
    await this.party(me, id);
    const rows = await this.db.partyRate.findMany({ where: { partyId: id }, include: { product: { select: { name: true, basePrice: true, unit: true } } }, orderBy: { product: { name: 'asc' } } });
    return rows.map(r => ({ id: r.id, productId: r.productId, name: r.product.name, unit: r.product.unit, basePrice: r.product.basePrice, rate: r.rate }));
  }
  @Put('rates/:partyId') @Roles('ADMIN')
  async setRate(@MeParam() me: Me, @Param('partyId') partyId: string, @Body(new Zod(z.object({ productId: z.string(), rate: z.coerce.number().positive().max(1e9) }))) b: { productId: string; rate: number }) {
    await this.party(me, partyId);
    if (!await this.db.product.findFirst({ where: { id: b.productId, adminId: me.shopId } })) throw new NotFoundException('Product nahi mila');
    return this.db.partyRate.upsert({ where: { partyId_productId: { partyId, productId: b.productId } }, create: { adminId: me.shopId, partyId, ...b }, update: { rate: b.rate } });
  }
  @Delete('rates/:partyId/:productId') @Roles('ADMIN')
  async dropRate(@MeParam() me: Me, @Param('partyId') partyId: string, @Param('productId') productId: string) {
    const { count } = await this.db.partyRate.deleteMany({ where: { adminId: me.shopId, partyId, productId } });
    if (!count) throw new NotFoundException('Rate nahi mila');
    return { message: 'Rate hata diya' };
  }

  // ── Coupons ──
  @Get('coupons') @Perm('canManageCoupons', 'canBill')
  async couponList(@MeParam() me: Me) {
    const rows = await this.db.coupon.findMany({ where: { adminId: me.shopId }, orderBy: { createdAt: 'desc' } });
    const people = new Map((await this.db.party.findMany({ where: { adminId: me.shopId, mobile: { in: rows.map(c => c.specificUserMobile).filter((x): x is string => !!x) } } })).map(p => [p.mobile, p.name]));
    return rows.map(c => ({ ...c, specificUser: c.specificUserMobile ? { mobile: c.specificUserMobile, name: people.get(c.specificUserMobile) ?? '' } : null }));
  }
  private couponData(b: Partial<z.infer<typeof couponIn>>) {
    if (b.discountType === 'PERCENTAGE' && (b.discountValue ?? 0) > 100) throw new BadRequestException('Discount 100% se zyada nahi ho sakta');
    return { ...b, validFrom: b.validFrom ? new Date(b.validFrom) : undefined, ...(b.validUntil && { validUntil: endOfDay(b.validUntil) }) };
  }
  @Post('coupons') @Perm('canManageCoupons')
  addCoupon(@MeParam() me: Me, @Body(new Zod(couponIn)) b: z.infer<typeof couponIn>) { return this.db.coupon.create({ data: { ...this.couponData(b), adminId: me.shopId } as any }); }
  @Patch('coupons/:id') @Perm('canManageCoupons')
  async editCoupon(@MeParam() me: Me, @Param('id') id: string, @Body() raw: Record<string, unknown>) {
    const only = new ZodPatch(couponIn.partial()).transform(raw);
    const cleared = Object.fromEntries(['channel', 'applicableFor', 'customerStatus', 'applicableState', 'specificUserMobile', 'description'].filter(k => k in raw && !raw[k]).map(k => [k, null]));
    const { count } = await this.db.coupon.updateMany({ where: { id, adminId: me.shopId }, data: { ...this.couponData(only), ...cleared } as any });
    if (!count) throw new NotFoundException('Coupon nahi mila');
    return this.db.coupon.findUnique({ where: { id } });
  }
  @Delete('coupons/:id') @Perm('canManageCoupons')
  async dropCoupon(@MeParam() me: Me, @Param('id') id: string) {
    const { count } = await this.db.coupon.deleteMany({ where: { id, adminId: me.shopId } });
    if (!count) throw new NotFoundException('Coupon nahi mila');
    return { message: 'Coupon hata diya' };
  }
  @Get('coupons/suggest') @Perm('canBill')
  async suggest(@MeParam() me: Me, @Query() q: Record<string, string>) {
    const party = q.customerId ? await this.db.party.findFirst({ where: { id: q.customerId, adminId: me.shopId } }) : null;
    const rows = await this.db.coupon.findMany({ where: { adminId: me.shopId, isActive: true, validUntil: { gt: new Date() } }, take: 200 });
    const ok = [];
    for (const c of rows) if (!await this.coupons.reason(this.db, c, n(q.amount), { party, state: q.customerState, type: q.customerType, channel: 'POS' })) ok.push({ ...c, discountAmount: this.coupons.amount(c, n(q.amount)) });
    return ok.sort((a, b) => b.discountAmount - a.discountAmount).slice(0, 5);
  }
  @Post('coupons/validate') @Roles('ADMIN', 'EMPLOYEE', 'CUSTOMER') @Perm('canBill')
  async validate(@MeParam() me: Me, @Body(new Zod(z.object({ code: z.string().min(1), orderAmount: z.coerce.number().min(0), customerId: optText(), customerType: optText(), customerState: optText(), adminId: optText() }))) b: any) {
    const isCustomer = me.role === 'CUSTOMER';
    const party = isCustomer ? await this.db.party.findFirst({ where: { userId: me.id, ...(b.adminId && { adminId: b.adminId }) } }) : b.customerId ? await this.db.party.findFirst({ where: { id: b.customerId, adminId: me.shopId } }) : null;
    if (isCustomer && !party) throw new ForbiddenException('Is dukaan se aap jude nahi hain');
    const { coupon, discountAmount } = await this.coupons.check(this.db, isCustomer ? party!.adminId : me.shopId, b.code, b.orderAmount, { party, gstin: party?.gstin, type: b.customerType, state: b.customerState ?? party?.state, channel: isCustomer ? 'ONLINE' : 'POS' });
    return { valid: true, code: coupon.code, discountAmount, discountType: coupon.discountType, message: `₹${discountAmount} ki chhoot lagi` };
  }

  // ── Loyalty ──
  @Get('loyalty/summary') @Roles('ADMIN') @Feature('canUseLoyalty')
  async loyaltySummary(@MeParam() me: Me) {
    const rows = await this.db.loyalty.findMany({ where: { adminId: me.shopId }, include: { party: { select: { name: true, mobile: true } } }, orderBy: { lifetimePoints: 'desc' } });
    const tierDistribution = Object.fromEntries(TIERS.map(t => [t.name, rows.filter(r => tierOf(r.lifetimePoints) === t).length]));
    const accounts = rows.map(r => ({ ...loyaltyView(r), id: r.id, customerId: r.partyId, customer: r.party, name: r.party.name }));
    return { summary: { totalCustomers: rows.length, totalPoints: sum(rows, r => r.points), lifetimePoints: sum(rows, r => r.lifetimePoints), totalCashback: r2(sum(rows, r => r.cashbackBalance)), tierDistribution }, topCustomers: accounts.slice(0, 50), accounts };
  }
  @Post('loyalty/bonus/:id') @Roles('ADMIN') @Feature('canUseLoyalty')
  async bonus(@MeParam() me: Me, @Param('id') id: string, @Body(new Zod(z.object({ points: z.coerce.number().int().positive().max(100000), reason: optText() }))) b: { points: number; reason?: string }) {
    const p = await this.party(me, id);
    await this.db.atomic(tx => this.loyalty.bonus(tx, p, b.points, b.reason || 'Bonus'));
    return { message: 'Bonus points jud gaye' };
  }
  private async myParty(me: Me, adminId?: string): Promise<Party> {
    const p = await this.db.party.findFirst({ where: { userId: me.id, ...(adminId && { adminId }) }, orderBy: { createdAt: 'asc' } });
    if (!p) throw new NotFoundException('Aap abhi kisi dukaan se jude nahi hain');
    return p;
  }
  @Get('loyalty/my') @Roles('CUSTOMER')
  async myLoyalty(@MeParam() me: Me, @Query('adminId') adminId?: string) {
    const p = await this.db.party.findFirst({ where: { userId: me.id, ...(adminId && { adminId }) }, orderBy: { createdAt: 'asc' } });
    const l = p && await this.db.loyalty.findUnique({ where: { partyId: p.id }, include: { transactions: { orderBy: { createdAt: 'desc' }, take: 50 } } });
    return { ...loyaltyView(l ?? { points: 0, lifetimePoints: 0, cashbackBalance: 0 as any }), transactions: l?.transactions ?? [] };
  }
  @Post('loyalty/redeem-points') @Roles('CUSTOMER')
  async redeemPoints(@MeParam() me: Me, @Body(new Zod(z.object({ points: z.coerce.number().int().positive(), adminId: optText() }))) b: { points: number; adminId?: string }) {
    const p = await this.myParty(me, b.adminId); return this.db.atomic(tx => this.loyalty.redeem(tx, p, 'points', b.points));
  }
  @Post('loyalty/redeem-cashback') @Roles('CUSTOMER')
  async redeemCashback(@MeParam() me: Me, @Body(new Zod(z.object({ amount: z.coerce.number().positive(), adminId: optText() }))) b: { amount: number; adminId?: string }) {
    const p = await this.myParty(me, b.adminId); return this.db.atomic(tx => this.loyalty.redeem(tx, p, 'cashback', b.amount));
  }

  // ── Customer's own side ──
  @Get('customers/my-stores') @Roles('CUSTOMER')
  async myStores(@MeParam() me: Me) {
    const rows = await this.db.party.findMany({ where: { userId: me.id }, orderBy: { createdAt: 'asc' } });
    const shops = await this.db.user.findMany({ where: { id: { in: rows.map(r => r.adminId) }, isActive: true } });
    return shops.map(s => ({ adminId: s.id, firmName: s.firmName || s.name, state: s.state, mobile: s.mobile, hasUpi: false }));
  }
  @Get('users/customer/stats') @Roles('CUSTOMER')
  async myStats(@MeParam() me: Me) {
    const a = await this.db.invoice.aggregate({ where: { party: { userId: me.id } }, _count: true, _sum: { paidAmount: true, refundedAmount: true, dueAmount: true } });
    return { totalOrders: a._count, totalPaid: r2(n(a._sum.paidAmount) - n(a._sum.refundedAmount)), totalDue: n(a._sum.dueAmount) };
  }

  @Post('customer-orders') @Roles('CUSTOMER')
  async order(@MeParam() me: Me, @Body(new Zod(orderIn)) b: z.infer<typeof orderIn>) {
    const party = await this.myParty(me, b.adminId);
    const deal = await this.db.party.findUniqueOrThrow({ where: { id: party.id }, include: dealInclude });
    const shop = await this.db.user.findUniqueOrThrow({ where: { id: b.adminId } });
    const products = new Map((await this.db.product.findMany({ where: { adminId: b.adminId, isActive: true, id: { in: b.items.map(i => i.productId) } } })).map(p => [p.id, p]));
    // Prices always come from the shop, not from the phone
    const items = b.items.map(i => {
      const p = products.get(i.productId);
      if (!p) throw new BadRequestException('Koi product ab dukaan me nahi hai. Cart dobara banayein.');
      if (n(p.stock) < i.qty) throw new BadRequestException(`${p.name}: sirf ${n(p.stock)} bacha hai`);
      return { productId: p.id, name: p.name, qty: r3(i.qty), rate: fairRate(p, 1, deal), gstRate: taxRate(shop, n(p.gstRate)), unit: p.unit };
    });
    const full = r2(sum(items, i => i.rate * i.qty * (1 + i.gstRate / 100)));
    const { row, discount } = await this.db.atomic(async tx => {
      const c = b.couponCode ? await this.coupons.check(tx, b.adminId, b.couponCode, full, { party, gstin: party.gstin, state: party.state, channel: 'ONLINE' }) : null;
      if (c) await this.coupons.use(tx, c.coupon);
      const discount = c?.discountAmount ?? 0;
      return { discount, row: await tx.customerOrder.create({
      data: { adminId: b.adminId, partyId: party.id, items, discount, couponCode: b.couponCode?.toUpperCase(), totalAmount: r2(full - discount), paymentMode: b.paymentMode || 'COD', transactionId: b.transactionId, paidAmount: b.transactionId ? b.paidAmount : 0, notes: b.notes },
      }) };
    });
    await this.notify.note(b.adminId, 'NEW_ORDER', 'Naya online order', `${party.name}: ₹${r2(full - discount)}`);
    return row;
  }
  @Get('customer-orders/my-orders') @Roles('CUSTOMER')
  myOrders(@MeParam() me: Me) { return this.db.customerOrder.findMany({ where: { party: { userId: me.id } }, orderBy: { createdAt: 'desc' }, take: 200 }); }

  private async incoming(me: Me, status?: string) {
    const rows = await this.db.customerOrder.findMany({ where: { adminId: me.shopId, ...(status && { status }) }, include: { party: true }, orderBy: { createdAt: 'desc' }, take: 500 });
    return rows.map(({ party: p, ...o }) => ({ ...o, customer: { id: p.id, name: p.name, mobile: p.mobile, gstin: p.gstin, state: p.state } }));
  }
  @Get('customer-orders/admin-incoming') @Perm('canViewOrders') orders(@MeParam() me: Me) { return this.incoming(me); }
  @Get('customers/admin/pending-orders') @Perm('canViewOrders') pending(@MeParam() me: Me) { return this.incoming(me, 'PENDING'); }

  /** Approving turns the order into a real bill; the order is claimed first, so a double click makes one bill */
  private async approve(me: Me, id: string) {
    const o = await this.db.customerOrder.findFirst({ where: { id, adminId: me.shopId, status: 'PENDING' }, include: { party: true } });
    if (!o) throw new NotFoundException('Order nahi mila ya pehle hi nipat chuka hai');
    const paid = Math.min(n(o.paidAmount), n(o.totalAmount));
    const owner: Me = { ...me, role: 'ADMIN' };   // the shop's own prices, already fixed on the order
    const { invoice } = await this.billing.create(owner, {
      clientId: `order_${o.id}`, customerMobile: o.party.mobile, customerName: o.party.name, customerGstin: o.party.gstin ?? undefined, customerFirmName: o.party.firmName ?? undefined, customerState: o.party.state ?? undefined, customerEmail: o.party.email ?? undefined, customerAddress: o.party.address ?? undefined,
      items: (o.items as any[]).map(i => ({ productId: i.productId, quantity: i.qty, rate: i.rate })), charges: [], discount: n(o.discount), paymentMode: 'UPI',
      payments: paid > 0 ? [{ mode: o.gatewayPaid ? 'RAZORPAY' : 'UPI', amount: paid, referenceNo: o.transactionId ?? undefined }] : [],
    });
    await this.db.customerOrder.update({ where: { id }, data: { status: 'APPROVED', invoiceId: invoice.id } });
    return { message: 'Order approve, bill ban gaya', invoice };
  }
  @Patch('customer-orders/:id/approve') @Perm('canViewOrders') approveOrder(@MeParam() me: Me, @Param('id') id: string) { return this.approve(me, id); }
  @Put('customers/admin/orders/:id/approve') @Perm('canViewOrders') approveOrder2(@MeParam() me: Me, @Param('id') id: string) { return this.approve(me, id); }
  @Patch('customer-orders/:id/cancel') @Perm('canViewOrders')
  async cancelOrder(@MeParam() me: Me, @Param('id') id: string) {
    const { count } = await this.db.customerOrder.updateMany({ where: { id, adminId: me.shopId, status: 'PENDING' }, data: { status: 'CANCELLED' } });
    if (!count) throw new NotFoundException('Order nahi mila ya pehle hi nipat chuka hai');
    const o = await this.db.customerOrder.findUniqueOrThrow({ where: { id } });
    if (o.couponCode) await this.db.coupon.updateMany({ where: { adminId: me.shopId, code: o.couponCode, usageCount: { gt: 0 } }, data: { usageCount: { decrement: 1 } } });
    return { message: 'Order cancel ho gaya' };
  }

  // ── Advance bookings (price lock) ──
  private booking = (b: any, extra: object = {}) => ({ ...b, party: undefined, product: undefined, productName: b.product.name, productUnit: b.product.unit, totalAmount: r2(n(b.bookedPrice) * n(b.quantity)), remainingAmount: r2(n(b.bookedPrice) * n(b.quantity) - n(b.advanceAmount)), status: b.status === 'ACTIVE' && b.expiryDate < new Date() ? 'EXPIRED' : b.status, ...extra });

  @Post('bookings') @Roles('CUSTOMER')
  async book(@MeParam() me: Me, @Body(new Zod(z.object({ adminId: optText(), productId: z.string(), quantity: z.coerce.number().positive().max(1e6), advanceAmount: z.coerce.number().min(0), expiryDate: optText(), notes: optText(500) }))) b: any) {
    const party = await this.myParty(me, b.adminId);
    const shop = await this.db.user.findUniqueOrThrow({ where: { id: party.adminId } });
    if (!(await this.plans.features(shop)).canUseBookings) throw new ForbiddenException('Ye dukaan booking nahi leti');
    const p = await this.db.product.findFirst({ where: { id: b.productId, adminId: party.adminId, isActive: true } });
    if (!p) throw new NotFoundException('Product nahi mila');
    const price = n(p.basePrice);
    if (b.advanceAmount > r2(price * b.quantity)) throw new BadRequestException('Advance total se zyada nahi ho sakta');
    const expiryDate = b.expiryDate ? endOfDay(b.expiryDate) : addDays(new Date(), 30);
    if (Number.isNaN(expiryDate.getTime()) || expiryDate < new Date() || expiryDate > addDays(new Date(), 366)) throw new BadRequestException('Expiry date galat hai');
    const row = await this.db.booking.create({ data: { adminId: party.adminId, partyId: party.id, productId: p.id, quantity: b.quantity, bookedPrice: price, currentPrice: price, advanceAmount: b.advanceAmount, expiryDate, notes: b.notes }, include: { product: true } });
    await this.notify.note(party.adminId, 'NEW_ORDER', 'Nayi booking', `${party.name}: ${p.name} x ${b.quantity}, advance ₹${b.advanceAmount}. Advance mila hai ya nahi, check karein.`);
    return this.booking(row);
  }
  @Get('bookings/my') @Roles('CUSTOMER')
  async myBookings(@MeParam() me: Me, @Query('adminId') adminId?: string) {
    const rows = await this.db.booking.findMany({ where: { party: { userId: me.id }, ...(adminId && { adminId }) }, include: { product: true }, orderBy: { createdAt: 'desc' } });
    const shops = await this.db.user.findMany({ where: { id: { in: rows.map(r => r.adminId) } }, select: { id: true, firmName: true } });
    return rows.map(r => this.booking(r, { admin: shops.find(s => s.id === r.adminId) }));
  }
  @Patch('bookings/:id/cancel') @Roles('CUSTOMER', 'ADMIN')
  async cancelBooking(@MeParam() me: Me, @Param('id') id: string) {
    const { count } = await this.db.booking.updateMany({ where: { id, status: 'ACTIVE', ...(me.role === 'ADMIN' ? { adminId: me.shopId } : { party: { userId: me.id } }) }, data: { status: 'CANCELLED' } });
    if (!count) throw new NotFoundException('Booking nahi mili ya band ho chuki hai');
    return { message: 'Booking cancel ho gayi. Advance ka hisaab dukaan se kar lein.' };
  }
  @Get('bookings/admin/stats') @Roles('ADMIN') @Feature('canUseBookings')
  async bookingStats(@MeParam() me: Me) {
    const rows = await this.db.booking.findMany({ where: { adminId: me.shopId } });
    const now = new Date(), active = rows.filter(r => r.status === 'ACTIVE' && r.expiryDate >= now);
    return { active: active.length, redeemed: rows.filter(r => r.status === 'REDEEMED').length, totalAdvanceCollected: r2(sum(active, r => r.advanceAmount)), totalPendingAmount: r2(sum(active, r => n(r.bookedPrice) * n(r.quantity) - n(r.advanceAmount))) };
  }
  @Get('bookings/admin') @Roles('ADMIN') @Feature('canUseBookings')
  async bookingList(@MeParam() me: Me, @Query() q: Record<string, string>) {
    const limit = Math.min(Number(q.limit) || 20, 100), page = Math.max(Number(q.page) || 1, 1), now = new Date();
    const where = { adminId: me.shopId, ...(q.status === 'EXPIRED' ? { status: 'ACTIVE', expiryDate: { lt: now } } : q.status === 'ACTIVE' ? { status: 'ACTIVE', expiryDate: { gte: now } } : q.status && q.status !== 'ALL' ? { status: q.status } : {}) };
    const [total, rows] = await Promise.all([this.db.booking.count({ where }), this.db.booking.findMany({ where, include: { product: true, party: true }, orderBy: { createdAt: 'desc' }, take: limit, skip: (page - 1) * limit })]);
    return { bookings: rows.map(r => this.booking(r, { customer: { id: r.partyId, name: r.party.name, mobile: r.party.mobile } })), total, totalPages: Math.max(1, Math.ceil(total / limit)) };
  }
  @Patch('bookings/:id/price') @Roles('ADMIN') @Feature('canUseBookings')
  async bookingPrice(@MeParam() me: Me, @Param('id') id: string, @Body(new Zod(z.object({ currentPrice: z.coerce.number().positive() }))) b: { currentPrice: number }) {
    const { count } = await this.db.booking.updateMany({ where: { id, adminId: me.shopId }, data: b });
    if (!count) throw new NotFoundException('Booking nahi mili');
    return { message: 'Price update ho gaya' };
  }
}
