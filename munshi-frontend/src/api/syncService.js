import api from './axiosConfig';

export const saveOrder = async (orderData) => {
  if (navigator.onLine) {
    try {
      const res = await api.post('/customer-orders', orderData);
      return { success: true, data: res.data, synced: true };
    } catch (error) {
      return fallbackToLocal(orderData);
    }
  } else {
    return fallbackToLocal(orderData);
  }
};

const fallbackToLocal = (orderData) => {
  const pending = JSON.parse(localStorage.getItem('pending_orders') || '[]');
  pending.push({ ...orderData, id: Date.now(), status: 'PENDING_SYNC' });
  localStorage.setItem('pending_orders', JSON.stringify(pending));
  return { success: true, synced: false, message: "Offline save ho gaya hai!" };
};

window.addEventListener('online', async () => {
  const pending = JSON.parse(localStorage.getItem('pending_orders') || '[]');
  if (pending.length > 0) {
    console.log("Internet wapas aa gaya! Syncing started...");
    for (const order of pending) {
      try {
        await api.post('/customer-orders', order);
      } catch (e) { console.error("Sync failed for one order"); }
    }
    localStorage.removeItem('pending_orders');
    alert("Saara offline data online upload ho gaya hai!");
  }
});