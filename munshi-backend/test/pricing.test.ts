import { describe, expect, it } from 'vitest';
import { isValidGstin } from '../src/common/gst.js';
import { r2 } from '../src/common/num.js';
import { priceBill, returnShare } from '../src/common/pricing.js';
import { financialYear, istMonth } from '../src/common/time.js';
import { priceBill as screenPrice } from '../../munshi-frontend/src/utils/billMath.js';

const line = (rate: number, quantity: number, gstRate: number) => ({ rate, quantity, gstRate });

describe('bill total', () => {
  it('takes the discount out before GST', () => {
    const b = priceBill([line(100, 1, 18)], { discount: 18, interState: false });
    expect(b).toMatchObject({ grossTaxable: 100, totalTaxable: 84.75, totalCgst: 7.63, totalSgst: 7.63, grandTotal: 100.01 });
    expect(priceBill([line(100, 1, 18)], { discount: 18, interState: false, roundOff: true })).toMatchObject({ grandTotal: 100, roundOff: -0.01 });
  });
  it('charges IGST to another state and never goes below zero', () => {
    expect(priceBill([line(50, 2, 5)], { interState: true })).toMatchObject({ totalIgst: 5, totalCgst: 0, grandTotal: 105 });
    expect(priceBill([line(50, 2, 5)], { interState: true, discount: 500 })).toMatchObject({ grandTotal: 0, discount: 105 });
  });
  it('adds up exactly, and the screen gets the same answer as the server', () => {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let t = 0; t < 3000; t++) {
      const lines = Array.from({ length: 1 + Math.floor(rnd() * 6) }, () => line(r2(rnd() * 2000), Math.round(rnd() * 9000 + 1) / 1000, [0, 0.25, 3, 5, 18, 40][Math.floor(rnd() * 6)]));
      const o = { discount: rnd() > 0.5 ? r2(rnd() * 300) : 0, interState: rnd() > 0.5, roundOff: rnd() > 0.5 };
      const b = priceBill(lines, o);
      expect(r2(b.totalTaxable + b.totalCgst + b.totalSgst + b.totalIgst + b.roundOff)).toBe(b.grandTotal);
      expect(screenPrice(lines, o)).toEqual(b);
    }
  });
  it('returns in parts give back exactly what was charged', () => {
    const i = { quantity: 7, taxableAmt: 100, cgstAmt: 9.01, sgstAmt: 9.01, igstAmt: 0 };
    let back = 0;
    for (let k = 0; k < 7; k++) back = r2(back + returnShare(i, k, 1).total);
    expect(back).toBe(118.02);
  });
});
it('financial year and month follow Indian time', () => {
  expect(financialYear(new Date('2026-03-31T18:29:00Z'))).toBe('2526');
  expect(financialYear(new Date('2026-03-31T18:31:00Z'))).toBe('2627');
  expect(istMonth('2026-12')[0].toISOString()).toBe('2026-11-30T18:30:00.000Z');
});
it('GSTIN check digit', () => { expect(isValidGstin('27AAPFU0939F1ZV')).toBe(true); expect(isValidGstin('27AAPFU0939F1ZW')).toBe(false); });
