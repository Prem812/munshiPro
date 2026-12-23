import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  BookMarked, Plus, X, Clock, CheckCircle2, XCircle,
  AlertTriangle, Package, IndianRupee, ChevronDown, CalendarDays,
  TrendingDown, Info, RefreshCw,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';
import { toList } from '../utils/list';

const fmt = v => `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 0 })}`;
const fmtDate = d => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const STATUS_CONFIG = {
  ACTIVE:    { label: 'Active',    color: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',  icon: Clock      },
  REDEEMED:  { label: 'Redeemed', color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',    icon: CheckCircle2 },
  CANCELLED: { label: 'Cancelled',color: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',  icon: XCircle    },
  EXPIRED:   { label: 'Expired',  color: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',      icon: AlertTriangle },
};

function BookingCard({ booking, onCancel }) {
  const cfg       = STATUS_CONFIG[booking.status] || STATUS_CONFIG.ACTIVE;
  const Icon      = cfg.icon;
  const savingsAmt = booking.currentPrice > booking.bookedPrice
    ? (booking.currentPrice - booking.bookedPrice) * booking.quantity
    : 0;
  const daysLeft  = Math.max(0, Math.ceil((new Date(booking.expiryDate) - Date.now()) / 86400000));

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between mb-3">
        <div className="flex-1 min-w-0">
          <h3 className="font-black text-slate-800 dark:text-slate-100 text-base truncate">{booking.productName}</h3>
          <p className="text-slate-500 dark:text-slate-400 text-sm">{booking.admin?.firmName || 'Shop'}</p>
        </div>
        <span className={`ml-3 flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${cfg.color}`}>
          <Icon size={11}/> {cfg.label}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3 border border-transparent dark:border-slate-700">
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-0.5">Booked price</p>
          <p className="font-black text-slate-800 dark:text-slate-100">{fmt(booking.bookedPrice)}</p>
          <p className="text-[11px] text-slate-400 dark:text-slate-500">per {booking.productUnit}</p>
        </div>
        <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3 border border-transparent dark:border-slate-700">
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-0.5">Current price</p>
          <p className={`font-black ${booking.currentPrice > booking.bookedPrice ? 'text-emerald-600 dark:text-emerald-400' : booking.currentPrice < booking.bookedPrice ? 'text-red-600 dark:text-red-400' : 'text-slate-800 dark:text-slate-100'}`}>{fmt(booking.currentPrice || booking.bookedPrice)}</p>
          <p className="text-[11px] text-slate-400 dark:text-slate-500">market rate</p>
        </div>
        <div className="bg-emerald-50 dark:bg-emerald-900/20 rounded-xl p-3 border border-transparent dark:border-emerald-800/50">
          <p className="text-xs text-emerald-700 dark:text-emerald-400 mb-0.5">Advance paid</p>
          <p className="font-black text-emerald-700 dark:text-emerald-300">{fmt(booking.advanceAmount)}</p>
        </div>
        <div className="bg-blue-50 dark:bg-blue-900/20 rounded-xl p-3 border border-transparent dark:border-blue-800/50">
          <p className="text-xs text-blue-700 dark:text-blue-400 mb-0.5">Balance due</p>
          <p className="font-black text-blue-700 dark:text-blue-300">{fmt(booking.remainingAmount)}</p>
        </div>
      </div>

      {savingsAmt > 0 && booking.status === 'ACTIVE' && (
        <div className="flex items-center gap-2 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded-xl px-3 py-2 mb-3">
          <TrendingDown size={14} className="text-emerald-600 dark:text-emerald-400 flex-shrink-0"/>
          <p className="text-emerald-700 dark:text-emerald-300 text-xs font-bold">Price badh gaya! Aap {fmt(savingsAmt)} bachayenge apne booked price par</p>
        </div>
      )}
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span className="flex items-center gap-1">
          <CalendarDays size={11}/>
          Expires: {fmtDate(booking.expiryDate)}
          {booking.status === 'ACTIVE' && daysLeft > 0 && (
            <span className={`ml-1 font-bold ${daysLeft <= 3 ? 'text-red-600 dark:text-red-400' : 'text-slate-600 dark:text-slate-300'}`}>
              ({daysLeft}d left)
            </span>
          )}
        </span>
        <span>Qty: {booking.quantity} {booking.productUnit}</span>
      </div>
      {booking.status === 'ACTIVE' && (
        <button onClick={() => onCancel(booking.id)} className="mt-3 w-full py-2 text-sm text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-xl border border-red-100 dark:border-red-800/50 font-medium transition-colors" >
          Cancel booking
        </button>
      )}
    </div>
  );
}

function NewBookingModal({ onClose, adminId }) {
  const qc = useQueryClient();
  const user = JSON.parse(localStorage.getItem('munshi_user') || '{}');

  const [form, setForm] = useState({
    productId:     '',
    quantity:      1,
    advanceAmount: '',
    advanceMode:   'CASH',
    expiryDays:    30,
    notes:         '',
  });
  const [search,  setSearch]  = useState('');

  const { data: products, isLoading: prodLoading } = useQuery({
    queryKey:  ['customer-products', adminId, search],
    queryFn:   () => api.get(`/products?search=${encodeURIComponent(search)}&adminId=${adminId}`).then(r => Array.isArray(r.data) ? r.data : r.data.products || []),
    enabled:   !!adminId,
    staleTime: 60000,
  });

  const selected = products?.find(p => p.id === form.productId);
  const totalAmt = selected ? selected.basePrice * form.quantity : 0;

  const createMut = useMutation({
    mutationFn: (data) => api.post('/bookings', data),
    onSuccess: () => {
      toast.success('Booking ho gayi! Item reserve kar liya gaya.');
      qc.invalidateQueries({ queryKey: ['customer-bookings'] });
      onClose();
    },
    onError: (e) => toast.error(e.response?.data?.message || 'Booking fail ho gayi'),
  });

  const handleSubmit = () => {
    if (!form.productId) return toast.error('Product chunein');
    if (!form.advanceAmount) return toast.error('Advance amount daalen');
    if (Number(form.advanceAmount) > totalAmt) return toast.error('Advance total se zyada nahi ho sakta');
    createMut.mutate({ ...form, adminId, quantity: Number(form.quantity), advanceAmount: Number(form.advanceAmount) });
  };

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto custom-scrollbar">
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800">
          <h2 className="font-black text-slate-800 dark:text-slate-100 text-lg">Naya Booking</h2>
          <button onClick={onClose} className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 rounded-lg transition-colors"><X size={18}/></button>
        </div>
        <div className="p-5 space-y-4">
          <div className="flex items-start gap-2.5 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800/50 rounded-xl p-3">
            <Info size={15} className="text-blue-600 dark:text-blue-400 flex-shrink-0 mt-0.5"/>
            <p className="text-blue-700 dark:text-blue-300 text-xs leading-relaxed">
              <strong>Price Lock:</strong> Agar item ki price barhti hai, aapko booking wali price milegi.
              Agar price girti hai, aapko neechi wali price milegi. Win-win!
            </p>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Product chunein</label>
            <input type="text" placeholder="Product name search karein..." value={search} onChange={e => setSearch(e.target.value)} className="w-full px-3 py-2.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-400 dark:focus:border-blue-500 transition-colors" />
            {prodLoading && <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">Loading...</p>}
            {products?.length > 0 && !form.productId && (
              <div className="mt-1 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden max-h-40 overflow-y-auto custom-scrollbar bg-white dark:bg-slate-800">
                {products.map(p => (
                  <button key={p.id} onClick={() => setForm(f => ({ ...f, productId: p.id }))} className="w-full px-3 py-2.5 hover:bg-blue-50 dark:hover:bg-slate-700 flex items-center justify-between text-sm border-b border-slate-100 dark:border-slate-700 last:border-0 transition-colors" >
                    <span className="font-medium text-slate-800 dark:text-slate-200">{p.name}</span>
                    <span className="text-slate-500 dark:text-slate-400">{fmt(p.basePrice)} / {p.unit}</span>
                  </button>
                ))}
              </div>
            )}
            {selected && (
              <div className="mt-2 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800/50 rounded-xl px-3 py-2 flex items-center justify-between">
                <span className="text-emerald-700 dark:text-emerald-300 text-sm font-bold">{selected.name}</span>
                <div className="flex items-center gap-2">
                  <span className="text-emerald-600 dark:text-emerald-400 text-sm">{fmt(selected.basePrice)}</span>
                  <button onClick={() => setForm(f => ({...f, productId: ''}))} className="text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition-colors"><X size={13}/></button>
                </div>
              </div>
            )}
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Quantity</label>
            <input type="number" min="0.1" step="0.1" value={form.quantity} onChange={e => setForm(f => ({...f, quantity: e.target.value}))} className="w-full px-3 py-2.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-400 dark:focus:border-blue-500 transition-colors" />
          </div>
          {selected && (
            <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3 border border-transparent dark:border-slate-700">
              <div className="flex justify-between text-sm mb-1">
                <span className="text-slate-500 dark:text-slate-400">Total amount</span>
                <span className="font-black text-slate-800 dark:text-slate-100">{fmt(totalAmt)}</span>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5 mt-3">Advance amount (min 10%)</label>
                <input type="number" min="0" placeholder={`Minimum ${fmt(totalAmt * 0.1)}`} value={form.advanceAmount} onChange={e => setForm(f => ({...f, advanceAmount: e.target.value}))} className="w-full px-3 py-2.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-400 dark:focus:border-blue-500 transition-colors" />
              </div>
              {form.advanceAmount && (
                <div className="flex justify-between text-sm mt-2">
                  <span className="text-slate-500 dark:text-slate-400">Balance on delivery</span>
                  <span className="font-black text-blue-600 dark:text-blue-400">{fmt(totalAmt - Number(form.advanceAmount))}</span>
                </div>
              )}
            </div>
          )}
          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Advance payment mode</label>
            <select value={form.advanceMode} onChange={e => setForm(f => ({...f, advanceMode: e.target.value}))} className="w-full px-3 py-2.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-400 dark:focus:border-blue-500 transition-colors" >
              {['CASH','UPI','CARD','BANK'].map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Booking validity</label>
            <select value={form.expiryDays} onChange={e => setForm(f => ({...f, expiryDays: Number(e.target.value)}))} className="w-full px-3 py-2.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-400 dark:focus:border-blue-500 transition-colors" >
              <option value={7}>7 days</option>
              <option value={15}>15 days</option>
              <option value={30}>30 days</option>
              <option value={60}>60 days</option>
              <option value={90}>90 days</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Notes (optional)</label>
            <textarea rows={2} placeholder="Koi khaas baat?" value={form.notes} onChange={e => setForm(f => ({...f, notes: e.target.value}))} className="w-full px-3 py-2.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-400 dark:focus:border-blue-500 resize-none transition-colors" />
          </div>
        </div>
        <div className="p-5 border-t border-slate-100 dark:border-slate-800 flex gap-3">
          <button onClick={onClose} className="flex-1 py-3 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors border border-transparent dark:border-slate-700">Cancel</button>
          <button onClick={handleSubmit} disabled={createMut.isPending} className="flex-1 py-3 bg-blue-600 text-white rounded-xl font-black hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2 transition-colors" >
            {createMut.isPending ? <><RefreshCw size={14} className="animate-spin"/> Booking...</> : <><BookMarked size={14}/> Book Now</>}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function CustomerBookings() {
  const qc   = useQueryClient();
  const user = JSON.parse(localStorage.getItem('munshi_user') || '{}');
  const [showModal,  setShowModal]  = useState(false);
  const [activeTab,  setActiveTab]  = useState('ACTIVE');

  const { data: stores = [] } = useQuery({
    queryKey: ['my-stores'],
    queryFn:  () => api.get('/customers/my-stores').then(r => toList(r.data, 'stores')),
    staleTime: 300000,
  });
  const adminId = user.linkedAdminId || stores[0]?.adminId || user.parentId || '';

  const { data: bookings = [], isLoading, refetch } = useQuery({
    queryKey: ['customer-bookings', adminId],
    queryFn:  () => api.get(`/bookings/my${adminId ? `?adminId=${adminId}` : ''}`).then(r => toList(r.data, 'bookings')),
  });

  const cancelMut = useMutation({
    mutationFn: (id) => api.patch(`/bookings/${id}/cancel`),
    onSuccess: () => { toast.success('Booking cancel ho gayi'); qc.invalidateQueries({ queryKey: ['customer-bookings'] }); },
    onError:   (e) => toast.error(e.response?.data?.message || 'Cancel nahi hua'),
  });

  const filtered  = bookings.filter(b => b.status === activeTab);
  const tabCounts = { ACTIVE: 0, REDEEMED: 0, CANCELLED: 0, EXPIRED: 0 };
  bookings.forEach(b => { if (tabCounts[b.status] !== undefined) tabCounts[b.status]++; });

  return (
    <div className="max-w-2xl mx-auto space-y-5 pb-10">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-slate-800 dark:text-slate-100 flex items-center gap-2"><BookMarked className="text-blue-600 dark:text-blue-400"/> My Bookings</h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">Price-lock advance bookings</p>
        </div>
        <button onClick={() => setShowModal(true)} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl font-bold text-sm transition-colors shadow-sm" >
          <Plus size={16}/> New Booking
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl border border-transparent dark:border-slate-700">
        {['ACTIVE','REDEEMED','CANCELLED','EXPIRED'].map(tab => (
          <button key={tab} onClick={() => setActiveTab(tab)} className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${activeTab === tab ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`} >
            {tab}
            {tabCounts[tab] > 0 && (
              <span className={`w-4 h-4 rounded-full text-[9px] flex items-center justify-center
                ${activeTab === tab ? 'bg-blue-600 text-white' : 'bg-slate-300 dark:bg-slate-600 text-slate-600 dark:text-slate-300'}`}>
                {tabCounts[tab]}
              </span>
            )}
          </button>
        ))}
      </div>
      {isLoading ? (
        <div className="text-center py-12"><RefreshCw className="animate-spin mx-auto text-slate-300 dark:text-slate-500" size={28}/></div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12">
          <BookMarked size={40} className="mx-auto text-slate-200 dark:text-slate-700 mb-3"/>
          <p className="text-slate-500 dark:text-slate-400 font-medium">Koi {activeTab.toLowerCase()} booking nahi</p>
          {activeTab === 'ACTIVE' && (
            <button onClick={() => setShowModal(true)} className="mt-3 text-blue-600 dark:text-blue-400 text-sm font-bold hover:underline transition-colors">Pehli booking banao →</button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(b => (
            <BookingCard key={b.id} booking={b} onCancel={(id) => cancelMut.mutate(id)}/>
          ))}
        </div>
      )}
      {showModal && <NewBookingModal onClose={() => setShowModal(false)} adminId={adminId}/>}
    </div>
  );
}