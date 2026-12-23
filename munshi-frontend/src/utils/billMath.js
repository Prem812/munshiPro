// The bill total as shown on screen. The server adds the bill up again on its own
// (munshi-backend/src/common/pricing.ts) and that result is what gets saved;
// munshi-backend/test/pricing.test.ts fails if the two ever differ.

const r2 = (v) => (Math.sign(v) || 1) * Number(`${Math.round(Number(`${Math.abs(v).toFixed(8)}e2`))}e-2`);

/**
 * @param lines [{ rate, quantity, gstRate }]
 * `discount` is what the customer saves in all. It is taken out before GST.
 */
export const priceBill = (lines, { discount: asked = 0, interState = false, roundOff = false } = {}) => {
  const gross = lines.map(l => ({ base: l.rate * l.quantity, full: l.rate * l.quantity * (1 + l.gstRate / 100) }));
  const fullTotal = gross.reduce((s, g) => s + g.full, 0);
  const discount = Math.min(Math.max(0, r2(Number(asked) || 0)), r2(fullTotal));
  const keep = fullTotal > 0 ? 1 - discount / fullTotal : 1;
  const items = lines.map((l, i) => {
    const taxableAmt = r2(gross[i].base * keep);
    const tax = gross[i].base * keep * l.gstRate / 100;
    const cgstAmt = interState ? 0 : r2(tax / 2);
    const igstAmt = interState ? r2(tax) : 0;
    return { ...l, taxableAmt, cgstAmt, sgstAmt: cgstAmt, igstAmt, total: r2(taxableAmt + cgstAmt * 2 + igstAmt) };
  });
  const add = (k) => r2(items.reduce((s, i) => s + i[k], 0));
  const exact = add('total');
  const grandTotal = roundOff ? Math.round(exact + 1e-9) : exact;
  return {
    items, discount,
    grossTaxable: r2(gross.reduce((s, g) => s + g.base, 0)),
    totalTaxable: add('taxableAmt'), totalCgst: add('cgstAmt'), totalSgst: add('sgstAmt'), totalIgst: add('igstAmt'),
    roundOff: r2(grandTotal - exact), grandTotal: r2(grandTotal),
  };
};
