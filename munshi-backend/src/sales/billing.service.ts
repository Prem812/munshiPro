import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Invoice, Party, Prisma, User } from '@prisma/client';
import { z } from 'zod';
import { docTypeOf, gstMode, isValidGstin, sameState, stateOfGstin, taxRate } from '../common/gst.js';
import { n, r2, r3, sum } from '../common/num.js';
import { priceBill, returnShare, withoutCharge } from '../common/pricing.js';
import { dealInclude, fairRate, unitOf } from '../common/units.js';
import { addDays, fyStart, istDate, istStart } from '../common/time.js';
import { can, Me } from '../core/http.js';
import { PlanService } from '../core/plan.service.js';
import { PrismaService, Tx } from '../core/prisma.service.js';
import { RazorpayService } from '../core/razorpay.service.js';
import { nextNumber } from '../core/series.js';
import { Alloc, sliceAllocs, StockService } from '../stock/stock.service.js';
import { CouponService } from './coupon.service.js';
import { LoyaltyService } from './loyalty.service.js';

export const PAY_MODES = ['CASH', 'UPI', 'CARD', 'BANK', 'CHEQUE', 'RAZORPAY', 'ONLINE'];
export const optText = (max = 200) => z.preprocess(v => (v === null || v === undefined || v === '' ? undefined : String(v).trim()), z.string().max(max).optional());
const amount = z.coerce.number().min(0).max(1e10);
export const mobile = z.string().trim().regex(/^[5-9]\d{9}$/, '10 digit ka sahi mobile number daalein');

export const billItem = z.object({
  productId: z.string(), quantity: z.coerce.number().positive('Quantity 0 se zyada honi chahiye').max(1e8), rate: amount.optional(), unit: optText(20),
  batchId: optText(), serials: z.array(z.string().trim().min(1).max(60)).max(2000).optional(),
});
export const buyer = z.object({
  customerMobile: mobile, customerName: z.string().trim().min(1, 'Customer ka naam zaroori hai').max(120), customerEmail: optText(), customerFirmName: optText(),
  customerGstin: optText(15), customerState: optText(60), customerAddress: optText(300),
});
export const chargeList = z.array(z.object({ name: z.string().trim().min(1).max(40), amount })).max(5).default([]);
export const billInput = buyer.extend({
  charges: chargeList, site: optText(120),
  clientId: optText(80), billDate: optText(40), storeId: optText(), items: z.array(billItem).min(1, 'Bill khaali hai').max(500),
  discount: amount.default(0), couponCode: optText(40), fullPayment: z.boolean().optional(), paidAmount: amount.optional(),
  payments: z.array(z.object({ mode: z.enum(PAY_MODES as [string, ...string[]]), amount, referenceNo: optText(80) })).max(6).optional(),
  paymentMode: z.preprocess(v => v || 'CASH', z.enum(PAY_MODES as [string, ...string[]])), referenceNo: optText(80),
  razorpayOrderId: optText(), razorpayPaymentId: optText(), razorpaySignature: optText(),
  quotationId: optText(), challanId: optText(), bookingId: optText(),
});
export type BillInput = z.infer<typeof billInput>;

class AlreadySaved extends Error { constructor(public id: string) { super(); } }

const itemProduct = { select: { id: true, name: true, brand: true, hsnCode: true, unit: true, trackSerial: true } };
export const invoiceInclude = { party: true, items: { include: { product: itemProduct } }, payments: { orderBy: { createdAt: 'asc' } }, creditNotes: { orderBy: { date: 'asc' } } } satisfies Prisma.InvoiceInclude;
type InvoiceRow = Prisma.InvoiceGetPayload<{ include: typeof invoiceInclude }>;

export const shopView = (s: User) => ({ firmName: s.firmName, gstin: s.gstin, state: s.state, mobile: s.mobile, address: s.address, email: s.email });
/** Names, HSN and rates as they were when the bill was made */
export const invoiceView = (i: InvoiceRow, shop: User, me?: Me) => ({
  ...i, clientId: undefined,
  party: { ...i.party, userId: undefined, ...(!me && { creditLimit: undefined, creditDays: undefined }), name: i.partyName, firmName: i.partyFirmName, gstin: i.partyGstin, state: i.partyState, address: i.partyAddress },
  admin: shopView(shop),
  items: i.items.map(({ costAmt, allocations, ...x }) => ({
    ...x, product: { ...x.product, name: x.name, hsnCode: x.hsnCode, unit: x.unit, gstRate: x.gstRate },
    batches: (allocations as unknown as Alloc[]).filter(a => a.batchNo || a.expiryDate).map(a => ({ batchNo: a.batchNo, expiryDate: a.expiryDate, qty: a.qty })),
    ...(me && can(me, 'canManagePurchases') && { costAmt }),
  })),
});
/** Income-tax Act 2025 s.186 (earlier 269ST): 2 lakh or more in cash from one person in a day, or for one bill, is penalised with the whole amount */
const CASH_LIMIT = 200000;
const statusOf = (due: number, settled: number) => (due <= 0.004 ? 'PAID' : settled > 0.004 ? 'PARTIAL' : 'UNPAID');

@Injectable()
export class BillingService {
  constructor(private db: PrismaService, private stock: StockService, private plans: PlanService, private rzp: RazorpayService, private coupons: CouponService, private loyalty: LoyaltyService) {}

  checkBuyer(b: z.infer<typeof buyer>, shop: User) {
    const gstin = b.customerGstin?.toUpperCase();
    if (gstin && !isValidGstin(gstin)) throw new BadRequestException('Customer ka GSTIN galat hai');
    const state = (gstin && stateOfGstin(gstin)) || b.customerState || shop.state || 'Madhya Pradesh';
    return { gstin: gstin ?? null, state };
  }

  async saveParty(tx: Tx, shopId: string, b: z.infer<typeof buyer>, state: string, gstin: string | null): Promise<Party> {
    const given = { name: b.customerName, state, ...(b.customerEmail && { email: b.customerEmail }), ...(b.customerFirmName && { firmName: b.customerFirmName }), ...(gstin && { gstin }), ...(b.customerAddress && { address: b.customerAddress }) };
    return tx.party.upsert({ where: { adminId_mobile: { adminId: shopId, mobile: b.customerMobile } }, create: { adminId: shopId, mobile: b.customerMobile, ...given }, update: given });
  }

  async find(shop: User, id: string, me?: Me) {
    const row = await this.db.invoice.findFirst({ where: { id, adminId: shop.id }, include: invoiceInclude });
    if (!row) throw new NotFoundException('Bill nahi mila');
    return invoiceView(row, shop, me);
  }

  private async cashAllowed(tx: Tx, shopId: string, partyId: string, invoiceId: string | null, cash: number) {
    if (cash <= 0) return null;
    const got = async (where: Prisma.InvoicePaymentWhereInput) => cash + n((await tx.invoicePayment.aggregate({ where: { adminId: shopId, mode: 'CASH', amount: { gt: 0 }, ...where }, _sum: { amount: true } }))._sum.amount);
    const most = Math.max(await got({ invoice: { partyId }, createdAt: { gte: istStart(istDate()) } }), invoiceId ? await got({ invoiceId }) : 0);
    return most >= CASH_LIMIT ? `Ek customer se ek din ya ek bill me ₹2 lakh ya zyada cash lena mana hai (₹${r2(most)} ho raha hai). UPI, card ya bank se lein.` : null;
  }

  /** Makes a bill. Sending the same clientId again returns the first bill instead of making a second. */
  async create(me: Me, b: BillInput) {
    const shop = me.shop;
    if (b.clientId) {
      const old = await this.db.invoice.findUnique({ where: { adminId_clientId: { adminId: shop.id, clientId: b.clientId } } });
      if (old) return { invoice: await this.find(shop, old.id, me), duplicate: true };
    }
    await this.plans.assertCanBill(shop);
    try {
      const id = await this.db.atomic(tx => this.save(tx, me, b));
      return { invoice: await this.find(shop, id, me), duplicate: false };
    } catch (e: any) {
      if (e instanceof AlreadySaved) return { invoice: await this.find(shop, e.id, me), duplicate: true };
      throw e;
    }
  }

  private async save(tx: Tx, me: Me, b: BillInput) {
    const shop = me.shop;
    const now = new Date();
    const given = b.billDate ? new Date(b.billDate) : now;
    if (Number.isNaN(given.getTime()) || given > addDays(now, 1)) throw new BadRequestException('Bill ki date galat hai');
    if (given < addDays(now, -30)) throw new BadRequestException('30 din se purana bill sync nahi ho sakta. Ise haath se banayein.');
    const date = given > now ? now : given;
    /** Made while offline: the customer already has it, so a price change since then is reported to the owner, not refused */
    const late = !!b.clientId && now.getTime() - date.getTime() > 10 * 60000;

    const invoiceNumber = await nextNumber(tx, shop, 'INV', date);   // also makes bills of one shop wait for each other
    if (b.clientId) {
      const old = await tx.invoice.findUnique({ where: { adminId_clientId: { adminId: shop.id, clientId: b.clientId } } });
      if (old) throw new AlreadySaved(old.id);
    }

    const { gstin, state } = this.checkBuyer(b, shop);
    const party = await this.saveParty(tx, shop.id, b, state, gstin);
    const products = await this.stock.lock(tx, shop.id, b.items.map(i => i.productId));
    const notes: string[] = [];

    const booking = b.bookingId ? await tx.booking.findFirst({ where: { id: b.bookingId, adminId: shop.id, partyId: party.id, status: 'ACTIVE' } }) : null;
    if (b.bookingId && !booking) throw new BadRequestException('Booking nahi mili ya use ho chuki hai');
    if (booking && !b.items.some(i => i.productId === booking.productId)) throw new BadRequestException('Booking wala product bill me nahi hai');

    // Rates: the shop's price, the price agreed with this customer, or a change by someone allowed to change it
    const deal = await tx.party.findUniqueOrThrow({ where: { id: party.id }, include: dealInclude });
    const quote = b.quotationId ? await tx.salesDoc.findFirst({ where: { id: b.quotationId, adminId: shop.id, kind: 'QT', status: 'OPEN' } }) : null;
    if (b.quotationId && !quote) throw new BadRequestException('Quotation nahi mila ya bill ban chuka hai');
    const quoted = new Map(((quote?.items as any[]) ?? []).map(i => [`${i.productId}|${i.unit}`, n(i.rate)]));
    const lines = b.items.map(i => {
      const p = products.get(i.productId)!;
      const { unit, factor } = unitOf(p, i.unit), was = quoted.get(`${p.id}|${unit}`);
      const fair = booking?.productId === p.id ? r2(n(booking.bookedPrice) * factor) : fairRate(p, factor, deal);
      const rate = r2(i.rate ?? was ?? fair);
      if (Math.abs(rate - fair) > 0.004 && rate !== was && !can(me, 'canEditRate')) {
        if (!late) throw new ForbiddenException(`${p.name} ka rate ₹${fair}/${unit} hai. Rate badalne ki permission nahi hai.`);
        notes.push(`${p.name}: bill rate ₹${rate}, abhi ka rate ₹${fair}`);
      }
      return { ...i, product: p, unit, factor, quantity: r3(i.quantity), rate, gstRate: taxRate(shop, n(p.gstRate)) };
    });

    const interState = !sameState(shop.state, state), mode = gstMode(shop);
    if (mode === 'COMPOSITION' && interState) throw new BadRequestException('Composition scheme me doosre state ko maal nahi bech sakte. Customer ne dukaan par maal liya hai to state apna chunein.');
    const config = await tx.shopConfig.findUnique({ where: { adminId: shop.id } });
    const charges = b.charges.filter(c => c.amount > 0), extra = sum(charges, c => c.amount);
    const before = priceBill(lines, { interState, charges: extra });
    if (extra > 0 && !before.chargeTotal) throw new BadRequestException('Sirf bhade ka bill nahi ban sakta, saath me maal hona chahiye');
    let discount = b.discount;
    if (b.couponCode) {
      const c = await this.coupons.check(tx, shop.id, b.couponCode, before.grandTotal, { party, gstin, state, channel: 'POS' });
      discount = c.discountAmount;
      await this.coupons.use(tx, c.coupon);
    } else if (discount > 0 && !quote && !can(me, 'canGiveDiscount')) {
      if (!late) throw new ForbiddenException('Discount dene ki permission nahi hai');
      notes.push(`Discount ₹${discount}`);
    }
    if (discount > before.grandTotal + 0.01) throw new BadRequestException('Discount bill se zyada nahi ho sakta');
    const bill = priceBill(lines, { interState, discount, charges: extra, roundOff: config?.roundOff ?? true });

    // Rule 46(e): such a bill must say where the buyer lives
    if (mode !== 'NONE' && !gstin && bill.totalTaxable >= 50000 && !(b.customerAddress ?? party.address)) {
      if (!late) throw new BadRequestException('₹50,000 ya zyada ke bill me customer ka pata zaroori hai (GST rule 46)');
      notes.push('Customer ka pata baaki hai (₹50,000+ ka bill)');
    }

    // Money received
    const advance = booking ? Math.min(n(booking.advanceAmount), bill.grandTotal) : 0;
    const toPay = r2(bill.grandTotal - advance);
    let pays: { mode: string; amount: number; referenceNo?: string; gatewayId?: string }[];
    if (b.razorpayOrderId) {
      const got = await this.rzp.confirm(tx, await this.rzp.shopKeys(shop.id), shop.id, ['BILL'], { orderId: b.razorpayOrderId, paymentId: b.razorpayPaymentId ?? '', signature: b.razorpaySignature ?? '' });
      pays = [{ mode: 'RAZORPAY', amount: got.paid, referenceNo: b.razorpayPaymentId, gatewayId: b.razorpayPaymentId }];
    } else if (b.payments) pays = b.payments.filter(p => p.amount > 0);
    else pays = b.fullPayment || (b.paidAmount ?? 0) > 0 ? [{ mode: b.paymentMode, amount: b.paidAmount ?? toPay, referenceNo: b.referenceNo }] : [];
    if (advance > 0) pays = [{ mode: 'ADVANCE', amount: advance }, ...pays.filter(p => p.amount > 0)];
    let paid = r2(sum(pays, p => p.amount));
    // "Full" means the whole bill, also when the screen was a rupee off
    if (b.fullPayment && pays.length && Math.abs(paid - bill.grandTotal) <= 1 && !b.razorpayOrderId) {
      const last = pays[pays.length - 1];
      last.amount = r2(last.amount + bill.grandTotal - paid);
      paid = bill.grandTotal;
    }
    if (paid > bill.grandTotal + 0.004) {
      if (!late && !b.razorpayOrderId) throw new BadRequestException(`Payment (₹${paid}) bill (₹${bill.grandTotal}) se zyada hai`);
      const extra = r2(paid - bill.grandTotal);
      pays.push({ mode: 'REFUND_DUE', amount: -extra });
      notes.push(`₹${extra} zyada mila hai, customer ko lautana hai`);
      paid = bill.grandTotal;
    }
    const due = r2(bill.grandTotal - paid);
    if (due > 0 && n(party.creditLimit) > 0 && me.role !== 'ADMIN') {
      const owed = n((await tx.invoice.aggregate({ where: { partyId: party.id }, _sum: { dueAmount: true } }))._sum.dueAmount);
      if (owed + due > n(party.creditLimit)) {
        const say = `${party.name} ki udhaar limit ₹${n(party.creditLimit)} hai: ₹${owed} pehle se baaki, ₹${due} is bill ka`;
        if (!late) throw new ForbiddenException(`${say}. Payment lein ya malik se bill banwayein.`);
        notes.push(say);
      }
    }
    const tooMuchCash = await this.cashAllowed(tx, shop.id, party.id, null, sum(pays.filter(p => p.mode === 'CASH'), p => p.amount));
    if (tooMuchCash) { if (!late) throw new BadRequestException(tooMuchCash); notes.push(tooMuchCash); }

    // Goods. A challan's goods left earlier: bring them back first, then sell them from the same batches.
    const prefer: string[] = [];
    if (b.challanId) {
      const ch = await tx.salesDoc.findFirst({ where: { id: b.challanId, adminId: shop.id, kind: 'DC', status: 'OPEN' } });
      if (!ch) throw new BadRequestException('Challan nahi mila ya bill ban chuka hai');
      for (const g of ch.allocations as unknown as { productId: string; allocs: Alloc[] }[]) {
        let p = products.get(g.productId);
        if (!p) { p = (await this.stock.lock(tx, shop.id, [g.productId])).get(g.productId)!; }
        await this.stock.putBack(tx, p, g.allocs, { type: 'CHALLAN_IN', userId: me.id, referenceNo: ch.number });
        prefer.push(...g.allocs.map(a => a.batchId));
      }
    }

    const inv: Invoice = await tx.invoice.create({
      data: {
        adminId: shop.id, invoiceNumber, clientId: b.clientId, date, partyId: party.id, storeId: b.storeId, createdById: me.id, docType: docTypeOf(mode, lines.map(l => l.gstRate), !!gstin),
        partyName: b.customerName, partyFirmName: b.customerFirmName ?? (gstin ? party.firmName : null), partyGstin: gstin, partyState: state, partyAddress: b.customerAddress ?? party.address,
        isInterState: interState, site: b.site, charges, chargeTotal: bill.chargeTotal, couponCode: b.couponCode?.toUpperCase(), grossTaxable: bill.grossTaxable, discount: bill.discount, totalTaxable: bill.totalTaxable, totalCgst: bill.totalCgst,
        totalSgst: bill.totalSgst, totalIgst: bill.totalIgst, roundOff: bill.roundOff, grandTotal: bill.grandTotal, paidAmount: paid, dueAmount: due, dueDate: due > 0 && party.creditDays ? new Date(addDays(istStart(istDate(date)), party.creditDays + 1).getTime() - 1000) : null, paymentStatus: statusOf(due, paid),
        payments: { create: pays.map(p => ({ ...p, amount: r2(p.amount), adminId: shop.id, createdById: me.id })) },
      },
    });

    for (const [k, l] of lines.entries()) {
      const allocs = await this.stock.take(tx, l.product, l.quantity * l.factor, { type: 'SALE', userId: me.id, referenceNo: invoiceNumber, storeId: b.storeId, batchId: l.batchId, prefer });
      const x = bill.items[k];
      const serials = await this.checkSerials(l.product.name, l.product.trackSerial, l.quantity, l.serials, late, notes);
      const row = await tx.invoiceItem.create({
        data: {
          invoiceId: inv.id, productId: l.productId, name: l.product.name, hsnCode: l.product.hsnCode, unit: l.unit, factor: l.factor, gstRate: l.gstRate, quantity: l.quantity, rate: l.rate, chargeAmt: x.chargeAmt,
          taxableAmt: x.taxableAmt, cgstAmt: x.cgstAmt, sgstAmt: x.sgstAmt, igstAmt: x.igstAmt, total: x.total, costAmt: r2(sum(allocs, a => a.cost * a.qty)), allocations: allocs as any, serials,
        },
      });
      for (const serial of serials) await this.sellSerial(tx, shop.id, l.productId, serial, row.id);
    }

    if (b.challanId) await tx.salesDoc.update({ where: { id: b.challanId }, data: { status: 'BILLED', invoiceId: inv.id } });
    if (quote) await tx.salesDoc.update({ where: { id: quote.id }, data: { status: 'BILLED', invoiceId: inv.id } });
    if (booking) await tx.booking.update({ where: { id: booking.id }, data: { status: 'REDEEMED', invoiceId: inv.id } });
    if ((await this.plans.features(shop)).canUseLoyalty) await this.loyalty.earn(tx, party, bill.grandTotal, invoiceNumber);
    if (notes.length) await tx.notification.create({ data: { adminId: shop.id, type: 'BILL_CHECK', title: `Bill ${invoiceNumber} dekh lein`, message: `${me.name}: ${notes.join('; ')}`.slice(0, 900) } });
    return inv.id;
  }

  private async checkSerials(name: string, tracked: boolean, qty: number, given: string[] = [], late: boolean, notes: string[]) {
    const serials = [...new Set(given)];
    if (serials.length !== given.length) throw new BadRequestException(`${name}: ek hi serial do baar likha hai`);
    if (tracked && serials.length !== qty) {
      if (!late) throw new BadRequestException(`${name}: ${qty} serial/IMEI number chahiye, ${serials.length} mile`);
      notes.push(`${name}: serial number baaki hai`);
    }
    return serials;
  }
  private async sellSerial(tx: Tx, adminId: string, productId: string, serial: string, invoiceItemId: string) {
    const sold = { status: 'SOLD', invoiceItemId, soldAt: new Date() };
    const s = await tx.serialNumber.findUnique({ where: { adminId_serial: { adminId, serial } } });
    if (!s) { await tx.serialNumber.create({ data: { adminId, productId, serial, ...sold } }); return; }   // not entered at purchase: noted now
    if (s.productId !== productId) throw new BadRequestException(`Serial ${serial} kisi aur product ka hai`);
    const { count } = await tx.serialNumber.updateMany({ where: { id: s.id, status: 'IN_STOCK' }, data: sold });
    if (!count) throw new BadRequestException(`Serial ${serial} pehle hi bik chuka hai`);
  }

  private async lockInvoice(tx: Tx, shopId: string, id: string) {
    await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id = ${id} AND "adminId" = ${shopId} FOR UPDATE`;
    const inv = await tx.invoice.findFirst({ where: { id, adminId: shopId }, include: { items: true } });
    if (!inv) throw new NotFoundException('Bill nahi mila');
    return inv;
  }

  /** Udhaar received later */
  async pay(me: Me, id: string, p: { amount: number; mode: string; referenceNo?: string; gatewayId?: string }, outer?: Tx) {
    const run = async (tx: Tx) => {
      const inv = await this.lockInvoice(tx, me.shopId, id);
      const amt = r2(p.amount), due = n(inv.dueAmount);
      if (!(amt > 0)) throw new BadRequestException('Sahi amount daalein');
      if (amt > due + 0.004) throw new BadRequestException(due > 0 ? `Sirf ₹${due} baaki hai` : 'Is bill par kuch baaki nahi hai');
      const tooMuchCash = p.mode === 'CASH' && await this.cashAllowed(tx, me.shopId, inv.partyId, id, amt);
      if (tooMuchCash) throw new BadRequestException(tooMuchCash);
      const left = r2(due - amt);
      await tx.invoicePayment.create({ data: { adminId: me.shopId, invoiceId: id, amount: amt, mode: p.mode, referenceNo: p.referenceNo, gatewayId: p.gatewayId, createdById: me.id } });
      await tx.invoice.update({ where: { id }, data: { paidAmount: { increment: amt }, dueAmount: left, paymentStatus: statusOf(left, 1) } });
      return { message: left > 0 ? `₹${amt} mil gaye, ₹${left} baaki` : 'Poora payment ho gaya', dueAmount: left };
    };
    return outer ? run(outer) : this.db.atomic(run);
  }

  /** Goods returned by the customer: a credit note with its own number, udhaar reduced first, the rest refunded */
  async returnGoods(me: Me, id: string, b: { clientId?: string; items: { itemId: string; qty: number; serials?: string[] }[]; restock: boolean; withCharges?: boolean; refundMode: string; reason?: string }) {
    if (b.clientId) {
      const old = await this.db.creditNote.findUnique({ where: { adminId_clientId: { adminId: me.shopId, clientId: b.clientId } } });
      if (old) return { message: `Credit note ${old.number}`, refundAmount: n(old.refunded), creditNote: old };
    }
    const cn = await this.db.atomic(async tx => {
      const number = await nextNumber(tx, me.shop, 'CN');
      const inv = await this.lockInvoice(tx, me.shopId, id);
      const gstAdjust = istDate() <= `${fyStart(inv.date) + 1}-11-30`;   // s.34(2)
      const wanted = new Map<string, { itemId: string; qty: number; serials?: string[] }>();
      for (const w of b.items) { if (wanted.has(w.itemId)) throw new BadRequestException('Ek item do baar hai'); wanted.set(w.itemId, w); }
      const rows = inv.items.filter(i => wanted.has(i.id));
      if (rows.length !== wanted.size) throw new NotFoundException('Item is bill me nahi hai');
      const products = new Map((await tx.product.findMany({ where: { id: { in: rows.map(r => r.productId) } } })).map(p => [p.id, p]));
      // Hidden products can still come back, so they are locked directly
      await tx.$queryRaw`SELECT id FROM "Product" WHERE id IN (${Prisma.join([...products.keys()].sort())}) ORDER BY id FOR UPDATE`;
      for (const p of await tx.product.findMany({ where: { id: { in: [...products.keys()] } } })) products.set(p.id, p);

      const wholeBill = rows.length === inv.items.length && inv.items.every(i => n(i.returnedQty) === 0 && r3(wanted.get(i.id)!.qty) === n(i.quantity));
      if (b.withCharges && !wholeBill) throw new BadRequestException('Bhada tabhi wapas hota hai jab poora bill ek saath wapas ho');
      const items: any[] = [];
      for (const r of rows) {
        const w = wanted.get(r.id)!, qty = r3(w.qty), already = n(r.returnedQty), sold = n(r.quantity);
        if (!(qty > 0) || qty > r3(sold - already) + 0.0004) throw new BadRequestException(`${r.name}: sirf ${r3(sold - already)} wapas ho sakta hai`);
        const p = products.get(r.productId)!;
        const share = returnShare(withoutCharge({ quantity: sold, taxableAmt: n(r.taxableAmt), cgstAmt: n(r.cgstAmt), sgstAmt: n(r.sgstAmt), igstAmt: n(r.igstAmt) }, b.withCharges ? 0 : n(r.chargeAmt)), already, qty), f = n(r.factor), out = r3(already * f);
        await tx.invoiceItem.update({ where: { id: r.id }, data: { returnedQty: { increment: qty } } });
        if (b.restock) await this.stock.putBack(tx, p, sliceAllocs(r.allocations as unknown as Alloc[], out, r3(r3((already + qty) * f) - out)), { type: 'RETURN_FROM_CUSTOMER', userId: me.id, referenceNo: number, reason: b.reason });
        if (r.serials.length) {
          const back = w.serials?.length ? w.serials : already === 0 && qty === sold ? r.serials : [];
          if (back.length !== qty || back.some(s => !r.serials.includes(s))) throw new BadRequestException(`${r.name}: wapas aaye ${qty} serial number chunein`);
          const { count } = await tx.serialNumber.updateMany({ where: { adminId: me.shopId, serial: { in: back }, invoiceItemId: r.id, status: 'SOLD' }, data: { status: b.restock ? 'IN_STOCK' : 'SCRAPPED', invoiceItemId: null, soldAt: null } });
          if (count !== back.length) throw new BadRequestException('Ye serial pehle hi wapas ho chuka hai');
        }
        items.push({ itemId: r.id, productId: r.productId, name: r.name, hsnCode: r.hsnCode, unit: r.unit, gstRate: n(r.gstRate), rate: n(r.rate), quantity: qty, serials: w.serials, ...(b.withCharges && { chargeAmt: n(r.chargeAmt) }), ...share });
      }
      const all = inv.items.every(i => r3(n(i.returnedQty) + (wanted.get(i.id)?.qty ?? 0)) >= n(i.quantity));
      const lines = r2(sum(items, i => i.total));
      // The last return closes the bill exactly, round-off included
      const total = !all ? lines : n(inv.chargeTotal) > 0 && !b.withCharges ? Math.max(0, r2(lines + n(inv.roundOff))) : r2(n(inv.grandTotal) - n(inv.returnedAmount));
      const dueReduced = Math.min(n(inv.dueAmount), total);
      const refunded = r2(total - dueReduced);
      const due = r2(n(inv.dueAmount) - dueReduced);
      await tx.invoice.update({ where: { id }, data: { returnedAmount: { increment: total }, refundedAmount: { increment: refunded }, dueAmount: due, paymentStatus: statusOf(due, n(inv.paidAmount)) } });
      if (refunded > 0) await tx.invoicePayment.create({ data: { adminId: me.shopId, invoiceId: id, amount: -refunded, mode: b.refundMode, referenceNo: number, createdById: me.id } });
      await this.loyalty.takeBack(tx, inv.partyId, total, number);
      return tx.creditNote.create({
        data: {
          adminId: me.shopId, number, clientId: b.clientId, invoiceId: id, reason: b.reason, items, taxable: r2(sum(items, i => i.taxableAmt)), cgst: r2(sum(items, i => i.cgstAmt)), sgst: r2(sum(items, i => i.sgstAmt)),
          igst: r2(sum(items, i => i.igstAmt)), roundOff: r2(total - lines), total, dueReduced, refunded, gstAdjust, refundMode: refunded > 0 ? b.refundMode : null, createdById: me.id,
        },
      });
    });
    const parts = [n(cn.dueReduced) > 0 && `udhaar ₹${n(cn.dueReduced)} kam hua`, n(cn.refunded) > 0 && `₹${n(cn.refunded)} customer ko lautayein`, !cn.gstAdjust && 'bill purana hai, isliye GST return me tax kam nahi hoga'].filter(Boolean);
    return { message: `Credit note ${cn.number} bana: ${parts.join(', ') || 'koi paisa nahi'}`, refundAmount: n(cn.refunded), creditNote: cn };
  }

}
