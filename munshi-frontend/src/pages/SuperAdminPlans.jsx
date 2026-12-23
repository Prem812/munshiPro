import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Layers, Plus, Edit3, Save, X, RefreshCw, Check, Zap,
  Users, Package, Receipt, Store, UserCog,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';
import { toList } from '../utils/list';

const fmt = v => `₹${Number(v || 0).toLocaleString('en-IN')}`;

const FEATURE_LIST = [
  { key: 'canUseAI',              label: 'AI Features',           desc: 'Command mode, predictions, auto-marketing' },
  { key: 'canUseMultiStore',      label: 'Multi-Store',           desc: 'Manage multiple shop locations'            },
  { key: 'canUseEInvoice',        label: 'E-Invoice & EWB',       desc: 'e-Invoice and e-Way Bill generation'       },
  { key: 'canUseLoyalty',         label: 'Loyalty Program',       desc: 'Points, cashback & tier management'        },
  { key: 'canUseTally',           label: 'Tally Export',          desc: 'Export data to Tally software'             },
  { key: 'canUseAdvancedReports', label: 'Advanced Reports',      desc: 'Detailed CA-grade reports'                 },
  { key: 'canUseMarketing',       label: 'Marketing Broadcast',   desc: 'AI-powered targeted campaigns'             },
  { key: 'canUseBookings',        label: 'Advance Bookings',      desc: 'Price-lock customer bookings'              },
  { key: 'canUseWhatsApp',        label: 'WhatsApp Integration',  desc: 'Send bills and OTP via WhatsApp'           },
  { key: 'canUseRazorpay',        label: 'Razorpay Payments',     desc: 'Online payment gateway integration'        },
  { key: 'canUseCustomDomain',    label: 'Custom Domain',         desc: 'White-label with own domain'               },
  { key: 'canUseGstReturn',       label: 'GST Returns',           desc: 'GSTR-1/2B/3B filing support'              },
  { key: 'canUseMultiPayment',    label: 'Multi-Payment Mode',    desc: 'Split payments across multiple modes'      },
  { key: 'canViewAuditLogs',      label: 'Audit Logs',            desc: 'Full activity and change history'          },
  { key: 'canUsePurchases',       label: 'Purchase Management',   desc: 'Supplier and purchase invoices'            },
];

const PLAN_COLORS = ['#64748b','#3b82f6','#8b5cf6','#f59e0b','#10b981','#ef4444'];

const emptyPlan = {
  name: '', displayName: '', price: '', yearlyPrice: '', validity: 30,
  description: '', badge: '', color: '#3b82f6', sortOrder: 0,
  features: {
    canUseAI: false, canUseMultiStore: false, canUseEInvoice: false,
    canUseLoyalty: false, canUseTally: false, canUseAdvancedReports: false,
    canUseMarketing: false, canUseBookings: false, canUseWhatsApp: false,
    canUseRazorpay: false, canUseCustomDomain: false, canUseGstReturn: true,
    canUseMultiPayment: false, canViewAuditLogs: false, canUsePurchases: true,
    maxBillsPerMonth: 100, maxProducts: 500, maxEmployees: 2, maxStores: 1,
  },
};

function PlanEditor({ plan: initialPlan, onClose, onSave }) {
  const [plan, setPlan] = useState(initialPlan ? { ...initialPlan, features: { ...(initialPlan.features || emptyPlan.features) } } : { ...emptyPlan, features: { ...emptyPlan.features } });

  const setFeature = (key, val) => setPlan(p => ({ ...p, features: { ...p.features, [key]: val } }));
  const setField   = (key, val) => setPlan(p => ({ ...p, [key]: val }));

  return (
    <div className="fixed inset-0 bg-black/50 flex items-start justify-center p-4 z-50 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-2xl my-4">
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-700 sticky top-0 bg-white dark:bg-slate-900 rounded-t-2xl">
          <h2 className="font-black text-slate-800 dark:text-slate-100 text-lg">{initialPlan ? 'Plan Edit Karo' : 'Naya Plan Banao'}</h2>
          <button onClick={onClose}><X size={18} className="text-slate-400"/></button>
        </div>

        <div className="p-5 space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Plan key (e.g. STARTER)</label>
              <input value={plan.name} onChange={e => setField('name', e.target.value.toUpperCase())} disabled={!!initialPlan} className="w-full px-3 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-400 disabled:bg-slate-50 font-mono" placeholder="STARTER" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Display name</label>
              <input value={plan.displayName} onChange={e => setField('displayName', e.target.value)} className="w-full px-3 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-400" placeholder="Starter" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Monthly price (₹)</label>
              <input type="number" min="0" value={plan.price} onChange={e => setField('price', e.target.value)} className="w-full px-3 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-400" placeholder="499" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Yearly price (₹)</label>
              <input type="number" min="0" value={plan.yearlyPrice} onChange={e => setField('yearlyPrice', e.target.value)} className="w-full px-3 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-400" placeholder="4999" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Badge (optional)</label>
              <input value={plan.badge || ''} onChange={e => setField('badge', e.target.value)} className="w-full px-3 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-400" placeholder="Most Popular" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Color</label>
              <div className="flex items-center gap-2">
                <input type="color" value={plan.color || '#3b82f6'} onChange={e => setField('color', e.target.value)} className="w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer p-1" />
                <div className="flex gap-1.5">
                  {PLAN_COLORS.map(c => (
                    <button key={c} onClick={() => setField('color', c)} className="w-6 h-6 rounded-full border-2 transition-all" style={{ background: c, borderColor: plan.color === c ? '#1e293b' : 'transparent' }} />
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Description</label>
            <input value={plan.description || ''} onChange={e => setField('description', e.target.value)} className="w-full px-3 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-400" placeholder="Perfect for small retail shops" />
          </div>
          <div>
            <p className="text-xs font-black text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-3">Numeric Limits</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { key: 'maxBillsPerMonth', label: 'Max Bills/Month',  icon: Receipt  },
                { key: 'maxProducts',      label: 'Max Products',     icon: Package  },
                { key: 'maxEmployees',     label: 'Max Employees',    icon: UserCog  },
                { key: 'maxStores',        label: 'Max Stores',       icon: Store    },
              ].map(({ key, label, icon: Icon }) => (
                <div key={key} className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3">
                  <div className="flex items-center gap-1.5 mb-2">
                    <Icon size={12} className="text-slate-500 dark:text-slate-400"/>
                    <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">{label}</span>
                  </div>
                  <input type="number" min="0" value={plan.features[key] === 999999 ? '' : plan.features[key]} placeholder="999999 = unlimited" onChange={e => setFeature(key, e.target.value === '' ? 999999 : Number(e.target.value))} className="w-full px-2 py-1.5 border border-slate-200 dark:border-slate-700 rounded-lg text-sm outline-none focus:border-blue-400 bg-white dark:bg-slate-900" />
                </div>
              ))}
            </div>
          </div>
          <div>
            <p className="text-xs font-black text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-3">Feature Access</p>
            <div className="space-y-2">
              {FEATURE_LIST.map(({ key, label, desc }) => (
                <div key={key} className={`flex items-center justify-between p-3 rounded-xl border transition-colors ${plan.features[key] ? 'border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-900/20' : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50'}`}>
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm font-bold ${plan.features[key] ? 'text-blue-800 dark:text-blue-400' : 'text-slate-600 dark:text-slate-300'}`}>{label}</p>
                    <p className="text-xs text-slate-400">{desc}</p>
                  </div>
                  <button onClick={() => setFeature(key, !plan.features[key])} className={`ml-3 w-11 h-6 rounded-full transition-colors flex-shrink-0 relative ${plan.features[key] ? 'bg-blue-600' : 'bg-slate-300'}`} >
                    <span className={`absolute top-0.5 w-5 h-5 bg-white dark:bg-slate-900 rounded-full shadow transition-transform ${plan.features[key] ? 'translate-x-5' : 'translate-x-0.5'}`}/>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="p-5 border-t flex gap-3 sticky bottom-0 bg-white dark:bg-slate-900 rounded-b-2xl">
          <button onClick={onClose} className="flex-1 py-3 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl font-bold hover:bg-slate-200 dark:hover:bg-slate-800">Cancel</button>
          <button onClick={() => onSave(plan)} className="flex-1 py-3 bg-blue-600 text-white rounded-xl font-black hover:bg-blue-700 flex items-center justify-center gap-2" ><Save size={16}/> Save Plan</button>
        </div>
      </div>
    </div>
  );
}

export default function SuperAdminPlans() {
  const qc = useQueryClient();
  const [editing,   setEditing]   = useState(null);
  const [showNew,   setShowNew]   = useState(false);

  const { data: plans = [], isLoading } = useQuery({
    queryKey: ['sa-plans'],
    queryFn:  () => api.get('/plans').then(r => toList(r.data)),
  });

  const createMut = useMutation({
    mutationFn: (data) => api.post('/plans', data),
    onSuccess: () => { toast.success('Plan ban gaya!'); qc.invalidateQueries({queryKey:['sa-plans']}); setShowNew(false); },
    onError:   (e) => toast.error(e.response?.data?.message || 'Failed'),
  });
  const updateMut = useMutation({
    mutationFn: ({ id, data }) => api.put(`/plans/${id}`, data),
    onSuccess: () => { toast.success('Plan update ho gaya!'); qc.invalidateQueries({queryKey:['sa-plans']}); setEditing(null); },
    onError:   (e) => toast.error(e.response?.data?.message || 'Failed'),
  });
  const seedMut = useMutation({
    mutationFn: () => api.post('/plans/seed'),
    onSuccess: (r) => { toast.success(r.data.message); qc.invalidateQueries({queryKey:['sa-plans']}); },
    onError:   (e) => toast.error(e.response?.data?.message || 'Seed failed'),
  });

  const featCount = (plan) => {
    const f = plan.features || {};
    return FEATURE_LIST.filter(({ key }) => f[key] === true).length;
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-10">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-slate-800 dark:text-slate-100 flex items-center gap-2"><Layers className="text-blue-600 dark:text-blue-400"/> Subscription Plans</h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">Plans banao, features assign karo, pricing set karo</p>
        </div>
        <div className="flex gap-2">
          {plans.length === 0 && (
            <button onClick={() => seedMut.mutate()} disabled={seedMut.isPending} className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 text-white rounded-xl text-sm font-bold hover:bg-emerald-700 disabled:opacity-50">
              {seedMut.isPending ? <RefreshCw size={14} className="animate-spin"/> : <Zap size={14}/>}
              Seed Defaults
            </button>
          )}
          <button onClick={() => setShowNew(true)} className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-bold hover:bg-blue-700" ><Plus size={16}/> New Plan</button>
        </div>
      </div>
      {isLoading ? (
        <div className="text-center py-16"><RefreshCw className="animate-spin mx-auto text-slate-300" size={28}/></div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {plans.map(plan => (
            <div key={plan.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden hover:shadow-md transition-shadow">
              <div className="h-2" style={{ background: plan.color }}/>
              <div className="p-4">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <div className="flex items-center gap-2 mb-0.5">
                      <h3 className="font-black text-slate-800 dark:text-slate-100">{plan.displayName}</h3>
                      {plan.badge && (
                        <span className="text-[9px] font-black px-1.5 py-0.5 rounded-full text-white" style={{ background: plan.color }}>{plan.badge}</span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 font-mono">{plan.name}</p>
                  </div>
                  <button onClick={() => setEditing(plan)} className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-600 transition-colors"><Edit3 size={14}/></button>
                </div>
                <div className="mb-3">
                  <p className="text-2xl font-black text-slate-800 dark:text-slate-100">{plan.price === 0 ? 'Free' : fmt(plan.price)}</p>
                  {plan.price > 0 && <p className="text-xs text-slate-400">per month</p>}
                </div>
                <div className="grid grid-cols-2 gap-1.5 mb-3 text-xs">
                  <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg px-2 py-1.5 flex items-center gap-1">
                    <Receipt size={10} className="text-slate-400"/>
                    <span className="text-slate-600 dark:text-slate-300">{plan.maxBillsPerMonth >= 999999 ? '∞' : plan.maxBillsPerMonth} bills</span>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg px-2 py-1.5 flex items-center gap-1">
                    <Package size={10} className="text-slate-400"/>
                    <span className="text-slate-600 dark:text-slate-300">{plan.maxProducts >= 999999 ? '∞' : plan.maxProducts} products</span>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg px-2 py-1.5 flex items-center gap-1">
                    <UserCog size={10} className="text-slate-400"/>
                    <span className="text-slate-600 dark:text-slate-300">{plan.maxEmployees >= 999999 ? '∞' : plan.maxEmployees} staff</span>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg px-2 py-1.5 flex items-center gap-1">
                    <Users size={10} className="text-slate-400"/>
                    <span className="text-slate-600 dark:text-slate-300">{plan._count?.users || 0} users</span>
                  </div>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-bold text-slate-700 dark:text-slate-200">{featCount(plan)}</span>/{FEATURE_LIST.length} features
                  <div className="mt-1.5 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full rounded-full transition-all" style={{ background: plan.color, width: `${(featCount(plan)/FEATURE_LIST.length)*100}%` }}/>
                  </div>
                </div>
                <div className={`mt-3 text-center text-[11px] font-bold px-2 py-1 rounded-lg ${plan.isActive ? 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400' : 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400'}`}>
                  {plan.isActive ? 'Active' : 'Inactive'}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showNew && (
        <PlanEditor onClose={() => setShowNew(false)} onSave={(data) => createMut.mutate(data)} />
      )}
      {editing && (
        <PlanEditor plan={editing} onClose={() => setEditing(null)} onSave={(data) => updateMut.mutate({ id: editing.id, data })} />
      )}
    </div>
  );
}