import { describe, expect, it } from 'vitest';
import { docTypeOf, ewayLimit, gstMode, isValidGstin, setOff, taxedOnMrp } from '../src/common/gst.js';
import { r2 } from '../src/common/num.js';
import { priceBill, returnShare, withoutCharge } from '../src/common/pricing.js';
import { financialYear, istMonth } from '../src/common/time.js';
import { priceBill as screenPrice } from '../../munshi-frontend/src/utils/billMath.js';

const line = (rate: number, quantity: number, gstRate: number) => ({ rate, quantity, gstRate });

describe('GST rules', () => {
  it('uses credit in the legal order', () => {
    // IGST credit goes where the shop's own CGST/SGST credit will not reach
    expect(setOff({ i: 100, c: 300, s: 300 }, { i: 500, c: 200, s: 0 })).toMatchObject({ cash: { total: 0 }, creditLeft: { total: 0 } });
    // CGST credit never pays SGST
    expect(setOff({ i: 0, c: 0, s: 100 }, { i: 0, c: 100, s: 0 })).toMatchObject({ cash: { sgst: 100, total: 100 }, creditLeft: { cgst: 100 } });
    expect(setOff({ i: 100, c: 0, s: 0 }, { i: 0, c: 60, s: 60 })).toMatchObject({ cash: { total: 0 }, creditLeft: { sgst: 20 } });
    for (let k = 0; k < 500; k++) {
      const v = () => Math.round(Math.random() * 1000), d = { i: v(), c: v(), s: v() }, c = { i: v(), c: v(), s: v() }, r = setOff(d, c);
      expect(r.cash.total - r.creditLeft.total).toBeCloseTo(d.i + d.c + d.s - c.i - c.c - c.s, 2);
      if (r.creditLeft.igst > 0) expect(r.cash.total).toBe(0);
    }
  });
  it('knows who may charge tax, which paper, which goods and limits', () => {
    expect([gstMode({}), gstMode({ gstin: 'x' }), gstMode({ gstin: 'x', gstScheme: 'COMPOSITION' }), gstMode({ gstScheme: 'COMPOSITION' })]).toEqual(['NONE', 'REGULAR', 'COMPOSITION', 'NONE']);
    expect([docTypeOf('REGULAR', [0, 0], false), docTypeOf('REGULAR', [0, 5], false), docTypeOf('REGULAR', [0, 5], true), docTypeOf('NONE', [0], false)]).toEqual(['BILL_OF_SUPPLY', 'INVOICE_CUM_BILL', 'TAX_INVOICE', 'NON_GST']);
    expect(['24022090', '21069020', '24039990', '24031921', '24031929', '1701'].map(taxedOnMrp)).toEqual([true, true, true, false, false, false]);
    expect([ewayLimit('Madhya Pradesh'), ewayLimit('Madhya Pradesh', true), ewayLimit('Gujarat')]).toEqual([100000, 50000, 50000]);
  });
});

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
      const o = { discount: rnd() > 0.5 ? r2(rnd() * 300) : 0, charges: rnd() > 0.5 ? r2(rnd() * 900) : 0, interState: rnd() > 0.5, roundOff: rnd() > 0.5 };
      const b = priceBill(lines, o);
      expect(r2(b.totalTaxable + b.totalCgst + b.totalSgst + b.totalIgst + b.roundOff)).toBe(b.grandTotal);
      expect(screenPrice(lines, o)).toEqual(b);
    }
  });
  it('freight is taxed like the goods it carries', () => {
    // 1000 at 18% + 500 at 5%, freight 150: 100 goes with the first, 50 with the second
    const b = priceBill([line(100, 10, 18), line(50, 10, 5)], { interState: false, charges: 150 });
    expect(b.items.map(i => [i.taxableAmt, i.chargeAmt, i.cgstAmt])).toEqual([[1100, 100, 99], [550, 50, 13.75]]);
    expect(b).toMatchObject({ grossTaxable: 1500, chargeTotal: 150, totalTaxable: 1650, grandTotal: 1875.5 });
    const x = b.items[0], back = returnShare(withoutCharge({ quantity: 10, taxableAmt: x.taxableAmt, cgstAmt: x.cgstAmt, sgstAmt: x.sgstAmt, igstAmt: 0 }, x.chargeAmt), 0, 10);
    expect(back.total).toBe(1180);
    expect(priceBill([line(0, 1, 18)], { interState: false, charges: 50 })).toMatchObject({ chargeTotal: 0, grandTotal: 0 });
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
