import { expect, it } from 'vitest';
import { analyseStock } from '../src/utils/stockInsights';

const now = new Date(2026, 11, 23);
const ago = (d) => new Date(now.getTime() - d * 86400000).toISOString();
const bills = Array.from({ length: 90 }, (_, d) => ({ date: ago(d), items: [{ productId: 'other', quantity: 1, rate: 10 }] }));
const item = (x) => ({ id: 'x', stock: 3, purchasePrice: 10, minQuantity: 5, maxQuantity: 50, ...x });
const run = (p) => analyseStock([p], bills, {}, {}, now).rows[0];

it('does not reorder an item that has stopped selling', () => {
  expect(run(item())).toMatchObject({ dead: true, orderQty: 0, status: 'DEAD' });
});
it('still reorders it when it is out of stock', () => {
  expect(run(item({ stock: 0 }))).toMatchObject({ dead: false, orderQty: 50, status: 'OUT' });
});
it('does not call a newly added item dead', () => {
  expect(run(item({ createdAt: ago(5) }))).toMatchObject({ dead: false, orderQty: 47, status: 'REORDER' });
});
