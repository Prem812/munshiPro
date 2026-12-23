import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Star, Gift, TrendingUp, Award, IndianRupee, Clock, CheckCircle } from 'lucide-react';
import toast  from 'react-hot-toast';
import api    from '../api/axiosConfig';

const TIER_COLORS = {
  SILVER:   { bg: 'bg-slate-100 dark:bg-slate-800',   text: 'text-slate-700 dark:text-slate-300',   border: 'border-slate-300 dark:border-slate-600',   dot: '#94a3b8' },
  GOLD:     { bg: 'bg-amber-50 dark:bg-amber-900/30',    text: 'text-amber-700 dark:text-amber-400',   border: 'border-amber-300 dark:border-amber-700',   dot: '#f59e0b' },
  PLATINUM: { bg: 'bg-purple-50 dark:bg-purple-900/30',   text: 'text-purple-700 dark:text-purple-400',  border: 'border-purple-300 dark:border-purple-700',  dot: '#8b5cf6' },
};

const fmt = v => `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

export default function CustomerLoyalty() {
  const qc = useQueryClient();
  const [redeemType,   setRedeemType]   = useState(null); // 'points' | 'cashback'
  const [redeemAmount, setRedeemAmount] = useState('');

  const { data: account, isLoading } = useQuery({
    queryKey: ['my-loyalty'],
    queryFn:  () => api.get('/loyalty/my').then(r => r.data),
    staleTime: 1000 * 60 * 2,
  });

  const redeemMut = useMutation({
    mutationFn: (payload) => {
      const endpoint = redeemType === 'points' ? '/loyalty/redeem-points' : '/loyalty/redeem-cashback';
      return api.post(endpoint, payload).then(r => r.data);
    },
    onSuccess: (data) => {
      toast.success(redeemType === 'points'
        ? `${redeemAmount} points redeem ho gaye! ₹${(Number(redeemAmount) * 0.5).toFixed(0)} discount milega.`
        : `₹${redeemAmount} cashback redeem ho gaya!`
      );
      setRedeemType(null);
      setRedeemAmount('');
      qc.invalidateQueries({ queryKey: ['my-loyalty'] });
    },
    onError: (e) => toast.error(e.response?.data?.message || 'Redeem fail ho gaya'),
  });

  const handleRedeem = () => {
    const val = Number(redeemAmount);
    if (!val || val <= 0) { toast.error('Valid amount enter karo'); return; }
    redeemMut.mutate(redeemType === 'points' ? { points: val } : { amount: val });
  };

  if (isLoading) return (
    <div className="flex items-center justify-center min-h-[400px] text-slate-400 dark:text-slate-500 gap-2">
      <Star size={20} className="animate-spin"/> Loading loyalty info...
    </div>
  );

  const tier        = account?.tier || 'SILVER';
  const tierStyle   = TIER_COLORS[tier] || TIER_COLORS.SILVER;
  const tierInfo    = account?.tierInfo || {};
  const transactions = account?.transactions || [];

  return (
    <div className="max-w-2xl mx-auto space-y-5 pb-10 px-4">
      <div className={`rounded-2xl border-2 ${tierStyle.border} p-6 transition-colors`}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="text-xs font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">Your Membership</p>
            <div className="flex items-center gap-2">
              <Award size={24} style={{ color: tierStyle.dot }}/>
              <h2 className={`text-2xl font-black ${tierStyle.text}`}>{tier}</h2>
            </div>
          </div>
          <div className={`${tierStyle.bg} rounded-xl px-4 py-3 text-center transition-colors`}>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Points</p>
            <p className={`text-3xl font-black ${tierStyle.text}`}>{account?.points || 0}</p>
            <p className="text-[10px] text-slate-400 dark:text-slate-500">= {fmt(account?.pointsValue)}</p>
          </div>
        </div>
        {tierInfo.pointsToNextTier !== null && (
          <div className="mb-3">
            <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
              <span>{tier}</span>
              <span>{tierInfo.nextTier} — {tierInfo.pointsToNextTier} points baaki</span>
            </div>
            <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div className="h-full rounded-full transition-all duration-500" style={{ width: `${tierInfo.progressPercent || 0}%`, background: tierStyle.dot }}/>
            </div>
          </div>
        )}
        <p className="text-xs text-slate-400 dark:text-slate-500">
          Lifetime points earned: 
          <span className="font-bold text-slate-600 dark:text-slate-300">
            {account?.lifetimePoints || 0}
          </span>
        </p>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 text-center transition-colors">
          <Star size={18} className="text-amber-500 dark:text-amber-400 mx-auto mb-1"/>
          <p className="text-xl font-black text-slate-800 dark:text-slate-100">{account?.points || 0}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Points</p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 text-center transition-colors">
          <IndianRupee size={18} className="text-green-500 dark:text-green-400 mx-auto mb-1"/>
          <p className="text-xl font-black text-slate-800 dark:text-slate-100">
            {fmt(account?.cashbackBalance)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Cashback</p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 text-center transition-colors">
          <TrendingUp size={18} className="text-blue-500 dark:text-blue-400 mx-auto mb-1"/>
          <p className="text-xl font-black text-slate-800 dark:text-slate-100">{account?.lifetimePoints || 0}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Lifetime pts</p>
        </div>
      </div>
      <div className="bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800 rounded-2xl p-4 transition-colors">
        <h3 className="font-black text-indigo-800 dark:text-indigo-400 text-sm mb-2 flex items-center gap-2">
          <Gift size={14}/> Loyalty Program
        </h3>
        <div className="space-y-1.5 text-xs text-indigo-700 dark:text-indigo-300">
          <p>• Har ₹100 ki shopping par <strong>2 points</strong> milte hain</p>
          <p>• 1 point = <strong>₹0.50</strong> discount (billing ke time redeem karo)</p>
          <p>• <strong>Silver:</strong> 0–2999 pts | <strong>Gold:</strong> 3000+ pts (1% cashback) | <strong>Platinum:</strong> 10000+ pts (2% cashback)</p>
          <p>• Cashback automatically aapke account me add hota hai</p>
        </div>
      </div>
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 transition-colors">
        <h3 className="font-black text-slate-800 dark:text-slate-100 mb-3">Redeem Benefits</h3>
        <div className="grid grid-cols-2 gap-3 mb-4">
          <button onClick={() => setRedeemType(redeemType === 'points' ? null : 'points')} className={`py-3 rounded-xl border font-bold text-sm transition-all
              ${redeemType === 'points'
                ? 'bg-amber-600 text-white border-amber-600 dark:border-amber-600'
                : 'bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800/50 hover:border-amber-400 dark:hover:border-amber-600'
              }`} >
            <Star size={14} className="inline mr-1"/> Redeem Points
          </button>
          <button onClick={() => setRedeemType(redeemType === 'cashback' ? null : 'cashback')} disabled={(account?.cashbackBalance || 0) <= 0} className={`py-3 rounded-xl border font-bold text-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed
              ${redeemType === 'cashback'
                ? 'bg-green-600 text-white border-green-600 dark:border-green-600'
                : 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 border-green-200 dark:border-green-800/50 hover:border-green-400 dark:hover:border-green-600'
              }`} >
            <IndianRupee size={14} className="inline mr-1"/> Use Cashback
          </button>
        </div>
        {redeemType && (
          <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4 space-y-3 border border-transparent dark:border-slate-700 transition-colors">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {redeemType === 'points'
                ? `Available: ${account?.points} points (= ${fmt((account?.points || 0) * 0.5)} discount)`
                : `Available: ${fmt(account?.cashbackBalance)} cashback`
              }
            </p>
            <div className="flex gap-2">
              <input type="number" value={redeemAmount} onChange={e => setRedeemAmount(e.target.value)} placeholder={redeemType === 'points' ? 'Points to redeem' : 'Amount to redeem (₹)'} className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:focus:border-indigo-400 transition-colors" />
              <button onClick={handleRedeem} disabled={redeemMut.isPending} className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white rounded-xl font-bold text-sm transition-colors" >
                {redeemMut.isPending ? '...' : 'Redeem'}
              </button>
            </div>
            <p className="text-[10px] text-slate-400 dark:text-slate-500">
              Note: Redeem karne ke liye shop pe billing ke time batao — staff apply karega
            </p>
          </div>
        )}
      </div>

      {/* Transaction history */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden transition-colors">
        <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
          <h3 className="font-black text-slate-700 dark:text-slate-300 flex items-center gap-2"><Clock size={14}/> Transaction History</h3>
        </div>
        {transactions.length === 0 ? (
          <div className="py-10 text-center text-slate-400 dark:text-slate-500 text-sm">Abhi koi transaction nahi hai</div>
        ) : (
          transactions.map((tx, i) => {
            const isEarn = tx.type === 'EARN' || tx.type === 'BONUS';
            return (
              <div key={tx.id || i} className="flex items-center justify-between px-5 py-3 border-b border-slate-50 dark:border-slate-800/50 last:border-0 transition-colors">
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0
                    ${isEarn ? 'bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400' : 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400'}`}>
                    {isEarn ? <TrendingUp size={14}/> : <CheckCircle size={14}/>}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{tx.description || tx.type}</p>
                    <p className="text-xs text-slate-400 dark:text-slate-500">
                      {new Date(tx.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  {tx.points !== 0 && (
                    <p className={`font-black text-sm ${tx.points > 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                      {tx.points > 0 ? '+' : ''}{tx.points} pts
                    </p>
                  )}
                  {tx.cashback !== 0 && (
                    <p className={`text-xs font-bold ${tx.cashback > 0 ? 'text-green-500 dark:text-green-400' : 'text-red-500 dark:text-red-400'}`}>
                      {tx.cashback > 0 ? '+' : ''}{fmt(Math.abs(tx.cashback))}
                    </p>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}