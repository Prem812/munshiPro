import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Star, Award, Gift, TrendingUp, Plus, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import api   from '../api/axiosConfig';

const TIER_BADGE = {
  SILVER:   'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  GOLD:     'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  PLATINUM: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400',
};

const fmt = v => `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 0 })}`;

export default function LoyaltySummary() {
  const qc = useQueryClient();
  const [bonusModal, setBonusModal] = useState(null); // { customerId, name }
  const [bonusForm,  setBonusForm]  = useState({ points: '', reason: '' });

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['loyalty-summary'],
    queryFn:  () => api.get('/loyalty/summary').then(r => r.data),
    staleTime: 1000 * 60 * 3,
  });

  const bonusMut = useMutation({
    mutationFn: ({ customerId, points, reason }) =>
      api.post(`/loyalty/bonus/${customerId}`, { points: Number(points), reason }).then(r => r.data),
    onSuccess: () => {
      toast.success('Bonus points add ho gaye!');
      setBonusModal(null);
      setBonusForm({ points: '', reason: '' });
      qc.invalidateQueries({ queryKey: ['loyalty-summary'] });
    },
    onError: (e) => toast.error(e.response?.data?.message || 'Failed'),
  });

  const summary = data?.summary || {};
  const topCustomers = data?.topCustomers || [];

  return (
    <div className="max-w-5xl mx-auto space-y-5 pb-10 transition-colors">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-slate-800 dark:text-slate-100 flex items-center gap-2 transition-colors">
            <Star className="text-amber-500 dark:text-amber-400"/> Loyalty Program
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5 transition-colors">Customer points, cashback aur tier management</p>
        </div>
        <button onClick={() => refetch()} className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
          <RefreshCw size={15} className={`text-slate-500 dark:text-slate-400 ${isLoading ? 'animate-spin' : ''}`}/>
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: 'Total Members', value: summary.totalCustomers || 0,                    icon: TrendingUp, color: 'blue' },
          { label: 'Total Points',  value: (summary.totalPoints || 0).toLocaleString(),    icon: Star,       color: 'amber' },
          { label: 'Total Cashback',value: fmt(summary.totalCashback),                     icon: Gift,       color: 'green' },
          { label: 'Lifetime Pts',  value: (summary.lifetimePoints || 0).toLocaleString(), icon: Award,      color: 'purple' },
        ].map((card, i) => {
          const colors = {
            blue:   'bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800/50 text-blue-700 dark:text-blue-400',
            amber:  'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800/50 text-amber-700 dark:text-amber-400',
            green:  'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800/50 text-green-700 dark:text-green-400',
            purple: 'bg-purple-50 dark:bg-purple-900/20 border-purple-200 dark:border-purple-800/50 text-purple-700 dark:text-purple-400',
          };
          return (
            <div key={i} className={`rounded-2xl border p-4 transition-colors ${colors[card.color]}`}>
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-bold uppercase tracking-wider opacity-70">{card.label}</p>
                <card.icon size={16} className="opacity-50"/>
              </div>
              <p className="text-xl font-black">{card.value}</p>
            </div>
          );
        })}
      </div>

      {/* Tier distribution */}
      {summary.tierDistribution && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 transition-colors">
          <h3 className="font-black text-slate-700 dark:text-slate-200 mb-3 transition-colors">Tier Distribution</h3>
          <div className="grid grid-cols-3 gap-3">
            {['SILVER', 'GOLD', 'PLATINUM'].map(tier => (
              <div key={tier} className={`rounded-xl p-3 text-center transition-colors ${TIER_BADGE[tier]}`}>
                <p className="text-2xl font-black">{summary.tierDistribution[tier] || 0}</p>
                <p className="text-xs font-bold capitalize">{tier.toLowerCase()} members</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Top customers table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden transition-colors">
        <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between transition-colors">
          <h3 className="font-black text-slate-700 dark:text-slate-300 transition-colors">Top Loyal Customers</h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 transition-colors">Sorted by lifetime points</span>
        </div>

        {isLoading ? (
          <div className="py-10 text-center text-slate-400 dark:text-slate-500 transition-colors">Loading...</div>
        ) : topCustomers.length === 0 ? (
          <div className="py-10 text-center text-slate-400 dark:text-slate-500 transition-colors">
            <Star size={32} className="mx-auto mb-2 opacity-20"/>
            <p>Abhi koi loyalty data nahi hai</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs font-black text-slate-500 dark:text-slate-400 uppercase transition-colors">
                <tr>
                  <th className="px-4 py-3 text-left border-b border-slate-100 dark:border-slate-800">Rank</th>
                  <th className="px-4 py-3 text-left border-b border-slate-100 dark:border-slate-800">Customer ID</th>
                  <th className="px-4 py-3 text-left border-b border-slate-100 dark:border-slate-800">Tier</th>
                  <th className="px-4 py-3 text-right border-b border-slate-100 dark:border-slate-800">Points</th>
                  <th className="px-4 py-3 text-right border-b border-slate-100 dark:border-slate-800">Cashback</th>
                  <th className="px-4 py-3 text-right border-b border-slate-100 dark:border-slate-800">Lifetime</th>
                  <th className="px-4 py-3 text-center border-b border-slate-100 dark:border-slate-800">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-slate-800/50 transition-colors">
                {topCustomers.map((acc, i) => (
                  <tr key={acc.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                    <td className="px-4 py-3 text-sm font-black text-slate-400 dark:text-slate-500">#{i + 1}</td>
                    <td className="px-4 py-3 text-xs font-mono text-slate-600 dark:text-slate-400">{acc.customerId.slice(-8)}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black transition-colors ${TIER_BADGE[acc.tier]}`}>
                        {acc.tier}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-black text-amber-700 dark:text-amber-500">{acc.points}</td>
                    <td className="px-4 py-3 text-right text-green-600 dark:text-green-400 font-bold text-sm">{fmt(acc.cashbackBalance)}</td>
                    <td className="px-4 py-3 text-right text-slate-500 dark:text-slate-400 text-sm">{acc.lifetimePoints}</td>
                    <td className="px-4 py-3 text-center">
                      <button
                        onClick={() => setBonusModal({ customerId: acc.customerId, name: `Customer ${acc.customerId.slice(-6)}` })}
                        className="flex items-center gap-1 px-2.5 py-1 bg-indigo-50 dark:bg-indigo-900/30 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 border border-indigo-200 dark:border-indigo-800/50 text-indigo-700 dark:text-indigo-400 rounded-lg text-[11px] font-bold mx-auto transition-colors"
                      >
                        <Plus size={10}/> Bonus
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bonus Points Modal */}
      {bonusModal && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.6)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:50 }} className="backdrop-blur-sm transition-colors">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 w-full max-w-sm shadow-2xl mx-4 transition-colors">
            <h3 className="font-black text-slate-800 dark:text-slate-100 mb-1 transition-colors">Add Bonus Points</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-4 transition-colors">Customer: <span className="font-mono font-bold">{bonusModal.name}</span></p>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1 transition-colors">Points to add</label>
                <input
                  type="number"
                  value={bonusForm.points}
                  onChange={e => setBonusForm(p => ({ ...p, points: e.target.value }))}
                  placeholder="e.g. 100"
                  className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:focus:border-indigo-400 transition-colors"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1 transition-colors">Reason</label>
                <input
                  type="text"
                  value={bonusForm.reason}
                  onChange={e => setBonusForm(p => ({ ...p, reason: e.target.value }))}
                  placeholder="e.g. Festival bonus, Referral reward..."
                  className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:focus:border-indigo-400 transition-colors"
                />
              </div>
            </div>
            <div className="flex gap-3 mt-5">
              <button
                onClick={() => { setBonusModal(null); setBonusForm({ points: '', reason: '' }); }}
                className="flex-1 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => bonusMut.mutate({ customerId: bonusModal.customerId, ...bonusForm })}
                disabled={bonusMut.isPending || !bonusForm.points || !bonusForm.reason}
                className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 dark:disabled:bg-slate-700
                           text-white rounded-xl text-sm font-bold transition-colors"
              >
                {bonusMut.isPending ? 'Adding...' : 'Add Points'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}