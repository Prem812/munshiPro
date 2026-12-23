import React, { useState, useEffect, useCallback } from 'react';
import {
  IndianRupee, Package, Users, Receipt, ArrowRight,
  TrendingUp, AlertCircle, Clock, Lock, RefreshCw,
  AlertTriangle, CheckCircle2,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api/axiosConfig';
import { useDataEvent, EVENTS } from '../api/dataEvents';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, Legend,
} from 'recharts';

const COLORS = ['#10B981', '#F59E0B', '#EF4444'];

const Dashboard = () => {
  const navigate   = useNavigate();
  const user       = JSON.parse(localStorage.getItem('munshi_user') || '{}');
  const isEmployee = user.role === 'EMPLOYEE';
  const perms      = user.permissions || {};

  const canBill          = !isEmployee || !!perms.canBill;
  const canViewInventory = !isEmployee || !!perms.canViewInventory;
  const canViewCustomers = !isEmployee || !!perms.canViewCustomers;

  const [isLoading,        setIsLoading]        = useState(true);
  const [isRefreshing,     setIsRefreshing]      = useState(false);
  const [stats,            setStats]            = useState({ totalProducts: 0, totalInvoices: 0, totalSalesMonth: 0, totalDueAmount: 0, lowStockCount: 0 });
  const [recentInvoices,   setRecentInvoices]   = useState([]);
  const [salesTrendData,   setSalesTrendData]   = useState([]);
  const [paymentStatusData,setPaymentStatusData]= useState([]);
  const [lowStockItems,    setLowStockItems]    = useState([]);

  const fetchDashboardData = useCallback(async (isBackground = false) => {
    if (!isBackground) setIsLoading(true);
    else setIsRefreshing(true);

    try {
      const fetches = [
        canBill || !isEmployee ? api.get('/invoices') : Promise.resolve({ data: [] }),
        canViewInventory       ? api.get('/products') : Promise.resolve({ data: [] }),
      ];

      const [invoicesRes, productsRes] = await Promise.all(fetches);
      const invoices = Array.isArray(invoicesRes.data) ? invoicesRes.data : [];
      const products = Array.isArray(productsRes.data) ? productsRes.data : (productsRes.data?.products || []);

      const cm = new Date().getMonth(), cy = new Date().getFullYear();
      let monthSales = 0, totalDue = 0, paidCount = 0, partialCount = 0, unpaidCount = 0;

      invoices.forEach(inv => {
        const d = new Date(inv.date);
        if (d.getMonth() === cm && d.getFullYear() === cy) monthSales += Number(inv.grandTotal || 0);
        totalDue += Number(inv.dueAmount || 0);
        if (inv.paymentStatus === 'PAID')         paidCount++;
        else if (inv.paymentStatus === 'PARTIAL')  partialCount++;
        else                                       unpaidCount++;
      });

      const last7Days = Array.from({ length: 7 }, (_, i) => {
        const d = new Date();
        d.setDate(d.getDate() - (6 - i));
        return {
          dateStr:     d.toDateString(),
          displayDate: `${d.getDate()} ${d.toLocaleString('default', { month: 'short' })}`,
          sales:       0,
        };
      });
      invoices.forEach(inv => {
        const idx = last7Days.findIndex(d => d.dateStr === new Date(inv.date).toDateString());
        if (idx !== -1) last7Days[idx].sales += Number(inv.grandTotal || 0);
      });

      const low = products.filter(p => p.minQuantity > 0 && p.stock <= p.minQuantity);

      setStats({
        totalProducts:  products.length,
        totalInvoices:  invoices.length,
        totalSalesMonth: monthSales,
        totalDueAmount:  totalDue,
        lowStockCount:   low.length,
      });
      setSalesTrendData(last7Days);
      setPaymentStatusData([
        { name: 'Fully Paid',    value: paidCount    },
        { name: 'Partial Paid',  value: partialCount },
        { name: 'Unpaid (Udhaar)', value: unpaidCount },
      ].filter(i => i.value > 0));
      setRecentInvoices(invoices.slice(0, 6));
      setLowStockItems(low.slice(0, 5));
    } catch (err) {
      console.error('[Dashboard] fetch error:', err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [canBill, canViewInventory, isEmployee]);

  useEffect(() => { fetchDashboardData(); }, [fetchDashboardData]);
  useDataEvent(EVENTS.INVOICE_CREATED,  useCallback(() => fetchDashboardData(true), [fetchDashboardData]));
  useDataEvent(EVENTS.INVOICE_RETURNED, useCallback(() => fetchDashboardData(true), [fetchDashboardData]));
  useDataEvent(EVENTS.INVOICE_PAID,     useCallback(() => fetchDashboardData(true), [fetchDashboardData]));
  useDataEvent(EVENTS.STOCK_CHANGED,    useCallback(() => fetchDashboardData(true), [fetchDashboardData]));
  useDataEvent(EVENTS.PURCHASE_CREATED, useCallback(() => fetchDashboardData(true), [fetchDashboardData]));

  const fmt = v => `₹${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

  const StatCard = ({ title, value, subtitle, icon, colorClass, bgClass, to }) => {
    const inner = (
      <div className={`rounded-2xl p-4 md:p-5 border flex items-center justify-between gap-3 hover:shadow-md transition-all ${bgClass}`}>
        <div className="flex-1 min-w-0">
          <p className="text-[10px] sm:text-xs font-bold text-slate-500 dark:text-slate-400 mb-1 uppercase tracking-wider">{title}</p>
          <h3 className="text-lg sm:text-xl xl:text-2xl font-black text-slate-800 dark:text-slate-100 leading-tight">
            {isLoading ? <span className="text-slate-300 dark:text-slate-600">—</span> : value}
          </h3>
          {subtitle && <p className="text-[9px] sm:text-[10px] font-medium text-slate-400 mt-1">{subtitle}</p>}
        </div>
        <div className={`p-2.5 sm:p-3 rounded-xl flex-shrink-0 ${colorClass}`}>{icon}</div>
      </div>
    );
    return to ? <Link to={to}>{inner}</Link> : inner;
  };

  const NavItem = ({ to, allowed, accent, icon, title, subtitle }) => {
    if (!allowed) return (
      <div className="flex items-center justify-between p-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 opacity-50 cursor-not-allowed">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-slate-200 dark:bg-slate-700 rounded-lg">{icon}</div>
          <div>
            <p className="font-bold text-sm text-slate-700 dark:text-slate-300">{title}</p>
            <p className="text-[10px] text-slate-400">No permission</p>
          </div>
        </div>
        <Lock size={14} className="text-slate-400"/>
      </div>
    );
    return (
      <Link to={to} className="flex items-center justify-between p-3 rounded-xl bg-slate-800 dark:bg-slate-700 hover:bg-slate-700 dark:hover:bg-slate-600 border border-slate-700 dark:border-slate-600 transition-colors group">
        <div className="flex items-center gap-3">
          <div className={`p-2 ${accent} rounded-lg`}>{icon}</div>
          <div>
            <p className="font-bold text-sm text-white">{title}</p>
            <p className="text-[10px] text-slate-400 group-hover:text-slate-300">{subtitle}</p>
          </div>
        </div>
        <ArrowRight size={16} className="text-slate-500 group-hover:text-white flex-shrink-0"/>
      </Link>
    );
  };
  return (
    <div className="max-w-7xl mx-auto space-y-5 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm">
        <div>
          <h1 className="text-lg sm:text-xl font-black text-slate-800 dark:text-slate-100">Dashboard Overview</h1>
          <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">
            Welcome back{user.name ? `, ${user.name.split(' ')[0]}` : ''}!
            {isEmployee && ' (Staff View)'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => fetchDashboardData(true)} disabled={isRefreshing} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors" title="Refresh data" >
            <RefreshCw size={16} className={isRefreshing ? 'animate-spin' : ''}/>
          </button>
          {canViewInventory && (
            <Link to="/stock-movements" className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold text-xs transition-colors flex items-center gap-1.5">
              <Package size={13}/> Stock
            </Link>
          )}
          {canBill && (
            <Link to="/billing" className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs transition-colors shadow-sm flex items-center gap-1.5">
              <Receipt size={13}/> New Bill
            </Link>
          )}
        </div>
      </div>
      {!isLoading && stats.lowStockCount > 0 && (
        <div className="flex items-center gap-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-2xl px-4 py-3">
          <AlertTriangle size={16} className="text-amber-600 flex-shrink-0"/>
          <p className="text-amber-700 dark:text-amber-400 text-sm font-medium flex-1"><strong>{stats.lowStockCount} products</strong> low stock mein hain.</p>
          <Link to="/stock-movements" className="text-amber-700 dark:text-amber-400 text-sm font-black hover:underline flex-shrink-0">Restock →</Link>
        </div>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard title="Monthly Sales" icon={<IndianRupee size={20} className="text-blue-600"/>} value={fmt(stats.totalSalesMonth)} subtitle="This month" bgClass="bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800" colorClass="bg-blue-50 dark:bg-blue-900/30" to="/billing" />
        <StatCard title="Total Due" icon={<Clock size={20} className="text-red-500"/>} value={fmt(stats.totalDueAmount)} subtitle="Udhaar baaki" bgClass="bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800" colorClass="bg-red-50 dark:bg-red-900/30" to="/billing" />
        <StatCard title="Products" icon={<Package size={20} className="text-emerald-600"/>} value={stats.totalProducts} subtitle={stats.lowStockCount > 0 ? `${stats.lowStockCount} low stock` : 'All stocked'} bgClass="bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800" colorClass="bg-emerald-50 dark:bg-emerald-900/30" to="/inventory" />
        <StatCard title="Total Bills" icon={<Receipt size={20} className="text-violet-600"/>} value={stats.totalInvoices} subtitle="All time" bgClass="bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800" colorClass="bg-violet-50 dark:bg-violet-900/30" to="/billing" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 p-4 sm:p-5 shadow-sm">
          <h2 className="text-sm font-black text-slate-700 dark:text-slate-200 mb-4">Sales (last 7 days)</h2>
          {salesTrendData.length > 0 ? (
            <ResponsiveContainer width="100%" height={160}>
              <AreaChart data={salesTrendData}>
                <defs>
                  <linearGradient id="saleGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#3b82f6" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" strokeOpacity={0.5}/>
                <XAxis dataKey="displayDate" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false}/>
                <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} tickFormatter={v => `₹${v >= 1000 ? (v/1000).toFixed(0)+'k' : v}`}/>
                <Tooltip formatter={v => [`₹${Number(v).toLocaleString('en-IN')}`, 'Sales']} contentStyle={{ fontSize: 12, borderRadius: 8 }}/>
                <Area type="monotone" dataKey="sales" stroke="#3b82f6" strokeWidth={2} fill="url(#saleGrad)"/>
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-40 flex items-center justify-center text-slate-400 text-sm">No data yet</div>
          )}
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 p-4 sm:p-5 shadow-sm">
          <h2 className="text-sm font-black text-slate-700 dark:text-slate-200 mb-4">Payment status</h2>
          {paymentStatusData.length > 0 ? (
            <ResponsiveContainer width="100%" height={160}>
              <PieChart>
                <Pie data={paymentStatusData} cx="50%" cy="50%" innerRadius={40} outerRadius={65} dataKey="value" paddingAngle={3}>
                  {paymentStatusData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]}/>)}
                </Pie>
                <Tooltip contentStyle={{ fontSize: 11, borderRadius: 8 }}/>
                <Legend iconSize={8} wrapperStyle={{ fontSize: 11 }}/>
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-40 flex items-center justify-center text-slate-400 text-sm">No bills yet</div>
          )}
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-black text-slate-700 dark:text-slate-200">Recent bills</h2>
            <Link to="/billing" className="text-blue-600 text-xs font-bold hover:underline">View all →</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 text-[10px] uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-2.5 font-bold">Invoice</th>
                  <th className="px-4 py-2.5 font-bold hidden sm:table-cell">Customer</th>
                  <th className="px-4 py-2.5 font-bold text-right">Amount</th>
                  <th className="px-4 py-2.5 font-bold text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-slate-800 text-xs">
                {isLoading ? (
                  <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-400">Loading...</td></tr>
                ) : recentInvoices.length === 0 ? (
                  <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-400">No recent bills</td></tr>
                ) : recentInvoices.map(inv => (
                  <tr key={inv.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="px-4 py-3">
                      <p className="font-black text-blue-600 whitespace-nowrap">{inv.invoiceNumber}</p>
                      <p className="text-slate-400 text-[10px]">
                        {new Date(inv.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                      </p>
                    </td>
                    <td className="px-4 py-3 hidden sm:table-cell">
                      <p className="font-bold text-slate-800 dark:text-slate-200 truncate max-w-[120px]">
                        {inv.partyName || 'Walk-in'}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <p className="font-black text-slate-800 dark:text-slate-100 whitespace-nowrap">
                        ₹{Number(inv.grandTotal || 0).toLocaleString('en-IN')}
                      </p>
                      {Number(inv.dueAmount) > 0 && (
                        <p className="text-red-500 text-[10px]">Due: ₹{Number(inv.dueAmount).toLocaleString('en-IN')}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-black tracking-wide
                        ${inv.paymentStatus === 'PAID'    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400'
                        : inv.paymentStatus === 'PARTIAL'  ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400'
                        : 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400'}`}>
                        {inv.paymentStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="space-y-4">
          <div className="bg-slate-900 dark:bg-slate-800 rounded-2xl p-4 shadow-sm">
            <h2 className="text-sm font-black text-white mb-3">Quick access</h2>
            <div className="space-y-2">
              <NavItem to="/billing" allowed={canBill} title="POS Billing" subtitle="Create new sale" accent="bg-blue-900" icon={<Receipt size={15} className="text-blue-400"/>}/>
              <NavItem to="/inventory" allowed={canViewInventory} title="Inventory" subtitle="Manage stock" accent="bg-emerald-900" icon={<Package size={15} className="text-emerald-400"/>}/>
              <NavItem to="/customers" allowed={canViewCustomers} title="Customers" subtitle="Khata & ledgers" accent="bg-violet-900" icon={<Users size={15} className="text-violet-400"/>}/>
              <NavItem to="/stock-movements" allowed={canViewInventory} title="Stock Movements" subtitle="Restock / returns" accent="bg-amber-900" icon={<TrendingUp size={15} className="text-amber-400"/>}/>
            </div>
          </div>
          {lowStockItems.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-amber-200 dark:border-amber-900/50 p-4 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-black text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                  <AlertTriangle size={14}/> Low Stock
                </h2>
                <Link to="/stock-movements" className="text-xs font-bold text-amber-600 hover:underline">Restock →</Link>
              </div>
              <div className="space-y-2">
                {lowStockItems.map(p => (
                  <div key={p.id} className="flex items-center justify-between text-xs">
                    <p className="font-bold text-slate-700 dark:text-slate-300 truncate flex-1">{p.name}</p>
                    <span className="ml-2 font-black text-amber-600 flex-shrink-0">{p.stock} {p.unit}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Dashboard;