import React from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Receipt, ShoppingBag, ShoppingCart,
  Star, Settings, LogOut, Package2, BookMarked,
} from 'lucide-react';
import api from '../api/axiosConfig';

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

  const handleLogout = async () => {
    try { await api.post('/auth/logout'); } catch {}
    localStorage.removeItem('munshi_token');
    localStorage.removeItem('munshi_user');
    navigate('/');
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Sidebar */}
      <div className="w-60 bg-white border-r border-slate-200 flex flex-col">
        {/* Logo */}
        <div className="h-16 flex items-center px-5 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Package2 className="text-emerald-500" size={24}/>
            <span className="text-lg font-bold text-slate-800">
              munshi<span className="text-emerald-500">Pro</span>
            </span>
          </div>
        </div>

        {/* Badge */}
        <div className="px-4 pt-4 pb-2">
          <div className="flex items-center gap-2 px-3 py-2 bg-emerald-50 text-emerald-700 rounded-xl text-xs font-black">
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
              className={({ isActive }) =>
                `flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-all
                ${isActive
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                }`
              }
            >
              {item.icon}
              <span>{item.name}</span>
            </NavLink>
          ))}
        </div>

        {/* Logout */}
        <div className="p-3 border-t border-slate-100">
          <button onClick={handleLogout} className="flex items-center gap-3 w-full px-4 py-2.5 rounded-xl text-red-400 hover:bg-red-50 hover:text-red-600 transition-all text-sm font-medium" >
            <LogOut size={18}/> Logout
          </button>
        </div>
      </div>

      {/* Main */}
      <div className="flex-1 overflow-auto">
        <div className="max-w-5xl mx-auto px-6 py-6">
          <Outlet />
        </div>
      </div>
    </div>
  );
}