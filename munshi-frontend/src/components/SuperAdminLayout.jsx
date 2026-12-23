// src/components/SuperAdminLayout.jsx
import React, { useState } from 'react';
import { NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Store, LifeBuoy, Settings,
  LogOut, Package2, Clock, Shield, FileText,
  Layers, BarChart3, Users, UserSquare2,
  TrendingDown, Bot, Palette, Menu, X, Moon, Sun,
} from 'lucide-react';
import api from '../api/axiosConfig';
import ErrorBoundary from './ErrorBoundary';
import { clearSession, getToken, getUser, homePath } from '../utils/session';
import { useDarkMode } from '../hooks/useDarkMode';

const SA_ROLE_PERMISSIONS = {
  SA_OWNER:   { label:'Owner',           canCRM:true,  canTickets:true,  canRevenue:true,  canShops:true,  canSettings:true,  canEmployees:true,  canPlans:true,  canAI:true,  canThemes:true  },
  SA_CRM:     { label:'CRM Agent',       canCRM:true,  canTickets:false, canRevenue:false, canShops:false, canSettings:false, canEmployees:false, canPlans:false, canAI:false, canThemes:false },
  SA_SUPPORT: { label:'Support',         canCRM:false, canTickets:true,  canRevenue:false, canShops:false, canSettings:false, canEmployees:false, canPlans:false, canAI:false, canThemes:false },
  SA_FINANCE: { label:'Finance',         canCRM:false, canTickets:false, canRevenue:true,  canShops:true,  canSettings:false, canEmployees:false, canPlans:true,  canAI:false, canThemes:false },
  SA_MANAGER: { label:'Ops Manager',     canCRM:true,  canTickets:true,  canRevenue:true,  canShops:true,  canSettings:false, canEmployees:false, canPlans:false, canAI:false, canThemes:false },
};

const ALL_NAV = [
  { name:'Dashboard',       path:'/superadmin',                    icon:LayoutDashboard, perm:null,           end:true  },
  { name:'Manage Shops',    path:'/superadmin/shops',              icon:Store,           perm:'canShops'             },
  { name:'Demo Accounts',   path:'/superadmin/demo-accounts',      icon:Clock,           perm:'canShops'             },
  { name:'CRM / Leads',     path:'/superadmin/crm',               icon:UserSquare2,     perm:'canCRM'               },
  { name:'Plans',           path:'/superadmin/plans',              icon:Layers,          perm:'canPlans'             },
  { name:'Revenue',         path:'/superadmin/revenue',            icon:BarChart3,       perm:'canRevenue'           },
  { name:'Churn Radar',     path:'/superadmin/churn',              icon:TrendingDown,    perm:'canRevenue'           },
  { name:'AI Control',      path:'/superadmin/ai-control',         icon:Bot,             perm:'canAI'                },
  { name:'Bill Themes',     path:'/superadmin/bill-themes',        icon:Palette,         perm:'canThemes'            },
  { name:'SA Team',         path:'/superadmin/team',               icon:Users,           perm:'canEmployees'         },
  { name:'Tickets',         path:'/superadmin/tickets',            icon:LifeBuoy,        perm:'canTickets'           },
  { name:'GST Returns',     path:'/superadmin/gst-return',         icon:FileText,        perm:null                   },
  { name:'Audit Logs',      path:'/superadmin/audit-logs',         icon:Shield,          perm:null                   },
  { name:'Settings',        path:'/superadmin/SuperAdminSettings', icon:Settings,        perm:'canSettings'          },
];

export default function SuperAdminLayout() {
  const navigate           = useNavigate();
  const { isDark, toggle } = useDarkMode();
  const { pathname }       = useLocation();
  const [sideOpen, setSideOpen] = useState(false);

  const user     = getUser();
  const saRole   = user.saRole || 'SA_OWNER';
  const perms    = SA_ROLE_PERMISSIONS[saRole] || SA_ROLE_PERMISSIONS['SA_OWNER'];
  const roleInfo = SA_ROLE_PERMISSIONS[saRole] || { label: 'Owner' };

  const visibleNav = ALL_NAV.filter(item => !item.perm || perms[item.perm]);

  const handleLogout = async () => {
    try { await api.post('/auth/logout'); } catch {}
    clearSession();
    navigate('/');
  };

  // The server checks every request too; this only keeps people off pages that are not theirs
  if (!getToken() || user.role !== 'SUPERADMIN') return <Navigate to={getToken() ? homePath(user) : '/'} replace/>;
  const current = ALL_NAV.find(item => item.path === pathname);
  if (current?.perm && !perms[current.perm]) return <Navigate to="/superadmin" replace/>;

  // Called as a function, not <SideContent/>: as a component it would remount on every render
  const sideContent = (onNav) => (
    <>
      {/* Logo */}
      <div className="h-14 flex items-center justify-between px-5 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <Package2 className="text-violet-400" size={22}/>
          <div>
            <span className="text-white font-bold text-sm">munshiPro</span>
            <p className="text-violet-400 text-[9px] font-black uppercase tracking-wider">SuperAdmin</p>
          </div>
        </div>
        <button onClick={() => setSideOpen(false)} className="sm:hidden p-1 text-slate-500">
          <X size={18}/>
        </button>
      </div>

      {/* SA role badge */}
      <div className="px-4 pt-3 pb-2">
        <div className="flex items-center gap-2 px-3 py-2 bg-violet-900/40 rounded-xl text-xs font-bold text-violet-300">
          <Shield size={11}/>
          <span className="flex-1 truncate">{user.name || 'SuperAdmin'}</span>
          <span className="bg-violet-600 text-white text-[9px] px-1.5 py-0.5 rounded-md uppercase">
            {roleInfo.label}
          </span>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-2 space-y-0.5 overflow-y-auto">
        {visibleNav.map(item => (
          <NavLink
            key={item.name}
            to={item.path}
            end={item.end}
            onClick={onNav}
            className={({ isActive }) =>
              `flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors
              ${isActive
                ? 'bg-violet-600 text-white shadow-md'
                : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`
            }
          >
            <item.icon size={16}/>
            <span>{item.name}</span>
          </NavLink>
        ))}
      </nav>

      {/* Bottom */}
      <div className="p-3 border-t border-slate-800 space-y-1 flex-shrink-0">
        <button onClick={toggle} className="flex items-center gap-3 w-full px-4 py-2.5 rounded-xl text-slate-400 hover:bg-slate-800 hover:text-white transition-colors text-sm font-medium">
          {isDark ? <Sun size={16}/> : <Moon size={16}/>}
          <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
        </button>
        <button onClick={handleLogout} className="flex items-center gap-3 w-full px-4 py-2.5 rounded-xl text-red-400 hover:bg-slate-800 hover:text-red-300 transition-colors text-sm font-medium">
          <LogOut size={16}/>
          <span>Logout</span>
        </button>
      </div>
    </>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">

      {/* Desktop sidebar */}
      <aside className="hidden sm:flex w-56 bg-slate-900 flex-col flex-shrink-0">
        {sideContent(undefined)}
      </aside>

      {/* Mobile overlay sidebar */}
      {sideOpen && (
        <div className="fixed inset-0 z-40 sm:hidden" onClick={() => setSideOpen(false)}>
          <div className="absolute inset-0 bg-black/60"/>
          <aside className="absolute left-0 top-0 bottom-0 w-56 bg-slate-900 flex flex-col" onClick={e => e.stopPropagation()}>
            {sideContent(() => setSideOpen(false))}
          </aside>
        </div>
      )}

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">

        {/* Mobile top bar */}
        <header className="sm:hidden h-14 bg-slate-900 flex items-center justify-between px-4 flex-shrink-0">
          <button onClick={() => setSideOpen(true)} className="p-1.5 text-slate-400">
            <Menu size={22}/>
          </button>
          <span className="text-white font-bold text-sm">munshiPro SA</span>
          <button onClick={toggle} className="p-1.5 text-slate-400">
            {isDark ? <Sun size={18}/> : <Moon size={18}/>}
          </button>
        </header>

        <main className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6">
          <div className="max-w-6xl mx-auto">
            <ErrorBoundary key={pathname}><Outlet/></ErrorBoundary>
          </div>
        </main>
      </div>
    </div>
  );
}