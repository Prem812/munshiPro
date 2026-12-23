// src/pages/Customers.jsx — REPLACE EXISTING
// Key fixes:
// 1. Auto-refreshes when billing creates a new customer (via dataEvents)
// 2. Dark mode support
// 3. Mobile responsive
import React, { useState, useEffect, useCallback } from 'react';
import {
  Users, Search, Phone, Mail, MapPin, X, Eye,
  TrendingUp, Clock, Tag, Star, RefreshCw,
  IndianRupee, Filter, Download, ChevronRight,
  UserCheck, ArrowUpDown, ReceiptText, Plus,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';
import { localDate } from '../utils/date';
import { toList } from '../utils/list';
import { useDataEvent, EVENTS } from '../api/dataEvents';
import * as XLSX from 'xlsx';

const fmtDate = d => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
const fmt     = v => `₹${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

function StatBox({ label, value, sub, color = 'slate' }) {
  const cls = {
    blue:   'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20 border-blue-100 dark:border-blue-900',
    green:  'text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/20 border-green-100 dark:border-green-900',
    red:    'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 border-red-100 dark:border-red-900',
    amber:  'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 border-amber-100 dark:border-amber-900',
    slate:  'text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 border-slate-100 dark:border-slate-700',
  };
  return (
    <div className={`rounded-2xl px-4 py-3 border ${cls[color]}`}>
      <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500">{label}</p>
      <p className={`text-2xl font-black mt-0.5`}>{value}</p>
      {sub && <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">{sub}</p>}
    </div>
  );
}

// ── Add customer modal ─────────────────────────────────────────────────────────
function AddCustomerModal({ onClose, onSuccess }) {
  const [form, setForm] = useState({ mobile: '', name: '', email: '', gstin: '', state: 'Madhya Pradesh' });
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleSave = async () => {
    if (!form.mobile || form.mobile.length !== 10) return toast.error('10-digit mobile daalo');
    if (!form.name) return toast.error('Name required');
    setSaving(true);
    try {
      await api.post('/customers/admin/add', form);
      toast.success('Customer add ho gaya!');
      onSuccess();
      onClose();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Add fail hua');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-sm border border-slate-200 dark:border-slate-700">
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800">
          <h3 className="font-black text-slate-800 dark:text-slate-100">New Customer</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X size={18}/></button>
        </div>
        <div className="p-5 space-y-3">
          {[
            { key: 'mobile', label: 'Mobile *', type: 'tel', placeholder: '10-digit mobile' },
            { key: 'name',   label: 'Name *',   type: 'text', placeholder: 'Customer name'  },
            { key: 'email',  label: 'Email',    type: 'email',placeholder: 'Optional'       },
            { key: 'gstin',  label: 'GSTIN (B2B)', type: 'text', placeholder: 'Optional'    },
          ].map(f => (
            <div key={f.key}>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">{f.label}</label>
              <input type={f.type} value={form[f.key]} onChange={e => set(f.key, e.target.value)}
                placeholder={f.placeholder}
                className="w-full px-3 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-400 dark:focus:border-blue-500 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-400"/>
            </div>
          ))}
        </div>
        <div className="p-5 border-t border-slate-100 dark:border-slate-800 flex gap-3">
          <button onClick={onClose} className="flex-1 py-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl font-bold text-slate-600 dark:text-slate-300">Cancel</button>
          <button onClick={handleSave} disabled={saving}
            className="flex-1 py-2.5 bg-blue-600 text-white rounded-xl font-black hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2">
            {saving ? <RefreshCw size={14} className="animate-spin"/> : null}
            {saving ? 'Saving...' : 'Add Customer'}
          </button>
        </div>
      </div>
    </div>
  );
}

const Customers = () => {
  const [customers,     setCustomers]     = useState([]);
  const [isLoading,     setIsLoading]     = useState(true);
  const [isRefreshing,  setIsRefreshing]  = useState(false);
  const [searchTerm,    setSearchTerm]    = useState('');
  const [sortBy,        setSortBy]        = useState('recent');
  const [filterType,    setFilterType]    = useState('ALL');
  const [preview,       setPreview]       = useState(null);
  const [custDetail,    setCustDetail]    = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [showAdd,       setShowAdd]       = useState(false);
  const [currentPage,   setCurrentPage]   = useState(1);
  const PER_PAGE = 20;

  const fetchCustomers = useCallback(async (bg = false) => {
    if (!bg) setIsLoading(true);
    else setIsRefreshing(true);
    try {
      const res = await api.get('/customers/admin/all');
      setCustomers(toList(res.data, 'customers'));
    } catch {
      if (!bg) toast.error('Customers load fail');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => { fetchCustomers(); }, [fetchCustomers]);
  useEffect(() => { setCurrentPage(1); }, [searchTerm, sortBy, filterType]);

  // ── Auto-refresh when billing creates customer ────────────────────────────
  useDataEvent(EVENTS.INVOICE_CREATED,  useCallback(() => fetchCustomers(true), [fetchCustomers]));
  useDataEvent(EVENTS.CUSTOMER_LINKED,  useCallback(() => fetchCustomers(true), [fetchCustomers]));

  const openPreview = async (customer) => {
    setPreview(customer);
    setCustDetail(null);
    setDetailLoading(true);
    try {
      const res = await api.get(`/customers/${customer.id}/invoices`);
      setCustDetail(res.data);
    } catch {
      setCustDetail({ invoices: [], totalSpent: 0, totalOrders: 0 });
    } finally {
      setDetailLoading(false);
    }
  };

  const filtered = customers.filter(c => {
    const s = searchTerm.toLowerCase();
    const matchSearch = !s ||
      (c.name  || '').toLowerCase().includes(s) ||
      (c.mobile|| '').includes(s) ||
      (c.email || '').toLowerCase().includes(s) ||
      (c.gstin || '').toLowerCase().includes(s);
    const matchType = filterType === 'ALL' ||
      (filterType === 'B2B' && c.gstin) ||
      (filterType === 'B2C' && !c.gstin);
    return matchSearch && matchType;
  }).sort((a, b) => {
    if (sortBy === 'name')     return (a.name || '').localeCompare(b.name || '');
    if (sortBy === 'spent')    return (b.totalSpent || 0) - (a.totalSpent || 0);
    if (sortBy === 'orders')   return (b.totalOrders || 0) - (a.totalOrders || 0);
    if (sortBy === 'due')      return (b.totalDue || 0) - (a.totalDue || 0);
    return new Date(b.linkedAt || b.createdAt || 0).getTime() - new Date(a.linkedAt || a.createdAt || 0).getTime();
  });

  const totalPages = Math.ceil(filtered.length / PER_PAGE);
  const paginated  = filtered.slice((currentPage - 1) * PER_PAGE, currentPage * PER_PAGE);

  const totalSpent = customers.reduce((s, c) => s + (c.totalSpent || 0), 0);
  const totalDue   = customers.reduce((s, c) => s + (c.totalDue   || 0), 0);

  const exportExcel = () => {
    const data = filtered.map(c => ({
      Name:      c.name,
      Mobile:    c.mobile,
      Email:     c.email || '',
      GSTIN:     c.gstin || '',
      'Total Spent': c.totalSpent?.toFixed(2) || '0',
      'Total Due':   c.totalDue?.toFixed(2)   || '0',
      Orders:    c.totalOrders || 0,
      'Last Purchase': fmtDate(c.lastPurchase),
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Customers');
    XLSX.writeFile(wb, `customers-${localDate()}.xlsx`);
    toast.success('Excel downloaded!');
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-10">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-blue-600 text-white rounded-xl">
            <Users size={20}/>
          </div>
          <div>
            <h1 className="text-lg font-black text-slate-800 dark:text-slate-100">Customers</h1>
            <p className="text-slate-500 dark:text-slate-400 text-xs">{customers.length} total</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button onClick={() => fetchCustomers(true)} disabled={isRefreshing}
            className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors">
            <RefreshCw size={15} className={isRefreshing ? 'animate-spin' : ''}/>
          </button>
          <button onClick={exportExcel}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-colors">
            <Download size={13}/> Export
          </button>
          <button onClick={() => setShowAdd(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-colors">
            <Plus size={13}/> Add Customer
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatBox label="Total customers" value={customers.length} color="blue"/>
        <StatBox label="B2B (with GSTIN)" value={customers.filter(c => c.gstin).length} color="green"/>
        <StatBox label="Total revenue" value={fmt(totalSpent)} color="slate"/>
        <StatBox label="Pending dues" value={fmt(totalDue)} color="red"/>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
          <input type="text" placeholder="Search name, mobile, email, GSTIN..."
            value={searchTerm} onChange={e => setSearchTerm(e.target.value)}
            className="w-full pl-8 pr-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-400 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-400"/>
        </div>
        <div className="flex gap-2">
          {/* Type filter */}
          <div className="flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl gap-0.5">
            {['ALL','B2C','B2B'].map(f => (
              <button key={f} onClick={() => setFilterType(f)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all
                  ${filterType === f ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 shadow-sm' : 'text-slate-500 dark:text-slate-400'}`}>
                {f}
              </button>
            ))}
          </div>
          {/* Sort */}
          <select value={sortBy} onChange={e => setSortBy(e.target.value)}
            className="px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 outline-none">
            <option value="recent">Latest</option>
            <option value="name">Name</option>
            <option value="spent">Most Spent</option>
            <option value="orders">Most Orders</option>
            <option value="due">Most Due</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="py-16 text-center">
            <RefreshCw className="animate-spin mx-auto text-slate-300" size={24}/>
            <p className="text-slate-400 text-sm mt-2">Loading customers...</p>
          </div>
        ) : paginated.length === 0 ? (
          <div className="py-16 text-center">
            <Users size={40} className="mx-auto text-slate-200 dark:text-slate-700 mb-3"/>
            <p className="text-slate-500 dark:text-slate-400 font-medium">
              {searchTerm || filterType !== 'ALL' ? 'No customers match this filter' : 'Koi customer nahi hai yet'}
            </p>
            {!searchTerm && filterType === 'ALL' && (
              <p className="text-slate-400 text-sm mt-1">Bill banao — customer automatically add ho jayega</p>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 text-left text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">Customer</th>
                  <th className="px-4 py-3 text-left text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider hidden md:table-cell">Contact</th>
                  <th className="px-4 py-3 text-right text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">Spent</th>
                  <th className="px-4 py-3 text-right text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider hidden sm:table-cell">Due</th>
                  <th className="px-4 py-3 text-center text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider hidden lg:table-cell">Orders</th>
                  <th className="px-4 py-3 text-center text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
                {paginated.map(c => (
                  <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center text-blue-700 dark:text-blue-400 font-black text-xs flex-shrink-0">
                          {(c.name || '?').charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="font-bold text-slate-800 dark:text-slate-100">{c.name || '—'}</p>
                          <div className="flex items-center gap-2 mt-0.5">
                            {c.gstin && <span className="text-[9px] font-black bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-400 px-1.5 py-0.5 rounded">B2B</span>}
                            <span className="text-[10px] text-slate-400 dark:text-slate-500">{fmtDate(c.lastPurchase || c.linkedAt)}</span>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell">
                      <p className="text-slate-700 dark:text-slate-300 font-medium">{c.mobile}</p>
                      {c.email && <p className="text-slate-400 dark:text-slate-500 text-[11px] truncate max-w-[160px]">{c.email}</p>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <p className="font-black text-slate-800 dark:text-slate-100">{fmt(c.totalSpent)}</p>
                    </td>
                    <td className="px-4 py-3 text-right hidden sm:table-cell">
                      {c.totalDue > 0 ? (
                        <p className="font-bold text-red-600 dark:text-red-400">{fmt(c.totalDue)}</p>
                      ) : (
                        <p className="text-slate-300 dark:text-slate-600 text-sm">—</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center hidden lg:table-cell">
                      <span className="font-bold text-slate-600 dark:text-slate-400">{c.totalOrders || 0}</span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <button onClick={() => openPreview(c)}
                        className="p-2 bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-xl hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors">
                        <Eye size={15}/>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {(currentPage - 1) * PER_PAGE + 1}–{Math.min(currentPage * PER_PAGE, filtered.length)} of {filtered.length}
            </p>
            <div className="flex gap-2">
              <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1}
                className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs font-bold disabled:opacity-40 text-slate-700 dark:text-slate-300">
                Prev
              </button>
              <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}
                className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs font-bold disabled:opacity-40 text-slate-700 dark:text-slate-300">
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Customer detail panel */}
      {preview && (
        <div className="fixed inset-0 bg-black/50 flex items-start justify-end z-50 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md h-[calc(100vh-2rem)] flex flex-col border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800 flex-shrink-0">
              <div>
                <p className="font-black text-slate-800 dark:text-slate-100">{preview.name}</p>
                <p className="text-slate-500 dark:text-slate-400 text-xs">{preview.mobile}</p>
              </div>
              <button onClick={() => { setPreview(null); setCustDetail(null); }}
                className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-slate-400">
                <X size={18}/>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Quick stats */}
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3 text-center">
                  <p className="text-lg font-black text-slate-800 dark:text-slate-100">
                    {custDetail ? custDetail.totalOrders : '—'}
                  </p>
                  <p className="text-[10px] text-slate-400">Orders</p>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3 text-center">
                  <p className="text-lg font-black text-slate-800 dark:text-slate-100">
                    {custDetail ? fmt(custDetail.totalSpent) : '—'}
                  </p>
                  <p className="text-[10px] text-slate-400">Total spent</p>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3 text-center">
                  <p className={`text-lg font-black ${preview.totalDue > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-800 dark:text-slate-100'}`}>
                    {fmt(preview.totalDue)}
                  </p>
                  <p className="text-[10px] text-slate-400">Due</p>
                </div>
              </div>

              {/* Contact info */}
              <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-4 space-y-2">
                {preview.email && <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2"><Mail size={13} className="text-slate-400"/> {preview.email}</p>}
                {preview.state && <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2"><MapPin size={13} className="text-slate-400"/> {preview.state}</p>}
                {preview.gstin && <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2"><Tag size={13} className="text-slate-400"/> {preview.gstin}</p>}
              </div>

              {/* Invoice history */}
              <div>
                <h3 className="font-black text-slate-700 dark:text-slate-300 text-sm mb-2">Purchase History</h3>
                {detailLoading ? (
                  <div className="text-center py-6">
                    <RefreshCw className="animate-spin mx-auto text-slate-300" size={20}/>
                  </div>
                ) : custDetail?.invoices?.length === 0 ? (
                  <p className="text-slate-400 text-xs text-center py-4">Koi purchase nahi</p>
                ) : (
                  <div className="space-y-2">
                    {(custDetail?.invoices || []).map(inv => (
                      <div key={inv.id} className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800 last:border-0">
                        <div>
                          <p className="font-bold text-blue-600 dark:text-blue-400 text-sm">{inv.invoiceNumber}</p>
                          <p className="text-slate-400 text-[10px]">{fmtDate(inv.date)}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-black text-slate-800 dark:text-slate-100 text-sm">
                            {fmt(inv.grandTotal)}
                          </p>
                          <span className={`text-[9px] font-black px-2 py-0.5 rounded-full
                            ${inv.paymentStatus === 'PAID'    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400'
                            : inv.paymentStatus === 'PARTIAL'  ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400'
                            : 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400'}`}>
                            {inv.paymentStatus}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {showAdd && (
        <AddCustomerModal
          onClose={() => setShowAdd(false)}
          onSuccess={() => fetchCustomers(true)}
        />
      )}
    </div>
  );
};

export default Customers;