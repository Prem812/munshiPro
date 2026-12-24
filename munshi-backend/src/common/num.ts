export const n = (v: unknown): number => {
  const x = Number(v ?? 0);
  return Number.isFinite(x) ? x : 0;
};
/** Half-up rounding on the decimal value the user sees (1.005 -> 1.01, -2.5 -> -3) */
const round = (v: number, d: number) => {
  const s = Math.sign(v) || 1;
  return s * Number(Math.round(Number(`${Math.abs(v).toFixed(8)}e${d}`)) + `e-${d}`);
};
export const r2 = (v: number) => round(v, 2);
export const r4 = (v: number) => round(v, 4);
export const r3 = (v: number) => round(v, 3);
export const sum = <T>(a: T[], f: (x: T) => unknown) => a.reduce((s, x) => s + n(f(x)), 0);
