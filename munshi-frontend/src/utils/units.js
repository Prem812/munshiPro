// Two units for one product: bought by the box, sold by the piece. Stock is always counted in `unit`.
// The rate rule is the same as in munshi-backend/src/common/units.ts.
export const UNITS = ['PCS', 'NOS', 'KG', 'G', 'QTL', 'TON', 'LTR', 'ML', 'MTR', 'FT', 'SQFT', 'SQM', 'LENGTH', 'BOX', 'PACK', 'BUNDLE', 'BAG', 'ROLL', 'CARTON', 'CAN', 'TUBE', 'SET', 'PAIR', 'DOZEN', 'GROSS'];

const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
export const unitsOf = (p) => [p.unit, ...(p.altUnit && Number(p.altFactor) > 0 && !p.trackSerial ? [p.altUnit] : [])];
export const factorOf = (p, unit) => (unit && unit !== p.unit && unit === p.altUnit ? Number(p.altFactor) || 1 : 1);

/** Rate for one `unit`: agreed with this customer, else the shop's price less the discount on the brand */
export const fairRate = (p, unit, customer) => {
  const factor = factorOf(p, unit), agreed = customer?.rates?.[p.id];
  if (agreed !== undefined && agreed !== null) return r2(Number(agreed) * factor);
  const list = factor !== 1 && Number(p.altPrice) > 0 ? Number(p.altPrice) : (Number(p.basePrice) || 0) * factor;
  const brand = p.brand?.trim().toLowerCase();
  const off = brand ? Number(customer?.brandDiscounts?.find(d => d.brand.toLowerCase() === brand)?.percent) || 0 : 0;
  return r2(list * (1 - off / 100));
};
/** "5 BOX + 20 PCS" for a stock of 740 pieces */
export const inBoth = (p, qty) => {
  const f = Number(p.altFactor), q = Number(qty) || 0;
  if (!p.altUnit || !(f > 1) || q < f) return null;
  const big = Math.floor(q / f + 1e-9), rest = Math.round((q - big * f) * 1000) / 1000;
  return `${big} ${p.altUnit}${rest > 0 ? ` + ${rest} ${p.unit}` : ''}`;
};
