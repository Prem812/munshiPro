import {
  X, 
  Tag,
  Clock, 
  Edit3, 
  Search, 
  XCircle, 
  RefreshCw, 
  TrendingUp, 
  BookMarked, 
  IndianRupee, 
  CheckCircle2, 
  TrendingDown,
  AlertTriangle,
  ChevronDown, 
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import React, { useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';
import FeatureGate from '../components/FeatureGate';

const fmt      = v => `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 0 })}`;
const fmtDate  = d => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const STATUS_CONFIG = {
  ACTIVE:    { label: 'Active',    color: 'bg-green-100 text-green-700 border-green-200 dark:bg-green-900/30 dark:text-green-400 dark:border-green-800',   icon: Clock        },
  REDEEMED:  { label: 'Redeemed', color: 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:border-blue-800',       icon: CheckCircle2 },
  CANCELLED: { label: 'Cancelled',color: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',   icon: XCircle      },
  EXPIRED:   { label: 'Expired',  color: 'bg-red-100 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-400 dark:border-red-800',          icon: AlertTriangle },
};

function StatCard({ label, value, sub, color = 'blue' }) {
  const c = { 
    blue: 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400', 
    green: 'bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400', 
    amber: 'bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400', 
    red: 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400' 
  };
  return (
    <div className={`${c[color]} rounded-2xl p-4`}>
      <p className="text-xs font-bold uppercase tracking-wider opacity-70 mb-1">{label}</p>
      <p className="text-2xl font-black">{value}</p>
      {sub && <p className="text-xs opacity-70 mt-0.5">{sub}</p>}
    </div>
  );
}

function PriceUpdateModal({ booking, onClose }) {
  const qc        = useQueryClient();
  const [price,   setPrice] = useState(booking.currentPrice || booking.bookedPrice);
  const savingsAmt = price > booking.bookedPrice ? (price - booking.bookedPrice) * booking.quantity : 0;

  const updateMut = useMutation({
    mutationFn: () => api.patch(`/bookings/${booking.id}/price`, { currentPrice: Number(price) }),
    onSuccess: () => {
      toast.success('Market price update ho gayi');
      qc.invalidateQueries({ queryKey: ['admin-bookings'] });
      onClose();
    },
    onError: (e) => toast.error(e.response?.data?.message || 'Update fail'),
  });

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-sm">
        <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-700">
          <h3 className="font-black text-slate-800 dark:text-slate-100">Market Price Update</h3>
          <button onClick={onClose}><X size={18} className="text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300"/></button>
        </div>
        <div className="p-5 space-y-4">
          <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3 text-sm border border-transparent dark:border-slate-700">
            <p className="font-bold text-slate-700 dark:text-slate-200">{booking.productName}</p>
            <p className="text-slate-500 dark:text-slate-400">Customer: {booking.customer?.name}</p>
            <div className="flex justify-between mt-2">
              <span className="text-slate-500 dark:text-slate-400">Booked price</span>
              <span className="font-bold text-slate-700 dark:text-slate-200">{fmt(booking.bookedPrice)}</span>
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">New market price (per {booking.productUnit})</label>
            <input type="number" value={price} min="0" step="0.01" onChange={e => setPrice(e.target.value)} className="w-full px-3 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl text-sm outline-none focus:border-blue-400 dark:focus:border-blue-500 font-mono" />
          </div>
          {savingsAmt > 0 && (
            <div className="flex items-center gap-2 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded-xl p-3">
              <TrendingUp size={14} className="text-emerald-600 dark:text-emerald-400"/>
              <p className="text-emerald-700 dark:text-emerald-300 text-xs font-bold">Customer {fmt(savingsAmt)} bachayega (price lock benefit)</p>
            </div>
          )}
          {Number(price) < booking.bookedPrice && (
            <div className="flex items-center gap-2 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl p-3">
              <TrendingDown size={14} className="text-amber-600 dark:text-amber-400"/>
              <p className="text-amber-700 dark:text-amber-300 text-xs font-bold">Price gir gayi — customer ko neechi price milegi</p>
            </div>
          )}
        </div>
        <div className="p-5 border-t border-slate-200 dark:border-slate-700 flex gap-3">
          <button onClick={onClose} className="flex-1 py-2.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">Cancel</button>
          <button onClick={() => updateMut.mutate()} disabled={updateMut.isPending} className="flex-1 py-2.5 bg-blue-600 text-white rounded-xl font-black hover:bg-blue-700 disabled:opacity-50 transition-colors" >
            {updateMut.isPending ? 'Updating...' : 'Update Price'}
          </button>
        </div>
      </div>
    </div>
  );
}

function BookingRow({ booking, onUpdatePrice }) {
  const cfg  = STATUS_CONFIG[booking.status] || STATUS_CONFIG.ACTIVE;
  const Icon = cfg.icon;
  const daysLeft = Math.max(0, Math.ceil((new Date(booking.expiryDate) - Date.now()) / 86400000));

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4 hover:border-blue-300 dark:hover:border-blue-500 transition-colors">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="font-black text-slate-800 dark:text-slate-100 text-sm truncate">{booking.productName}</span>
            <span className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${cfg.color}`}>
              <Icon size={9}/> {cfg.label}
            </span>
          </div>
          <p className="text-slate-500 dark:text-slate-400 text-xs">{booking.customer?.name} · {booking.customer?.mobile}</p>
          <div className="flex items-center gap-3 mt-2 text-xs text-slate-500 dark:text-slate-400">
            <span>Booked: {fmt(booking.bookedPrice)}/unit</span>
            <span>·</span>
            <span>Qty: {booking.quantity}</span>
            <span>·</span>
            <span>Advance: {fmt(booking.advanceAmount)}</span>
          </div>
        </div>
        <div className="text-right flex-shrink-0">
          <p className="text-sm font-black text-slate-800 dark:text-slate-100">{fmt(booking.bookedPrice * booking.quantity)}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">total</p>
          {booking.status === 'ACTIVE' && (
            <p className={`text-xs mt-1 font-bold ${daysLeft <= 3 ? 'text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'}`}>
              {daysLeft}d left
            </p>
          )}
        </div>
      </div>

      {booking.status === 'ACTIVE' && (
        <div className="flex gap-2 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <button onClick={() => onUpdatePrice(booking)} className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-blue-900/30 hover:border-blue-300 dark:hover:border-blue-700 hover:text-blue-700 dark:hover:text-blue-400 transition-colors" ><Edit3 size={11}/> Update Market Price</button>
          <div className="flex-1 text-right text-xs text-slate-400 dark:text-slate-500 pt-1.5">Expires {fmtDate(booking.expiryDate)}</div>
        </div>
      )}
    </div>
  );
}

export default function AdminBookings() {
  const [statusFilter, setStatusFilter] = useState('ACTIVE');
  const [search,       setSearch]       = useState('');
  const [priceModal,   setPriceModal]   = useState(null);
  const [page,         setPage]         = useState(1);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['admin-bookings', statusFilter, page],
    queryFn:  () => api.get(`/bookings/admin?status=${statusFilter}&page=${page}&limit=20`).then(r => r.data),
  });

  const { data: stats } = useQuery({
    queryKey: ['admin-booking-stats'],
    queryFn:  () => api.get('/bookings/admin/stats').then(r => r.data),
    staleTime: 60000,
  });

  const bookings = data?.bookings || [];
  const filtered = search
    ? bookings.filter(b => (b.productName || '').toLowerCase().includes(search.toLowerCase()) || b.customer?.name?.toLowerCase().includes(search.toLowerCase()))
    : bookings;

  return (
    <FeatureGate feature="canUseBookings" featureLabel="Advance Bookings">
      <div className="max-w-4xl mx-auto space-y-5 pb-10">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-black text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <BookMarked className="text-blue-600"/> Advance Bookings
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">Price-lock bookings management</p>
          </div>
          <button onClick={() => refetch()} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 transition-colors">
            <RefreshCw size={18}/>
          </button>
        </div>
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatCard label="Active"    value={stats.active}    color="green" sub="items reserved"/>
            <StatCard label="Redeemed"  value={stats.redeemed}  color="blue"  sub="successfully sold"/>
            <StatCard label="Advance"   value={fmt(stats.totalAdvanceCollected)} color="amber" sub="collected"/>
            <StatCard label="Pending"   value={fmt(stats.totalPendingAmount)} color="red" sub="balance due"/>
          </div>
        )}
        <div className="flex gap-3 flex-wrap">
          <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl gap-1 border border-slate-200 dark:border-slate-700">
            {['ACTIVE','REDEEMED','CANCELLED','EXPIRED'].map(s => (
              <button key={s} onClick={() => { setStatusFilter(s); setPage(1); }} className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${statusFilter === s ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 shadow-sm border border-slate-200 dark:border-slate-600' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`} >{s}</button>
            ))}
          </div>
          <div className="relative flex-1 min-w-40">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500"/>
            <input type="text" placeholder="Search product, customer..." value={search} onChange={e => setSearch(e.target.value)} className="w-full pl-8 pr-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-800 dark:text-slate-100 outline-none focus:border-blue-400 dark:focus:border-blue-500" />
          </div>
        </div>
        {isLoading ? (
          <div className="text-center py-12"><RefreshCw className="animate-spin mx-auto text-slate-300 dark:text-slate-600" size={28}/></div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-12">
            <BookMarked size={40} className="mx-auto text-slate-200 dark:text-slate-700 mb-3"/>
            <p className="text-slate-500 dark:text-slate-400 font-medium">Koi {statusFilter.toLowerCase()} booking nahi</p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map(b => (
              <BookingRow key={b.id} booking={b} onUpdatePrice={setPriceModal}/>
            ))}
          </div>
        )}

        {/* Pagination */}
        {data?.totalPages > 1 && (
          <div className="flex items-center justify-center gap-3">
            <button onClick={() => setPage(p => Math.max(1, p-1))} disabled={page === 1} className="px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-xl text-sm font-bold disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors">Prev</button>
            <span className="text-sm text-slate-500 dark:text-slate-400">{page} / {data.totalPages}</span>
            <button onClick={() => setPage(p => Math.min(data.totalPages, p+1))} disabled={page === data.totalPages} className="px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-xl text-sm font-bold disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors">Next</button>
          </div>
        )}

        {priceModal && <PriceUpdateModal booking={priceModal} onClose={() => setPriceModal(null)}/>}
      </div>
    </FeatureGate>
  );
}