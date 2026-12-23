import React from 'react';
import Sidebar from './Sidebar';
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

const Layout = () => {
  const token    = localStorage.getItem('munshi_token');
  const location = useLocation();
  const user     = JSON.parse(localStorage.getItem('munshi_user') || '{}');

  if (!token) return <Navigate to="/" replace />;

  const pageTitle = PAGE_TITLES[location.pathname] || 'munshiPro';
  const initial   = (user.name || user.firmName || 'U').charAt(0).toUpperCase();

  return (
    <div className="flex h-screen bg-slate-50 dark:bg-slate-950 font-sans overflow-hidden">
      {/* Sidebar */}
      <Sidebar />

      {/* Main content */}
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        {/* Top header */}
        <header className="h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center px-4 sm:px-6 justify-between flex-shrink-0 shadow-sm">
          <h2 className="text-base font-bold text-slate-800 dark:text-slate-100 truncate">
            {pageTitle}
          </h2>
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
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default Layout;