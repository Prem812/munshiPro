import React from 'react';
import { NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Receipt, ShoppingBag, ShoppingCart,
  Star, Settings, LogOut, Package2, BookMarked, Moon, Sun,
} from 'lucide-react';
import api from '../api/axiosConfig';
import ErrorBoundary from './ErrorBoundary';
import { clearSession, getToken, getUser, homePath } from '../utils/session';
import { useDarkMode } from '../hooks/useDarkMode';

const NAV_ITEMS = [
  { name: 'Dashboard',  icon: <LayoutDashboard size={20}/>, path: '/customer-dashboard' },
  { name: 'My Bills',   icon: <Receipt size={20}/>,         path: '/customer/bills'     },
  { name: 'Order Now',  icon: <ShoppingBag size={20}/>,     path: '/customer/cart'      },
  { name: 'My Orders',  icon: <ShoppingCart size={20}/>,    path: '/customer/orders'    },
  { name: 'Bookings',   icon: <BookMarked size={20}/>,      path: '/customer/bookings'  }, // ← NEW
  { name: 'Rewards',    icon: <Star size={20}/>,            path: '/customer/loyalty'   },
  { name: 'Settings',   icon: <Settings size={20}/>,        path: '/customer/settings'  },
];


export default function CustomerLayout() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { isDark, toggle } = useDarkMode();

  const handleLogout = async () => {
    try { await api.post('/auth/logout'); } catch {}
    clearSession();
    navigate('/');
  };

  if (!getToken() || getUser().role !== 'CUSTOMER') return <Navigate to={getToken() ? homePath() : '/'} replace/>;

  return (
    <div className="flex h-screen bg-slate-50 dark:bg-slate-950">
      {/* Sidebar */}
      <div className="w-16 sm:w-60 flex-shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col">
        {/* Logo */}
        <div className="h-16 flex items-center px-5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Package2 className="text-emerald-500" size={24}/>
            <span className="hidden sm:inline text-lg font-bold text-slate-800 dark:text-slate-100">
              munshi<span className="text-emerald-500">Pro</span>
            </span>
          </div>
        </div>

        {/* Badge */}
        <div className="hidden sm:block px-4 pt-4 pb-2">
          <div className="flex items-center gap-2 px-3 py-2 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 rounded-xl text-xs font-black">
            <Star size={13} className="text-emerald-500"/>
            <span>Customer Portal</span>
          </div>
        </div>

        {/* Nav */}
        <div className="flex-1 px-3 py-2 space-y-0.5 overflow-y-auto">
          {NAV_ITEMS.map(item => (
            <NavLink
              key={item.name}
              to={item.path}
              title={item.name}
              className={({ isActive }) =>
                `flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-all
                ${isActive
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100'
                }`
              }
            >
              {item.icon}
              <span className="hidden sm:inline">{item.name}</span>
            </NavLink>
          ))}
        </div>

        {/* Logout */}
        <div className="p-3 border-t border-slate-100 dark:border-slate-800">
          <button onClick={toggle} title={isDark ? 'Light mode' : 'Dark mode'} className="flex items-center gap-3 w-full px-4 py-2.5 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all text-sm font-medium">
            {isDark ? <Sun size={18}/> : <Moon size={18}/>} <span className="hidden sm:inline">{isDark ? 'Light Mode' : 'Dark Mode'}</span>
          </button>
          <button onClick={handleLogout} className="flex items-center gap-3 w-full px-4 py-2.5 rounded-xl text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 hover:text-red-600 transition-all text-sm font-medium" >
            <LogOut size={18}/> <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </div>

      {/* Main */}
      <div className="flex-1 overflow-auto">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 py-6">
          <ErrorBoundary key={pathname}><Outlet /></ErrorBoundary>
        </div>
      </div>
    </div>
  );
}