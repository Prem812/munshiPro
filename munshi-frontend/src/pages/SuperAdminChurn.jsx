import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  TrendingDown, AlertTriangle, RefreshCw, Search,
  Phone, Mail, ChevronDown, Activity, Users,
  ShieldAlert, ShieldCheck, Flame,
} from 'lucide-react';
import api from '../api/axiosConfig';

const fmtDate = d => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : '—';

const RISK_CONFIG = {
  CRITICAL: { label: 'Critical',color:'#A32D2D', bg:'#FCEBEB', border:'#F7C1C1', icon: Flame       },
  HIGH:     { label: 'High',    color:'#854F0B', bg:'#FAEEDA', border:'#FAC775', icon: ShieldAlert  },
  MEDIUM:   { label: 'Medium',  color:'#185FA5', bg:'#E6F1FB', border:'#B5D4F4', icon: Activity     },
  LOW:      { label: 'Low',     color:'#3B6D11', bg:'#EAF3DE', border:'#C0DD97', icon: ShieldCheck  },
};

function RiskBadge({ risk }) {
  const cfg  = RISK_CONFIG[risk] || RISK_CONFIG.LOW;
  const Icon = cfg.icon;
  return (
    <span style={{ background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.border}` }}
      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black">
      <Icon size={10}/> {cfg.label}
    </span>
  );
}

function ScoreBar({ score, risk }) {
  const cfg = RISK_CONFIG[risk] || RISK_CONFIG.LOW;
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
        <div className="h-full rounded-full transition-all duration-500"
          style={{ width: `${score}%`, background: cfg.color }}/>
      </div>
      <span className="text-[11px] font-black text-slate-500 dark:text-slate-400 w-7 text-right">{score}</span>
    </div>
  );
}

function StatCard({ label, value, color, icon: Icon }) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{label}</span>
        {Icon && <Icon size={14} className="text-slate-400"/>}
      </div>
      <div className="text-2xl font-black" style={{ color }}>{value}</div>
    </div>
  );
}

export default function SuperAdminChurn() {
  const [search,     setSearch]     = useState('');
  const [riskFilter, setRiskFilter] = useState('ALL');
  const [expanded,   setExpanded]   = useState(null);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['sa-churn'],
    queryFn:  () => api.get('/plans/churn').then(r => r.data),
    staleTime: 120000,
  });

  const summary = data?.summary || {};
  const admins  = data?.admins  || [];

  const filtered = admins.filter(a => {
    const matchSearch = !search ||
      (a.firmName || '').toLowerCase().includes(search.toLowerCase()) ||
      (a.name     || '').toLowerCase().includes(search.toLowerCase()) ||
      (a.mobile   || '').includes(search);
    const matchRisk = riskFilter === 'ALL' || a.risk === riskFilter;
    return matchSearch && matchRisk;
  });

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-10">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <TrendingDown className="text-red-500"/> Churn Prediction
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
            ML-based risk scores — identify at-risk admins before they leave
          </p>
        </div>
        <button onClick={() => refetch()}
          className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-slate-400 hover:text-slate-600 transition-colors">
          <RefreshCw size={18}/>
        </button>
      </div>

      {/* Summary stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard label="Total admins" value={summary.total || 0}    color="#374151" icon={Users}      />
        <StatCard label="Critical risk" value={summary.critical || 0} color="#A32D2D" icon={Flame}      />
        <StatCard label="High risk"    value={summary.high || 0}     color="#854F0B" icon={ShieldAlert} />
        <StatCard label="Low risk"     value={summary.low || 0}      color="#3B6D11" icon={ShieldCheck} />
      </div>

      {/* Visual risk breakdown */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5">
        <p className="text-xs font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3">Risk distribution</p>
        <div className="flex gap-0 rounded-xl overflow-hidden h-6">
          {['CRITICAL','HIGH','MEDIUM','LOW'].map(r => {
            const count = summary[r.toLowerCase()] || 0;
            const pct   = summary.total ? Math.round((count / summary.total) * 100) : 0;
            const cfg   = RISK_CONFIG[r];
            if (pct === 0) return null;
            return (
              <div key={r} style={{ width: `${pct}%`, background: cfg.color }}
                className="flex items-center justify-center"
                title={`${cfg.label}: ${count} (${pct}%)`}>
                <span className="text-white text-[10px] font-black">{pct > 8 ? `${pct}%` : ''}</span>
              </div>
            );
          })}
        </div>
        <div className="flex gap-4 mt-2">
          {['CRITICAL','HIGH','MEDIUM','LOW'].map(r => {
            const cfg = RISK_CONFIG[r];
            return (
              <div key={r} className="flex items-center gap-1.5">
                <div className="w-2.5 h-2.5 rounded-full" style={{ background: cfg.color }}/>
                <span className="text-xs text-slate-500 dark:text-slate-400">{cfg.label}: {summary[r.toLowerCase()] || 0}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Filters */}
      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1 min-w-48">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
          <input type="text" placeholder="Search firm, name, mobile..."
            value={search} onChange={e => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-400"/>
        </div>
        <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl gap-1">
          {['ALL','CRITICAL','HIGH','MEDIUM','LOW'].map(r => (
            <button key={r} onClick={() => setRiskFilter(r)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all
                ${riskFilter === r ? 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700'}`}>
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* Admin list */}
      {isLoading ? (
        <div className="text-center py-16">
          <RefreshCw className="animate-spin mx-auto text-slate-300" size={28}/>
          <p className="text-slate-400 text-sm mt-3">Scoring admins...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl">
          <ShieldCheck size={40} className="mx-auto text-green-200 mb-3"/>
          <p className="text-slate-500 dark:text-slate-400 font-medium">No admins match this filter</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map(admin => {
            const cfg      = RISK_CONFIG[admin.risk] || RISK_CONFIG.LOW;
            const isOpen   = expanded === admin.id;
            return (
              <div key={admin.id}
                style={{ borderColor: isOpen ? cfg.border : undefined }}
                className={`bg-white dark:bg-slate-900 border rounded-2xl transition-all overflow-hidden
                  ${isOpen ? 'border-2' : 'border border-slate-200 dark:border-slate-700'}`}>
                {/* Row */}
                <button className="w-full flex items-center gap-4 p-4 text-left"
                  onClick={() => setExpanded(isOpen ? null : admin.id)}>
                  {/* Avatar */}
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 font-black text-sm"
                    style={{ background: cfg.bg, color: cfg.color }}>
                    {(admin.firmName || admin.name || '?').charAt(0).toUpperCase()}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-black text-slate-800 dark:text-slate-100 text-sm truncate">{admin.firmName || admin.name || 'Unknown'}</p>
                      <RiskBadge risk={admin.risk}/>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {admin.mobile} · {admin.planType || 'FREE'}
                      {admin.daysSinceActivity !== null && ` · ${admin.daysSinceActivity}d inactive`}
                    </p>
                  </div>

                  <div className="w-32 flex-shrink-0">
                    <ScoreBar score={admin.score} risk={admin.risk}/>
                  </div>

                  <ChevronDown size={16} className={`text-slate-400 flex-shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}/>
                </button>

                {/* Expanded details */}
                {isOpen && (
                  <div className="px-4 pb-4 border-t border-slate-100 dark:border-slate-700">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3 mb-3">
                      <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3 text-center">
                        <p className="text-lg font-black text-slate-800 dark:text-slate-100">{admin.billsThisMonth}</p>
                        <p className="text-[10px] text-slate-400">Bills this month</p>
                      </div>
                      <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3 text-center">
                        <p className="text-lg font-black text-slate-800 dark:text-slate-100">{admin.billsPrevMonth}</p>
                        <p className="text-[10px] text-slate-400">Bills prev month</p>
                      </div>
                      <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3 text-center">
                        <p className="text-lg font-black text-slate-800 dark:text-slate-100">{admin.totalBills}</p>
                        <p className="text-[10px] text-slate-400">Total bills ever</p>
                      </div>
                      <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3 text-center">
                        <p className={`text-lg font-black ${admin.daysToExpiry !== null && admin.daysToExpiry < 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-800 dark:text-slate-100'}`}>
                          {admin.daysToExpiry !== null ? (admin.daysToExpiry < 0 ? 'Expired' : `${admin.daysToExpiry}d`) : '—'}
                        </p>
                        <p className="text-[10px] text-slate-400">Plan expiry</p>
                      </div>
                    </div>

                    {/* Risk reasons */}
                    {admin.reasons.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mb-3">
                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Risk factors:</span>
                        {admin.reasons.map((r, i) => (
                          <span key={i} style={{ background: cfg.bg, color: cfg.color }}
                            className="text-[11px] font-bold px-2 py-0.5 rounded-full">
                            {r}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Action buttons */}
                    <div className="flex gap-2">
                      {admin.mobile && (
                        <a href={`tel:${admin.mobile}`}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors">
                          <Phone size={12}/> Call
                        </a>
                      )}
                      {admin.email && (
                        <a href={`mailto:${admin.email}`}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors">
                          <Mail size={12}/> Email
                        </a>
                      )}
                      <a href={`https://wa.me/91${admin.mobile?.replace(/\D/g,'')}`} target="_blank" rel="noreferrer"
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded-lg text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/30 transition-colors">
                        WhatsApp
                      </a>
                      <span className="ml-auto text-[10px] text-slate-400 self-center">
                        Last bill: {fmtDate(admin.lastActivityDate)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}