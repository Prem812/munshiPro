// src/api/dataEvents.js
// ─────────────────────────────────────────────────────────────────────────────
// Global Event Bus — munshiPro ke saare pages ko ek doosre se connect karta hai
//
// PROBLEM: Billing.jsx, Dashboard.jsx, Customers.jsx — sab alag local state
// rakhte hain. Jab billing mein bill banta hai, Dashboard update nahi hota,
// Customers page update nahi hota.
//
// SOLUTION: CustomEvent dispatch karo jab koi important action ho.
// Pages window par event listen karte hain aur apna data refresh karte hain.
//
// USAGE:
//   EMIT:   import { emit } from '../api/dataEvents';
//           emit('invoice:created', { customerId: '...' });
//
//   LISTEN: import { useDataEvent } from '../api/dataEvents';
//           useDataEvent('invoice:created', () => fetchCustomers());
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect } from 'react';

// ── Emit event ───────────────────────────────────────────────────────────────
export function emit(eventName, detail = {}) {
  try {
    window.dispatchEvent(new CustomEvent(`munshi:${eventName}`, { detail }));
  } catch (e) {
    console.warn('[DataEvents] emit failed:', e);
  }
}

// ── Listen in React component (auto-cleanup on unmount) ──────────────────────
export function useDataEvent(eventName, handler) {
  useEffect(() => {
    const fn = (e) => handler(e.detail);
    window.addEventListener(`munshi:${eventName}`, fn);
    return () => window.removeEventListener(`munshi:${eventName}`, fn);
  }, [eventName, handler]);
}

// ── Named event constants (prevents typos) ───────────────────────────────────
export const EVENTS = {
  INVOICE_CREATED:  'invoice:created',   // Billing → Dashboard, Customers
  INVOICE_RETURNED: 'invoice:returned',  // Return → Dashboard, Inventory
  INVOICE_PAID:     'invoice:paid',      // Pay due → Dashboard
  STOCK_CHANGED:    'stock:changed',     // Any stock change → Inventory, Dashboard
  CUSTOMER_LINKED:  'customer:linked',   // New customer via billing → Customers
  PURCHASE_CREATED: 'purchase:created',  // Purchase inward → Inventory, Dashboard
};