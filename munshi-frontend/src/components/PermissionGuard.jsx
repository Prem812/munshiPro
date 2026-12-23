import React from 'react';
import { Navigate } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';

const AccessDenied = ({ permName }) => (
  <div className="flex flex-col items-center justify-center min-h-[70vh] text-center p-10">
    <div className="w-20 h-20 bg-red-100 dark:bg-red-900/30 rounded-3xl flex items-center justify-center mx-auto mb-6">
      <ShieldAlert size={36} className="text-red-500" />
    </div>
    <h1 className="text-2xl font-black text-slate-800 dark:text-slate-100 mb-2">Access Denied</h1>
    <p className="text-slate-500 dark:text-slate-400 text-sm max-w-sm leading-relaxed mb-2">
      Aapke paas is page ko dekhne ki permission nahi hai.
    </p>
    {permName && (
      <p className="text-xs text-slate-400 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-lg font-mono mb-6">
        Required: <strong>{permName}</strong>
      </p>
    )}
    <button
      onClick={() => window.history.back()}
      className="flex items-center gap-2 bg-slate-800 text-white px-6 py-2.5 rounded-xl font-bold text-sm"
    >
      <ArrowLeft size={15} /> Go Back
    </button>
  </div>
);

const PermissionGuard = ({ children, perm, adminOnly = false }) => {
  const user  = JSON.parse(localStorage.getItem('munshi_user') || '{}');
  const token = localStorage.getItem('munshi_token');

  // Not logged in → send to login
  if (!token || !user?.role) return <Navigate to="/" replace />;

  // ADMIN and SUPERADMIN always pass through — they have full access
  if (user.role === 'ADMIN' || user.role === 'SUPERADMIN') return children;

  // EMPLOYEE checks
  if (user.role === 'EMPLOYEE') {
    // Admin-only pages (Settings, Employees, Reports etc.) — employees NEVER get in
    if (adminOnly) return <AccessDenied permName="Admin Only" />;

    // No specific permission required (e.g. Support page) — allow
    if (!perm) return children;

    // Check stored permissions
    // permissions are stored in localStorage during login (from auth.service.ts)
    const perms = user.permissions || {};
    if (!perms[perm]) {
      return <AccessDenied permName={perm} />;
    }

    return children;
  }

  // Any other role (CUSTOMER hitting admin route) — redirect to login
  return <Navigate to="/" replace />;
};

export default PermissionGuard;