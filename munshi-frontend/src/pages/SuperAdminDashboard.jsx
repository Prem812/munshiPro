import React, { useState, useEffect } from 'react';
import {
  Store, Activity, CalendarPlus, ShieldAlert, TrendingUp,
  IndianRupee, Receipt, BarChart3, RefreshCw,
  Building2, Globe, AlertTriangle, Users, Ban, CheckCircle, Edit
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, Legend,
} from 'recharts';
import api   from '../api/axiosConfig';
import { localDate, previousMonth } from '../utils/date';
import { toList } from '../utils/list';
import toast from 'react-hot-toast';

const fmt  = v => `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 0 })}`;
const fmtK = v => {
  const n = Number(v || 0);
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  if (n >= 1000)   return `₹${(n / 1000).toFixed(0)}K`;
  return `₹${n}`;
};

const COLORS = ['#6366f1', '#22c55e', '#f59e0b', '#ef4444', '#14b8a6', '#8b5cf6'];

function StatCard({ label, value, icon: Icon, color = 'blue', sub }) {
  const colors = {
    blue:   'bg-blue-50 dark:bg-blue-900/20   border-blue-200 dark:border-blue-800   text-blue-700 dark:text-blue-400',
    green:  'bg-green-50 dark:bg-green-900/20  border-green-200 dark:border-green-800  text-green-700 dark:text-green-400',
    indigo: 'bg-indigo-50 dark:bg-indigo-900/20 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-400',
    red:    'bg-red-50 dark:bg-red-900/20    border-red-200 dark:border-red-800    text-red-700 dark:text-red-400',
    amber:  'bg-amber-50 dark:bg-amber-900/20  border-amber-200 dark:border-amber-800  text-amber-700 dark:text-amber-400',
    purple: 'bg-purple-50 dark:bg-purple-900/20 border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-400',
  };
  return (
    <div className={`rounded-2xl border p-4 ${colors[color] || colors.blue}`}>
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs font-black uppercase tracking-wider opacity-70">{label}</p>
        <Icon size={18} className="opacity-60" />
      </div>
      <p className="text-2xl font-black">{value}</p>
      {sub && <p className="text-xs opacity-60 mt-1">{sub}</p>}
    </div>
  );
}

const SuperAdminDashboard = () => {
  const [stats,      setStats]      = useState(null);
  const [gstSummary, setGstSummary] = useState(null);
  const [admins,     setAdmins]     = useState([]);
  const [isLoading,  setIsLoading]  = useState(true);
  const [activeTab,  setActiveTab]  = useState('overview');

  // Upgrade Modal State
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [selectedAdmin, setSelectedAdmin] = useState(null);
  const [upgradeData, setUpgradeData] = useState({ planType: 'PRO', expiryDate: '' });


  const loadData = async () => {
    setIsLoading(true);
    try {
      const [statsRes, gstRes, adminsRes] = await Promise.allSettled([
        api.get('/users/stats'),
        api.get(`/gst-return/superadmin/all?month=${previousMonth()}`),
        api.get('/users/admins') // Fetching all tenants
      ]);
      
      if (statsRes.status === 'fulfilled') setStats(statsRes.value.data);
      if (gstRes.status === 'fulfilled')   setGstSummary(gstRes.value.data);
      if (adminsRes.status === 'fulfilled') setAdmins(toList(adminsRes.value.data, 'admins'));
      
    } catch {
      toast.error('Failed to load system data');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  // Toggle Admin Status (Block/Unblock)
  const handleToggleStatus = async (adminId, currentStatus) => {
    const newStatus = !currentStatus;
    const action = newStatus ? 'Unblock' : 'Block';
    
    if (!window.confirm(`Are you sure you want to ${action} this store?`)) return;

    try {
      await api.post('/users/admin/toggle-status', { adminId, status: newStatus });
      toast.success(`Store ${action}ed successfully`);
      // Update local state to reflect change instantly
      setAdmins(admins.map(a => a.id === adminId ? { ...a, isSubscriptionActive: newStatus } : a));
    } catch (error) {
      toast.error('Failed to change status');
    }
  };

  // Open Upgrade Modal
  const openUpgradeModal = (admin) => {
    setSelectedAdmin(admin);
    // Format existing expiry date for HTML date input (YYYY-MM-DD)
    const existingDate = admin.subscriptionExpiresAt 
      ? localDate(new Date(admin.subscriptionExpiresAt)) 
      : localDate();
      
    setUpgradeData({
      planType: admin.planType && admin.planType !== 'FREE' ? admin.planType : 'PRO',
      expiryDate: existingDate
    });
    setShowUpgradeModal(true);
  };

  // Submit Manual Upgrade
  const handleManualUpgrade = async (e) => {
    e.preventDefault();
    const toastId = toast.loading('Updating subscription...');
    try {
      await api.post('/users/admin/update-subscription', {
        adminId: selectedAdmin.id,
        planType: upgradeData.planType,
        expiryDate: new Date(upgradeData.expiryDate).toISOString()
      });
      toast.success('Subscription updated successfully!', { id: toastId });
      setShowUpgradeModal(false);
      loadData(); // Reload to get fresh data
    } catch (error) {
      toast.error('Failed to update subscription', { id: toastId });
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px] gap-3 text-slate-500 dark:text-slate-400">
        <RefreshCw size={20} className="animate-spin" />
        <span className="font-bold">Loading system data...</span>
      </div>
    );
  }

  const shopChartData = (gstSummary?.adminSummaries || [])
    .filter(s => s.invoiceCount > 0)
    .sort((a, b) => b.totalSales - a.totalSales)
    .slice(0, 8)
    .map(s => ({
      name:  s.firmName?.slice(0, 12) || 'Shop',
      sales: s.totalSales,
      tax:   s.totalTax,
      bills: s.invoiceCount,
    }));

  const stateData = (gstSummary?.adminSummaries || []).reduce((acc, s) => {
    if (!s.gstin) return acc;
    const state = s.gstin.slice(0, 2);
    acc[state]  = (acc[state] || 0) + 1;
    return acc;
  }, {});

  const pieData = Object.entries(stateData)
    .map(([code, count]) => ({ name: `State ${code}`, value: count }))
    .slice(0, 6);

  return (
    <div className="space-y-5 pb-10">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Globe className="text-indigo-600 dark:text-indigo-400" /> System Dashboard
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
            All munshiPro instances — real-time monitoring
          </p>
        </div>
        <button
          onClick={loadData}
          className="flex items-center gap-2 px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-800
                     rounded-xl text-sm font-bold text-slate-600 dark:text-slate-300 transition-colors"
        >
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Total Shops"      value={stats?.totalShops  || 0} icon={Store}      color="indigo" sub="All registered admins" />
        <StatCard label="Active Service"   value={stats?.activeShops || 0} icon={Activity}   color="green"  sub={`${stats?.totalShops ? Math.round((stats.activeShops / stats.totalShops) * 100) : 0}% of total`} />
        <StatCard label="New Today"        value={stats?.newShopsToday || 0} icon={CalendarPlus} color="blue" sub="Signed up today" />
        <StatCard label="Expired/Stopped"  value={stats?.expiredShops || 0} icon={ShieldAlert}  color="red"  sub="Need attention" />
      </div>

      {/* GST Summary Cards */}
      {gstSummary && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatCard label="Platform Sales"     value={fmtK(gstSummary.platformTotals?.sales)}   icon={TrendingUp}  color="green"  sub={`${previousMonth()} month`} />
          <StatCard label="Total GST"          value={fmtK(gstSummary.platformTotals?.tax)}     icon={IndianRupee} color="amber"  sub="CGST + SGST + IGST" />
          <StatCard label="Total Invoices"     value={(gstSummary.platformTotals?.invoices || 0).toLocaleString('en-IN')} icon={Receipt} color="purple" sub="Across all shops" />
          <StatCard label="Active GST Filers"  value={gstSummary.adminsWithData || 0}           icon={Building2}   color="indigo" sub={`of ${gstSummary.adminCount || 0} total`} />
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200 dark:border-slate-700 overflow-x-auto hide-scrollbar">
        {[
          { key: 'overview', label: 'Sales Overview', icon: BarChart3 },
          { key: 'tenants',  label: 'Tenants & Plans',icon: Users },
          { key: 'gst',      label: 'GST Reports',    icon: Receipt   },
          { key: 'shops',    label: 'Growth Insights',icon: TrendingUp },
        ].map(t => (
          <button
            key={t.key}
            onClick={() => setActiveTab(t.key)}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-bold border-b-2 transition-all whitespace-nowrap ${
              activeTab === t.key
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700'
            }`}
          >
            <t.icon size={14} /> {t.label}
          </button>
        ))}
      </div>

      {/* ── TENANTS & PLANS TAB (NEW) ── */}
      {activeTab === 'tenants' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden shadow-sm">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between">
            <h3 className="font-black text-slate-700 dark:text-slate-200 flex items-center gap-2">
              <Users size={16} className="text-indigo-600 dark:text-indigo-400"/> Registered Stores & Entitlements
            </h3>
            <span className="bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400 text-xs font-black px-2.5 py-1 rounded-full">
              {admins.length} Total
            </span>
          </div>
          
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3">Store Details</th>
                  <th className="px-5 py-3">Plan Type</th>
                  <th className="px-5 py-3">Expiry Date</th>
                  <th className="px-5 py-3 text-center">System Access</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {admins.map((admin) => {
                  const isExpired = admin.subscriptionExpiresAt && new Date(admin.subscriptionExpiresAt) < new Date();
                  const isBlocked = !admin.isSubscriptionActive;
                  
                  return (
                    <tr key={admin.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-5 py-3">
                        <p className="font-bold text-slate-800 dark:text-slate-100">{admin.firmName || 'Unnamed Store'}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">{admin.mobile}</p>
                      </td>
                      <td className="px-5 py-3">
                        <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-widest ${
                          admin.planType === 'FREE' ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300' : 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400'
                        }`}>
                          {admin.planType || 'FREE'}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        {admin.subscriptionExpiresAt ? (
                          <div className="flex flex-col">
                            <span className={`text-sm font-bold ${isExpired ? 'text-red-600 dark:text-red-400' : 'text-slate-700 dark:text-slate-200'}`}>
                              {new Date(admin.subscriptionExpiresAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                            </span>
                            {isExpired && <span className="text-[9px] text-red-500 font-bold uppercase mt-0.5">Expired</span>}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Not Set</span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-center">
                        <button 
                          onClick={() => handleToggleStatus(admin.id, admin.isSubscriptionActive)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all border ${
                            isBlocked 
                              ? 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/30' 
                              : 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/30'
                          }`}
                        >
                          {isBlocked ? <><Ban size={14}/> Blocked</> : <><CheckCircle size={14}/> Active</>}
                        </button>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button 
                          onClick={() => openUpgradeModal(admin)}
                          className="inline-flex items-center gap-1.5 bg-indigo-50 dark:bg-indigo-900/20 hover:bg-indigo-100 dark:hover:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors"
                        >
                          <Edit size={14}/> Upgrade
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {admins.length === 0 && (
              <div className="p-8 text-center text-slate-500 dark:text-slate-400 font-medium">
                No store admins found.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Overview Tab */}
      {activeTab === 'overview' && shopChartData.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5">
            <h3 className="font-black text-slate-700 dark:text-slate-200 mb-4 flex items-center gap-2">
              <BarChart3 size={16} className="text-indigo-600 dark:text-indigo-400" /> Top Shops by Sales
            </h3>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={shopChartData} margin={{ top: 0, right: 10, left: 0, bottom: 30 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#94a3b8' }} angle={-35} textAnchor="end" />
                <YAxis tickFormatter={v => fmtK(v)} tick={{ fontSize: 10, fill: '#94a3b8' }} />
                <Tooltip
                  formatter={(v, name) => [fmtK(v), name === 'sales' ? 'Sales' : 'Tax']}
                  contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 12 }}
                />
                <Bar dataKey="sales" fill="#6366f1" radius={[4, 4, 0, 0]} name="sales" />
                <Bar dataKey="tax"   fill="#a5b4fc" radius={[4, 4, 0, 0]} name="tax" />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5">
            <h3 className="font-black text-slate-700 dark:text-slate-200 mb-4 flex items-center gap-2">
              <Globe size={16} className="text-teal-600 dark:text-teal-400" /> Shop Distribution by State
            </h3>
            {pieData.length > 0 ? (
              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="45%" outerRadius={80}
                    label={({ name, value }) => `${name}: ${value}`} labelLine={false}>
                    {pieData.map((_, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 12 }} />
                  <Legend iconSize={10} wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-48 text-slate-400 text-sm">
                GSTIN data nahi hai
              </div>
            )}
          </div>
        </div>
      )}

      {/* GST Tab */}
      {activeTab === 'gst' && gstSummary && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between">
            <h3 className="font-black text-slate-700 dark:text-slate-200">GST Summary — {previousMonth()}</h3>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-bold">{gstSummary.adminsWithData} shops with data</span>
          </div>

          <div className="grid grid-cols-3 divide-x divide-slate-100 dark:divide-slate-800 bg-indigo-50/50">
            {[
              { label: 'Total Taxable', val: gstSummary.platformTotals?.taxable },
              { label: 'CGST + SGST',  val: (gstSummary.platformTotals?.cgst || 0) + (gstSummary.platformTotals?.sgst || 0) },
              { label: 'IGST',         val: gstSummary.platformTotals?.igst },
            ].map((item, i) => (
              <div key={i} className="px-5 py-4 text-center">
                <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{item.label}</p>
                <p className="text-xl font-black text-slate-800 dark:text-slate-100 mt-1">{fmt(item.val)}</p>
              </div>
            ))}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs font-black text-slate-500 dark:text-slate-400 uppercase">
                <tr>
                  <th className="px-4 py-3 text-left">Shop</th>
                  <th className="px-4 py-3 text-left">GSTIN</th>
                  <th className="px-4 py-3 text-right">Bills</th>
                  <th className="px-4 py-3 text-right">Sales</th>
                  <th className="px-4 py-3 text-right">Tax</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
                {(gstSummary.adminSummaries || [])
                  .filter(s => s.invoiceCount > 0)
                  .sort((a, b) => b.totalSales - a.totalSales)
                  .map((s, i) => (
                    <tr key={i} className={`hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors ${i % 2 === 0 ? '' : 'bg-slate-50/50'}`}>
                      <td className="px-4 py-3 font-bold text-slate-800 dark:text-slate-100 text-sm">{s.firmName || 'Unknown'}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500 dark:text-slate-400">{s.gstin || '—'}</td>
                      <td className="px-4 py-3 text-right text-sm text-slate-600 dark:text-slate-300">{s.invoiceCount}</td>
                      <td className="px-4 py-3 text-right font-bold text-slate-800 dark:text-slate-100 text-sm">{fmt(s.totalSales)}</td>
                      <td className="px-4 py-3 text-right text-sm text-amber-700 dark:text-amber-400">{fmt(s.totalTax)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Shops Tab */}
      {activeTab === 'shops' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5">
          <h3 className="font-black text-slate-700 dark:text-slate-200 mb-4 flex items-center gap-2">
            <TrendingUp size={16} className="text-green-600 dark:text-green-400" /> Growth Insights
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
            <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl p-4 text-center">
              <p className="text-2xl font-black text-green-700 dark:text-green-400">{stats?.newShopsToday || 0}</p>
              <p className="text-xs font-bold text-green-600 dark:text-green-400 mt-1">Aaj naye dukandaar</p>
            </div>
            <div className="bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800 rounded-xl p-4 text-center">
              <p className="text-2xl font-black text-indigo-700 dark:text-indigo-400">
                {stats?.totalShops ? `${Math.round((stats.activeShops / stats.totalShops) * 100)}%` : '0%'}
              </p>
              <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400 mt-1">Active retention rate</p>
            </div>
            <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl p-4 text-center">
              <p className="text-2xl font-black text-amber-700 dark:text-amber-400">{stats?.expiredShops || 0}</p>
              <p className="text-xs font-bold text-amber-600 dark:text-amber-400 mt-1">Renewal needed</p>
            </div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
            <h4 className="font-bold text-slate-700 dark:text-slate-200 text-sm mb-2 flex items-center gap-2">
              <AlertTriangle size={14} className="text-amber-500" /> Action Items
            </h4>
            <div className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
              {(stats?.expiredShops || 0) > 0 && (
                <p>• {stats.expiredShops} shops ko subscription renewal ki zaroorat hai</p>
              )}
              {(stats?.newShopsToday || 0) > 0 && (
                <p>• {stats.newShopsToday} naye shops aaj join kiye — onboarding email bhejo</p>
              )}
              {gstSummary && (gstSummary.adminCount - gstSummary.adminsWithData) > 0 && (
                <p>• {gstSummary.adminCount - gstSummary.adminsWithData} shops ne GSTIN set nahi kiya</p>
              )}
              {!stats?.expiredShops && !stats?.newShopsToday && (
                <p className="text-slate-400 italic">Sab theek hai — koi urgent action nahi hai</p>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'overview' && shopChartData.length === 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700
                        flex flex-col items-center justify-center py-16 gap-3">
          <BarChart3 size={40} className="text-slate-200" />
          <p className="text-slate-400 font-medium">Abhi koi GST data nahi hai</p>
          <p className="text-slate-400 text-sm">Shops ko invoices banana padega tab charts dikhenge</p>
        </div>
      )}

      {/* ── MANUAL UPGRADE MODAL ── */}
      {showUpgradeModal && selectedAdmin && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden flex flex-col">
            <div className="p-5 border-b border-slate-100 dark:border-slate-700 flex justify-between items-center bg-slate-50 dark:bg-slate-800/50">
              <h3 className="font-black text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <Crown className="text-amber-500" size={18}/> Manual Upgrade
              </h3>
              <button onClick={() => setShowUpgradeModal(false)} className="text-slate-400 hover:text-red-500">
                <X size={20} />
              </button>
            </div>
            
            <form onSubmit={handleManualUpgrade} className="p-5 space-y-4">
              <div>
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-0.5">Store Name</p>
                <p className="font-bold text-slate-800 dark:text-slate-100">{selectedAdmin.firmName || 'Unnamed Store'}</p>
              </div>
              
              <div>
                <label className="text-sm font-bold text-slate-700 dark:text-slate-200 block mb-1.5">Plan Type</label>
                <select 
                  value={upgradeData.planType} 
                  onChange={e => setUpgradeData({...upgradeData, planType: e.target.value})}
                  className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 font-medium text-slate-700 dark:text-slate-200"
                >
                  <option value="FREE">Free Trial (Limited)</option>
                  <option value="MONTHLY">Monthly Pro</option>
                  <option value="PRO">Yearly Pro (Unlimited)</option>
                </select>
              </div>
              
              <div>
                <label className="text-sm font-bold text-slate-700 dark:text-slate-200 block mb-1.5">New Expiry Date</label>
                <input 
                  type="date" 
                  required
                  value={upgradeData.expiryDate} 
                  onChange={e => setUpgradeData({...upgradeData, expiryDate: e.target.value})}
                  className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 font-medium text-slate-700 dark:text-slate-200"
                />
              </div>

              <div className="pt-2">
                <button type="submit" className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-black py-3 rounded-xl shadow-md transition-colors">
                  Confirm Upgrade
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default SuperAdminDashboard;