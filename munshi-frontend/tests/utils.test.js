import { describe, expect, it } from 'vitest';
import { amountInWords, checkGstin, gstRateOptions, hsnSummary, isOldGstRate, priceWithGst, priceWithoutGst } from '../src/utils/gst';
import { analyseStock } from '../src/utils/stockInsights';
import { daysToExpiry, isExpired } from '../src/utils/stockMeta';
import { financialYearStart, localDate, previousMonth } from '../src/utils/date';

const now = new Date(2026, 11, 23, 15, 0);
const ago = (d) => new Date(2026, 11, 23 - d, 12, 0).toISOString();
const sale = (d, productId, quantity, rate = 100, extra = {}) => ({ date: ago(d), items: [{ productId, quantity, rate, ...extra }] });
const prod = (id, over = {}) => ({ id, name: id, stock: 50, purchasePrice: 80, basePrice: 100, minQuantity: 0, maxQuantity: 0, ...over });
const one = (p, inv, on, opt) => analyseStock([p], inv, on, opt, now).rows[0];

describe('GST', () => {
  it('accepts real GSTINs and rejects a changed character', () => {
    expect(checkGstin('27AAPFU0939F1ZV')).toMatchObject({ valid: true, state: 'Maharashtra' });
    expect(checkGstin('27aapfu0939f1zv ').valid).toBe(true);
    expect(checkGstin('27AAPFU0939F1ZW').valid).toBe(false);
    expect(checkGstin('99AAPFU0939F1ZV').valid).toBe(false);
    expect(checkGstin('').valid).toBe(false);
  });
  it('offers current slabs and keeps an old one only on its own product', () => {
    expect(gstRateOptions('18')).toEqual(['0', '0.25', '3', '5', '18', '40']);
    expect(gstRateOptions('28')).toContain('28');
    expect([isOldGstRate(12), isOldGstRate('28'), isOldGstRate(18)]).toEqual([true, true, false]);
  });
  it('converts MRP to base price and back', () => {
    expect(priceWithoutGst(118, 18)).toBe(100);
    expect(priceWithGst(priceWithoutGst(105, 5), 5)).toBe(105);
    expect(priceWithoutGst(50, 0)).toBe(50);
  });
  it('writes amounts the Indian way', () => {
    expect(amountInWords(236)).toBe('Rupees Two Hundred Thirty Six Only');
    expect(amountInWords(1250000.5)).toBe('Rupees Twelve Lakh Fifty Thousand and Fifty Paise Only');
    expect(amountInWords(0)).toBe('Rupees Zero Only');
    expect(amountInWords(99.999)).toBe('Rupees One Hundred Only');
  });
  it('groups by HSN and by the rate charged', () => {
    const r = hsnSummary([
      { product: { hsnCode: '1006', gstRate: 5 }, taxableAmt: 200, cgstAmt: 18, sgstAmt: 18, igstAmt: 0 },
      { product: { hsnCode: '1006' }, taxableAmt: 100, cgstAmt: 9, sgstAmt: 9, igstAmt: 0 },
      { product: { hsnCode: '1006' }, taxableAmt: 100, cgstAmt: 0, sgstAmt: 0, igstAmt: 0 }]);
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ rate: 18, taxable: 300, cgst: 27 });
  });
});

describe('stock insights', () => {
  const steady = (id, q, from = 0, to = 90) => Array.from({ length: to - from }, (_, i) => sale(from + i, id, q));
  it('orders enough for lead time plus cover', () => {
    const r = one(prod('a', { stock: 8 }), steady('a', 2));
    expect(r.perDay).toBeCloseTo(2);
    expect(r.reorderAt).toBe(10);          // 5 days x 2, no variation
    expect(r).toMatchObject({ status: 'REORDER', orderQty: 32 });  // 20 days x 2 - 8
  });
  it('does not order again what is already on order', () => {
    expect(one(prod('a', { stock: 8 }), steady('a', 2), { a: 32 })).toMatchObject({ status: 'OK', orderQty: 0 });
  });
  it('respects shelf capacity and the product lead time', () => {
    expect(one(prod('a', { stock: 8, maxQuantity: 30 }), steady('a', 2)).orderQty).toBe(22);
    expect(one(prod('a', { stock: 15, additionalInfo: { 'Lead Time (days)': '10' } }), steady('a', 2)).reorderAt).toBe(20);
  });
  it('uses the shop minimum when there are no sales', () => {
    expect(one(prod('a', { stock: 3, minQuantity: 5 }), [])).toMatchObject({ status: 'REORDER', orderQty: 7 });
    expect(one(prod('a', { stock: 0 }), []).status).toBe('OK');
  });
  it('subtracts customer returns', () => {
    expect(one(prod('a'), [sale(1, 'a', 10, 100, { returnedQty: 10 })]).soldQty).toBe(0);
    expect(one(prod('a'), [sale(1, 'a', 10, 100, { returnedQty: 4 })])).toMatchObject({ soldQty: 6, revenue: 600, profit: 120 });
  });
  it('calls stock dead only with enough history', () => {
    expect(one(prod('a'), [sale(75, 'a', 1), sale(1, 'b', 1)]).status).toBe('DEAD');
    expect(one(prod('a'), [sale(20, 'b', 1)]).status).toBe('OK');
  });
  it('one sale does not become a strong trend in a new shop', () => {
    expect(one(prod('a'), [sale(0, 'a', 7)]).perDay).toBeCloseTo(1);
  });
  it('ranks ABC by sales', () => {
    const { rows } = analyseStock([prod('a'), prod('b'), prod('c'), prod('d')],
      [sale(1, 'a', 80), sale(1, 'b', 15), sale(1, 'c', 5)], {}, {}, now);
    expect(rows.map(r => r.abc)).toEqual(['A', 'B', 'C', 'C']);
  });
  it('estimates units that will expire unsold', () => {
    const p = prod('a', { stock: 50, additionalInfo: { 'Expiry Date': '2027-01-01' } });
    expect(daysToExpiry(p, now)).toBe(9);
    expect(one(p, steady('a', 2)).expiryLoss).toBeCloseTo(30);
  });
  it('allows sale on the expiry date, not after', () => {
    const p = (d) => ({ additionalInfo: { 'Expiry Date': d } });
    expect([isExpired(p('2026-12-23'), now), isExpired(p('2026-12-22'), now), isExpired({}, now)]).toEqual([false, true, false]);
  });
});

describe('dates', () => {
  it('handles month ends and the financial year', () => {
    expect(previousMonth(new Date(2026, 2, 31))).toBe('2026-02');
    expect(previousMonth(new Date(2026, 0, 31))).toBe('2025-12');
    expect(localDate(new Date(2026, 11, 23, 2))).toBe('2026-12-23');
    expect([financialYearStart(new Date(2026, 2, 31)), financialYearStart(new Date(2026, 3, 1))]).toEqual([2025, 2026]);
  });
});
