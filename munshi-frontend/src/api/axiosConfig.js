// src/api/axiosConfig.js — REPLACE EXISTING
// Key addition: response interceptor emits DataEvents automatically
// so Dashboard, Customers, Inventory auto-refresh without any manual wiring
import axios from 'axios';
import { emit, EVENTS } from './dataEvents';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000',
});

// ── Request: Attach JWT token ─────────────────────────────────────────────────
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('munshi_token');
    if (token) config.headers['Authorization'] = `Bearer ${token}`;
    return config;
  },
  (error) => Promise.reject(error),
);

// ── Response: Auto-emit data events for key endpoints ────────────────────────
// This is how cross-page connectivity works without passing props/callbacks.
// Every page that needs to react to these actions listens via useDataEvent().
api.interceptors.response.use(
  (response) => {
    const { method, url } = response.config;

    // Invoice created → Dashboard needs new stats, Customers needs refresh
    if (method === 'post' && url?.includes('/invoices') && !url?.includes('/invoices/')) {
      emit(EVENTS.INVOICE_CREATED, {
        invoice:    response.data?.invoice,
        customerId: response.data?.invoice?.partyId,
      });
    }

    // Return processed → Dashboard, Inventory, Customers
    if (method === 'post' && url?.match(/\/invoices\/[^/]+\/return/)) {
      emit(EVENTS.INVOICE_RETURNED, { refundAmount: response.data?.refundAmount });
    }

    // Due payment made
    if (method === 'post' && url?.match(/\/invoices\/[^/]+\/pay/)) {
      emit(EVENTS.INVOICE_PAID, {});
    }

    // Stock in / stock out → Inventory + Dashboard
    if (method === 'post' && (url?.includes('/stock-in') || url?.includes('/stock-out'))) {
      emit(EVENTS.STOCK_CHANGED, {});
    }

    // Purchase created → Inventory + Dashboard
    if (method === 'post' && url?.includes('/purchases')) {
      emit(EVENTS.PURCHASE_CREATED, {});
    }

    return response;
  },
  (error) => {
    // Offline detection
    if (!error.response) {
      return Promise.reject({ isOffline: true, config: error.config });
    }

    // 401 = token expired → logout
    if (error.response?.status === 401) {
      const isLoginPage = window.location.hash === '#/' || window.location.hash === '';
      if (!isLoginPage) {
        localStorage.removeItem('munshi_token');
        localStorage.removeItem('munshi_user');
        window.location.hash = '/';
      }
    }

    return Promise.reject(error);
  },
);

export default api;