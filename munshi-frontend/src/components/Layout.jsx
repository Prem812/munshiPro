import React, { useEffect, useState } from 'react';
import { Menu } from 'lucide-react';
import Sidebar from './Sidebar';
import ErrorBoundary from './ErrorBoundary';
import { Outlet, Navigate, useLocation } from 'react-router-dom';

const PAGE_TITLES = {
  '/dashboard':      'Dashboard',
  '/billing':        'Billing / POS',
  '/inventory':      'Inventory',
  '/stock-movements':'Stock Movements',
  '/barcodes':       'Barcodes & Labels',
  '/customers':      'Customers',
  '/orders':         'Online Orders',
  '/bookings':       'Advance Bookings',
  '/coupons':        'Coupons & Offers',
  '/purchases':      'Purchases',
  '/expenses':       'Expenses',
  '/order-list':     'Auto Order List',
  '/smart-inventory': 'Smart Inventory',
  '/documents':      'Quotation / Challan',
  '/dues':           'Udhaar Khata',
  '/reports':        'Reports',
  '/gst-return':     'GST Returns',
  '/e-invoice':      'E-Invoice & EWB',
  '/tally-export':   'Tally Export',
  '/employees':      'Staff & Salary',
  '/loyalty':        'Loyalty Program',
  '/multi-store':    'Multi-Store',
  '/ai-features':    'AI Features',
  '/audit-logs':     'Audit Logs',
  '/support':        'Help & Support',
  '/settings':       'Settings',
  '/subscription':   'Subscription',
};

const WIDE = '(min-width: 1024px)';
const useWideScreen = () => {
  const [wide, setWide] = useState(() => window.matchMedia(WIDE).matches);
  useEffect(() => {
    const mq = window.matchMedia(WIDE);
    const on = () => setWide(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return wide;
};

const Layout = () => {
  const token    = localStorage.getItem('munshi_token');
  const location = useLocation();
  const user     = JSON.parse(localStorage.getItem('munshi_user') || '{}');

  // Below the lg breakpoint the sidebar is a drawer, so the page gets the full width
  const [menuOpen, setMenuOpen] = useState(false);
  const wide = useWideScreen();

  if (!token) return <Navigate to="/" replace />;
  if (user.role === 'CUSTOMER') return <Navigate to="/customer-dashboard" replace />;

  const pageTitle = PAGE_TITLES[location.pathname] || 'munshiPro';
  const initial   = (user.name || user.firmName || 'U').charAt(0).toUpperCase();

  return (
    <div className="flex h-screen bg-slate-50 dark:bg-slate-950 font-sans overflow-hidden">
      {/* Sidebar */}
      {wide ? <Sidebar /> : menuOpen && (
        <div className="fixed inset-0 z-[60] flex" onClick={() => setMenuOpen(false)}>
          <div className="absolute inset-0 bg-black/60" />
          <div className="relative h-full overflow-y-auto"
            onClick={e => { if (!e.target.closest('a')) e.stopPropagation(); }}>
            <Sidebar />
          </div>
        </div>
      )}

      {/* Main content */}
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        {/* Top header */}
        <header className="h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center px-4 sm:px-6 justify-between flex-shrink-0 shadow-sm">
          <div className="flex items-center gap-2 min-w-0">
            <button onClick={() => setMenuOpen(true)} aria-label="Menu kholein" className="lg:hidden p-1.5 -ml-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">
              <Menu size={22}/>
            </button>
            <h2 className="text-base font-bold text-slate-800 dark:text-slate-100 truncate">
              {pageTitle}
            </h2>
          </div>
          <div className="flex items-center gap-3 flex-shrink-0">
            {user.firmName && (
              <span className="hidden sm:block text-xs font-medium text-slate-500 dark:text-slate-400 truncate max-w-32">
                {user.firmName}
              </span>
            )}
            <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center text-blue-700 dark:text-blue-300 font-bold text-sm flex-shrink-0">
              {initial}
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6">
          <ErrorBoundary key={location.pathname}><Outlet /></ErrorBoundary>
        </main>
      </div>
    </div>
  );
};

export default Layout;