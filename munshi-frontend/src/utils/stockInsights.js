import { daysToExpiry, readStockMeta, sellableStock } from './stockMeta';

const DAY = 86400000;
export const DEFAULTS = {
  leadDays: 5,        // supplier delivery time, if the product has none of its own
  coverDays: 15,      // how many days one order should last
  windowDays: 90,     // sales history used
  deadDays: 60,       // no sale for this long = dead stock
  overstockDays: 120, // stock lasting longer than this = overstock
  expiryDays: 60,     // warn this early
};
const Z = 1.65;       // safety stock for roughly 95% service level

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const sum = (a) => a.reduce((s, x) => s + x, 0);

/** productId -> { byDay: Map(daysAgo -> qty), revenue, profitQty, lastSale } from invoices, net of returns */
const collectSales = (invoices, today, windowDays) => {
  const sales = new Map();
  let oldest = 0;
  invoices.forEach(inv => {
    const t = new Date(inv.date || inv.createdAt).getTime();
    if (!Number.isFinite(t) || inv.status === 'CANCELLED') return;
    const ago = Math.max(0, Math.round((today - startOfDay(new Date(t))) / DAY));
    oldest = Math.max(oldest, ago);
    (inv.items || []).forEach(i => {
      const id = i.productId || i.product?.id;
      const qty = (Number(i.quantity) || 0) - (Number(i.returnedQty) || 0);
      if (!id || qty <= 0) return;
      const s = sales.get(id) || { byDay: new Map(), revenue: 0, cost: 0, qty: 0, lastSaleAgo: Infinity };
      s.lastSaleAgo = Math.min(s.lastSaleAgo, ago);
      if (ago < windowDays) {
        s.byDay.set(ago, (s.byDay.get(ago) || 0) + qty);
        s.revenue += (Number(i.rate) || 0) * qty;
        s.qty += qty;
        if (i.cost === undefined) s.cost = NaN; else s.cost += Number(i.cost);
      }
      sales.set(id, s);
    });
  });
  return { sales, historyDays: invoices.length ? oldest + 1 : 0 };
};

/** Average per day. Recent 30 days count more, so a rising or falling item is noticed. */
const demand = (byDay, days) => {
  const daily = Array.from({ length: days }, (_, ago) => byDay.get(ago) || 0);
  const all = sum(daily) / days;
  const recentDays = Math.min(30, days);
  const recent = sum(daily.slice(0, recentDays)) / recentDays;
  const perDay = 0.6 * recent + 0.4 * all;
  const sd = Math.sqrt(sum(daily.map(q => (q - all) ** 2)) / days);
  return { perDay, sd };
};

/**
 * @param products  products as returned by GET /products
 * @param invoices  invoices with items as returned by GET /invoices
 * @param onOrder   { productId: qty } already ordered or waiting in the order list
 */
export const analyseStock = (products = [], invoices = [], onOrder = {}, options = {}, now = new Date()) => {
  const o = { ...DEFAULTS, ...options };
  const { sales, historyDays } = collectSales(invoices, startOfDay(now), o.windowDays);
  const days = Math.max(7, Math.min(o.windowDays, historyDays)); // at least a week, or one busy day looks like a trend

  const rows = products.map(p => {
    const s = sales.get(p.id) || { byDay: new Map(), revenue: 0, cost: 0, qty: 0, lastSaleAgo: Infinity };
    const { perDay, sd } = demand(s.byDay, days);
    const meta     = readStockMeta(p);
    const stock    = Number(p.stock) || 0;
    const usable   = sellableStock(p);                         // expired goods cannot cover any demand
    const cost     = Number(p.purchasePrice) || 0;
    const min      = Number(p.minQuantity) || 0;
    const max      = Number(p.maxQuantity) || 0;
    const lead     = meta.leadDays || o.leadDays;
    const ordered  = Number(onOrder[p.id]) || 0;
    const safety   = Z * sd * Math.sqrt(lead);
    const reorderAt = Math.max(min, Math.ceil(perDay * lead + safety));
    const wholeStock = usable + ordered;

    let target = Math.max(perDay * (lead + o.coverDays) + safety, perDay > 0 || min > 0 ? reorderAt : 0);
    if (perDay === 0 && min > 0) target = max || min * 2;      // no sales yet: fall back to the shop's own limits
    if (max > 0) target = Math.min(target, max);               // never above the shelf capacity
    // "Dead" needs enough bill history to be sure, and a product that has had time to sell
    const addedAt = new Date(p.createdAt).getTime();
    const isNew = Number.isFinite(addedAt) && startOfDay(now) - addedAt < o.deadDays * DAY;
    const dead = stock > 0 && !isNew && historyDays >= o.deadDays && s.lastSaleAgo >= o.deadDays;
    const needsOrder = !dead && reorderAt > 0 && wholeStock <= reorderAt; // don't buy more of what isn't selling
    const orderQty   = needsOrder ? Math.max(0, Math.ceil(target - wholeStock - 1e-9)) : 0;

    const daysLeft = perDay > 0 ? usable / perDay : null;
    const expiresIn = daysToExpiry(p, now);
    const expiryLoss = expiresIn === null || expiresIn > o.expiryDays ? 0
      : Math.max(0, stock - perDay * Math.max(0, expiresIn + 1));
    const overstock = !dead && daysLeft !== null && daysLeft > o.overstockDays;

    const status = usable <= 0 && (perDay > 0 || min > 0) ? 'OUT'
      : needsOrder ? 'REORDER' : dead ? 'DEAD' : overstock ? 'OVERSTOCK' : 'OK';

    return {
      product: p, meta, stock, perDay, daysLeft, reorderAt, orderQty, ordered, status, dead, overstock,
      expiresIn, expiryLoss, soldQty: s.qty, revenue: s.revenue, lastSaleAgo: s.lastSaleAgo,
      profit: s.revenue - (Number.isFinite(s.cost) ? s.cost : cost * s.qty), value: Math.max(0, stock) * cost, lowData: s.byDay.size < 3,
    };
  });

  // ABC: A = items making the first 80% of sales, B = next 15%, C = the rest
  const total = sum(rows.map(r => r.revenue));
  let run = 0;
  [...rows].sort((a, b) => b.revenue - a.revenue).forEach(r => {
    r.abc = total === 0 || r.revenue === 0 ? 'C' : run < 0.8 * total ? 'A' : run < 0.95 * total ? 'B' : 'C';
    run += r.revenue;
  });

  return { rows, historyDays, days };
};

/**
 * Batches that end within `within` days, and how much of each will probably be left:
 * the batch that ends first is sold first, at the usual speed.
 */
export const expiringBatches = (rows, within = DEFAULTS.expiryDays, now = new Date()) => rows.flatMap(r => {
  const batches = (r.product.batches || []).filter(b => b.expiryDate && b.quantity > 0).sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  let sold = 0;
  return batches.map(b => {
    const [y, m, d] = b.expiryDate.split('-').map(Number);
    const days = Math.round((new Date(y, m - 1, d) - startOfDay(now)) / DAY);
    const use = Math.min(Number(b.quantity), Math.max(0, r.perDay * Math.max(0, days + 1) - sold));
    sold += use;
    const left = Number(b.quantity) - use;
    return { ...r, key: b.id, batch: b, expiresIn: days, qty: Number(b.quantity), left, loss: left * Number(b.cost ?? r.product.purchasePrice ?? 0) };
  }).filter(b => b.expiresIn <= within);
}).sort((a, b) => a.expiresIn - b.expiresIn);
