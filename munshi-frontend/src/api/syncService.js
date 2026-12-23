import api from './axiosConfig';

export const saveOrder = async (orderData) => {
  if (navigator.onLine) {
    try {
      const res = await api.post('/customer-orders', orderData);
      return { success: true, data: res.data, synced: true };
    } catch (error) {
      // Only a network failure is "offline"; a rejected order must reach the user
      if (!error.isOffline) throw error;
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
    const failed = [];
    for (const order of pending) {
      try {
        await api.post('/customer-orders', order);
      } catch { failed.push(order); }
    }
    // Keep whatever did not reach the server, so nothing is lost
    if (failed.length) localStorage.setItem('pending_orders', JSON.stringify(failed));
    else localStorage.removeItem('pending_orders');
  }
});