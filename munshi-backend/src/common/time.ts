// Shops work in Indian time, servers usually in UTC. Every "today", "this month" and
// financial year has to be worked out in IST or late evening bills land on the wrong day.
const IST = 330 * 60000;
const DAY = 86400000;

const parts = (d: Date) => {
  const x = new Date(d.getTime() + IST);
  return { y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate() };
};
const pad = (v: number) => String(v).padStart(2, '0');

export const istDate = (d = new Date()) => { const p = parts(d); return `${p.y}-${pad(p.m)}-${pad(p.d)}`; };
/** Start of an IST calendar day ("2026-12-23") as an instant */
export const istStart = (ymd: string) => new Date(Date.parse(`${ymd.slice(0, 10)}T00:00:00Z`) - IST);
export const istEnd = (ymd: string) => new Date(istStart(ymd).getTime() + DAY);
/** [from, to) of "2026-12" */
export const istMonth = (ym: string): [Date, Date] => {
  const [y, m] = ym.split('-').map(Number);
  return [new Date(Date.UTC(y, m - 1, 1) - IST), new Date(Date.UTC(y, m, 1) - IST)];
};
export const thisMonth = () => istDate().slice(0, 7);
/** "2627" for 1 Apr 2026 to 31 Mar 2027 */
export const financialYear = (d = new Date()) => {
  const p = parts(d);
  const s = p.m >= 4 ? p.y : p.y - 1;
  return `${pad(s % 100)}${pad((s + 1) % 100)}`;
};
/** First year of the financial year: 2026 for Apr 2026 to Mar 2027 */
export const fyStart = (d = new Date()) => { const p = parts(d); return p.m >= 4 ? p.y : p.y - 1; };
export const fyRange = (y: number): [Date, Date] => [istMonth(`${y}-04`)[0], istMonth(`${y + 1}-04`)[0]];
/** Date-only column value */
export const dateOnly = (ymd: string) => new Date(`${ymd.slice(0, 10)}T00:00:00Z`);
export const addDays = (d: Date, days: number) => new Date(d.getTime() + days * DAY);
export const daysBetween = (a: Date, b: Date) => Math.floor((b.getTime() - a.getTime()) / DAY);
export const indianDate = (d: Date) => { const p = parts(d); return `${pad(p.d)}/${pad(p.m)}/${p.y}`; };
