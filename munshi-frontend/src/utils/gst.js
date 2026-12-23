// GST helpers. Rates as in force since 22 Sept 2025 (56th GST Council):
// 0, 5, 18, 40, plus the special 0.25% (rough stones) and 3% (gold, silver).
export const GST_RATES        = ['0', '0.25', '3', '5', '18', '40'];
/** Slabs that were withdrawn for most goods; a product still on one needs a check. */
export const OLD_GST_RATES    = ['12', '28'];

export const isOldGstRate = (rate) => OLD_GST_RATES.includes(String(Number(rate)));

/** Options for a rate dropdown; keeps the product's own rate even if it is an old slab. */
export const gstRateOptions = (current) => {
  const cur = String(current ?? '');
  return cur === '' || GST_RATES.includes(cur) ? GST_RATES : [...GST_RATES, cur];
};

const STATE_CODES = {
  '01': 'Jammu and Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand',
  '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh', '10': 'Bihar', '11': 'Sikkim',
  '12': 'Arunachal Pradesh', '13': 'Nagaland', '14': 'Manipur', '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya',
  '18': 'Assam', '19': 'West Bengal', '20': 'Jharkhand', '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh',
  '24': 'Gujarat', '26': 'Dadra and Nagar Haveli and Daman and Diu', '27': 'Maharashtra', '29': 'Karnataka',
  '30': 'Goa', '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu', '34': 'Puducherry',
  '35': 'Andaman and Nicobar Islands', '36': 'Telangana', '37': 'Andhra Pradesh', '38': 'Ladakh',
};
export const stateCode = (name) => Object.keys(STATE_CODES).find(c => STATE_CODES[c] === name) || '';

const CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const checkDigit = (first14) => {
  const sum = [...first14].reduce((s, ch, i) => {
    const p = CHARS.indexOf(ch) * (i % 2 ? 2 : 1);
    return s + Math.floor(p / 36) + (p % 36);
  }, 0);
  return CHARS[(36 - (sum % 36)) % 36];
};

/** Checks format, state code and the check digit. Does not prove the GSTIN is active. */
export const checkGstin = (value) => {
  const gstin = String(value || '').trim().toUpperCase();
  if (gstin.length !== 15) return { valid: false, gstin, error: 'GSTIN 15 character ka hona chahiye' };
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)) return { valid: false, gstin, error: 'GSTIN ka format galat hai' };
  const state = STATE_CODES[gstin.slice(0, 2)];
  if (!state) return { valid: false, gstin, error: 'GSTIN ka state code galat hai' };
  if (checkDigit(gstin.slice(0, 14)) !== gstin[14]) return { valid: false, gstin, error: 'GSTIN galat hai, koi akshar ya number check karein' };
  return { valid: true, gstin, state };
};

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

/** Price before GST for a price the customer pays (MRP style pricing). */
export const priceWithoutGst = (inclusive, rate) => round2(Number(inclusive) / (1 + Number(rate || 0) / 100));
export const priceWithGst    = (base, rate)      => round2(Number(base) * (1 + Number(rate || 0) / 100));

/** HSN + rate wise tax table printed on the A4 invoice. */
export const hsnSummary = (items = []) => {
  const rows = new Map();
  items.forEach(i => {
    const hsn = i.product?.hsnCode || i.hsnCode || '-';
    const taxable = Number(i.taxableAmt ?? i.rate * i.quantity) || 0;
    const cgst = Number(i.cgstAmt) || 0, sgst = Number(i.sgstAmt) || 0, igst = Number(i.igstAmt) || 0;
    // The rate actually charged on the bill; the product's rate may have changed since
    const rate = i.gstRate ?? (taxable ? Math.round(((cgst + sgst + igst) / taxable) * 10000) / 100 : i.product?.gstRate ?? 0);
    const key = `${hsn}|${rate}`;
    const row = rows.get(key) || { hsn, rate: Number(rate), taxable: 0, cgst: 0, sgst: 0, igst: 0 };
    row.taxable += taxable; row.cgst += cgst; row.sgst += sgst; row.igst += igst;
    rows.set(key, row);
  });
  return [...rows.values()];
};

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const words = (n) => {
  if (n < 20) return ONES[n];
  if (n < 100) return `${TENS[Math.floor(n / 10)]} ${ONES[n % 10]}`.trim();
  for (const [size, name] of [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand'], [100, 'Hundred']]) {
    if (n >= size) return `${words(Math.floor(n / size))} ${name} ${words(n % size)}`.trim();
  }
  return '';
};
export const amountInWords = (amount) => {
  const paise = Math.round((Number(amount) || 0) * 100);
  const rupees = Math.floor(paise / 100), rest = paise % 100;
  return `Rupees ${words(rupees) || 'Zero'}${rest ? ` and ${words(rest)} Paise` : ''} Only`;
};


/** Name the law gives a bill. Same rule as munshi-backend/src/common/gst.ts */
export const docTypeOf = (mode, rates, toRegistered) => {
  if (mode === 'NONE') return 'NON_GST';
  if (mode === 'COMPOSITION') return 'COMPOSITION';
  const zero = rates.filter(r => Number(r) === 0).length;
  return zero === rates.length ? 'BILL_OF_SUPPLY' : zero && !toRegistered ? 'INVOICE_CUM_BILL' : 'TAX_INVOICE';
};
/** Union territories without their own legislature charge UTGST in place of SGST */
export const stateTax = (state) => ['Chandigarh', 'Andaman and Nicobar Islands', 'Lakshadweep', 'Dadra and Nagar Haveli and Daman and Diu', 'Ladakh'].includes(state) ? 'UTGST' : 'SGST';
/** GST on the printed MRP, not on the selling price, since 1 Feb 2026 (rule 31D). Same list as the backend. */
export const taxedOnMrp = (hsn) => /^(21069020|2401|2402|2403|240411|240419)/.test(hsn || '') && !/^240319(21|29)/.test(hsn || '');
/** E-way bill limit for goods moving inside a state */
export const ewayLimit = (state) => ['Bihar', 'Delhi', 'Jharkhand', 'Madhya Pradesh', 'Maharashtra', 'Punjab', 'Rajasthan', 'Tamil Nadu'].includes(state) ? 100000 : 50000;
