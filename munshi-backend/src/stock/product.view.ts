import { Prisma } from '@prisma/client';
import { n, r3 } from '../common/num.js';
import type { Me } from '../core/http.js';
import { can } from '../core/http.js';
import { expired } from './stock.service.js';

export const withStock = {
  batches: { where: { quantity: { gt: 0 } }, include: { location: true }, orderBy: [{ expiryDate: { sort: 'asc', nulls: 'last' } }, { receivedAt: 'asc' }] },
} satisfies Prisma.ProductInclude;
export type ProductRow = Prisma.ProductGetPayload<{ include: typeof withStock }>;

/** Product as the screens expect it: stock per place, and the batch that will be sold next */
export const productView = (p: ProductRow, me?: Me) => {
  const byLoc = new Map<string, { locationId: string; quantity: number; location: { id: string; name: string; description: string | null; storeId: string } }>();
  for (const b of p.batches) {
    const { id, name, description, storeId } = b.location;
    const row = byLoc.get(id) ?? { locationId: id, quantity: 0, location: { id, name, description, storeId } };
    row.quantity = r3(row.quantity + n(b.quantity));
    byLoc.set(id, row);
  }
  const good = p.batches.filter(b => !expired(b));
  const next = good[0] ?? p.batches[0];
  const seeCost = !me || can(me, 'canManagePurchases');
  const { adminId: _a, batches, purchasePrice, ...rest } = p;
  return {
    ...rest,
    ...(seeCost && { purchasePrice }),
    sellableStock: r3(good.reduce((s, b) => s + n(b.quantity), 0)),
    additionalInfo: {
      ...(p.additionalInfo as object),
      ...(next?.expiryDate && { 'Expiry Date': next.expiryDate.toISOString().slice(0, 10) }),
      ...(next?.batchNo && { 'Batch No': next.batchNo }),
    },
    locations: [...byLoc.values()],
    batches: batches.map(b => ({
      id: b.id, batchNo: b.batchNo, expiryDate: b.expiryDate?.toISOString().slice(0, 10) ?? null, mrp: b.mrp, quantity: b.quantity,
      locationId: b.locationId, locationName: b.location.name, storeId: b.location.storeId, expired: expired(b), ...(seeCost && { cost: b.cost }),
    })),
  };
};
