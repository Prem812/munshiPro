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
export const sameState = (a?: string | null, b?: string | null) =>
  !a || !b || a.trim().toLowerCase() === b.trim().toLowerCase();
