import { openDB } from 'idb';

const QUEUE_KEY = 'munshi_offline_queue';
const CACHE_KEY = 'munshi_data_cache';

export const getQueue = () => {
  try { return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]'); }
  catch { return []; }
};

export const saveQueue = (queue) => {
  try { localStorage.setItem(QUEUE_KEY, JSON.stringify(queue)); }
  catch {}
};

export const enqueue = (type, payload, endpoint = '') => {
  const queue = getQueue();
  const item  = {
    id:        `${type.toLowerCase()}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    type,
    method:    'post',
    endpoint,
    payload,
    createdAt: new Date().toISOString(),
    retries:   0,
  };
  queue.push(item);
  saveQueue(queue);
  return item.id;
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
  if (orderTotal < coupon.minOrderValue) {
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