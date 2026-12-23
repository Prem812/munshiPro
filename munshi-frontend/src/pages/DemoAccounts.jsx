import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Clock, X, CheckCircle, AlertTriangle, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import api   from '../api/axiosConfig';
import { toList } from '../utils/list';

const fmtDate = d => d
  ? new Date(d).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' })
  : '—';

export default function DemoAccounts() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form,     setForm]     = useState({ mobile: '', firmName: '', name: '', email: '', notes: '' });
  const [created,  setCreated]  = useState(null);

  const { data: demos = [], isLoading, refetch } = useQuery({
    queryKey: ['demo-accounts'],
    queryFn:  () => api.get('/users/demo-accounts').then(r => toList(r.data)),
    staleTime: 1000 * 60 * 2,
  });

  const createMut = useMutation({
    mutationFn: (data) => api.post('/users/demo', data).then(r => r.data),
    onSuccess: (data) => {
      setCreated(data);
      setShowForm(false);
      setForm({ mobile: '', firmName: '', name: '', email: '', notes: '' });
      qc.invalidateQueries({ queryKey: ['demo-accounts'] });
      toast.success('Demo account created!');
    },
    onError: (e) => toast.error(e.response?.data?.message || 'Failed to create demo account'),
  });

  const expireMut = useMutation({
    mutationFn: (demoId) => api.delete(`/users/demo/${demoId}`).then(r => r.data),
    onSuccess: () => {
      toast.success('Demo account expired');
      qc.invalidateQueries({ queryKey: ['demo-accounts'] });
    },
    onError: () => toast.error('Failed to expire account'),
  });

  return (
    <div className="space-y-5 pb-10">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-slate-800 dark:text-slate-100 flex items-center gap-2 transition-colors">
            <Clock className="text-amber-600 dark:text-amber-500"/> Demo Accounts
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5 transition-colors">7-day auto-expiry demo accounts banao prospects ke liye</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => refetch()} className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
            <RefreshCw size={15} className={`text-slate-500 dark:text-slate-400 ${isLoading ? 'animate-spin' : ''}`}/>
          </button>
          <button onClick={() => setShowForm(true)} className="flex items-center gap-2 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-sm font-bold transition-colors">
            <Plus size={14}/> New Demo
          </button>
        </div>
      </div>
      {created && (
        <div className="bg-green-50 dark:bg-green-900/20 border border-green-300 dark:border-green-800/50 rounded-2xl p-5 transition-colors">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-black text-green-800 dark:text-green-400 flex items-center gap-2">
                <CheckCircle size={16}/> Demo Account Ready — Share with prospect
              </p>
              <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <div className="bg-white dark:bg-slate-800 rounded-xl p-3 border border-transparent dark:border-slate-700 transition-colors">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Mobile</p>
                  <p className="font-mono font-black text-slate-800 dark:text-slate-100">{created.mobile}</p>
                </div>
                <div className="bg-white dark:bg-slate-800 rounded-xl p-3 border border-transparent dark:border-slate-700 transition-colors">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Temp Password</p>
                  <p className="font-mono font-black text-amber-700 dark:text-amber-400">{created.password}</p>
                </div>
                <div className="bg-white dark:bg-slate-800 rounded-xl p-3 border border-transparent dark:border-slate-700 transition-colors">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Valid Until</p>
                  <p className="font-black text-slate-800 dark:text-slate-100">{fmtDate(created.expiresAt)}</p>
                </div>
                <div className="bg-white dark:bg-slate-800 rounded-xl p-3 border border-transparent dark:border-slate-700 transition-colors">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Login URL</p>
                  <p className="font-mono text-xs text-blue-600 dark:text-blue-400">app.munshipro.com</p>
                </div>
              </div>
            </div>
            <button onClick={() => setCreated(null)} className="text-green-400 hover:text-green-600 dark:hover:text-green-300 transition-colors"><X size={18}/></button>
          </div>
        </div>
      )}
      {showForm && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 transition-colors">
          <h3 className="font-black text-slate-800 dark:text-slate-100 mb-4">Create Demo Account</h3>
          <div className="grid grid-cols-2 gap-3">
            {[
              { key: 'mobile',   label: 'Mobile (login ID)', placeholder: '9876543210', type: 'tel', required: true },
              { key: 'firmName', label: 'Firm Name',          placeholder: 'ABC Traders',  type: 'text', required: true },
              { key: 'name',     label: 'Contact Name',       placeholder: 'Ramesh Ji',    type: 'text', required: false },
              { key: 'email',    label: 'Email (optional)',   placeholder: 'abc@gmail.com',type: 'email', required: false },
            ].map(field => (
              <div key={field.key}>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  {field.label} {field.required && <span className="text-red-500 dark:text-red-400">*</span>}
                </label>
                <input type={field.type} value={form[field.key]} onChange={e => setForm(p => ({ ...p, [field.key]: e.target.value }))} placeholder={field.placeholder} className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm outline-none focus:border-amber-500 dark:focus:border-amber-500 transition-colors" />
              </div>
            ))}
            <div className="col-span-2">
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">Notes (internal)</label>
              <input type="text" value={form.notes} onChange={e => setForm(p => ({ ...p, notes: e.target.value }))} placeholder="Prospect se kab baat hui, kya dikhaana hai..." className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm outline-none focus:border-amber-500 dark:focus:border-amber-500 transition-colors" />
            </div>
          </div>
          <div className="flex gap-3 mt-4">
            <button onClick={() => setShowForm(false)} className="flex-1 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors" >
              Cancel
            </button>
            <button disabled={createMut.isPending || !form.mobile || !form.firmName} className="flex-1 py-2.5 bg-amber-600 hover:bg-amber-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white rounded-xl text-sm font-bold transition-colors" >
              {createMut.isPending ? 'Creating...' : 'Create Demo (7 days)'}
            </button>
          </div>
        </div>
      )}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden transition-colors">
        <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between">
          <h3 className="font-black text-slate-700 dark:text-slate-300">All Demo Accounts</h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">{demos.length} total</span>
        </div>
        {isLoading ? (
          <div className="py-12 text-center text-slate-400 dark:text-slate-500">Loading...</div>
        ) : demos.length === 0 ? (
          <div className="py-12 text-center text-slate-400 dark:text-slate-500">
            <Clock size={32} className="mx-auto mb-2 opacity-30"/>
            <p>Koi demo account nahi bana</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-50 dark:divide-slate-800/50">
            {demos.map(demo => {
              const isExpired  = demo.isExpired || new Date(demo.expiresAt) < new Date();
              const daysLeft   = Math.max(0, demo.daysLeft || 0);
              const isUrgent   = daysLeft <= 1 && !isExpired;

              return (
                <div key={demo.id} className={`px-5 py-4 flex items-center justify-between transition-colors
                  ${isExpired ? 'opacity-50' : 'hover:bg-slate-50/50 dark:hover:bg-slate-800/30'}`}>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-bold text-slate-800 dark:text-slate-200">{demo.admin?.firmName || 'Unknown'}</p>
                      {isExpired && (
                        <span className="px-2 py-0.5 bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-400 text-[10px] font-black rounded-full">Expired</span>
                      )}
                      {isUrgent && !isExpired && (
                        <span className="px-2 py-0.5 bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-400 text-[10px] font-black rounded-full">Expires tomorrow</span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Mobile: <span className="font-mono">{demo.admin?.mobile}</span>
                      {demo.notes && <span className="ml-2 text-slate-400 dark:text-slate-500">• {demo.notes}</span>}
                    </p>
                    <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">Created: {fmtDate(demo.createdAt)} → Expires: {fmtDate(demo.expiresAt)}</p>
                  </div>
                  <div className="flex items-center gap-3 flex-shrink-0 ml-4">
                    {!isExpired && (
                      <div className={`text-center px-3 py-1.5 rounded-xl
                        ${daysLeft <= 1 ? 'bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-400' : 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400'}`}>
                        <p className="text-lg font-black leading-none">{daysLeft}</p>
                        <p className="text-[9px] font-bold">days left</p>
                      </div>
                    )}
                    {!isExpired && (
                      <button onClick={() => expireMut.mutate(demo.id)} disabled={expireMut.isPending} className="px-3 py-1.5 bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/40 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 rounded-xl text-xs font-bold transition-colors" >Expire Now</button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}