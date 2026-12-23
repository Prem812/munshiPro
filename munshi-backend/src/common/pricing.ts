import { n, r2 } from './num.js';

export interface PriceLine { rate: number; quantity: number; gstRate: number }
export interface PricedLine extends PriceLine { taxableAmt: number; cgstAmt: number; sgstAmt: number; igstAmt: number; total: number }

/**
 * The one place where a bill is added up. munshi-frontend/src/utils/billMath.js
 * has the same steps for the screen; test/pricing.test.ts checks that both agree.
 *
 * `discount` is what the customer saves off the final price. It is spread over the
 * lines and taken out BEFORE tax, so GST is charged on the discounted value only
 * (CGST Act s.15(3): a discount shown on the invoice is not part of the value).
 */
export const priceBill = (lines: PriceLine[], o: { discount?: number; interState: boolean; roundOff?: boolean }) => {
  const gross = lines.map(l => ({ base: l.rate * l.quantity, full: l.rate * l.quantity * (1 + l.gstRate / 100) }));
  const fullTotal = gross.reduce((s, g) => s + g.full, 0);
  const discount = Math.min(Math.max(0, r2(n(o.discount))), r2(fullTotal));
  const keep = fullTotal > 0 ? 1 - discount / fullTotal : 1;

  const items: PricedLine[] = lines.map((l, i) => {
    const taxableAmt = r2(gross[i].base * keep);
    const tax = gross[i].base * keep * l.gstRate / 100;
    const cgstAmt = o.interState ? 0 : r2(tax / 2);
    const igstAmt = o.interState ? r2(tax) : 0;
    return { ...l, taxableAmt, cgstAmt, sgstAmt: cgstAmt, igstAmt, total: r2(taxableAmt + cgstAmt * 2 + igstAmt) };
  });
  const add = (k: keyof PricedLine) => r2(items.reduce((s, i) => s + i[k], 0));
  const exact = add('total');
  const grandTotal = o.roundOff ? Math.round(exact + 1e-9) : exact;
  return {
    items, discount,
    grossTaxable: r2(gross.reduce((s, g) => s + g.base, 0)),
    totalTaxable: add('taxableAmt'), totalCgst: add('cgstAmt'), totalSgst: add('sgstAmt'), totalIgst: add('igstAmt'),
    roundOff: r2(grandTotal - exact), grandTotal: r2(grandTotal),
  };
};

/** Share of a sold line for `qty` returned pieces. `already` was returned before; the last return takes the remainder, so paise never go missing. */
export const returnShare = (line: { quantity: number; taxableAmt: number; cgstAmt: number; sgstAmt: number; igstAmt: number }, already: number, qty: number) => {
  const part = (amt: number) => r2(r2(amt * (already + qty) / line.quantity) - r2(amt * already / line.quantity));
  const s = { taxableAmt: part(line.taxableAmt), cgstAmt: part(line.cgstAmt), sgstAmt: part(line.sgstAmt), igstAmt: part(line.igstAmt) };
  return { ...s, total: r2(s.taxableAmt + s.cgstAmt + s.sgstAmt + s.igstAmt) };
};
