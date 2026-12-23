import { r2 } from './num.js';

export const STATE_CODES: Record<string, string> = {
  'Jammu and Kashmir': '01', 'Himachal Pradesh': '02', Punjab: '03', Chandigarh: '04', Uttarakhand: '05', Haryana: '06',
  Delhi: '07', Rajasthan: '08', 'Uttar Pradesh': '09', Bihar: '10', Sikkim: '11', 'Arunachal Pradesh': '12', Nagaland: '13',
  Manipur: '14', Mizoram: '15', Tripura: '16', Meghalaya: '17', Assam: '18', 'West Bengal': '19', Jharkhand: '20', Odisha: '21',
  Chhattisgarh: '22', 'Madhya Pradesh': '23', Gujarat: '24', 'Dadra and Nagar Haveli and Daman and Diu': '26', Maharashtra: '27',
  Karnataka: '29', Goa: '30', Lakshadweep: '31', Kerala: '32', 'Tamil Nadu': '33', Puducherry: '34',
  'Andaman and Nicobar Islands': '35', Telangana: '36', 'Andhra Pradesh': '37', Ladakh: '38',
};
export const stateCode = (state?: string | null) => {
  const s = (state || '').trim().toLowerCase();
  return Object.entries(STATE_CODES).find(([k]) => k.toLowerCase() === s)?.[1] ?? '';
};
export const stateOfGstin = (gstin?: string | null) =>
  Object.entries(STATE_CODES).find(([, c]) => c === (gstin || '').slice(0, 2))?.[0];

const CH = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const isValidGstin = (raw?: string | null) => {
  const g = (raw || '').trim().toUpperCase();
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g) || !stateOfGstin(g)) return false;
  const total = [...g.slice(0, 14)].reduce((s, c, i) => {
    const v = CH.indexOf(c) * (i % 2 ? 2 : 1);
    return s + Math.floor(v / 36) + (v % 36);
  }, 0);
  return CH[(36 - (total % 36)) % 36] === g[14];
};
/** Only a regular GST shop may charge tax (CGST Act s.32 and s.10(4)) */
export type GstMode = 'REGULAR' | 'COMPOSITION' | 'NONE';
export const gstMode = (s: { gstin?: string | null; gstScheme?: string | null }): GstMode => (!s.gstin ? 'NONE' : s.gstScheme === 'COMPOSITION' ? 'COMPOSITION' : 'REGULAR');
export const taxRate = (s: Parameters<typeof gstMode>[0], rate: number) => (gstMode(s) === 'REGULAR' ? rate : 0);
/** Tax invoice (rule 46), bill of supply (rule 49) or both in one (rule 46A) */
export const docTypeOf = (mode: GstMode, rates: number[], toRegistered: boolean) => {
  if (mode === 'NONE') return 'NON_GST';
  if (mode === 'COMPOSITION') return 'COMPOSITION';
  const zero = rates.filter(r => r === 0).length;
  return zero === rates.length ? 'BILL_OF_SUPPLY' : zero && !toRegistered ? 'INVOICE_CUM_BILL' : 'TAX_INVOICE';
};
/** Bills that belong in GSTR-1 and GSTR-3B */
export const IN_RETURN = ['TAX_INVOICE', 'BILL_OF_SUPPLY', 'INVOICE_CUM_BILL'];
/** Taxed on the printed MRP, not on the selling price, since 1 Feb 2026 (rule 31D): pan masala, cigarettes, tobacco except bidi */
export const taxedOnMrp = (hsn?: string | null) => /^(21069020|2401|2402|2403|240411|240419)/.test(hsn || '') && !/^240319(21|29)/.test(hsn || '');
/** Goods moving inside these states need an e-way bill above 1 lakh, elsewhere (and between states) above 50,000 */
const ONE_LAKH = ['10', '07', '20', '23', '27', '03', '08', '33'];
export const ewayLimit = (from?: string | null, interState = false) => (!interState && ONE_LAKH.includes(stateCode(from)) ? 100000 : 50000);

export const sameState = (a?: string | null, b?: string | null) =>
  !a || !b || a.trim().toLowerCase() === b.trim().toLowerCase();

type Tax = { i: number; c: number; s: number };
/** Order fixed by law (s.49, 49A, 49B, rule 88A): IGST credit is used up first, on any tax; CGST and SGST credit never pay each other */
export const setOff = (due: Tax, credit: Tax) => {
  const d = { i: Math.max(0, due.i), c: Math.max(0, due.c), s: Math.max(0, due.s) }, k = { i: Math.max(0, credit.i), c: Math.max(0, credit.c), s: Math.max(0, credit.s) };
  const pay = (from: keyof Tax, to: keyof Tax, upTo = Infinity) => { const x = Math.min(k[from], d[to], Math.max(0, upTo)); k[from] -= x; d[to] -= x; };
  pay('i', 'i');
  pay('i', 'c', d.c - k.c); pay('i', 's', d.s - k.s);   // first where the shop's own credit will not reach
  pay('i', 'c'); pay('i', 's');
  pay('c', 'c'); pay('s', 's'); pay('c', 'i'); pay('s', 'i');
  return { cash: { igst: r2(d.i), cgst: r2(d.c), sgst: r2(d.s), total: r2(d.i + d.c + d.s) }, creditLeft: { igst: r2(k.i), cgst: r2(k.c), sgst: r2(k.s), total: r2(k.i + k.c + k.s) } };
};
