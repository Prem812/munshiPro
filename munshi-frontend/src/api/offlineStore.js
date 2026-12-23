import { openDB } from 'idb';
import { getUser } from '../utils/session';

const QUEUE_KEY = 'munshi_offline_queue';
const CACHE_KEY = 'munshi_data_cache';

export const getQueue = () => {
  try { return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]'); }
  catch { return []; }
};

export const QUEUE_EVENT = 'munshi:queue-changed';

/** Returns false when the browser could not store the queue (storage full/blocked). */
export const saveQueue = (queue) => {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
    window.dispatchEvent(new CustomEvent(QUEUE_EVENT));
    return true;
  } catch { return false; }
};

/** Items queued by the logged-in user (a shared counter PC can hold another login's bills). */
export const getMyQueue = () => {
  const userId = getUser().id;
  return getQueue().filter(i => !i.userId || i.userId === userId);
};

export const updateQueueItem = (id, patch) =>
  saveQueue(getQueue().map(i => (i.id === id ? { ...i, ...patch } : i)));

/**
 * Older builds stored offline bills under `pending_sync`, which nothing ever read,
 * so those bills never reached the server. Bring them into the queue, but only for
 * review: the shop may have re-entered some by hand since.
 */
export const importLegacyPendingBills = () => {
  try {
    const old = JSON.parse(localStorage.getItem('pending_sync') || '[]');
    if (!Array.isArray(old) || !old.length) return 0;
    const queue = getQueue();
    const seen  = new Set(queue.map(i => i.id));
    const items = old
      .filter(b => b?.payload && !seen.has(`legacy_${b.id}`))
      .map(b => ({
        id: `legacy_${b.id}`, type: 'INVOICE', method: 'post', endpoint: '', payload: b.payload,
        label: b.customerName || b.payload.customerName, createdAt: b.date, retries: 0,
        status: 'failed', lastError: 'Purana offline bill. Pehle check karein ki ye dobara to nahi bana.',
      }));
    if (!saveQueue([...queue, ...items])) return 0;
    localStorage.removeItem('pending_sync');
    return items.length;
  } catch { return 0; }
};

/** Queue an offline action. Returns its id, or null if it could not be stored. */
export const enqueue = (type, payload, endpoint = '', label = '') => {
  const queue = getQueue();
  const item  = {
    id:        `${type.toLowerCase()}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    type,
    method:    'post',
    endpoint,
    payload,
    label,
    userId:    getUser().id,
    createdAt: new Date().toISOString(),
    retries:   0,
  };
  queue.push(item);
  return saveQueue(queue) ? item.id : null;
};

export const removeFromQueue = (id) => {
  const queue = getQueue().filter(item => item.id !== id);
  saveQueue(queue);
};

export const getQueueByType = (type) => getQueue().filter(i => i.type === type);
export const countPending = () => getQueue().length;

export const setCache = (key, data) => {
  try {
    const cache = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
    cache[key]  = { data, cachedAt: new Date().toISOString() };
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {}
};

export const getCache = (key) => {
  try {
    const cache = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
    return cache[key]?.data ?? null;
  } catch { return null; }
};

export const getCacheAge = (key) => {
  try {
    const cache    = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
    const cachedAt = cache[key]?.cachedAt;
    if (!cachedAt) return null;
    return Math.round((Date.now() - new Date(cachedAt).getTime()) / 60000);
  } catch { return null; }
};

export const cacheCoupons     = (coupons) => setCache('coupons', coupons);
export const getCachedCoupons = ()        => getCache('coupons') || [];

export const validateCouponOffline = (code, orderTotal, customerType, customerState) => {
  const coupons = getCachedCoupons();
  const now     = new Date();

  const coupon = coupons.find(c =>
    c.code === code.toUpperCase() &&
    c.isActive &&
    new Date(c.validUntil) > now
  );

  if (!coupon) return { valid: false, message: 'Coupon not found or expired' };
  if (orderTotal < (coupon.minOrderValue || 0)) {
    return { valid: false, message: `Min order ₹${coupon.minOrderValue} required` };
  }
  if (coupon.applicableFor && coupon.applicableFor !== customerType) {
    return { valid: false, message: `Coupon only for ${coupon.applicableFor} customers` };
  }
  if (coupon.applicableState && coupon.applicableState !== customerState) {
    return { valid: false, message: `Coupon only valid in ${coupon.applicableState}` };
  }

  const discount = coupon.discountType === 'FLAT'
    ? Math.min(coupon.discountValue, orderTotal)
    : (orderTotal * coupon.discountValue) / 100;

  return { valid: true, coupon, discount: Math.round(discount * 100) / 100 };
};

export const cacheProducts    = (products) => setCache('products', products);
export const getCachedProducts = ()         => getCache('products') || [];

export const getCachedProductsWithPendingEdits = () => {
  let products = [...getCachedProducts()];
  const queue  = getQueue();

  for (const item of queue) {
    if (item.type === 'PRODUCT_ADD') {
      const optimistic = {
        ...item.payload,
        id:         item.id,
        _pending:   true,
        _pendingId: item.id,
      };
      if (!products.find(p => p._pendingId === item.id)) {
        products = [optimistic, ...products];
      }
    } else if (item.type === 'PRODUCT_EDIT' || item.type === 'STOCK_ADJUST') {
      products = products.map(p => {
        if (!item.endpoint?.includes(p.id)) return p;
        return { ...p, ...item.payload, _hasPendingEdit: true };
      });
    }
  }
  return products;
};

const DB_NAME       = 'munshi_idb';
const PRODUCT_STORE = 'products';
const DB_VERSION    = 1;

const getDb = () => openDB(DB_NAME, DB_VERSION, {
  upgrade(db) {
    if (!db.objectStoreNames.contains(PRODUCT_STORE)) {
      const ps = db.createObjectStore(PRODUCT_STORE, { keyPath: 'id' });
      ps.createIndex('name',    'name');
      ps.createIndex('sku',     'sku');
      ps.createIndex('barcode', 'barcode');
    }
  },
});

export async function syncProductCache(products) {
  try {
    const db = await getDb();
    const tx = db.transaction(PRODUCT_STORE, 'readwrite');
    await tx.store.clear();
    for (const p of products) await tx.store.put(p);
    await tx.done;
  } catch (e) {
    cacheProducts(products);
  }
}

export async function searchOfflineProducts(query) {
  try {
    const db  = await getDb();
    const all = await db.getAll(PRODUCT_STORE);
    if (!all.length) return getCachedProducts().slice(0, 50);
    if (!query?.trim()) return all.slice(0, 50);
    const q = query.toLowerCase().trim();
    return all.filter(p =>
      p.name?.toLowerCase().includes(q) ||
      p.sku?.toLowerCase().includes(q)  ||
      p.barcode?.includes(q)
    ).slice(0, 50);
  } catch {
    const all = getCachedProducts();
    if (!query?.trim()) return all.slice(0, 50);
    const q = query.toLowerCase().trim();
    return all.filter(p =>
      p.name?.toLowerCase().includes(q) ||
      p.sku?.toLowerCase().includes(q)  ||
      p.barcode?.includes(q)
    ).slice(0, 50);
  }
}

export async function getOfflineProductById(id) {
  try {
    const db = await getDb();
    return db.get(PRODUCT_STORE, id);
  } catch { return null; }
}