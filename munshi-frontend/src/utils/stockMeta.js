// Expiry and batch number belong to a stock batch. The server also puts those of the batch
// that will be sold next into `additionalInfo`, where these screens read them;
// MRP and supplier lead time are kept there directly.
export const META_KEYS = { expiry: 'Expiry Date', batch: 'Batch No', mrp: 'MRP', leadDays: 'Lead Time (days)' };

export const readStockMeta = (product) => {
  const info = product?.additionalInfo || {};
  const num = (v) => (Number(v) > 0 ? Number(v) : null);
  const expiry = /^\d{4}-\d{2}-\d{2}$/.test(info[META_KEYS.expiry] || '') ? info[META_KEYS.expiry] : '';
  return {
    expiry,
    batch:    info[META_KEYS.batch] || '',
    mrp:      num(info[META_KEYS.mrp]),
    leadDays: num(info[META_KEYS.leadDays]),
  };
};

/** Whole days from today to the expiry date; negative = already expired; null = no expiry. */
export const daysToExpiry = (product, now = new Date()) => {
  const { expiry } = readStockMeta(product);
  if (!expiry) return null;
  const [y, m, d] = expiry.split('-').map(Number);
  return Math.round((new Date(y, m - 1, d) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
};
/** Goods can be sold up to and including the expiry date. */
export const isExpired = (product, now) => { const d = daysToExpiry(product, now); return d !== null && d < 0; };

/**
 * Stock that may be sold: expired batches left out, and only one store's when `storeId` is given.
 * A product cached before batches existed falls back to its plain stock.
 */
export const sellableStock = (p, storeId = '') => {
  if (storeId && Array.isArray(p?.batches)) return Math.round(p.batches.filter(b => !b.expired && b.storeId === storeId).reduce((s, b) => s + Number(b.quantity), 0) * 1000) / 1000;
  return Number(p?.sellableStock ?? p?.stock) || 0;
};
