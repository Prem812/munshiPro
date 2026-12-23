import React, { useState, useEffect, useRef } from 'react';
import { NavLink, useNavigate }                from 'react-router-dom';
import { useQuery, useQueryClient }            from '@tanstack/react-query';
import {
  Brain, LayoutDashboard, Receipt, Package, Users, Settings, LogOut, Package2,
  Tag, LifeBuoy, PackageSearch, Truck, BarChart, ShoppingCart, WalletCards,
  UserCog, Shield, FileText, ScanLine, ArrowLeftRight, Star,
  Bell, X, Moon, Sun, Lock, Zap, AlertTriangle, BookMarked,
} from 'lucide-react';
import api from '../api/axiosConfig';
import { clearSession } from '../utils/session';
import { useDarkMode }    from '../hooks/useDarkMode';
import { useEntitlement } from '../hooks/useEntitlement';

const FEATURE_PLAN = {
  canUseAI:              'PRO',
  canUseMultiStore:      'PRO',
  canUseEInvoice:        'STARTER',
  canUseLoyalty:         'STARTER',
  canUseTally:           'PRO',
  canUseAdvancedReports: 'STARTER',
  canUseMarketing:       'PRO',
  canUseBookings:        'STARTER',
  canViewAuditLogs:      'STARTER',
};

const PLAN_BADGE_COLORS = {
  STARTER:    'bg-blue-500/20 text-blue-300',
  PRO:        'bg-violet-500/20 text-violet-300',
  ENTERPRISE: 'bg-amber-500/20 text-amber-300',
};

const ALL_MENU_ITEMS = [
  { name: 'Dashboard',          icon: <LayoutDashboard size={20}/>, path: '/dashboard',       permKey: 'canViewDashboard',   adminOnly: false, feature: null              },
  { name: 'Billing / POS',      icon: <Receipt size={20}/>,        path: '/billing',          permKey: 'canBill',            adminOnly: false, feature: null              },
  { name: 'Quotation / Challan', icon: <FileText size={20}/>,      path: '/documents',        permKey: 'canBill',            adminOnly: false, feature: null              },
  { name: 'Udhaar Khata',       icon: <WalletCards size={20}/>,    path: '/dues',             permKey: 'canBill',            adminOnly: false, feature: null              },
  { name: 'Inventory',          icon: <Package size={20}/>,        path: '/inventory',        permKey: 'canViewInventory',   adminOnly: false, feature: null              },
  { name: 'Smart Inventory',    icon: <Brain size={20}/>,          path: '/smart-inventory',  permKey: null,                 adminOnly: true,  feature: null              },
  { name: 'Stock Movements',    icon: <ArrowLeftRight size={20}/>, path: '/stock-movements',  permKey: 'canViewInventory',   adminOnly: false, feature: null              },
  { name: 'Barcodes & Labels',  icon: <ScanLine size={20}/>,       path: '/barcodes',         permKey: 'canViewInventory',   adminOnly: false, feature: null              },
  { name: 'Customers',          icon: <Users size={20}/>,          path: '/customers',        permKey: 'canViewCustomers',   adminOnly: false, feature: null              },
  { name: 'Online Orders',      icon: <PackageSearch size={20}/>,  path: '/orders',           permKey: 'canViewOrders',      adminOnly: false, feature: null              },
  { name: 'Advance Bookings',   icon: <BookMarked size={20}/>,     path: '/bookings',         permKey: null,                 adminOnly: true,  feature: 'canUseBookings'  },
  { name: 'Coupons & Offers',   icon: <Tag size={20}/>,            path: '/coupons',          permKey: 'canManageCoupons',   adminOnly: false, feature: null              },
  { name: 'Purchases (Inward)', icon: <Truck size={20}/>,          path: '/purchases',        permKey: 'canManagePurchases', adminOnly: false, feature: null              },
  { name: 'Expense Tracker',    icon: <WalletCards size={20}/>,    path: '/expenses',         permKey: 'canManageExpenses',  adminOnly: false, feature: null              },
  { name: 'Auto Order List',    icon: <ShoppingCart size={20}/>,   path: '/order-list',       permKey: null,                 adminOnly: true,  feature: null              },
  { name: 'Reports (CA)',       icon: <BarChart size={20}/>,       path: '/reports',          permKey: 'canViewReports',     adminOnly: true , feature: 'canUseAdvancedReports' },
  { name: 'GST Returns',        icon: <FileText size={20}/>,       path: '/gst-return',       permKey: null,                 adminOnly: true,  feature: null              },
  { name: 'E-Invoice & EWB',    icon: <FileText size={20}/>,       path: '/e-invoice',        permKey: null,                 adminOnly: true,  feature: 'canUseEInvoice'  },
  { name: 'Tally Export',       icon: <FileText size={20}/>,       path: '/tally-export',     permKey: null,                 adminOnly: true,  feature: 'canUseTally'     },
  { name: 'Staff & Salary',     icon: <UserCog size={20}/>,        path: '/employees',        permKey: null,                 adminOnly: true,  feature: null              },
  { name: 'Loyalty Program',    icon: <Star size={20}/>,           path: '/loyalty',          permKey: null,                 adminOnly: true,  feature: 'canUseLoyalty'   },
  { name: 'Multi-Store',        icon: <Package2 size={20}/>,       path: '/multi-store',      permKey: null,                 adminOnly: true,  feature: 'canUseMultiStore'},
  { name: 'AI Features',        icon: <Zap size={20}/>,            path: '/ai-features',      permKey: null,                 adminOnly: true,  feature: 'canUseAI'        },
  { name: 'Audit Logs',         icon: <Shield size={20}/>,         path: '/audit-logs',       permKey: null,                 adminOnly: true,  feature: 'canViewAuditLogs'},
  { name: 'Help & Support',     icon: <LifeBuoy size={20}/>,       path: '/support',          permKey: null,                 adminOnly: false, feature: null              },
  { name: 'Settings',           icon: <Settings size={20}/>,       path: '/settings',         permKey: null,                 adminOnly: true,  feature: null              },
];

const Sidebar = () => {
  const navigate  = useNavigate();
  const qc        = useQueryClient();
  const { isDark, toggle: toggleDark } = useDarkMode();
  const { can, planName, daysRemaining, isExpired, isFree } = useEntitlement();

  const user       = JSON.parse(localStorage.getItem('munshi_user') || '{}');
  const isAdmin    = user.role === 'ADMIN';
  const isEmployee = user.role === 'EMPLOYEE';

  const [perms,    setPerms]    = useState(null);
  const [showBell, setShowBell] = useState(false);
  const bellRef                 = useRef(null);

  useEffect(() => {
    if (isEmployee) {
      api.get('/employees/my-permissions')
        .then(res => setPerms(res.data))
        .catch(() => setPerms({}));
    }
  }, [isEmployee]);

  const { data: notifData } = useQuery({
    queryKey:        ['notif-unread'],
    queryFn:         () => api.get('/notifications/unread').then(r => r.data),
    refetchInterval: 30000,
    staleTime:       0,
    enabled:         isAdmin || isEmployee,
  });

  useEffect(() => {
    const handler = (e) => {
      if (bellRef.current && !bellRef.current.contains(e.target)) setShowBell(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const markRead    = async (id) => { await api.put(`/notifications/${id}/read`); qc.invalidateQueries({ queryKey: ['notif-unread'] }); };
  const markAllRead = async ()   => { await api.put('/notifications/read-all');  qc.invalidateQueries({ queryKey: ['notif-unread'] }); setShowBell(false); };
  const getNotifDot = (type) => ({ LOW_STOCK: 'bg-amber-500', NEW_ORDER: 'bg-blue-500', SALARY: 'bg-green-500' }[type] || 'bg-slate-400');

  const visibleItems = ALL_MENU_ITEMS.filter(item => {
    if (isAdmin)    return true;
    if (isEmployee) {
      if (item.adminOnly) return false;
      if (!item.permKey)  return true;
      if (!perms)         return false;
      return !!perms[item.permKey];
    }
    return false;
  });

  const handleLogout = async () => {
    try { await api.post('/auth/logout'); } catch {}
    clearSession();
    navigate('/');
  };

  // ── Plan status bar color ───────────────────────────────────────────────
  const planBarClass = isExpired     ? 'bg-red-900/40 text-red-300 border-red-800/50'
                     : isFree        ? 'bg-slate-700/50 text-slate-400 border-slate-700'
                     : daysRemaining <= 7 ? 'bg-amber-900/40 text-amber-300 border-amber-800/50'
                     : 'bg-emerald-900/40 text-emerald-300 border-emerald-800/50';

  return (
    <div className="w-64 bg-slate-900 text-slate-300 flex flex-col min-h-screen">

      {/* Logo + Bell */}
      <div className="h-16 flex items-center justify-between px-4 border-b border-slate-800 flex-shrink-0">
        <div className="flex items-center gap-2 text-white">
          <Package2 className="text-blue-500" size={26}/>
          <span className="text-xl font-bold tracking-wide">
            munshi<span className="text-blue-500">Pro</span>
          </span>
        </div>

        <div className="relative" ref={bellRef}>
          <button
            onClick={() => setShowBell(v => !v)}
            className="relative p-1.5 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
          >
            <Bell size={18}/>
            {(notifData?.count || 0) > 0 && (
              <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[9px] font-black w-4 h-4 rounded-full flex items-center justify-center">
                {notifData.count > 9 ? '9+' : notifData.count}
              </span>
            )}
          </button>

          {showBell && (
            <div className="absolute left-0 top-10 w-80 bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50">
                <span className="font-black text-slate-800 text-sm">Notifications</span>
                <div className="flex items-center gap-2">
                  {(notifData?.count || 0) > 0 && (
                    <button onClick={markAllRead} className="text-[11px] text-blue-600 font-bold hover:underline">Sab read karo</button>
                  )}
                  <button onClick={() => setShowBell(false)}><X size={14} className="text-slate-400"/></button>
                </div>
              </div>
              <div className="max-h-72 overflow-y-auto">
                {!notifData?.notifications?.length ? (
                  <div className="py-10 text-center"><p className="text-2xl mb-2">🎉</p><p className="text-slate-400 text-sm">Koi notification nahi</p></div>
                ) : (
                  notifData.notifications.map(n => (
                    <div key={n.id} onClick={() => markRead(n.id)} className="px-4 py-3 border-b border-slate-50 hover:bg-blue-50 cursor-pointer">
                      <div className="flex items-start gap-2.5">
                        <div className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${getNotifDot(n.type)}`}/>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold text-slate-800 leading-tight">{n.title}</p>
                          <p className="text-xs text-slate-500 mt-0.5">{n.body}</p>
                          <p className="text-[10px] text-slate-400 mt-1">{new Date(n.createdAt).toLocaleString('hi-IN',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})}</p>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Role Badge */}
      <div className="px-4 pt-4 pb-2">
        <div className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-black ${isAdmin ? 'bg-blue-900/50 text-blue-300' : 'bg-amber-900/40 text-amber-300'}`}>
          <Shield size={13}/>
          <span className="truncate flex-1">{user.name || (isAdmin ? 'Admin' : 'Employee')}</span>
          <span className={`px-1.5 py-0.5 rounded-md text-[9px] uppercase tracking-wider flex-shrink-0 ${isAdmin ? 'bg-blue-600 text-white' : 'bg-amber-600 text-white'}`}>
            {isAdmin ? 'Admin' : 'Staff'}
          </span>
        </div>
      </div>

      {/* Plan status pill (admin only) */}
      {isAdmin && (
        <div className="px-4 pb-2">
          <button
            onClick={() => navigate('/subscription')}
            className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold border transition-colors hover:opacity-80 ${planBarClass}`}
          >
            {isExpired ? <AlertTriangle size={12}/> : isFree ? <Lock size={12}/> : <Star size={12}/>}
            <span className="flex-1 text-left truncate">
              {isExpired     ? 'Plan Expired — Renew Now'
               : isFree      ? 'Free Plan — Upgrade'
               : daysRemaining <= 7 ? `${daysRemaining}d left — Renew Soon`
               : `${planName} Plan — ${daysRemaining}d left`}
            </span>
            <Zap size={11}/>
          </button>
        </div>
      )}

      {/* Menu */}
      <div className="flex-1 py-2 flex flex-col gap-0.5 px-3 overflow-y-auto custom-scrollbar">
        {isEmployee && !perms ? (
          <p className="text-center text-slate-500 text-xs py-6">Loading access...</p>
        ) : (
          visibleItems.map(item => {
            const isLocked = isAdmin && item.feature && !can(item.feature);
            const requiredPlan = isLocked ? FEATURE_PLAN[item.feature] : null;

            if (isLocked) {
              return (
                <button
                  key={item.name}
                  onClick={() => navigate('/subscription')}
                  className="flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all text-sm font-medium text-slate-600 hover:bg-slate-800 hover:text-slate-400 w-full text-left opacity-60"
                  title={`${requiredPlan} plan mein available`}
                >
                  {item.icon}
                  <span className="flex-1">{item.name}</span>
                  <div className="flex items-center gap-1">
                    <span className={`text-[8px] font-black px-1.5 py-0.5 rounded uppercase ${PLAN_BADGE_COLORS[requiredPlan] || PLAN_BADGE_COLORS['PRO']}`}>
                      {requiredPlan}
                    </span>
                    <Lock size={10} className="text-slate-600"/>
                  </div>
                </button>
              );
            }

            return (
              <NavLink
                key={item.name}
                to={item.path}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all text-sm font-medium
                  ${isActive
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-900/30'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                  }`
                }
              >
                {item.icon}
                <span className="flex-1">{item.name}</span>
              </NavLink>
            );
          })
        )}
      </div>

      {/* Bottom */}
      <div className="p-3 border-t border-slate-800 flex-shrink-0 space-y-1">
        <button onClick={toggleDark} className="flex items-center gap-3 w-full px-4 py-2.5 rounded-xl text-slate-400 hover:bg-slate-800 hover:text-white transition-all text-sm font-medium">
          {isDark ? <Sun size={18}/> : <Moon size={18}/>}
          <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
        </button>
        <button onClick={handleLogout} className="flex items-center gap-3 w-full px-4 py-2.5 rounded-xl text-red-400 hover:bg-slate-800 hover:text-red-300 transition-all text-sm font-medium">
          <LogOut size={18}/><span>Logout</span>
        </button>
      </div>
    </div>
  );
};

export default Sidebar;