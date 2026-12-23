/** "Rack 1", or "Rack 1 · Godown" as soon as there is more than one store: two stores often both have a "Main" */
export const placeName = (loc, all = []) => {
  const full = all.find(l => l.id === (loc?.id ?? loc?.locationId)) || loc || {};
  const many = new Set(all.map(l => l.storeId)).size > 1;
  return `${full.name || loc?.location?.name || '-'}${many && full.store?.name ? ` · ${full.store.name}` : ''}`;
};
/** Where the server will take the goods from: first expiry first, then oldest stock. Expired goods are skipped. */
export const pickPlan = (batches = [], qty = 0, storeId = '') => {
  const plan = new Map(); let left = qty;
  for (const b of batches) {
    if (left <= 0) break;
    if (b.expired || (storeId && b.storeId !== storeId)) continue;
    const take = Math.min(left, Number(b.quantity)), key = `${b.locationId}|${b.batchNo || ''}`, row = plan.get(key) || { name: b.locationName, batchNo: b.batchNo, take: 0 };
    row.take = Math.round((row.take + take) * 1000) / 1000; plan.set(key, row); left = Math.round((left - take) * 1000) / 1000;
  }
  return { plan: [...plan.values()], short: Math.max(0, left) };
};
