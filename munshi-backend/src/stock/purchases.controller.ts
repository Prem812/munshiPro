import { BadRequestException, Body, ConflictException, Controller, Delete, Get, NotFoundException, Param, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { gstMode, isValidGstin, sameState, stateOfGstin } from '../common/gst.js';
import { n, r2, r3, r4, sum } from '../common/num.js';
import { unitOf } from '../common/units.js';
import { istDate, istStart } from '../common/time.js';
import { Feature, Me, MeParam, Perm, Roles, Zod } from '../core/http.js';
import { NotifyService } from '../core/notify.service.js';
import { PrismaService, Tx } from '../core/prisma.service.js';
import { nextNumber } from '../core/series.js';
import { StockService, suggestedQty } from './stock.service.js';

const text = (max = 200) => z.preprocess(v => (v === null || v === undefined || v === '' ? undefined : String(v).trim()), z.string().max(max).optional());
const num = z.coerce.number().min(0).max(1e10);
const supplier = z.object({ name: z.string().trim().min(1).max(120), mobile: z.string().trim().min(6).max(15), email: text(), gstin: text(15), state: text(60) });
const purchase = z.object({
  invoiceNumber: z.string().trim().min(1, 'Bill number zaroori hai').max(60), supplierId: z.string().min(1, 'Supplier chunein'), date: text(40), paidAmount: num.default(0), paymentMode: text(20), orderListIds: z.array(z.string()).max(1000).optional(),
  locationId: text(), storeId: text(), charges: num.default(0), updatePrice: z.boolean().default(true),
  items: z.array(z.object({
    productId: z.string(), quantity: z.coerce.number().positive().max(1e8), unit: text(20), rate: num, gstRate: num.max(100).default(0), batchNo: text(60), expiryDate: text(20), locationId: text(), mrp: num.optional(), newSalePrice: num.optional(),
    serials: z.array(z.string().trim().min(1).max(60)).max(5000).optional(),
  })).min(1, 'Item daalein').max(500),
});
type PurchaseInput = z.infer<typeof purchase>;

@Controller()
export class PurchasesController {
  constructor(private db: PrismaService, private stock: StockService, private notify: NotifyService) {}

  // ── Suppliers ──
  @Get('purchases/suppliers') @Perm('canManagePurchases')
  async suppliers(@MeParam() me: Me) {
    const [rows, bought, paid, back] = await Promise.all([
      this.db.supplier.findMany({ where: { adminId: me.shopId }, orderBy: { name: 'asc' } }),
      this.db.purchase.groupBy({ by: ['supplierId'], where: { adminId: me.shopId }, _sum: { totalAmount: true } }),
      this.db.supplierPayment.groupBy({ by: ['supplierId'], where: { adminId: me.shopId }, _sum: { amount: true } }),
      this.db.debitNote.groupBy({ by: ['supplierId'], where: { adminId: me.shopId }, _sum: { total: true } }),
    ]);
    return rows.map(s => {
      const total = n(bought.find(x => x.supplierId === s.id)?._sum.totalAmount) - n(back.find(x => x.supplierId === s.id)?._sum.total);
      const balance = r2(total - n(paid.find(x => x.supplierId === s.id)?._sum.amount));
      return { ...s, balance, totalDue: Math.max(0, balance), totalPurchased: r2(total) };
    });
  }
  private supplierData(b: z.infer<typeof supplier>) {
    const gstin = b.gstin?.toUpperCase();
    if (gstin && !isValidGstin(gstin)) throw new BadRequestException('Supplier ka GSTIN galat hai');
    return { ...b, email: b.email ?? null, gstin: gstin ?? null, state: (gstin && stateOfGstin(gstin)) || b.state || null };
  }
  @Post('purchases/suppliers') @Perm('canManagePurchases')
  addSupplier(@MeParam() me: Me, @Body(new Zod(supplier)) b: z.infer<typeof supplier>) { return this.db.supplier.create({ data: { ...this.supplierData(b), adminId: me.shopId } }); }
  @Put('purchases/suppliers/:id') @Perm('canManagePurchases')
  async editSupplier(@MeParam() me: Me, @Param('id') id: string, @Body(new Zod(supplier)) b: z.infer<typeof supplier>) {
    await this.supplier(me, id);
    return this.db.supplier.update({ where: { id }, data: this.supplierData(b) });
  }
  private async supplier(me: Me, id: string, tx: Tx = this.db) {
    const s = await tx.supplier.findFirst({ where: { id, adminId: me.shopId } });
    if (!s) throw new NotFoundException('Supplier nahi mila');
    return s;
  }
  @Get('purchases/suppliers/:id/ledger') @Perm('canManagePurchases')
  async ledger(@MeParam() me: Me, @Param('id') id: string) {
    const s = await this.supplier(me, id);
    const [purchases, payments, notes] = await Promise.all([
      this.db.purchase.findMany({ where: { supplierId: id }, orderBy: { date: 'desc' }, include: { items: { include: { product: { select: { name: true, unit: true } } } } } }),
      this.db.supplierPayment.findMany({ where: { supplierId: id }, orderBy: { createdAt: 'desc' } }),
      this.db.debitNote.findMany({ where: { supplierId: id }, orderBy: { date: 'desc' } }),
    ]);
    const totalPurchased = r2(sum(purchases, p => p.totalAmount) - sum(notes, d => d.total)), totalPaid = r2(sum(payments, p => p.amount));
    return { ...s, purchases, payments, debitNotes: notes, totalPurchased, totalPaid, balance: r2(totalPurchased - totalPaid) };
  }
  @Post('purchases/suppliers/:id/payment') @Perm('canManagePurchases')
  async paySupplier(@MeParam() me: Me, @Param('id') id: string, @Body(new Zod(z.object({ amount: z.coerce.number().positive(), paymentMode: text(20), remarks: text() }))) b: { amount: number; paymentMode?: string; remarks?: string }) {
    await this.supplier(me, id);
    const row = await this.db.supplierPayment.create({ data: { adminId: me.shopId, supplierId: id, amount: r2(b.amount), paymentMode: b.paymentMode || 'CASH', remarks: b.remarks } });
    return { ...row, warning: await this.cashWarning(me, id) };
  }
  /** Income-tax Act 2025 s.36 (earlier 40A(3)): cash above 10,000 a day to one party is not allowed as an expense. Legal to pay, so only a warning. */
  private async cashWarning(me: Me, supplierId: string) {
    const a = await this.db.supplierPayment.aggregate({ where: { adminId: me.shopId, supplierId, paymentMode: 'CASH', createdAt: { gte: istStart(istDate()) } }, _sum: { amount: true } });
    return n(a._sum.amount) > 10000 ? `Aaj is supplier ko ₹${n(a._sum.amount)} cash diya. ₹10,000 se zyada cash wala kharcha income tax me nahi mante; bank ya UPI se dein.` : undefined;
  }
  /** A payment typed by mistake. One made with a bill is changed on that bill. */
  @Delete('purchases/payments/:id') @Roles('ADMIN')
  async dropPayment(@MeParam() me: Me, @Param('id') id: string) {
    const { count } = await this.db.supplierPayment.deleteMany({ where: { id, adminId: me.shopId, purchaseId: null } });
    if (!count) throw new BadRequestException('Ye payment bill ke saath hui thi. Use bill me badlein.');
    return { message: 'Payment entry hata di' };
  }

  // ── Purchase bills ──
  @Get('purchases') @Perm('canManagePurchases')
  async list(@MeParam() me: Me, @Query('limit') limit?: string) {
    const rows = await this.db.purchase.findMany({ where: { adminId: me.shopId }, include: { supplier: true, items: { include: { product: { select: { id: true, name: true, unit: true, trackSerial: true, altUnit: true, altFactor: true } } } } }, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }], take: Math.min(Number(limit) || 1000, 1000) });
    const place = new Map((await this.db.stockBatch.findMany({ where: { id: { in: rows.flatMap(p => p.items.flatMap(i => i.stockBatchId ?? [])) } }, select: { id: true, location: { select: { id: true, name: true } } } })).map(b => [b.id, b.location]));
    return rows.map(p => ({ ...p, dueAmount: r2(n(p.totalAmount) - n(p.paidAmount)), items: p.items.map(i => ({ ...i, locationId: place.get(i.stockBatchId ?? '')?.id, locationName: place.get(i.stockBatchId ?? '')?.name, total: r2(n(i.rate) * n(i.quantity) * (1 + n(i.gstRate) / 100)) })) }));
  }

  /** Goods in: stock, batch, cost, tax paid and what is owed to the supplier, all from one bill */
  private async receive(tx: Tx, me: Me, b: PurchaseInput, id?: string) {
    const s = await this.supplier(me, b.supplierId, tx);
    const inter = !sameState(me.shop.state, s.state);
    const goods = sum(b.items, i => r2(i.rate) * i.quantity), up = goods > 0 ? 1 + b.charges / goods : 1;
    if (b.charges > 0 && !(goods > 0)) throw new BadRequestException('Bhade ke saath maal ka rate bhi daalein');
    const items = b.items.map(i => ({ ...i, rate: r2(i.rate), taxable: r2(r2(i.rate) * i.quantity * up) }));
    const tax = (r: number) => sum(items, i => i.taxable * i.gstRate / 100) * r;
    const taxableAmount = r2(sum(items, i => i.taxable)), igst = inter ? r2(tax(1)) : 0, cgst = inter ? 0 : r2(tax(0.5)), sgst = cgst;
    const totalAmount = r2(taxableAmount + igst + cgst + sgst);
    if (b.paidAmount > totalAmount + 0.004) throw new BadRequestException('Paid amount bill se zyada hai');
    const date = b.date ? new Date(b.date) : undefined;
    if (date && Number.isNaN(date.getTime())) throw new BadRequestException('Date galat hai');
    if (date && istDate(date) > istDate()) throw new BadRequestException('Aage ki date ka bill nahi ban sakta');
    if (await tx.purchase.findFirst({ where: { adminId: me.shopId, supplierId: s.id, invoiceNumber: { equals: b.invoiceNumber, mode: 'insensitive' }, ...(id && { id: { not: id } }) } })) throw new ConflictException('Is supplier ka ye bill number pehle se darj hai');
    const noCredit = gstMode(me.shop) !== 'REGULAR';   // no input credit: the GST paid is part of what the goods cost
    const head = { invoiceNumber: b.invoiceNumber, supplierId: s.id, ...(date && { date }), charges: r2(b.charges), taxableAmount, cgst, sgst, igst, totalAmount, paidAmount: b.paidAmount };
    const p = id ? await tx.purchase.update({ where: { id }, data: head }) : await tx.purchase.create({ data: { ...head, adminId: me.shopId } });
    const products = await this.stock.lock(tx, me.shopId, items.map(i => i.productId));
    for (const i of items) {
      const prod = products.get(i.productId)!, { unit, factor } = unitOf(prod, i.unit), each = r4(i.rate / factor);
      if (i.expiryDate && !/^\d{4}-\d{2}-\d{2}$/.test(i.expiryDate)) throw new BadRequestException(`${prod.name}: expiry date galat hai`);
      if (i.serials?.length && i.serials.length !== i.quantity) throw new BadRequestException(`${prod.name}: ${i.quantity} serial number chahiye, ${i.serials.length} mile`);
      const batch = await this.stock.put(tx, prod, i.quantity * factor, { type: 'PURCHASE_INWARD', userId: me.id, referenceNo: b.invoiceNumber, locationId: i.locationId ?? b.locationId, storeId: b.storeId, batchNo: i.batchNo, expiryDate: i.expiryDate, cost: r4(i.rate * up / factor * (noCredit ? 1 + i.gstRate / 100 : 1)), mrp: i.mrp });
      await tx.purchaseItem.create({ data: { purchaseId: p.id, productId: i.productId, quantity: r3(i.quantity), unit, factor, rate: i.rate, gstRate: i.gstRate, batchNo: i.batchNo, expiryDate: batch.expiryDate, mrp: i.mrp, stockBatchId: batch.id, serials: i.serials ?? [] } });
      if (i.serials?.length) {
        const { count } = await tx.serialNumber.createMany({ data: [...new Set(i.serials)].map(serial => ({ adminId: me.shopId, productId: i.productId, serial })), skipDuplicates: true });
        if (count !== i.serials.length) throw new BadRequestException(`${prod.name}: koi serial number pehle se darj hai`);
      }
      if (b.updatePrice && i.rate > 0) await tx.product.update({ where: { id: i.productId }, data: { purchasePrice: each, ...(i.newSalePrice && { basePrice: r2(i.newSalePrice) }) } });
    }
    if (b.paidAmount > 0) await tx.supplierPayment.create({ data: { adminId: me.shopId, supplierId: s.id, purchaseId: p.id, amount: b.paidAmount, paymentMode: b.paymentMode || 'CASH', remarks: `Bill ${b.invoiceNumber}` } });
    if (b.orderListIds?.length) await tx.orderListItem.updateMany({ where: { id: { in: b.orderListIds }, adminId: me.shopId }, data: { status: 'COMPLETED' } });
    return p.id;
  }

  /** Takes a purchase bill's goods out again. Not possible once they are sold. */
  private async undo(tx: Tx, me: Me, id: string) {
    const p = await tx.purchase.findFirst({ where: { id, adminId: me.shopId }, include: { items: true, debitNotes: true } });
    if (!p) throw new NotFoundException('Purchase bill nahi mila');
    if (p.debitNotes.length) throw new ConflictException('Is bill par debit note ban chuka hai, ab nahi badal sakta');
    const products = await this.stock.lock(tx, me.shopId, p.items.map(i => i.productId));
    for (const i of p.items) {
      const prod = products.get(i.productId)!;
      const batch = i.stockBatchId && await tx.stockBatch.findUnique({ where: { id: i.stockBatchId } });
      if (!batch || n(batch.quantity) < r3(n(i.quantity) * n(i.factor))) throw new ConflictException(`${prod.name}: is bill ka maal bik chuka hai. Bill badalne ki jagah debit note banayein.`);
      await this.stock.take(tx, prod, n(i.quantity) * n(i.factor), { type: 'PURCHASE_CANCEL', userId: me.id, referenceNo: p.invoiceNumber, reason: 'Purchase bill badla/hataya', batchId: batch.id, allowExpired: true });
      if (i.serials.length) {
        const { count } = await tx.serialNumber.deleteMany({ where: { adminId: me.shopId, serial: { in: i.serials }, status: 'IN_STOCK' } });
        if (count !== i.serials.length) throw new ConflictException(`${prod.name}: is bill ka serial number bik chuka hai`);
      }
    }
    await tx.supplierPayment.deleteMany({ where: { purchaseId: id } });
    await tx.purchaseItem.deleteMany({ where: { purchaseId: id } });
    // A wrong rate from this bill must not stay behind as the product's cost price
    for (const i of p.items) {
      const prod = products.get(i.productId)!, last = n(prod.purchasePrice) === r4(n(i.rate) / n(i.factor)) && await tx.purchaseItem.findFirst({ where: { productId: i.productId, rate: { gt: 0 } }, orderBy: { purchase: { date: 'desc' } } });
      if (last) await tx.product.update({ where: { id: i.productId }, data: { purchasePrice: r4(n(last.rate) / n(last.factor)) } });
    }
  }

  @Post('purchases') @Perm('canManagePurchases') @Feature('canUsePurchases')
  async add(@MeParam() me: Me, @Body(new Zod(purchase)) b: PurchaseInput) {
    const id = await this.db.atomic(tx => this.receive(tx, me, b));
    return { id, message: 'Bill save, stock aa gaya', warning: await this.cashWarning(me, b.supplierId) };
  }
  @Put('purchases/:id') @Perm('canManagePurchases')
  async edit(@MeParam() me: Me, @Param('id') id: string, @Body(new Zod(purchase)) b: PurchaseInput) {
    await this.db.atomic(async tx => { await this.undo(tx, me, id); await this.receive(tx, me, b, id); });
    return { id, message: 'Bill badal diya' };
  }
  @Delete('purchases/:id') @Perm('canManagePurchases')
  async remove(@MeParam() me: Me, @Param('id') id: string) {
    await this.db.atomic(async tx => { await this.undo(tx, me, id); await tx.purchase.delete({ where: { id } }); });
    return { message: 'Bill hataya, stock wapas kam hua' };
  }

  /** Goods sent back to the supplier: debit note, stock down, supplier balance down */
  @Post('purchases/:id/return') @Perm('canManagePurchases')
  async returnGoods(@MeParam() me: Me, @Param('id') id: string, @Body(new Zod(z.object({ reason: text(), items: z.array(z.object({ itemId: z.string(), qty: z.coerce.number().positive(), serials: z.array(z.string()).optional() })).min(1) }))) b: { reason?: string; items: { itemId: string; qty: number; serials?: string[] }[] }) {
    const note = await this.db.atomic(async tx => {
      const number = await nextNumber(tx, me.shop, 'DN');
      const p = await tx.purchase.findFirst({ where: { id, adminId: me.shopId }, include: { items: { include: { product: true } } } });
      if (!p) throw new NotFoundException('Purchase bill nahi mila');
      const products = await this.stock.lock(tx, me.shopId, p.items.filter(i => b.items.some(x => x.itemId === i.id)).map(i => i.productId));
      const items = [];
      for (const w of b.items) {
        const i = p.items.find(x => x.id === w.itemId);
        if (!i) throw new NotFoundException('Item is bill me nahi hai');
        const fresh = await tx.purchaseItem.findUniqueOrThrow({ where: { id: i.id } });   // read after the product lock
        const left = r3(n(fresh.quantity) - n(fresh.returnedQty));
        if (w.qty > left) throw new BadRequestException(`${i.product.name}: sirf ${left} wapas ho sakta hai`);
        await this.stock.take(tx, products.get(i.productId)!, w.qty * n(i.factor), { type: 'RETURN_TO_SUPPLIER', userId: me.id, referenceNo: number, reason: b.reason, batchId: i.stockBatchId ?? undefined, allowExpired: true });
        if (i.serials.length) {
          if (w.serials?.length !== w.qty || w.serials.some(s => !i.serials.includes(s))) throw new BadRequestException(`${i.product.name}: ${w.qty} serial number chunein`);
          const { count } = await tx.serialNumber.deleteMany({ where: { adminId: me.shopId, serial: { in: w.serials }, status: 'IN_STOCK' } });
          if (count !== w.qty) throw new BadRequestException('Serial number stock me nahi hai');
        }
        await tx.purchaseItem.update({ where: { id: i.id }, data: { returnedQty: { increment: w.qty } } });
        const taxable = r2(n(i.rate) * w.qty);
        items.push({ itemId: i.id, productId: i.productId, name: i.product.name, hsnCode: i.product.hsnCode, unit: i.unit ?? i.product.unit, quantity: w.qty, rate: n(i.rate), gstRate: n(i.gstRate), taxable, tax: r2(taxable * n(i.gstRate) / 100) });
      }
      const taxable = r2(sum(items, i => i.taxable)), tax = r2(sum(items, i => i.tax)), inter = n(p.igst) > 0;
      const cgst = inter ? 0 : r2(tax / 2);
      return tx.debitNote.create({ data: { adminId: me.shopId, number, supplierId: p.supplierId, purchaseId: id, reason: b.reason, items, taxable, igst: inter ? tax : 0, cgst, sgst: cgst, total: r2(taxable + (inter ? tax : cgst * 2)) } });
    });
    return { message: `Debit note ${note.number} bana: ₹${n(note.total)}`, debitNote: note };
  }
  @Get('debit-notes') @Perm('canManagePurchases')
  async debitNotes(@MeParam() me: Me) {
    const rows = await this.db.debitNote.findMany({ where: { adminId: me.shopId }, include: { supplier: true, purchase: { select: { invoiceNumber: true, date: true } } }, orderBy: { date: 'desc' }, take: 500 });
    return rows;
  }

  // ── Order list ──
  private orders(me: Me, status: string[]) { return this.db.orderListItem.findMany({ where: { adminId: me.shopId, status: { in: status } }, include: { product: true }, orderBy: { createdAt: 'desc' }, take: 1000 }); }
  @Get('order-list') @Perm('canManagePurchases') pending(@MeParam() me: Me) { return this.orders(me, ['PENDING']); }
  @Get('order-list/history') @Perm('canManagePurchases') history(@MeParam() me: Me) { return this.orders(me, ['SENT', 'COMPLETED', 'CANCELLED']); }
  @Get('order-list/pending-inwards') @Perm('canManagePurchases') inwards(@MeParam() me: Me) { return this.orders(me, ['SENT']); }

  @Post('order-list') @Perm('canManagePurchases')
  async order(@MeParam() me: Me, @Body(new Zod(z.object({ productId: z.string(), qty: z.coerce.number().positive().max(1e8) }))) b: { productId: string; qty: number }) {
    const p = await this.db.product.findFirst({ where: { id: b.productId, adminId: me.shopId, isActive: true } });
    if (!p) throw new NotFoundException('Product nahi mila');
    const old = await this.db.orderListItem.findFirst({ where: { productId: p.id, status: 'PENDING' } });
    if (old) return this.db.orderListItem.update({ where: { id: old.id }, data: { finalQty: b.qty }, include: { product: true } });
    return this.db.orderListItem.create({ data: { adminId: me.shopId, productId: p.id, suggestedQty: suggestedQty(p) || b.qty, finalQty: b.qty }, include: { product: true } });
  }
  private async mine(me: Me, id: string) { if (!await this.db.orderListItem.findFirst({ where: { id, adminId: me.shopId } })) throw new NotFoundException('Item nahi mila'); }

  @Post('order-list/send') @Perm('canManagePurchases')
  async send(@MeParam() me: Me, @Body(new Zod(z.object({ supplierEmail: z.string().trim().email('Sahi email daalein'), orderIds: z.array(z.string()).min(1).max(1000) }))) b: { supplierEmail: string; orderIds: string[] }) {
    const rows = await this.db.orderListItem.findMany({ where: { id: { in: b.orderIds }, adminId: me.shopId, status: 'PENDING' }, include: { product: true } });
    if (!rows.length) throw new BadRequestException('Order list khaali hai');
    const text = `Namaste,\n\nKripya ye maal bhejein:\n\n${rows.map((r, k) => `${k + 1}. ${r.product.name}${r.product.brand ? ` (${r.product.brand})` : ''}: ${n(r.finalQty)} ${r.product.unit}`).join('\n')}\n\n${me.shop.firmName || ''}\n${me.shop.mobile}`;
    if (!await this.notify.email(await this.notify.config(me.shopId), b.supplierEmail, `Order: ${me.shop.firmName || 'munshiPro'}`, text, me.shop.firmName || undefined)) throw new BadRequestException('Email nahi gaya. Settings me email aur app password daalein.');
    const batchId = `PO-${Date.now().toString(36).toUpperCase()}`;
    await this.db.orderListItem.updateMany({ where: { id: { in: rows.map(r => r.id) } }, data: { status: 'SENT', batchId, supplierEmail: b.supplierEmail } });
    return { message: 'Order bhej diya', batchId };
  }
  @Put('order-list/:id/status') @Perm('canManagePurchases')
  async setStatus(@MeParam() me: Me, @Param('id') id: string, @Body(new Zod(z.object({ status: z.enum(['PENDING', 'SENT', 'COMPLETED', 'CANCELLED']) }))) b: { status: string }) {
    await this.mine(me, id); return this.db.orderListItem.update({ where: { id }, data: b, include: { product: true } });
  }
  @Put('order-list/:id') @Perm('canManagePurchases')
  async setQty(@MeParam() me: Me, @Param('id') id: string, @Body(new Zod(z.object({ finalQty: z.coerce.number().positive().max(1e8) }))) b: { finalQty: number }) {
    await this.mine(me, id); return this.db.orderListItem.update({ where: { id }, data: b, include: { product: true } });
  }
  @Delete('order-list/:id') @Perm('canManagePurchases')
  async drop(@MeParam() me: Me, @Param('id') id: string) { await this.mine(me, id); await this.db.orderListItem.delete({ where: { id } }); return { message: 'Hata diya' }; }
}
