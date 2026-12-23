import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  TrendingUp, Users, AlertTriangle, IndianRupee,
  RefreshCw, Clock, BarChart3, PieChart, ArrowUpRight,
  ArrowDownRight, Tag, Percent, ShoppingBag,
} from 'lucide-react';
import api from '../api/axiosConfig';

const fmt     = v => `₹${Number(v || 0).toLocaleString('en-IN')}`;
const fmtDate = d => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const PLAN_COLORS = {
  FREE:       '#64748b', STARTER: '#3b82f6', PRO:        '#8b5cf6',
  ENTERPRISE: '#f59e0b', MONTHLY: '#10b981', YEARLY:     '#ef4444',
  TRIAL:      '#94a3b8', DEMO:    '#f97316',
};

function StatCard({ icon: Icon, label, value, sub, color = 'blue' }) {
  const colorMap = {
    blue:   'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 border-blue-100 dark:border-blue-800',
    green:  'bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400 border-green-100 dark:border-green-800',
    purple: 'bg-violet-50 dark:bg-violet-900/20 text-violet-600 dark:text-violet-400 border-violet-100 dark:border-violet-800',
    amber:  'bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 border-amber-100 dark:border-amber-800',
    red:    'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 border-red-100 dark:border-red-800',
    slate:  'bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-300 border-slate-100 dark:border-slate-700',
    teal:   'bg-teal-50 dark:bg-teal-900/20 text-teal-600 dark:text-teal-400 border-teal-100 dark:border-teal-800',
  };
  const iconBg = {
    blue: 'bg-blue-100 dark:bg-blue-900/30', green: 'bg-green-100 dark:bg-green-900/30', purple: 'bg-violet-100 dark:bg-violet-900/30',
    amber: 'bg-amber-100 dark:bg-amber-900/30', red: 'bg-red-100 dark:bg-red-900/30', slate: 'bg-slate-100 dark:bg-slate-800', teal: 'bg-teal-100 dark:bg-teal-900/30',
  };
  return (
    <div className={`${colorMap[color]} border rounded-2xl p-4`}>
      <div className="flex items-start justify-between mb-3">
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${iconBg[color]}`}>
          <Icon size={16}/>
        </div>
      </div>
      <p className="text-2xl font-black">{value}</p>
      <p className="text-xs font-bold mt-0.5 opacity-70">{label}</p>
      {sub && <p className="text-[11px] opacity-60 mt-0.5">{sub}</p>}
    </div>
  );
}

function MiniBarChart({ data }) {
  const max = Math.max(...Object.values(data), 1);
  return (
    <div className="flex items-end gap-2 h-20">
      {Object.entries(data).map(([plan, count]) => (
        <div key={plan} className="flex-1 flex flex-col items-center gap-1">
          <span className="text-[10px] font-black" style={{ color: PLAN_COLORS[plan] || '#64748b' }}>{count}</span>
          <div className="w-full rounded-t" style={{ height: `${(count / max) * 60}px`, background: PLAN_COLORS[plan] || '#64748b', minHeight: 4 }}/>
          <span className="text-[9px] text-slate-400 font-bold truncate w-full text-center">{plan}</span>
        </div>
      ))}
    </div>
  );
}

function RevenueOverview({ stats }) {
  const [view, setView] = useState('overview');
  const s = stats || {};

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard icon={IndianRupee} label="Est. MRR"      value={fmt(s.estimatedMRR)} sub="Monthly recurring"    color="blue"   />
        <StatCard icon={TrendingUp}  label="Est. ARR"      value={fmt(s.estimatedARR)} sub="Annual recurring"     color="purple" />
        <StatCard icon={Users}       label="Paid admins"   value={s.paidAdmins || 0}   sub={`of ${s.totalAdmins} total`} color="green" />
        <StatCard icon={AlertTriangle} label="Churn (30d)" value={`${s.churnRate || 0}%`} sub={`${s.recentlyExpired} expired`} color="red" />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard icon={Users}       label="Total admins"   value={s.totalAdmins || 0}   sub="all time"     color="slate" />
        <StatCard icon={Users}       label="Free plan"      value={s.freeAdmins || 0}    sub="trial users"  color="slate" />
        <StatCard icon={Clock}       label="Expiring soon"  value={s.expiringIn7Days||0} sub="within 7 days"color="amber" />
        <StatCard icon={TrendingUp}  label="New this month" value={s.newThisMonth || 0}  sub="new signups"  color="green" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5">
          <h3 className="font-black text-slate-800 dark:text-slate-100 mb-4 flex items-center gap-2">
            <PieChart size={16} className="text-blue-500"/> Plan distribution
          </h3>
          {s.planDistribution && Object.keys(s.planDistribution).length > 0 ? (
            <>
              <MiniBarChart data={s.planDistribution}/>
              <div className="mt-3 space-y-2">
                {Object.entries(s.planDistribution).map(([plan, count]) => (
                  <div key={plan} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full" style={{ background: PLAN_COLORS[plan] || '#64748b' }}/>
                      <span className="text-sm font-bold text-slate-700 dark:text-slate-200">{plan}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-black text-slate-800 dark:text-slate-100">{count}</span>
                      <span className="text-xs text-slate-400">({s.totalAdmins ? Math.round(count/s.totalAdmins*100) : 0}%)</span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : <p className="text-slate-400 text-sm py-4 text-center">Koi data nahi</p>}
        </div>

        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-black text-slate-800 dark:text-slate-100 flex items-center gap-2">
              {view === 'expiring' ? <AlertTriangle size={16} className="text-amber-500"/> : <TrendingUp size={16} className="text-blue-500"/>}
              {view === 'expiring' ? 'Expiring soon (7 days)' : 'Recent signups'}
            </h3>
            <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5">
              <button onClick={() => setView('overview')}
                className={`px-3 py-1 rounded-md text-xs font-bold transition-all ${view==='overview'?'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-sm':'text-slate-500 dark:text-slate-400'}`}>
                Recent
              </button>
              <button onClick={() => setView('expiring')}
                className={`px-3 py-1 rounded-md text-xs font-bold transition-all ${view==='expiring'?'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-sm':'text-slate-500 dark:text-slate-400'}`}>
                Expiring
              </button>
            </div>
          </div>

          <div className="space-y-2 max-h-72 overflow-y-auto">
            {(view === 'expiring' ? s.expiringAdmins : s.recentAdmins)?.length === 0 ? (
              <p className="text-slate-400 text-sm py-6 text-center">Koi nahi hai</p>
            ) : (
              (view === 'expiring' ? s.expiringAdmins : s.recentAdmins)?.map(admin => {
                const daysLeft = admin.subscriptionExpiresAt
                  ? Math.max(0, Math.ceil((new Date(admin.subscriptionExpiresAt) - Date.now()) / 86400000))
                  : null;
                return (
                  <div key={admin.id}
                    className="flex items-center justify-between py-2.5 px-3 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors border border-transparent hover:border-slate-200">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-blue-700 dark:text-blue-400 font-black text-xs">
                        {(admin.firmName || admin.name || '?').charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{admin.firmName || admin.name || 'Unknown'}</p>
                        <p className="text-xs text-slate-400">{fmtDate(view === 'expiring' ? admin.subscriptionExpiresAt : admin.createdAt)}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-full"
                        style={{ background: `${PLAN_COLORS[admin.planType]||'#64748b'}20`, color: PLAN_COLORS[admin.planType]||'#64748b' }}>
                        {admin.planType || 'FREE'}
                      </span>
                      {daysLeft !== null && view === 'expiring' && (
                        <p className={`text-xs font-bold mt-0.5 ${daysLeft <= 3 ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'}`}>
                          {daysLeft}d left
                        </p>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function CouponAnalytics() {
  const { data, isLoading } = useQuery({
    queryKey: ['sa-coupon-analytics'],
    queryFn:  () => api.get('/plans/coupon-analytics').then(r => r.data),
    staleTime: 120000,
  });

  const summary   = data?.summary    || {};
  const coupons   = data?.topCoupons || [];

  if (isLoading) return (
    <div className="text-center py-16"><RefreshCw className="animate-spin mx-auto text-slate-300" size={28}/></div>
  );

  return (
    <div className="space-y-6">
      {/* Summary stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard icon={Tag}         label="Coupon invoices"     value={summary.totalCouponInvoices || 0}    sub="last 90 days"   color="purple" />
        <StatCard icon={IndianRupee} label="Total discount given" value={fmt(summary.totalDiscountGiven)}     sub="across all coupons" color="red"    />
        <StatCard icon={ShoppingBag} label="Revenue via coupons" value={fmt(summary.totalRevenueFromCouponInvoices)} sub="billed amount" color="green"  />
        <StatCard icon={Percent}     label="Unique coupons used" value={summary.uniqueCouponsUsed || 0}      sub="different codes"color="amber"  />
      </div>
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-700">
          <h3 className="font-black text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Tag size={16} className="text-violet-500"/> Top coupon codes (last 90 days)
          </h3>
        </div>
        {coupons.length === 0 ? (
          <div className="py-16 text-center">
            <Tag size={32} className="mx-auto text-slate-200 mb-3"/>
            <p className="text-slate-400 font-medium">Koi coupon usage nahi mili</p>
            <p className="text-slate-400 text-sm mt-1">Last 90 days mein koi coupon apply nahi hua</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-100 dark:border-slate-700">
                <tr>
                  <th className="p-4 text-left text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">Coupon code</th>
                  <th className="p-4 text-center text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">Usage</th>
                  <th className="p-4 text-right text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">Discount given</th>
                  <th className="p-4 text-right text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">Revenue generated</th>
                  <th className="p-4 text-right text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">Last used</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {coupons.map((c, i) => (
                  <tr key={c.code} className="hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
                    <td className="p-4">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-black text-slate-400 w-5">{i + 1}</span>
                        <span className="font-black text-violet-600 dark:text-violet-400 font-mono bg-violet-50 dark:bg-violet-900/20 px-2.5 py-1 rounded-lg text-xs">
                          {c.code}
                        </span>
                      </div>
                    </td>
                    <td className="p-4 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden w-16">
                          <div className="h-full bg-violet-500 rounded-full"
                            style={{ width: `${Math.min((c.usageCount / (coupons[0]?.usageCount || 1)) * 100, 100)}%` }}/>
                        </div>
                        <span className="font-black text-slate-800 dark:text-slate-100">{c.usageCount}</span>
                      </div>
                    </td>
                    <td className="p-4 text-right"><span className="font-black text-red-600 dark:text-red-400">{fmt(c.totalDiscount)}</span></td>
                    <td className="p-4 text-right"><span className="font-black text-green-600 dark:text-green-400">{fmt(c.totalRevenue)}</span></td>
                    <td className="p-4 text-right text-slate-500 dark:text-slate-400 text-xs">{fmtDate(c.lastUsed)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default function SuperAdminRevenue() {
  const [tab, setTab] = useState('revenue');

  const { data: stats, isLoading: revenueLoading, refetch } = useQuery({
    queryKey: ['sa-revenue-stats'],
    queryFn:  () => api.get('/plans/revenue-stats').then(r => r.data),
    staleTime: 60000,
  });

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-10">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <BarChart3 className="text-blue-600 dark:text-blue-400"/> Revenue Dashboard
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">Subscriptions, MRR, churn & coupon analytics</p>
        </div>
        <button onClick={() => refetch()} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-slate-400 transition-colors">
          <RefreshCw size={18}/>
        </button>
      </div>
      <div className="flex gap-2 bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl w-fit">
        <button onClick={() => setTab('revenue')} className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all ${tab === 'revenue' ? 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700'}`}>
          <BarChart3 size={14}/> Revenue overview
        </button>
        <button onClick={() => setTab('coupons')} className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all ${tab === 'coupons' ? 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700'}`}>
          <Tag size={14}/> Coupon analytics
        </button>
      </div>

      {tab === 'revenue' && (
        revenueLoading
          ? <div className="text-center py-16"><RefreshCw className="animate-spin mx-auto text-slate-300" size={28}/></div>
          : <RevenueOverview stats={stats}/>
      )}
      {tab === 'coupons' && <CouponAnalytics/>}
    </div>
  );
}