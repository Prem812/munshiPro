import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Post, Put, Query } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { n, r2, r3, sum } from '../common/num.js';
import { taxRate } from '../common/gst.js';
import { istDate, istEnd, istMonth, istStart, thisMonth } from '../common/time.js';
import { can, Me, MeParam, Perm, Roles, Zod, ZodPatch } from '../core/http.js';
import { PlanService } from '../core/plan.service.js';
import { PrismaService, Tx } from '../core/prisma.service.js';
import { ProductRow, productView, withStock } from './product.view.js';
import { StockService, suggestedQty } from './stock.service.js';

const num = z.coerce.number().min(0).max(1e10);
const text = z.preprocess(v => (v === null || v === undefined || v === '' ? undefined : String(v).trim()), z.string().max(200).optional());
const location = z.object({ isExisting: z.boolean().optional(), locationId: text, name: text, description: text, quantity: num.default(0) });
const product = z.object({
  name: z.string().trim().min(1, 'Naam zaroori hai').max(200), brand: text, category: text, sku: text, barcode: text, hsnCode: text,
  unit: z.string().trim().max(20).default('PCS'), altUnit: text, altFactor: num.optional(), altPrice: num.optional(), purchasePrice: num.default(0), basePrice: num.default(0), gstRate: num.max(100).default(18),
  minQuantity: num.default(0), maxQuantity: num.default(0), stock: num.optional(), additionalInfo: z.record(z.string(), z.any()).optional(),
  locations: z.array(location).max(50).optional(), trackSerial: z.boolean().optional(), serials: z.array(z.string().trim().min(1).max(60)).max(5000).optional(),
});
type ProductInput = z.infer<typeof product>;
/** Second unit of a product; empty = it has only one */
const second = (b: Partial<ProductInput>, unit: string) => {
  if (!b.altUnit) return { altUnit: null, altFactor: null, altPrice: null };
  if (b.altUnit === unit) throw new BadRequestException('Dono unit alag hone chahiye');
  if (!(b.altFactor! > 0)) throw new BadRequestException(`1 ${b.altUnit} me kitne ${unit} hain, likhein`);
  if (b.trackSerial) throw new BadRequestException('Serial/IMEI wale product me do unit nahi ho sakte');
  return { altUnit: b.altUnit, altFactor: b.altFactor!, altPrice: b.altPrice || null };
};
const move = z.object({
  type: z.string().max(40), qty: z.coerce.number().positive('Quantity 0 se zyada honi chahiye'), locationId: text, referenceNo: text, batchNo: text, reason: text,
  unitCost: num.optional(), expiryDate: text, mrp: num.optional(), batchId: text, serials: z.array(z.string().trim().min(1).max(60)).optional(),
});
const IN_TYPES = ['PURCHASE_INWARD', 'RETURN_FROM_CUSTOMER', 'OPENING_STOCK', 'MANUAL_ADJUSTMENT'];
const OUT_TYPES = ['DAMAGE_WRITEOFF', 'SAMPLE_GIVEN', 'THEFT_LOSS', 'EXPIRY_WASTE', 'MANUAL_ADJUSTMENT'];

/** Expiry and batch belong to a batch, the rest of additionalInfo to the product */
const splitInfo = (info: Record<string, any> = {}) => {
  const { 'Expiry Date': expiryDate, 'Batch No': batchNo, ...rest } = info;
  if (expiryDate && !/^\d{4}-\d{2}-\d{2}/.test(String(expiryDate))) throw new BadRequestException('Expiry date galat hai');
  return { expiryDate: expiryDate ? String(expiryDate).slice(0, 10) : null, batchNo: batchNo ? String(batchNo) : null, mrp: n(rest.MRP) || null, rest };
};
const ean13 = () => {
  const d = `29${Array.from({ length: 10 }, () => randomInt(10)).join('')}`;   // 20-29: codes for use inside a shop
  const s = [...d].reduce((a, c, i) => a + Number(c) * (i % 2 ? 3 : 1), 0);
  return d + ((10 - (s % 10)) % 10);
};

@Controller('products')
export class ProductsController {
  constructor(private db: PrismaService, private stock: StockService, private plans: PlanService) {}

  private one(shopId: string, where: Prisma.ProductWhereInput) {
    return this.db.product.findFirst({ where: { adminId: shopId, isActive: true, ...where }, include: withStock });
  }

  @Get() @Roles('ADMIN', 'EMPLOYEE', 'CUSTOMER') @Perm('canViewInventory', 'canBill', 'canManagePurchases')
  async list(@MeParam() me: Me, @Query() q: Record<string, string>) {
    if (me.role === 'CUSTOMER') return this.forCustomer(me, q.adminId, q.search);
    const take = Math.min(Math.max(Number(q.limit) || 100000, 1), 100000);
    const words = (q.search || '').trim().split(/\s+/).filter(Boolean);
    const rows = await this.db.product.findMany({
      where: {
        adminId: me.shopId, isActive: true, ...(q.inStock === 'true' && { stock: { gt: 0 } }),
        AND: words.map(w => ({ OR: ['name', 'brand', 'sku', 'barcode', 'category'].map(f => ({ [f]: { contains: w, mode: 'insensitive' as const } })) })),
      },
      include: withStock, orderBy: [{ name: 'asc' }, { id: 'asc' }], take, skip: (Math.max(Number(q.page) || 1, 1) - 1) * take,
    });
    return rows.map(p => productView(p, me));
  }

  @Get('public') @Roles('CUSTOMER')
  publicList(@MeParam() me: Me, @Query('adminId') adminId: string) { return this.forCustomer(me, adminId); }

  /** A customer sees only shops that know them, and never cost or batches */
  private async forCustomer(me: Me, adminId?: string, search = '') {
    if (!adminId || !await this.db.party.findFirst({ where: { adminId, userId: me.id } })) throw new ForbiddenException('Is dukaan se aap jude nahi hain');
    const shop = await this.db.user.findUniqueOrThrow({ where: { id: adminId } });
    const rows = await this.db.product.findMany({
      where: { adminId, isActive: true, basePrice: { gt: 0 }, name: { contains: search, mode: 'insensitive' } }, include: withStock, orderBy: { name: 'asc' }, take: 2000,
    });
    return rows.map(p => {
      const v = productView(p);
      return { id: p.id, name: p.name, brand: p.brand, category: p.category, unit: p.unit, basePrice: p.basePrice, gstRate: taxRate(shop, n(p.gstRate)), stock: v.sellableStock };
    });
  }

  @Get('low-stock') @Perm('canViewInventory')
  async lowStock(@MeParam() me: Me) {
    const rows = await this.db.product.findMany({ where: { adminId: me.shopId, isActive: true, minQuantity: { gt: 0 }, stock: { lte: this.db.product.fields.minQuantity } }, include: withStock, orderBy: { name: 'asc' } });
    return rows.map(p => ({ ...productView(p, me), suggestedOrder: suggestedQty(p), deficit: r3(Math.max(0, n(p.minQuantity) - n(p.stock))) }));
  }

  @Get('movement-summary') @Perm('canViewInventory')
  async summary(@MeParam() me: Me) {
    const part = async (gte: Date) => {
      const g = await this.db.stockMovement.groupBy({ by: ['direction'], where: { adminId: me.shopId, createdAt: { gte } }, _sum: { qty: true }, _count: true });
      const d = (k: string) => g.find(x => x.direction === k);
      return { in: n(d('IN')?._sum.qty), out: n(d('OUT')?._sum.qty), inCount: d('IN')?._count ?? 0, outCount: d('OUT')?._count ?? 0 };
    };
    const [today, month] = await Promise.all([part(istStart(istDate())), part(istMonth(thisMonth())[0])]);
    return { today, thisMonth: month, totalIn: month.in, totalOut: month.out };
  }

  @Get('movements') @Perm('canViewInventory')
  async movements(@MeParam() me: Me, @Query() q: Record<string, string>) {
    const page = Math.max(Number(q.page) || 1, 1), limit = Math.min(Number(q.limit) || 30, 500);
    const where: Prisma.StockMovementWhereInput = {
      adminId: me.shopId, ...(['IN', 'OUT'].includes(q.direction) && { direction: q.direction }), ...(q.type && { type: q.type }), ...(q.productId && { productId: q.productId }),
      ...((q.from || q.to) && { createdAt: { ...(q.from && { gte: istStart(q.from) }), ...(q.to && { lt: istEnd(q.to) }) } }),
    };
    const [total, rows, locs] = await Promise.all([
      this.db.stockMovement.count({ where }),
      this.db.stockMovement.findMany({ where, include: { product: { select: { id: true, name: true, sku: true, unit: true } } }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: limit, skip: (page - 1) * limit }),
      this.db.location.findMany({ where: { adminId: me.shopId } }),
    ]);
    return { movements: rows.map(m => ({ ...m, location: locs.find(l => l.id === m.locationId) ?? null })), total, page, totalPages: Math.max(1, Math.ceil(total / limit)) };
  }

  @Get('valuation') @Roles('ADMIN')
  async valuation(@MeParam() me: Me) {
    const rows = await this.db.product.findMany({ where: { adminId: me.shopId, isActive: true }, include: withStock, orderBy: { name: 'asc' } });
    const products = rows.map(p => {
      const purchaseValue = r2(sum(p.batches, b => n(b.quantity) * n(b.cost)));
      const saleValue = r2(n(p.stock) * n(p.basePrice));
      return {
        id: p.id, name: p.name, sku: p.sku, unit: p.unit, stock: p.stock, purchasePrice: p.purchasePrice, basePrice: p.basePrice, purchaseValue, saleValue,
        margin: n(p.basePrice) > 0 ? r2((n(p.basePrice) - n(p.purchasePrice)) / n(p.basePrice) * 100) : 0, isLow: n(p.minQuantity) > 0 && n(p.stock) <= n(p.minQuantity),
      };
    });
    const cost = r2(sum(products, p => p.purchaseValue)), sale = r2(sum(products, p => p.saleValue));
    return { products, totalValue: cost, totalCostValue: cost, totalSaleValue: sale, summary: { totalPurchaseValue: cost, totalSaleValue: sale, potentialProfit: r2(sale - cost), totalProducts: products.length, outOfStock: products.filter(p => n(p.stock) <= 0).length, method: 'Batch cost (FIFO)' } };
  }

  @Get('barcode/:code') @Perm('canViewInventory', 'canBill')
  async byBarcode(@MeParam() me: Me, @Param('code') code: string) {
    const p = await this.one(me.shopId, { barcode: code });
    if (p) return productView(p, me);
    // An IMEI/serial on the box finds its product too
    const s = await this.db.serialNumber.findUnique({ where: { adminId_serial: { adminId: me.shopId, serial: code } } });
    const q = s && await this.one(me.shopId, { id: s.productId });
    if (!q) throw new NotFoundException('Product nahi mila');
    return { ...productView(q, me), scannedSerial: s!.status === 'IN_STOCK' ? s!.serial : undefined };
  }
  @Get('sku/:sku') @Perm('canViewInventory', 'canBill')
  async bySku(@MeParam() me: Me, @Param('sku') sku: string) {
    const p = await this.one(me.shopId, { sku: { equals: sku, mode: 'insensitive' } });
    if (!p) throw new NotFoundException('Product nahi mila');
    return productView(p, me);
  }

  @Get(':id/ledger') @Perm('canViewInventory')
  async ledger(@MeParam() me: Me, @Param('id') id: string) {
    const rows = await this.db.stockMovement.findMany({ where: { adminId: me.shopId, productId: id }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 300 });
    return rows.map(m => ({ ...m, changeQty: m.direction === 'IN' ? n(m.qty) : -n(m.qty), description: [m.referenceNo, m.batchNo && `Batch ${m.batchNo}`, m.reason].filter(Boolean).join(' · ') }));
  }

  @Get(':id/serials') @Perm('canViewInventory', 'canBill')
  serials(@MeParam() me: Me, @Param('id') id: string, @Query('status') status?: string) {
    return this.db.serialNumber.findMany({ where: { adminId: me.shopId, productId: id, ...(status && { status }) }, orderBy: { createdAt: 'asc' }, take: 5000 });
  }

  private async create(tx: Tx, me: Me, b: ProductInput, type: string) {
    const { stock, locations, additionalInfo, serials, ...rest } = b;
    const info = splitInfo(additionalInfo);
    const p = await tx.product.create({ data: { ...rest, ...second(b, rest.unit), barcode: rest.barcode ?? ean13(), adminId: me.shopId, additionalInfo: info.rest } });
    const places = locations?.length ? locations : n(stock) > 0 ? [{ quantity: n(stock) } as z.infer<typeof location>] : [];
    for (const l of places) {
      const locationId = await this.place(tx, me.shopId, l);
      if (l.quantity > 0) await this.stock.put(tx, p, l.quantity, { type, userId: me.id, locationId, batchNo: info.batchNo, expiryDate: info.expiryDate, mrp: info.mrp });
    }
    if (serials?.length) await this.addSerials(tx, me.shopId, p.id, serials);
    return p.id;
  }
  /** An existing place by id, or a new one by name */
  private async place(tx: Tx, shopId: string, l: { locationId?: string; name?: string; description?: string }) {
    if (l.locationId) return l.locationId;
    if (!l.name) return undefined;
    const main = await this.stock.defaultLocation(tx, shopId);
    const row = await tx.location.upsert({ where: { adminId_storeId_name: { adminId: shopId, storeId: main.storeId, name: l.name } }, create: { adminId: shopId, storeId: main.storeId, name: l.name, description: l.description }, update: { isActive: true } });
    return row.id;
  }
  private async addSerials(tx: Tx, shopId: string, productId: string, serials: string[]) {
    const { count } = await tx.serialNumber.createMany({ data: [...new Set(serials)].map(serial => ({ adminId: shopId, productId, serial })), skipDuplicates: true });
    if (count !== serials.length) throw new BadRequestException(`${serials.length - count} serial number pehle se darj hain`);
  }

  private count(me: Me) { return this.db.product.count({ where: { adminId: me.shopId, isActive: true } }); }
  private async view(me: Me, id: string) { return productView((await this.one(me.shopId, { id }))!, me); }

  @Post() @Perm('canManageInventory')
  async add(@MeParam() me: Me, @Body(new Zod(product)) b: ProductInput) {
    await this.plans.assertRoom(me.shop, 'maxProducts', await this.count(me));
    return this.view(me, await this.db.atomic(tx => this.create(tx, me, b, 'INITIAL')));
  }

  @Post('bulk') @Perm('canManageInventory')
  async bulk(@MeParam() me: Me, @Body(new Zod(z.object({ products: z.array(z.record(z.string(), z.any())).min(1).max(5000) }))) b: { products: any[] }) {
    await this.plans.assertRoom(me.shop, 'maxProducts', await this.count(me), b.products.length);
    const errors: { row: number; name: string; message: string }[] = [];
    for (const [i, raw] of b.products.entries()) {
      const r = product.safeParse(raw);
      try {
        if (!r.success) throw new Error(`${r.error.issues[0].path.join('.')}: ${r.error.issues[0].message}`);
        await this.db.atomic(tx => this.create(tx, me, r.data, 'IMPORT'));
      } catch (e: any) { errors.push({ row: i + 1, name: String(raw?.name ?? ''), message: e.code === 'P2002' ? 'SKU ya barcode pehle se hai' : e.message }); }
    }
    return { successCount: b.products.length - errors.length, errorCount: errors.length, errors: errors.slice(0, 100) };
  }

  /** New price list from a company: every price of a brand or category moves together. `preview` only shows what would happen. */
  @Post('reprice') @Roles('ADMIN')
  async reprice(@MeParam() me: Me, @Body(new Zod(z.object({ brand: text, category: text, percent: z.coerce.number().min(-90).max(500), roundTo: z.coerce.number().min(0).max(100).default(0), preview: z.boolean().default(true) }))) b: { brand?: string; category?: string; percent: number; roundTo: number; preview: boolean }) {
    if (!b.brand && !b.category) throw new BadRequestException('Brand ya category chunein');
    const same = (v?: string) => v && { equals: v, mode: 'insensitive' as const };
    return this.db.atomic(async tx => {
      const rows = await tx.product.findMany({ where: { adminId: me.shopId, isActive: true, basePrice: { gt: 0 }, ...(b.brand && { brand: same(b.brand) || undefined }), ...(b.category && { category: same(b.category) || undefined }) }, orderBy: { name: 'asc' } });
      if (!rows.length) throw new NotFoundException('Is brand/category me koi product nahi mila');
      // Rounded on what the customer pays, GST included. Cheap things are left exact, or a 40 paise washer would cost a rupee.
      const move = (price: number, gst: number) => { const to = price * (1 + b.percent / 100), full = to * (1 + gst / 100); return r2(b.roundTo > 0 && full >= b.roundTo * 10 ? Math.round(full / b.roundTo) * b.roundTo / (1 + gst / 100) : to); };
      const out = rows.map(p => { const gst = taxRate(me.shop, n(p.gstRate)); return { id: p.id, name: p.name, unit: p.unit, old: n(p.basePrice), price: move(n(p.basePrice), gst), altUnit: p.altUnit, oldAlt: p.altPrice === null ? null : n(p.altPrice), altPrice: p.altPrice === null ? null : move(n(p.altPrice), gst), belowCost: n(p.purchasePrice) > 0 && move(n(p.basePrice), gst) < n(p.purchasePrice) }; });
      if (!b.preview) for (const x of out) await tx.product.update({ where: { id: x.id }, data: { basePrice: x.price, altPrice: x.altPrice } });
      return { count: out.length, products: out, message: b.preview ? `${out.length} product ka daam badlega` : `${out.length} product ka daam badal gaya` };
    });
  }

  /** One product per size/colour, each with its own stock and barcode */
  @Post('variants') @Perm('canManageInventory')
  async variants(@MeParam() me: Me, @Body(new Zod(z.object({
    base: product, variants: z.array(z.object({ attrs: z.record(z.string().max(30), z.string().trim().min(1).max(40)), sku: text, basePrice: num.optional(), stock: num.default(0) })).min(1).max(200),
  }))) b: { base: ProductInput; variants: { attrs: Record<string, string>; sku?: string; basePrice?: number; stock: number }[] }) {
    await this.plans.assertRoom(me.shop, 'maxProducts', await this.count(me), b.variants.length);
    const ids = await this.db.atomic(async tx => {
      const out: string[] = [];
      for (const v of b.variants) {
        const label = Object.values(v.attrs).join(' / ');
        const id = await this.create(tx, me, { ...b.base, name: `${b.base.name} (${label})`, sku: v.sku, barcode: undefined, basePrice: v.basePrice ?? b.base.basePrice, stock: v.stock, locations: undefined }, 'INITIAL');
        await tx.product.update({ where: { id }, data: { variantGroup: b.base.name, variantAttrs: v.attrs } });
        out.push(id);
      }
      return out;
    });
    return { message: `${ids.length} variant ban gaye`, ids };
  }

  @Put(':id') @Perm('canManageInventory')
  async update(@MeParam() me: Me, @Param('id') id: string, @Body(new ZodPatch(product.partial())) b: Partial<ProductInput>) {
    await this.db.atomic(async tx => {
      const p = (await this.stock.lock(tx, me.shopId, [id])).get(id)!;
      const { stock: _s, locations, additionalInfo, serials, ...rest } = b;
      const info = additionalInfo && splitInfo(additionalInfo);
      const blank = Object.fromEntries((['brand', 'category', 'sku', 'hsnCode'] as const).filter(k => k in b && b[k] === undefined).map(k => [k, null]));
      const hidden = !can(me, 'canManagePurchases');   // the form of someone who cannot see cost must not reset it
      await tx.product.update({ where: { id }, data: { ...rest, ...blank, ...('altUnit' in b && second({ trackSerial: p.trackSerial, ...b }, rest.unit ?? p.unit)), ...(hidden && { purchasePrice: undefined }), ...(info && { additionalInfo: info.rest }) } });
      Object.assign(p, await tx.product.findUniqueOrThrow({ where: { id } }));

      if (locations) {
        const have = await tx.stockBatch.findMany({ where: { productId: id, quantity: { gt: 0 } } });
        const want = new Map<string, number>();
        for (const l of locations) {
          const loc = (await this.place(tx, me.shopId, l)) ?? (await this.stock.defaultLocation(tx, me.shopId)).id;
          want.set(loc, r3((want.get(loc) ?? 0) + l.quantity));
        }
        for (const loc of new Set([...have.map(x => x.locationId), ...want.keys()])) {
          const diff = r3((want.get(loc) ?? 0) - sum(have.filter(x => x.locationId === loc), x => x.quantity));
          const why = { type: 'MANUAL_ADJUSTMENT', userId: me.id, reason: 'Product edit', locationId: loc };
          if (diff > 0) await this.stock.put(tx, p, diff, { ...why, batchNo: info?.batchNo, expiryDate: info?.expiryDate, mrp: info?.mrp });
          if (diff < 0) await this.stock.take(tx, p, -diff, { ...why, allowExpired: true });
        }
      }
      if (info) {
        // With one batch the form shows that batch, so its expiry and number can be corrected here
        const left = await tx.stockBatch.findMany({ where: { productId: id, quantity: { gt: 0 } } });
        if (new Set(left.map(x => `${x.batchNo}|${x.expiryDate?.toISOString()}`)).size === 1) {
          await tx.stockBatch.updateMany({ where: { id: { in: left.map(x => x.id) } }, data: { batchNo: info.batchNo ?? '', expiryDate: info.expiryDate ? new Date(`${info.expiryDate}T00:00:00Z`) : null, mrp: info.mrp } });
        }
      }
      if (serials?.length) await this.addSerials(tx, me.shopId, id, serials);
    });
    return this.view(me, id);
  }

  @Put(':id/batches/:batchId') @Perm('canManageInventory')
  async editBatch(@MeParam() me: Me, @Param('id') id: string, @Param('batchId') batchId: string, @Body(new Zod(z.object({ batchNo: text, expiryDate: text, mrp: num.optional() }))) b: { batchNo?: string; expiryDate?: string; mrp?: number }) {
    const { count } = await this.db.stockBatch.updateMany({ where: { id: batchId, productId: id, adminId: me.shopId }, data: { batchNo: b.batchNo ?? '', expiryDate: b.expiryDate ? new Date(`${b.expiryDate.slice(0, 10)}T00:00:00Z`) : null, mrp: b.mrp ?? null } });
    if (!count) throw new NotFoundException('Batch nahi mila');
    return this.view(me, id);
  }

  @Delete(':id') @Perm('canManageInventory')
  async remove(@MeParam() me: Me, @Param('id') id: string) {
    // Old bills still point to it, so it is hidden and its codes become free
    const { count } = await this.db.product.updateMany({ where: { id, adminId: me.shopId, isActive: true }, data: { isActive: false, sku: null, barcode: null } });
    if (!count) throw new NotFoundException('Product nahi mila');
    await this.db.orderListItem.deleteMany({ where: { productId: id, status: 'PENDING' } });
    return { message: 'Product hata diya' };
  }

  @Post(':id/regenerate-barcode') @Perm('canManageInventory')
  async barcode(@MeParam() me: Me, @Param('id') id: string) {
    if (!await this.one(me.shopId, { id })) throw new NotFoundException('Product nahi mila');
    await this.db.product.update({ where: { id }, data: { barcode: ean13() } });
    return this.view(me, id);
  }

  @Post(':id/stock-in') @Perm('canManageInventory')
  async stockIn(@MeParam() me: Me, @Param('id') id: string, @Body(new Zod(move)) b: z.infer<typeof move>) {
    if (!IN_TYPES.includes(b.type)) throw new BadRequestException('Stock-in ka type galat hai');
    await this.db.atomic(async tx => {
      const p = (await this.stock.lock(tx, me.shopId, [id])).get(id)!;
      await this.stock.put(tx, p, b.qty, { type: b.type, userId: me.id, locationId: b.locationId, batchNo: b.batchNo, expiryDate: b.expiryDate, cost: b.unitCost, mrp: b.mrp, reason: b.reason, referenceNo: b.referenceNo });
      if (b.serials?.length) await this.addSerials(tx, me.shopId, id, b.serials);
    });
    return this.view(me, id);
  }

  @Post(':id/stock-out') @Perm('canManageInventory')
  async stockOut(@MeParam() me: Me, @Param('id') id: string, @Body(new Zod(move)) b: z.infer<typeof move>) {
    if (!OUT_TYPES.includes(b.type)) throw new BadRequestException('Stock-out ka type galat hai');
    await this.db.atomic(async tx => {
      const p = (await this.stock.lock(tx, me.shopId, [id])).get(id)!;
      const listed = p.trackSerial ? await tx.serialNumber.count({ where: { adminId: me.shopId, productId: id, status: 'IN_STOCK' } }) : 0;
      if (b.serials?.length || listed > n(p.stock) - b.qty) {
        // The IMEI that is broken or stolen must not be offered for sale again
        if (b.serials?.length !== b.qty) throw new BadRequestException(`${p.name}: jo ${b.qty} piece nikal raha hai uska serial/IMEI daalein`);
        const { count } = await tx.serialNumber.updateMany({ where: { adminId: me.shopId, productId: id, serial: { in: b.serials }, status: 'IN_STOCK' }, data: { status: 'SCRAPPED' } });
        if (count !== b.qty) throw new BadRequestException('Ye serial number stock me nahi hai');
      }
      await this.stock.take(tx, p, b.qty, { type: b.type, userId: me.id, locationId: b.locationId, batchId: b.batchId, reason: b.reason, referenceNo: b.referenceNo, allowExpired: true });
    });
    return this.view(me, id);
  }

  @Post(':id/transfer') @Perm('canManageInventory')
  async transfer(@MeParam() me: Me, @Param('id') id: string, @Body(new Zod(z.object({ fromLocationId: z.string(), toLocationId: z.string(), qty: z.coerce.number().positive(), reason: text }))) b: { fromLocationId: string; toLocationId: string; qty: number; reason?: string }) {
    if (b.fromLocationId === b.toLocationId) throw new BadRequestException('Dono jagah alag honi chahiye');
    await this.db.atomic(async tx => {
      const p = (await this.stock.lock(tx, me.shopId, [id])).get(id)!;
      const taken = await this.stock.take(tx, p, b.qty, { type: 'TRANSFER_OUT', userId: me.id, locationId: b.fromLocationId, reason: b.reason, allowExpired: true });
      for (const a of taken) await this.stock.put(tx, p, a.qty, { type: 'TRANSFER_IN', userId: me.id, locationId: b.toLocationId, batchNo: a.batchNo, expiryDate: a.expiryDate, cost: a.cost, mrp: a.mrp, reason: b.reason });
    });
    return this.view(me, id);
  }
}

@Controller('locations')
export class LocationsController {
  constructor(private db: PrismaService, private stock: StockService) {}

  @Get() @Perm('canViewInventory', 'canBill', 'canManagePurchases')
  async list(@MeParam() me: Me) {
    await this.db.atomic(tx => this.stock.defaultLocation(tx, me.shopId));
    return this.db.location.findMany({ where: { adminId: me.shopId, isActive: true }, include: { store: { select: { id: true, name: true } } }, orderBy: [{ store: { isMain: 'desc' } }, { name: 'asc' }] });
  }
  @Post() @Perm('canManageInventory')
  async add(@MeParam() me: Me, @Body(new Zod(z.object({ name: z.string().trim().min(1).max(60), description: text, storeId: text }))) b: { name: string; description?: string; storeId?: string }) {
    const { storeId } = await this.db.atomic(tx => this.stock.defaultLocation(tx, me.shopId, b.storeId));
    const old = await this.db.location.findUnique({ where: { adminId_storeId_name: { adminId: me.shopId, storeId, name: b.name } } });
    if (old?.isActive) throw new BadRequestException('Is store me ye jagah pehle se hai');
    return old ? this.db.location.update({ where: { id: old.id }, data: { isActive: true, description: b.description } }) : this.db.location.create({ data: { adminId: me.shopId, storeId, name: b.name, description: b.description } });
  }
  @Put(':id') @Perm('canManageInventory')
  async rename(@MeParam() me: Me, @Param('id') id: string, @Body(new Zod(z.object({ name: z.string().trim().min(1).max(60), description: text }))) b: { name: string; description?: string }) {
    const { count } = await this.db.location.updateMany({ where: { id, adminId: me.shopId, isActive: true }, data: { name: b.name, description: b.description ?? null } });
    if (!count) throw new NotFoundException('Jagah nahi mili');
    return { message: 'Naam badal gaya' };
  }
  @Delete(':id') @Perm('canManageInventory')
  async remove(@MeParam() me: Me, @Param('id') id: string) {
    const loc = await this.db.location.findFirst({ where: { id, adminId: me.shopId, isActive: true } });
    if (!loc) throw new NotFoundException('Jagah nahi mili');
    const left = await this.db.stockBatch.findFirst({ where: { locationId: id, quantity: { gt: 0 } }, include: { product: { select: { name: true } } } });
    if (left) throw new BadRequestException(`Yahan abhi maal hai (${left.product.name}). Pehle transfer karein.`);
    if (await this.db.location.count({ where: { storeId: loc.storeId, isActive: true } }) === 1) throw new BadRequestException('Har store me kam se kam ek jagah chahiye');
    await this.db.location.update({ where: { id }, data: { isActive: false } });   // old stock history still points here
    return { message: 'Jagah hata di' };
  }
  @Get('products') @Perm('canViewInventory', 'canBill')
  async products(@MeParam() me: Me) {
    const rows = await this.db.product.findMany({ where: { adminId: me.shopId, isActive: true, stock: { gt: 0 } }, include: withStock });
    return rows.map((p: ProductRow) => ({ productId: p.id, locations: productView(p).locations.map(l => ({ locationId: l.locationId, name: l.location.name, storeId: l.location.storeId, quantity: l.quantity })) }));
  }
}
