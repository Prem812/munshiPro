// Local-time (IST) date helpers.
// `new Date().toISOString()` gives the UTC date, which is still "yesterday" in India
// until 5:30 AM, so entries made early in the morning landed on the wrong day/month.
const pad = (n) => String(n).padStart(2, '0');

/** YYYY-MM-DD in the user's own time zone */
export const localDate = (d = new Date()) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** YYYY-MM in the user's own time zone */
export const localMonth = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

/** Previous month as YYYY-MM. Day is pinned to 1, otherwise 31 March - 1 month = 3 March. */
export const previousMonth = (d = new Date()) =>
  localMonth(new Date(d.getFullYear(), d.getMonth() - 1, 1));

/** Start year of the Indian financial year (April-March) */
export const financialYearStart = (d = new Date()) =>
  d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
