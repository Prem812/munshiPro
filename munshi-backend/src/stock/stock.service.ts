import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Product, StockBatch } from '@prisma/client';
import { n, r2, r3 } from '../common/num.js';
import { dateOnly, istDate } from '../common/time.js';
import type { Tx } from '../core/prisma.service.js';

/** Which batch a quantity came from. Kept on the bill so a return goes back to the same batch. */
export interface Alloc { batchId: string; locationId: string; batchNo: string; expiryDate: string | null; cost: number; mrp?: number | null; qty: number }

interface Why { type: string; userId?: string; reason?: string | null; referenceNo?: string | null }
export interface TakeOptions extends Why {
  locationId?: string; storeId?: string | null; batchId?: string;
  prefer?: string[];        // batch ids to use first
  allowExpired?: boolean;   // write-offs and transfers may touch expired goods, sales may not
}
export interface PutOptions extends Why {
  locationId?: string | null; storeId?: string | null; batchNo?: string | null; expiryDate?: string | null; cost?: number; mrp?: number | null;
}

/**
 * The only code that changes stock. Every change runs inside a transaction, on a locked
 * product row, and leaves a line in StockMovement. Product.stock = sum of its batches.
 */
@Injectable()
export class StockService {
  /** Two bills for the same product wait for each other here, so the last piece cannot be sold twice. Always in id order: no deadlock. */
  async lock(tx: Tx, shopId: string, ids: string[]) {
    const unique = [...new Set(ids)].sort();
    if (unique.length) await tx.$queryRaw`SELECT id FROM "Product" WHERE id IN (${Prisma.join(unique)}) AND "adminId" = ${shopId} ORDER BY id FOR UPDATE`;
    const rows = await tx.product.findMany({ where: { id: { in: unique }, adminId: shopId, isActive: true } });
    if (rows.length !== unique.length) throw new NotFoundException('Product nahi mila ya hata diya gaya hai');
    return new Map(rows.map(p => [p.id, p]));
  }

  async defaultLocation(tx: Tx, shopId: string, storeId?: string | null) {
    let store = await tx.store.findFirst({ where: storeId ? { id: storeId, adminId: shopId } : { adminId: shopId, isMain: true } });
    if (!store && storeId) throw new NotFoundException('Store nahi mila');
    store ??= await tx.store.upsert({ where: { adminId_name: { adminId: shopId, name: 'Main' } }, create: { adminId: shopId, name: 'Main', isMain: true }, update: { isMain: true } });
    const found = await tx.location.findFirst({ where: { adminId: shopId, storeId: store.id, isActive: true }, orderBy: { name: 'asc' } });
    return found ?? tx.location.upsert({ where: { adminId_storeId_name: { adminId: shopId, storeId: store.id, name: 'Main' } }, create: { adminId: shopId, storeId: store.id, name: 'Main' }, update: { isActive: true } });
  }

  async take(tx: Tx, product: Product, qtyIn: number, o: TakeOptions): Promise<Alloc[]> {
    const qty = r3(qtyIn);
    if (!(qty > 0)) throw new BadRequestException(`${product.name}: quantity 0 se zyada honi chahiye`);
    const batches = await tx.stockBatch.findMany({
      where: {
        productId: product.id, quantity: { gt: 0 },
        ...(o.locationId && { locationId: o.locationId }), ...(o.storeId && { location: { storeId: o.storeId } }), ...(o.batchId && { id: o.batchId }),
      },
      orderBy: [{ expiryDate: { sort: 'asc', nulls: 'last' } }, { receivedAt: 'asc' }, { id: 'asc' }],   // first expiry, first out
    });
    const today = istDate();
    const usable = batches.filter(b => o.allowExpired || !expired(b, today));
    if (o.prefer?.length) usable.sort((a, b) => Number(o.prefer!.includes(b.id)) - Number(o.prefer!.includes(a.id)));

    let left = qty;
    const out: Alloc[] = [];
    for (const b of usable) {
      if (left <= 0) break;
      const use = Math.min(left, n(b.quantity));
      out.push({ batchId: b.id, locationId: b.locationId, batchNo: b.batchNo, expiryDate: b.expiryDate?.toISOString().slice(0, 10) ?? null, cost: n(b.cost), mrp: b.mrp === null ? null : n(b.mrp), qty: r3(use) });
      left = r3(left - use);
    }
    if (left > 0) {
      const have = r3(usable.reduce((s, b) => s + n(b.quantity), 0));
      const old = r3(batches.reduce((s, b) => s + n(b.quantity), 0) - have);
      throw new BadRequestException(`${product.name}: sirf ${have} ${product.unit} bacha hai${old > 0 ? ` (${old} expire ho chuka hai)` : ''}`);
    }
    for (const a of out) await tx.stockBatch.update({ where: { id: a.batchId }, data: { quantity: { decrement: a.qty } } });
    // One line per rack, so the history of each rack adds up to what lies there
    for (const locationId of new Set(out.map(a => a.locationId))) {
      const here = out.filter(a => a.locationId === locationId), q = r3(here.reduce((s, a) => s + a.qty, 0));
      await this.record(tx, product, -q, locationId, [...new Set(here.map(a => a.batchNo).filter(Boolean))].join(', '), r2(here.reduce((s, a) => s + a.cost * a.qty, 0) / q), o);
    }
    return out;
  }

  async put(tx: Tx, product: Product, qtyIn: number, o: PutOptions): Promise<StockBatch> {
    const qty = r3(qtyIn);
    if (!(qty > 0)) throw new BadRequestException(`${product.name}: quantity 0 se zyada honi chahiye`);
    let locationId = o.locationId;
    if (locationId) {
      if (!await tx.location.findFirst({ where: { id: locationId, adminId: product.adminId, isActive: true } })) throw new NotFoundException('Location nahi mili');
    } else {
      const last = o.storeId ? null : await tx.stockBatch.findFirst({ where: { productId: product.id, location: { isActive: true } }, orderBy: { receivedAt: 'desc' } });
      locationId = last?.locationId ?? (await this.defaultLocation(tx, product.adminId, o.storeId)).id;
    }
    const cost = r2(o.cost ?? n(product.purchasePrice));
    const same = { productId: product.id, locationId, batchNo: o.batchNo?.trim() || '', expiryDate: o.expiryDate ? dateOnly(o.expiryDate) : null, cost, mrp: o.mrp ?? null };
    const found = await tx.stockBatch.findFirst({ where: same });
    const batch = found
      ? await tx.stockBatch.update({ where: { id: found.id }, data: { quantity: { increment: qty } } })
      : await tx.stockBatch.create({ data: { ...same, adminId: product.adminId, quantity: qty } });
    await this.record(tx, product, qty, locationId, same.batchNo, cost, o);
    return batch;
  }

  /** Goods coming back to exactly where they were taken from */
  async putBack(tx: Tx, product: Product, allocs: Alloc[], why: Why) {
    for (const a of allocs) {
      const { count } = await tx.stockBatch.updateMany({ where: { id: a.batchId, productId: product.id }, data: { quantity: { increment: a.qty } } });
      if (count) await this.record(tx, product, a.qty, a.locationId, a.batchNo, a.cost, why);
      else await this.put(tx, product, a.qty, { ...why, batchNo: a.batchNo, expiryDate: a.expiryDate, cost: a.cost, mrp: a.mrp });
    }
  }

  private async record(tx: Tx, product: Product, change: number, locationId: string, batchNo: string, unitCost: number | undefined, why: Why) {
    const before = n(product.stock);
    const { stock } = await tx.product.update({ where: { id: product.id }, data: { stock: { increment: change } }, select: { stock: true } });
    product.stock = stock;
    await tx.stockMovement.create({
      data: {
        adminId: product.adminId, productId: product.id, locationId, batchNo: batchNo || null, type: why.type, direction: change > 0 ? 'IN' : 'OUT',
        qty: Math.abs(change), newStock: stock, unitCost, reason: why.reason || null, referenceNo: why.referenceNo || null, userId: why.userId,
      },
    });
    const min = n(product.minQuantity);
    if (change < 0 && min > 0 && before > min && n(stock) <= min) await this.lowStock(tx, product);
  }

  /** Once, at the moment stock falls to the minimum: a note for the owner and a line in the order list */
  private async lowStock(tx: Tx, p: Product) {
    await tx.notification.create({ data: { adminId: p.adminId, type: 'LOW_STOCK', title: 'Stock kam hai', message: `${p.name}: sirf ${n(p.stock)} ${p.unit} bacha hai` } });
    if (await tx.orderListItem.findFirst({ where: { productId: p.id, status: { in: ['PENDING', 'SENT'] } } })) return;
    const qty = suggestedQty(p);
    if (qty > 0) await tx.orderListItem.create({ data: { adminId: p.adminId, productId: p.id, suggestedQty: qty, finalQty: qty } });
  }
}

export const expired = (b: { expiryDate: Date | null }, today = istDate()) => !!b.expiryDate && b.expiryDate.toISOString().slice(0, 10) < today;
export const suggestedQty = (p: { stock: unknown; minQuantity: unknown; maxQuantity: unknown }) =>
  Math.max(0, Math.ceil((n(p.maxQuantity) || n(p.minQuantity) * 2) - n(p.stock)));
/** The part of allocations that belongs to `qty` returned pieces, after `skip` pieces already came back. Last taken goes back first. */
export const sliceAllocs = (allocs: Alloc[], skip: number, qty: number): Alloc[] => {
  const out: Alloc[] = [];
  let s = skip, left = qty;
  for (const a of [...allocs].reverse()) {
    if (left <= 0) break;
    const passed = Math.min(s, a.qty);
    s = r3(s - passed);
    const use = Math.min(left, r3(a.qty - passed));
    if (use > 0) { out.push({ ...a, qty: use }); left = r3(left - use); }
  }
  return out;
};
