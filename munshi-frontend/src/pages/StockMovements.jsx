import React, { useState, useEffect, useCallback } from 'react';
import {
  ArrowDownCircle, ArrowUpCircle, ArrowLeftRight, AlertTriangle,
  RefreshCw, X, IndianRupee, Clock, CheckCircle, Truck,
  Layers, MapPin, ChevronLeft, ChevronRight, Plus, Minus,
  Zap, CheckSquare, Search, Send, History, Package, Edit2,
  Trash2, Eye, CreditCard, ExternalLink, Save, Box,
  ShoppingCart, PackagePlus, ListTodo,
} from 'lucide-react';
import api from '../api/axiosConfig';
import { toList } from '../utils/list';
import toast from 'react-hot-toast';

// ─── Type config ──────────────────────────────────────────────────────────────
const MOVEMENT_TYPES = {
  INITIAL:              { label: 'Initial Stock',     color: 'bg-slate-100 text-slate-700 dark:bg-slate-800/50 dark:text-slate-300'    },
  PURCHASE_INWARD:      { label: 'Purchase Inward',   color: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'},
  RETURN_FROM_CUSTOMER: { label: 'Customer Return',   color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'      },
  OPENING_STOCK:        { label: 'Opening Stock',     color: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400'  },
  IMPORT:               { label: 'Bulk Import',       color: 'bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-400'  },
  SALE:                 { label: 'Sale',              color: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400'  },
  DAMAGE_WRITEOFF:      { label: 'Damage Write-off',  color: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'        },
  SAMPLE_GIVEN:         { label: 'Sample Given',      color: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400'  },
  THEFT_LOSS:           { label: 'Theft / Loss',      color: 'bg-red-200 text-red-800 dark:bg-red-900/50 dark:text-red-400'        },
  EXPIRY_WASTE:         { label: 'Expiry / Waste',    color: 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400'      },
  MANUAL_ADJUSTMENT:    { label: 'Manual Adjustment', color: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'    },
  TRANSFER_IN:          { label: 'Transfer In',       color: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400'      },
  TRANSFER_OUT:         { label: 'Transfer Out',      color: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400'  },
};
const STOCK_IN_OPTIONS  = ['PURCHASE_INWARD','RETURN_FROM_CUSTOMER','OPENING_STOCK','MANUAL_ADJUSTMENT'];
const STOCK_OUT_OPTIONS = ['DAMAGE_WRITEOFF','SAMPLE_GIVEN','THEFT_LOSS','EXPIRY_WASTE','MANUAL_ADJUSTMENT'];
const UNITS = ['PCS','BOX','NOS','KG','G','LTR','ML','MTR','FT','ROLL','SET','PAIR','DOZEN','PACK'];

const fmt     = n => new Intl.NumberFormat('en-IN').format(Math.round(n || 0));
const fmtDate = d => new Date(d).toLocaleString('en-IN',{ day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit' });
const fmtD    = d => new Date(d).toLocaleDateString('en-IN');

// ─── Modal shell ──────────────────────────────────────────────────────────────
function Modal({ title, onClose, children, width='max-w-lg' }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm transition-colors">
      <div className={`bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full ${width} max-h-[90vh] overflow-y-auto custom-scrollbar transition-colors`}>
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800 transition-colors">
          <h2 className="text-base font-bold text-slate-800 dark:text-slate-100 transition-colors">{title}</h2>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"><X size={18} className="text-slate-500 dark:text-slate-400"/></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

// ─── Stock In Modal (multi-location split) ────────────────────────────────────
function StockInModal({ products, locations, onClose, onSuccess, prefill=null }) {
  const initRows = prefill?.locations?.length
    ? prefill.locations.map(l=>({ locationId:l.locationId||'', qty:'' }))
    : [{ locationId:'', qty:'' }];
  const [productId, setProductId] = useState(prefill?.id||'');
  const [type, setType]           = useState('PURCHASE_INWARD');
  const [rows, setRows]           = useState(initRows);
  const [referenceNo, setRef]     = useState('');
  const [batchNo, setBatch]       = useState('');
  const [reason, setReason]       = useState('');
  const [unitCost, setUnitCost]   = useState('');
  const [busy, setBusy]           = useState(false);

  const sel = products.find(p=>p.id===productId);
  const totalQty = rows.reduce((s,r)=>s+(parseFloat(r.qty)||0),0);

  const changeProduct = e => {
    const p = products.find(x=>x.id===e.target.value);
    setProductId(e.target.value);
    setRows(p?.locations?.length ? p.locations.map(l=>({locationId:l.locationId||'',qty:''})) : [{locationId:'',qty:''}]);
  };
  const addRow    = () => setRows(r=>[...r,{locationId:'',qty:''}]);
  const removeRow = i  => setRows(r=>r.filter((_,j)=>j!==i));
  const setRow    = (i,f,v) => setRows(r=>r.map((x,j)=>j===i?{...x,[f]:v}:x));

  const submit = async () => {
    if (!productId) return toast.error('Select a product');
    const valid = rows.filter(r=>r.locationId && parseFloat(r.qty)>0);
    if (!valid.length) return toast.error('Add at least one location with quantity > 0');
    setBusy(true);
    try {
      for (const row of valid) {
        await api.post(`/products/${productId}/stock-in`,{
          type, qty:parseFloat(row.qty), locationId:row.locationId,
          referenceNo:referenceNo||undefined, batchNo:batchNo||undefined,
          reason:reason||undefined, unitCost:unitCost?parseFloat(unitCost):undefined,
        });
      }
      toast.success(`✓ ${totalQty} units added across ${valid.length} location(s)`);
      onSuccess();
    } catch(e){ toast.error(e?.response?.data?.message||'Failed'); }
    finally { setBusy(false); }
  };

  return (
    <Modal title="📦 Stock In" onClose={onClose} width="max-w-xl">
      <div className="space-y-4 transition-colors">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 transition-colors">Product *</label>
            <select value={productId} onChange={changeProduct} className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-emerald-400 transition-colors">
              <option value="">Select product...</option>
              {products.map(p=><option key={p.id} value={p.id}>{p.name}{p.sku?` (${p.sku})`:''} — {p.stock} {p.unit}</option>)}
            </select>
            {sel && <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5 transition-colors">Current: <strong className="text-slate-700 dark:text-slate-300">{sel.stock} {sel.unit}</strong>{sel.minQuantity>0?` · Min: ${sel.minQuantity}`:''}</p>}
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 transition-colors">Type *</label>
            <select value={type} onChange={e=>setType(e.target.value)} className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-emerald-400 transition-colors">
              {STOCK_IN_OPTIONS.map(t=><option key={t} value={t}>{MOVEMENT_TYPES[t]?.label}</option>)}
            </select>
          </div>
        </div>

        {/* Location rows */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 transition-colors">Quantity by Location *</label>
            <button onClick={addRow} className="text-xs text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 font-semibold flex items-center gap-0.5 transition-colors"><Plus size={12}/>Add Location</button>
          </div>
          <div className="space-y-2">
            {rows.map((row,i)=>(
              <div key={i} className="flex gap-2 items-center">
                <select value={row.locationId} onChange={e=>setRow(i,'locationId',e.target.value)} className="flex-1 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-emerald-400 transition-colors">
                  <option value="">Select location...</option>
                  {locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
                <input type="number" min="0.01" step="0.01" placeholder="Qty" value={row.qty} onChange={e=>setRow(i,'qty',e.target.value)}
                  className="w-24 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-emerald-400 transition-colors"/>
                {rows.length>1 && <button onClick={()=>removeRow(i)} className="p-1.5 text-slate-400 hover:text-red-500 rounded hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"><Minus size={13}/></button>}
              </div>
            ))}
          </div>
          {rows.length>1 && totalQty>0 && <p className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold text-right mt-1 transition-colors">Total: +{totalQty} units</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 transition-colors">Unit Cost (₹)</label>
            <input type="number" min="0" step="0.01" placeholder="Purchase price" value={unitCost} onChange={e=>setUnitCost(e.target.value)}
              className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-emerald-400 transition-colors"/>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 transition-colors">Reference No.</label>
            <input type="text" placeholder="PO / Invoice no." value={referenceNo} onChange={e=>setRef(e.target.value)}
              className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-emerald-400 transition-colors"/>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 transition-colors">Batch No.</label>
            <input type="text" placeholder="Batch / Lot no." value={batchNo} onChange={e=>setBatch(e.target.value)}
              className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-emerald-400 transition-colors"/>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 transition-colors">Notes</label>
            <input type="text" placeholder="Optional notes" value={reason} onChange={e=>setReason(e.target.value)}
              className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-emerald-400 transition-colors"/>
          </div>
        </div>

        <div className="flex gap-3 pt-1">
          <button onClick={onClose} className="flex-1 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">Cancel</button>
          <button onClick={submit} disabled={busy} className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white rounded-xl text-sm font-semibold disabled:opacity-50 transition-colors">
            {busy?'Recording...':'✓ Record Stock In'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ─── Stock Out Modal ──────────────────────────────────────────────────────────
function StockOutModal({ products, locations, onClose, onSuccess }) {
  const [form, setForm] = useState({productId:'',type:'DAMAGE_WRITEOFF',qty:'',locationId:'',referenceNo:'',batchNo:'',reason:''});
  const [busy, setBusy] = useState(false);
  const sel = products.find(p=>p.id===form.productId);
  const locOpts = sel?.locations?.length ? sel.locations.map(l=>({id:l.locationId,name:l.location?.name||l.locationId,qty:l.quantity})) : locations.map(l=>({id:l.id,name:l.name,qty:null}));
  const locAvail = locOpts.find(l=>l.id===form.locationId)?.qty;
  const set = (f,v) => setForm(x=>({...x,[f]:v}));

  const submit = async () => {
    if (!form.productId||!form.qty||!form.locationId) return toast.error('Product, quantity and location required');
    setBusy(true);
    try {
      await api.post(`/products/${form.productId}/stock-out`,{type:form.type,qty:parseFloat(form.qty),locationId:form.locationId,referenceNo:form.referenceNo||undefined,batchNo:form.batchNo||undefined,reason:form.reason||undefined});
      toast.success('Stock out recorded!'); onSuccess();
    } catch(e){ toast.error(e?.response?.data?.message||'Failed'); } finally { setBusy(false); }
  };

  return (
    <Modal title="📤 Stock Out" onClose={onClose}>
      <div className="space-y-4 transition-colors">
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 transition-colors">Product *</label>
          <select value={form.productId} onChange={e=>setForm(x=>({...x,productId:e.target.value,locationId:''}))} className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-red-400 transition-colors">
            <option value="">Select product...</option>
            {products.map(p=><option key={p.id} value={p.id}>{p.name}{p.sku?` (${p.sku})`:''} — {p.stock} {p.unit}</option>)}
          </select>
          {sel && <p className="text-xs mt-0.5 transition-colors">Available: <strong className={sel.stock===0?'text-red-600 dark:text-red-400':'text-slate-700 dark:text-slate-300'}>{sel.stock} {sel.unit}</strong></p>}
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 transition-colors">Reason *</label>
          <select value={form.type} onChange={e=>set('type',e.target.value)} className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-red-400 transition-colors">
            {STOCK_OUT_OPTIONS.map(t=><option key={t} value={t}>{MOVEMENT_TYPES[t]?.label}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 transition-colors">Quantity *</label>
            <input type="number" min="0.01" step="0.01" placeholder="0" value={form.qty} onChange={e=>set('qty',e.target.value)} className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-red-400 transition-colors"/>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 transition-colors">Location *</label>
            <select value={form.locationId} onChange={e=>set('locationId',e.target.value)} className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-red-400 transition-colors">
              <option value="">Select...</option>
              {locOpts.map(l=><option key={l.id} value={l.id}>{l.name}{l.qty!==null?` (${l.qty} avail)`:''}</option>)}
            </select>
            {locAvail!==undefined&&locAvail!==null&&<p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5 transition-colors">Available here: {locAvail}</p>}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 transition-colors">Ref No.</label><input type="text" placeholder="Optional" value={form.referenceNo} onChange={e=>set('referenceNo',e.target.value)} className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-red-400 transition-colors"/></div>
          <div><label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 transition-colors">Notes</label><input type="text" placeholder="Optional" value={form.reason} onChange={e=>set('reason',e.target.value)} className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-red-400 transition-colors"/></div>
        </div>
        <div className="flex gap-3 pt-1">
          <button onClick={onClose} className="flex-1 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">Cancel</button>
          <button onClick={submit} disabled={busy} className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-sm font-semibold disabled:opacity-50 transition-colors">{busy?'Recording...':'✓ Record Stock Out'}</button>
        </div>
      </div>
    </Modal>
  );
}

// ─── Transfer Modal ───────────────────────────────────────────────────────────
function TransferModal({ products, locations, onClose, onSuccess }) {
  const [form, setForm] = useState({productId:'',fromLocationId:'',toLocationId:'',qty:'',reason:''});
  const [busy, setBusy] = useState(false);
  const sel = products.find(p=>p.id===form.productId);
  const fromAvail = sel?.locations?.find(l=>l.locationId===form.fromLocationId)?.quantity;
  const set = (f,v) => setForm(x=>({...x,[f]:v}));

  const submit = async () => {
    if (!form.productId||!form.fromLocationId||!form.toLocationId||!form.qty) return toast.error('All fields required');
    if (form.fromLocationId===form.toLocationId) return toast.error('Source and destination must differ');
    setBusy(true);
    try {
      await api.post(`/products/${form.productId}/transfer`,{fromLocationId:form.fromLocationId,toLocationId:form.toLocationId,qty:parseFloat(form.qty),reason:form.reason||undefined});
      toast.success('Transfer complete!'); onSuccess();
    } catch(e){ toast.error(e?.response?.data?.message||'Failed'); } finally { setBusy(false); }
  };

  return (
    <Modal title="🔄 Transfer Stock" onClose={onClose}>
      <div className="space-y-4 transition-colors">
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 transition-colors">Product *</label>
          <select value={form.productId} onChange={e=>setForm(x=>({...x,productId:e.target.value,fromLocationId:''}))} className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-violet-400 transition-colors">
            <option value="">Select product...</option>
            {products.map(p=><option key={p.id} value={p.id}>{p.name} — Total: {p.stock} {p.unit}</option>)}
          </select>
        </div>
        {sel?.locations?.length>0 && (
          <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3 text-xs text-slate-600 dark:text-slate-400 space-y-1 transition-colors">
            <p className="font-semibold text-slate-700 dark:text-slate-300 mb-1 transition-colors">Stock by location:</p>
            {sel.locations.map(l=>(
              <div key={l.locationId} className="flex justify-between">
                <span className="flex items-center gap-1"><MapPin size={10}/>{l.location?.name||l.locationId}</span>
                <span className="font-semibold">{l.quantity} {sel.unit}</span>
              </div>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 transition-colors">From *</label>
            <select value={form.fromLocationId} onChange={e=>set('fromLocationId',e.target.value)} className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-violet-400 transition-colors">
              <option value="">From...</option>
              {locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
            {fromAvail!==undefined&&<p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5 transition-colors">Available: {fromAvail}</p>}
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 transition-colors">To *</label>
            <select value={form.toLocationId} onChange={e=>set('toLocationId',e.target.value)} className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-violet-400 transition-colors">
              <option value="">To...</option>
              {locations.filter(l=>l.id!==form.fromLocationId).map(l=><option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 transition-colors">Quantity *</label><input type="number" min="0.01" step="0.01" placeholder="0" value={form.qty} onChange={e=>set('qty',e.target.value)} className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-violet-400 transition-colors"/></div>
          <div><label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 transition-colors">Reason</label><input type="text" placeholder="e.g. Restock shelf" value={form.reason} onChange={e=>set('reason',e.target.value)} className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-violet-400 transition-colors"/></div>
        </div>
        <div className="flex gap-3 pt-1">
          <button onClick={onClose} className="flex-1 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">Cancel</button>
          <button onClick={submit} disabled={busy} className="flex-1 py-2.5 bg-violet-600 hover:bg-violet-700 text-white rounded-xl text-sm font-semibold disabled:opacity-50 transition-colors">{busy?'Transferring...':'↔ Transfer'}</button>
        </div>
      </div>
    </Modal>
  );
}

// ─── Batch Restock Modal ──────────────────────────────────────────────────────
function BatchRestockModal({ selectedProducts, locations, onClose, onSuccess }) {
  const [entries, setEntries] = useState(()=>
    selectedProducts.map(p=>({
      product:p, type:'PURCHASE_INWARD', referenceNo:'',
      rows: p.locations?.length
        ? p.locations.map(l=>({locationId:l.locationId||'',qty:String(Math.max(1,Math.ceil((p.suggestedOrder||p.deficit||1)/(p.locations.length||1))))}))
        : [{locationId:'',qty:String(p.suggestedOrder||p.deficit||'')}],
    }))
  );
  const [busy, setBusy] = useState(false);
  const setF  = (i,f,v) => setEntries(e=>e.map((x,j)=>j===i?{...x,[f]:v}:x));
  const addR  = i  => setEntries(e=>e.map((x,j)=>j===i?{...x,rows:[...x.rows,{locationId:'',qty:''}]}:x));
  const remR  = (i,ri) => setEntries(e=>e.map((x,j)=>j===i?{...x,rows:x.rows.filter((_,rj)=>rj!==ri)}:x));
  const setR  = (i,ri,f,v) => setEntries(e=>e.map((x,j)=>j===i?{...x,rows:x.rows.map((r,rj)=>rj===ri?{...r,[f]:v}:r)}:x));

  const submit = async () => {
    setBusy(true);
    let done=0,failed=0;
    for (const entry of entries) {
      const valid = entry.rows.filter(r=>r.locationId&&parseFloat(r.qty)>0);
      for (const row of valid) {
        try { await api.post(`/products/${entry.product.id}/stock-in`,{type:entry.type,qty:parseFloat(row.qty),locationId:row.locationId,referenceNo:entry.referenceNo||undefined}); done++; }
        catch { failed++; }
      }
    }
    if (done)   toast.success(`✓ Restocked ${selectedProducts.length} products (${done} entries)`);
    if (failed) toast.error(`${failed} entries failed`);
    setBusy(false); onSuccess();
  };

  return (
    <Modal title={`⚡ Batch Restock — ${selectedProducts.length} Products`} onClose={onClose} width="max-w-2xl">
      <div className="space-y-4 transition-colors">
        <p className="text-xs text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30 border border-blue-100 dark:border-blue-800/50 rounded-xl p-3 transition-colors">Quantities pre-filled with suggested amounts. Adjust and split across locations as needed.</p>
        <div className="space-y-4 max-h-[55vh] overflow-y-auto pr-1 custom-scrollbar">
          {entries.map((entry,i)=>{
            const total = entry.rows.reduce((s,r)=>s+(parseFloat(r.qty)||0),0);
            return (
              <div key={entry.product.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 transition-colors">
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div>
                    <p className="font-semibold text-slate-800 dark:text-slate-100 text-sm transition-colors">{entry.product.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 transition-colors">
                      Stock: <span className={entry.product.currentStock===0?'font-bold text-red-600 dark:text-red-400':'font-semibold'}>{entry.product.currentStock} {entry.product.unit}</span>
                      {' · '}Min: {entry.product.minQuantity}{' · '}Suggested: <span className="text-emerald-700 dark:text-emerald-500 font-semibold">+{entry.product.suggestedOrder||entry.product.deficit}</span>
                    </p>
                  </div>
                  <select value={entry.type} onChange={e=>setF(i,'type',e.target.value)} className="bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-2 py-1.5 text-xs outline-none focus:ring-2 focus:ring-emerald-400 w-44 transition-colors">
                    {STOCK_IN_OPTIONS.map(t=><option key={t} value={t}>{MOVEMENT_TYPES[t]?.label}</option>)}
                  </select>
                </div>
                <div className="space-y-2">
                  {entry.rows.map((row,ri)=>(
                    <div key={ri} className="flex gap-2 items-center">
                      <select value={row.locationId} onChange={e=>setR(i,ri,'locationId',e.target.value)} className="flex-1 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-emerald-400 transition-colors">
                        <option value="">Select location...</option>
                        {locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}
                      </select>
                      <input type="number" min="0" step="0.01" placeholder="Qty" value={row.qty} onChange={e=>setR(i,ri,'qty',e.target.value)} className="w-20 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-2 py-1.5 text-xs text-center outline-none focus:ring-2 focus:ring-emerald-400 transition-colors"/>
                      {entry.rows.length>1&&<button onClick={()=>remR(i,ri)} className="p-1 text-slate-400 hover:text-red-500 dark:hover:text-red-400 rounded hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"><Minus size={12}/></button>}
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between mt-2">
                  <button onClick={()=>addR(i)} className="flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 font-semibold transition-colors"><Plus size={11}/>Add Location</button>
                  <div className="flex items-center gap-2">
                    {total>0&&<span className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold transition-colors">+{total} units</span>}
                    <input type="text" placeholder="Ref No." value={entry.referenceNo} onChange={e=>setF(i,'referenceNo',e.target.value)} className="w-32 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-slate-300 dark:focus:ring-slate-600 transition-colors"/>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex gap-3 pt-1">
          <button onClick={onClose} className="flex-1 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">Cancel</button>
          <button onClick={submit} disabled={busy} className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white rounded-xl text-sm font-semibold disabled:opacity-50 flex items-center justify-center gap-2 transition-colors">
            <Zap size={14}/>{busy?'Restocking...':`Restock ${selectedProducts.length} Products`}
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ─── Supplier Modal ───────────────────────────────────────────────────────────
function SupplierModal({ supplier, onClose, onSuccess }) {
  const [form, setForm] = useState({ name:supplier?.name||'', mobile:supplier?.mobile||'', email:supplier?.email||'', gstin:supplier?.gstin||'' });
  const [busy, setBusy] = useState(false);
  const set = (f,v) => setForm(x=>({...x,[f]:v}));

  const submit = async () => {
    if (!form.name||!form.mobile) return toast.error('Name and mobile required');
    setBusy(true);
    try {
      if (supplier?.id) await api.put(`/purchases/suppliers/${supplier.id}`,form);
      else await api.post('/purchases/suppliers',form);
      toast.success('Supplier saved!'); onSuccess();
    } catch(e){ toast.error('Error saving supplier'); } finally { setBusy(false); }
  };

  return (
    <Modal title={supplier?.id?'Edit Supplier':'Add Supplier'} onClose={onClose}>
      <div className="space-y-3 transition-colors">
        {[['Name *','name','text','e.g. Sharma Traders'],['Mobile *','mobile','text','10-digit mobile'],['Email (For orders)','email','email','supplier@email.com'],['GSTIN (Optional)','gstin','text','27AAAAA0000A1Z5']].map(([label,field,type,ph])=>(
          <div key={field}>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 transition-colors">{label}</label>
            <input type={type} placeholder={ph} value={form[field]} onChange={e=>set(field,type==='text'&&field==='gstin'?e.target.value.toUpperCase():e.target.value)}
              className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-emerald-400 transition-colors"/>
          </div>
        ))}
        <div className="flex gap-3 pt-1">
          <button onClick={onClose} className="flex-1 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">Cancel</button>
          <button onClick={submit} disabled={busy} className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white rounded-xl text-sm font-semibold disabled:opacity-50 transition-colors">{busy?'Saving...':'Save Supplier'}</button>
        </div>
      </div>
    </Modal>
  );
}

// ─── Supplier Ledger Modal ────────────────────────────────────────────────────
function LedgerModal({ supplierId, onClose }) {
  const [ledger, setLedger] = useState(null);
  const [payForm, setPayForm] = useState({amount:'',paymentMode:'CASH',remarks:''});
  const [busy, setBusy] = useState(false);

  useEffect(()=>{ load(); },[supplierId]);
  const load = async () => {
    try { const r = await api.get(`/purchases/suppliers/${supplierId}/ledger`); setLedger(r.data); }
    catch { toast.error('Failed to load ledger'); }
  };

  const pay = async () => {
    if (!payForm.amount||payForm.amount<=0) return toast.error('Enter valid amount');
    setBusy(true);
    try {
      await api.post(`/purchases/suppliers/${supplierId}/payment`,payForm);
      toast.success('Payment recorded!');
      setPayForm({amount:'',paymentMode:'CASH',remarks:''});
      load();
    } catch { toast.error('Payment failed'); } finally { setBusy(false); }
  };

  if (!ledger) return (
    <Modal title="Supplier Ledger" onClose={onClose} width="max-w-2xl">
      <div className="flex justify-center py-10"><RefreshCw size={24} className="animate-spin text-slate-400 dark:text-slate-500"/></div>
    </Modal>
  );

  return (
    <Modal title="" onClose={onClose} width="max-w-3xl">
      {/* Header */}
      <div className="-mt-5 -mx-5 mb-5 p-5 bg-slate-800 dark:bg-slate-950 text-white rounded-t-2xl transition-colors">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-xl font-bold">{ledger.name}</h2>
            <p className="text-sm text-slate-300 dark:text-slate-400 mt-0.5 transition-colors">{ledger.mobile}{ledger.email?` · ${ledger.email}`:''}</p>
            <p className="text-sm text-slate-300 dark:text-slate-400 mt-1 transition-colors">Purchased: ₹{fmt(ledger.totalPurchased)} · Paid: ₹{fmt(ledger.totalPaid)}</p>
          </div>
          <div className="text-right pr-8">
            <p className="text-xs uppercase text-slate-400 font-semibold tracking-wider transition-colors">{ledger.balance>0?'Total Due':'Advance'}</p>
            <p className={`text-2xl font-black transition-colors ${ledger.balance>0?'text-red-400':'text-emerald-400'}`}>₹{fmt(Math.abs(ledger.balance))}</p>
          </div>
          <button onClick={onClose} className="absolute top-4 right-4 text-slate-400 hover:text-white transition-colors"><X size={24}/></button>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-5 transition-colors">
        {/* Make payment */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 transition-colors">
          <h3 className="font-semibold text-slate-700 dark:text-slate-200 mb-3 flex items-center gap-2 text-sm transition-colors"><CreditCard size={15}/>Make Payment</h3>
          <div className="space-y-2.5">
            <input type="number" placeholder="Amount (₹)" value={payForm.amount} onChange={e=>setPayForm(x=>({...x,amount:e.target.value}))}
              className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-400 font-bold transition-colors"/>
            <select value={payForm.paymentMode} onChange={e=>setPayForm(x=>({...x,paymentMode:e.target.value}))}
              className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-400 transition-colors">
              <option value="CASH">Cash</option><option value="UPI">UPI</option><option value="BANK">Bank Transfer</option>
            </select>
            <input type="text" placeholder="Remarks (Optional)" value={payForm.remarks} onChange={e=>setPayForm(x=>({...x,remarks:e.target.value}))}
              className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-400 transition-colors"/>
            <button onClick={pay} disabled={busy} className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white rounded-xl font-semibold text-sm transition-colors">
              {busy?'Recording...':'Record Payment'}
            </button>
          </div>
        </div>

        {/* Payment history */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 transition-colors">
          <h3 className="font-semibold text-slate-700 dark:text-slate-200 mb-3 text-sm transition-colors">Payment History</h3>
          <div className="space-y-2 max-h-52 overflow-y-auto custom-scrollbar pr-2">
            {ledger.payments?.length===0 ? <p className="text-sm text-slate-400 dark:text-slate-500 text-center py-4 transition-colors">No payments yet</p> :
             ledger.payments?.map(pay=>(
               <div key={pay.id} className="p-2.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 rounded-lg flex justify-between items-center text-sm shadow-sm transition-colors">
                 <div>
                   <p className="font-bold text-emerald-700 dark:text-emerald-500 text-lg transition-colors">₹{fmt(pay.amount)} <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 rounded ml-1 transition-colors">{pay.paymentMode}</span></p>
                   {pay.remarks&&<p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 italic transition-colors">"{pay.remarks}"</p>}
                 </div>
                 <span className="text-xs text-slate-400 dark:text-slate-500 font-medium transition-colors">{fmtD(pay.createdAt)}</span>
               </div>
             ))
            }
          </div>
        </div>
      </div>

      <button onClick={onClose} className="w-full mt-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">Close</button>
    </Modal>
  );
}

// ─── Purchase Bill Modal ──────────────────────────────────────────────────────
function PurchaseBillModal({ bill, suppliers, products, onClose, onSuccess }) {
  const [form, setForm] = useState({
    id:bill?.id||null, invoiceNumber:bill?.invoiceNumber||'', supplierId:bill?.supplierId||'',
    paidAmount:bill?.paidAmount||0,
    items: bill?.items?.map(i=>({productId:i.productId,name:i.product?.name||i.name,quantity:i.quantity,rate:i.rate}))||[],
    orderListIds:[]
  });
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);

  const addItem = prod => {
    if (form.items.find(i=>i.productId===prod.id)) return toast.error('Already added');
    setForm(f=>({...f,items:[...f.items,{productId:prod.id,name:prod.name,quantity:1,rate:prod.purchasePrice||0}]}));
  };
  const removeItem = idx => setForm(f=>({...f,items:f.items.filter((_,i)=>i!==idx)}));
  const updateItem = (idx,field,val) => setForm(f=>({...f,items:f.items.map((x,i)=>i===idx?{...x,[field]:Number(val)}:x)}));

  const total = form.items.reduce((s,i)=>s+(i.quantity*i.rate),0);

  const submit = async () => {
    if (!form.invoiceNumber||!form.supplierId||form.items.length===0) return toast.error('Fill all required fields');
    setBusy(true);
    try {
      if (form.id) await api.put(`/purchases/${form.id}`,{...form,totalAmount:total});
      else await api.post('/purchases',{...form,totalAmount:total});
      toast.success('Bill saved & stock inwarded!'); onSuccess();
    } catch(e){ toast.error(e?.response?.data?.message||'Failed'); } finally { setBusy(false); }
  };

  const filteredProds = products.filter(p=>p.name.toLowerCase().includes(search.toLowerCase())).slice(0,10);

  return (
    <Modal title={form.id?'Edit Purchase Bill':'New Purchase Bill'} onClose={onClose} width="max-w-4xl">
      <div className="flex flex-col lg:flex-row gap-5 transition-colors">
        {/* Left: Bill details + product search */}
        <div className="w-full lg:w-1/3 space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 transition-colors">Invoice Number *</label>
            <input type="text" placeholder="INV-001" value={form.invoiceNumber} onChange={e=>setForm(f=>({...f,invoiceNumber:e.target.value}))}
              className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-emerald-400 font-bold transition-colors"/>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 transition-colors">Supplier *</label>
            <select value={form.supplierId} onChange={e=>setForm(f=>({...f,supplierId:e.target.value}))}
              className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-emerald-400 transition-colors">
              <option value="">Select supplier...</option>
              {suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="border-t border-slate-100 dark:border-slate-800 pt-3 transition-colors">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5 transition-colors">Add Products</label>
            <div className="relative mb-2">
              <Search size={14} className="absolute left-3 top-2.5 text-slate-400 dark:text-slate-500 transition-colors"/>
              <input type="text" placeholder="Search product..." value={search} onChange={e=>setSearch(e.target.value)}
                className="w-full pl-9 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-emerald-400 transition-colors"/>
            </div>
            <div className="max-h-48 overflow-y-auto space-y-1 border border-slate-100 dark:border-slate-800 rounded-xl p-1.5 bg-slate-50 dark:bg-slate-800/50 custom-scrollbar transition-colors">
              {filteredProds.map(p=>(
                <div key={p.id} onClick={()=>addItem(p)} className="flex justify-between items-center p-2 bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-lg hover:border-emerald-300 dark:hover:border-emerald-700/50 cursor-pointer transition-colors text-slate-800 dark:text-slate-200 shadow-sm">
                  <span className="text-xs font-semibold truncate pr-2">{p.name}</span>
                  <span className="text-emerald-600 dark:text-emerald-500 text-lg font-bold leading-none flex-shrink-0">+</span>
                </div>
              ))}
              {search&&filteredProds.length===0&&<p className="text-xs text-slate-400 dark:text-slate-500 text-center py-3 transition-colors">No products found</p>}
            </div>
          </div>
        </div>

        {/* Right: Bill items */}
        <div className="w-full lg:w-2/3 flex flex-col">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2 pb-2 border-b border-slate-100 dark:border-slate-800 transition-colors">Bill Items</h3>
          <div className="space-y-2 flex-1 max-h-64 overflow-y-auto custom-scrollbar pr-2">
            {form.items.length===0 ? <p className="text-sm text-slate-400 dark:text-slate-500 text-center py-8 transition-colors">No items added yet</p> :
             form.items.map((item,idx)=>(
               <div key={idx} className="flex gap-2 items-center bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 transition-colors">
                 <span className="flex-1 text-sm font-semibold text-slate-800 dark:text-slate-200 truncate transition-colors">{item.name}</span>
                 <div className="flex flex-col items-center">
                   <label className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase mb-0.5 transition-colors">Qty</label>
                   <input type="number" value={item.quantity} onChange={e=>updateItem(idx,'quantity',e.target.value)} className="w-16 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg p-1.5 text-xs font-bold text-center outline-none focus:ring-1 focus:ring-emerald-400 transition-colors"/>
                 </div>
                 <div className="flex flex-col items-end">
                   <label className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase mb-0.5 transition-colors">Rate ₹</label>
                   <input type="number" value={item.rate} onChange={e=>updateItem(idx,'rate',e.target.value)} className="w-20 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg p-1.5 text-xs font-bold text-right outline-none focus:ring-1 focus:ring-emerald-400 transition-colors"/>
                 </div>
                 <div className="flex flex-col items-end w-20">
                   <label className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase mb-0.5 transition-colors">Total</label>
                   <span className="text-sm font-black text-emerald-700 dark:text-emerald-500 transition-colors">₹{fmt(item.quantity*item.rate)}</span>
                 </div>
                 <button onClick={()=>removeItem(idx)} className="text-red-400 dark:text-red-500 hover:text-red-600 dark:hover:text-red-400 p-1 mt-3 transition-colors"><Trash2 size={14}/></button>
               </div>
             ))
            }
          </div>
          {form.items.length>0&&(
            <div className="mt-3 p-3 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800/50 rounded-xl flex justify-between items-center transition-colors">
              <span className="font-semibold text-emerald-800 dark:text-emerald-500 text-sm transition-colors">Total Invoice:</span>
              <span className="text-xl font-black text-emerald-700 dark:text-emerald-400 transition-colors">₹{fmt(total)}</span>
            </div>
          )}
          <button onClick={submit} disabled={busy} className="w-full mt-3 py-3 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-colors">
            <Save size={15}/>{busy?'Saving...':(form.orderListIds.length>0?'Inward Batch & Save':'Save Purchase Bill')}
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function StockMovements() {
  const [tab,        setTab]        = useState('movements');
  const [movements,  setMovements]  = useState([]);
  const [movTotal,   setMovTotal]   = useState(0);
  const [movPage,    setMovPage]    = useState(1);
  const [movPages,   setMovPages]   = useState(1);
  const [summary,    setSummary]    = useState(null);
  const [lowStock,   setLowStock]   = useState([]);
  const [valuation,  setValuation]  = useState(null);
  const [products,   setProducts]   = useState([]);
  const [locations,  setLocations]  = useState([]);
  const [suppliers,  setSuppliers]  = useState([]);
  const [purchases,  setPurchases]  = useState([]);
  const [orders,     setOrders]     = useState([]);
  const [history,    setHistory]    = useState([]);
  const [pending,    setPending]    = useState({});
  const [loading,    setLoading]    = useState(true);
  const [movLoading, setMovLoading] = useState(false);

  // Modals
  const [showIn,        setShowIn]        = useState(false);
  const [showOut,       setShowOut]       = useState(false);
  const [showTransfer, setShowTransfer] = useState(false);
  const [showBatch,     setShowBatch]    = useState(false);
  const [prefillProd,  setPrefill]      = useState(null);
  const [showSupplier, setShowSupplier] = useState(false);
  const [editSupplier, setEditSupplier] = useState(null);
  const [showLedger,   setShowLedger]   = useState(false);
  const [ledgerSupId,  setLedgerSupId]  = useState(null);
  const [showBill,     setShowBill]     = useState(false);
  const [editBill,     setEditBill]     = useState(null);
  const [viewBill,     setViewBill]     = useState(null);
  const [showPending,  setShowPending]  = useState(false);
  const [showEmailMod, setShowEmail]    = useState(false);
  const [showAddOrder, setShowAddOrder] = useState(false);
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [selected,     setSelected]     = useState(new Set());
  const [orderTab,     setOrderTab]     = useState('PENDING');
  const [supplierEmail,setSupEmail]     = useState('');
  const [emailMode,    setEmailMode]    = useState('select');
  const [searchProd,   setSearchProd]   = useState('');
  const [quickForm,    setQuickForm]    = useState({name:'',brand:'',unit:'PCS'});
  const [filters,      setFilters]      = useState({direction:'ALL',type:'',productId:'',from:'',to:''});

  // ─── Fetchers ───────────────────────────────────────────────────────────────
  const fetchBase = useCallback(async()=>{
    setLoading(true);
    try {
      const [pR,lR,sR] = await Promise.all([api.get('/products'),api.get('/locations'),api.get('/products/movement-summary')]);
      setProducts(toList(pR.data,'products')); setLocations(toList(lR.data,'locations')); setSummary(sR.data);
    } catch { toast.error('Failed to load data'); } finally { setLoading(false); }
  },[]);

  const fetchMovements = useCallback(async(page=1)=>{
    setMovLoading(true);
    try {
      const p = new URLSearchParams({page,limit:30});
      if (filters.direction!=='ALL') p.set('direction',filters.direction);
      if (filters.type)      p.set('type',filters.type);
      if (filters.productId) p.set('productId',filters.productId);
      if (filters.from)      p.set('from',filters.from);
      if (filters.to)        p.set('to',filters.to);
      const r = await api.get(`/products/movements?${p}`);
      setMovements(r.data.movements||[]); setMovTotal(r.data.total||0);
      setMovPage(r.data.page||1); setMovPages(r.data.totalPages||1);
    } catch { toast.error('Failed to load movements'); } finally { setMovLoading(false); }
  },[filters]);

  const fetchLowStock  = useCallback(async()=>{ try { const r=await api.get('/products/low-stock'); setLowStock(toList(r.data,'products')); } catch {} },[]);
  const fetchValuation = useCallback(async()=>{ try { const r=await api.get('/products/valuation'); setValuation(r.data); } catch {} },[]);
  const fetchOrders    = useCallback(async()=>{
    try {
      const [oR,sR]=await Promise.all([api.get('/order-list'),api.get('/purchases/suppliers')]);
      setOrders(toList(oR.data,'orders')); setSuppliers(toList(sR.data,'suppliers'));
    } catch {}
  },[]);
  const fetchHistory   = useCallback(async()=>{ try { const r=await api.get('/order-list/history'); setHistory(toList(r.data,'orders')); } catch {} },[]);
  const fetchPurchases = useCallback(async()=>{
    try {
      const [purR,supR,pendR]=await Promise.all([api.get('/purchases'),api.get('/purchases/suppliers'),api.get('/order-list/pending-inwards')]);
      setPurchases(toList(purR.data,'purchases')); setSuppliers(toList(supR.data,'suppliers'));
      const grouped = toList(pendR.data,'items').reduce((acc,item)=>{ const k=item.batchId||'Unbatched'; if(!acc[k])acc[k]=[]; acc[k].push(item); return acc; },{});
      setPending(grouped);
    } catch {}
  },[]);

  useEffect(()=>{ fetchBase(); fetchLowStock(); },[fetchBase,fetchLowStock]);
  useEffect(()=>{ fetchMovements(1); setMovPage(1); },[filters]);
  useEffect(()=>{ if(tab==='valuation') fetchValuation(); if(tab==='orders'){ fetchOrders(); if(orderTab==='HISTORY')fetchHistory(); } if(tab==='purchases') fetchPurchases(); },[tab,orderTab]);

  const refresh = ()=>{
    fetchBase(); fetchLowStock(); fetchMovements(movPage);
    if(tab==='valuation') fetchValuation();
    if(tab==='orders'){ fetchOrders(); if(orderTab==='HISTORY')fetchHistory(); }
    if(tab==='purchases') fetchPurchases();
  };

  const onSuccess = ()=>{
    setShowIn(false); setShowOut(false); setShowTransfer(false); setShowBatch(false); setPrefill(null);
    setShowSupplier(false); setEditSupplier(null); setShowLedger(false); setLedgerSupId(null);
    setShowBill(false); setEditBill(null); setViewBill(null); setShowPending(false);
    setShowEmail(false); setShowAddOrder(false); setShowQuickAdd(false);
    setSelected(new Set()); setSearchProd(''); setQuickForm({name:'',brand:'',unit:'PCS'});
    fetchBase(); fetchLowStock(); fetchMovements(1);
    if(tab==='valuation') fetchValuation();
    if(tab==='orders'){ fetchOrders(); if(orderTab==='HISTORY')fetchHistory(); }
    if(tab==='purchases') fetchPurchases();
  };

  // ─── Order list actions ─────────────────────────────────────────────────────
  const updateQty = async(id,qty)=>{ if(qty<1)return; try { await api.put(`/order-list/${id}`,{finalQty:qty}); setOrders(orders.map(o=>o.id===id?{...o,finalQty:qty}:o)); } catch { toast.error('Failed'); } };
  const removeOrder = async id => { try { await api.delete(`/order-list/${id}`); setOrders(orders.filter(o=>o.id!==id)); toast.success('Removed'); } catch { toast.error('Failed'); } };
  const addToOrder = async prod => { try { await api.post('/order-list',{productId:prod.id,qty:prod.maxQuantity||10}); toast.success('Added to Order List'); fetchOrders(); setShowAddOrder(false); } catch { toast.error('Failed'); } };
  const updateStatus = async(id,status)=>{
    try { await api.put(`/order-list/${id}/status`,{status}); toast.success(`Marked as ${status}`);
      if(status==='PENDING') setHistory(history.filter(i=>i.id!==id)); else setHistory(history.map(i=>i.id===id?{...i,status}:i));
    } catch { toast.error('Failed'); }
  };
  const sendEmail = async()=>{
    if(!supplierEmail) return toast.error('Enter supplier email');
    if(orders.length===0) return toast.error('Order list is empty');
    try { await api.post('/order-list/send',{supplierEmail,orderIds:orders.map(o=>o.id)}); toast.success('Order sent! 🎉'); setOrderTab('HISTORY'); onSuccess(); } catch { toast.error('Failed to send'); }
  };
  const quickCreate = async()=>{
    if(!quickForm.name) return toast.error('Product name required');
    try {
      const res = await api.post('/products',{...quickForm,purchasePrice:0,basePrice:0,stock:0,minQuantity:0,maxQuantity:10});
      const prod = res.data?.product||res.data;
      toast.success(`${quickForm.name} created!`);
      if(prod?.id) await addToOrder(prod);
      setShowQuickAdd(false); setQuickForm({name:'',brand:'',unit:'PCS'});
    } catch { toast.error('Failed to create product'); }
  };
  const inwardBatch = batchId => {
    const items = pending[batchId];
    setEditBill({ id:null, invoiceNumber:'', supplierId:'', paidAmount:0,
      items:items.map(i=>({productId:i.productId,name:i.product?.name,quantity:i.finalQty,rate:i.product?.purchasePrice||0})),
      orderListIds:items.map(i=>i.id)
    });
    setShowPending(false); setShowBill(true);
  };
  const deleteBill = async id => {
    if(!window.confirm('Delete this bill? Stock will be reversed.')) return;
    try { await api.delete(`/purchases/${id}`); toast.success('Bill deleted'); fetchPurchases(); } catch { toast.error('Failed'); }
  };

  // ─── Selection helpers ───────────────────────────────────────────────────────
  const toggle   = id => setSelected(s=>{ const n=new Set(s); n.has(id)?n.delete(id):n.add(id); return n; });
  const selAll   = () => setSelected(new Set(lowStock.map(p=>p.id)));
  const clearSel = () => setSelected(new Set());
  const selItems = lowStock.filter(p=>selected.has(p.id));

  const groupedHistory = history.reduce((g,item)=>{ const k=fmtDate(item.updatedAt); if(!g[k])g[k]=[]; g[k].push(item); return g; },{});
  const searchedProds  = products.filter(p=>p.name.toLowerCase().includes(searchProd.toLowerCase()));

  if (loading) return <div className="flex items-center justify-center h-64 transition-colors"><RefreshCw size={28} className="animate-spin text-slate-400 dark:text-slate-500"/></div>;

  return (
    <div className="p-6 space-y-5 max-w-7xl mx-auto transition-colors">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100 transition-colors">Stock Movements</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5 transition-colors">Complete inventory command centre</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button onClick={refresh} className="flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-sm hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"><RefreshCw size={14}/>Refresh</button>
          <button onClick={()=>setShowTransfer(true)} className="flex items-center gap-1.5 px-3 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-xl text-sm font-semibold shadow-sm transition-colors"><ArrowLeftRight size={14}/>Transfer</button>
          <button onClick={()=>setShowOut(true)} className="flex items-center gap-1.5 px-3 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-sm font-semibold shadow-sm transition-colors"><ArrowUpCircle size={14}/>Stock Out</button>
          <button onClick={()=>{setPrefill(null);setShowIn(true);}} className="flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold shadow-sm transition-colors"><ArrowDownCircle size={14}/>Stock In</button>
        </div>
      </div>

      {/* Stats */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 transition-colors">
          {[
            {label:'Today In',    val:fmt(summary.today?.in||0),   sub:`${summary.today?.inCount||0} entries`,  bg:'bg-emerald-100 dark:bg-emerald-900/30',ic:'text-emerald-600 dark:text-emerald-400',vt:'text-emerald-700 dark:text-emerald-400', Icon:ArrowDownCircle},
            {label:'Today Out',   val:fmt(summary.today?.out||0),   sub:`${summary.today?.outCount||0} entries`, bg:'bg-red-100 dark:bg-red-900/30',    ic:'text-red-600 dark:text-red-400',    vt:'text-red-700 dark:text-red-400',     Icon:ArrowUpCircle},
            {label:'Low Stock',   val:lowStock.length||'—',         sub:'Click to restock →',                    bg:'bg-amber-100 dark:bg-amber-900/30',  ic:'text-amber-600 dark:text-amber-400',  vt:'text-amber-700 dark:text-amber-400',   Icon:AlertTriangle, click:()=>setTab('alerts')},
            {label:'Week In',     val:fmt(summary.week?.in||0),     sub:`Out: −${fmt(summary.week?.out||0)}`,    bg:'bg-indigo-100 dark:bg-indigo-900/30', ic:'text-indigo-600 dark:text-indigo-400', vt:'text-indigo-700 dark:text-indigo-400',  Icon:IndianRupee},
          ].map((s,i)=>(
            <div key={i} onClick={s.click} className={`bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 p-4 shadow-sm transition-colors ${s.click?'cursor-pointer hover:shadow-md':''}`}>
              <div className="flex items-center gap-2 mb-1.5 transition-colors">
                <div className={`w-8 h-8 rounded-xl ${s.bg} flex items-center justify-center transition-colors`}><s.Icon size={16} className={s.ic}/></div>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-medium transition-colors">{s.label}</span>
              </div>
              <p className={`text-2xl font-bold transition-colors ${s.vt}`}>{s.val}</p>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5 transition-colors">{s.sub}</p>
            </div>
          ))}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 bg-slate-100 dark:bg-slate-800/50 rounded-xl p-1 overflow-x-auto transition-colors">
        {[
          {id:'movements', label:'Movement Log',      Icon:Clock},
          {id:'alerts',    label:'Restock Alerts',    Icon:AlertTriangle, badge:lowStock.length},
          {id:'orders',    label:'Orders',            Icon:ShoppingCart, badge:orders.length},
          {id:'purchases', label:'Purchases',         Icon:Truck},
          {id:'valuation', label:'Valuation',         Icon:IndianRupee},
        ].map(t=>(
          <button key={t.id} onClick={()=>setTab(t.id)}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${tab===t.id?'bg-white dark:bg-slate-700 text-slate-800 dark:text-white shadow-sm':'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'}`}>
            <t.Icon size={14}/>{t.label}
            {t.badge>0&&<span className="ml-0.5 px-1.5 py-0.5 bg-red-500 text-white text-xs rounded-full leading-none">{t.badge}</span>}
          </button>
        ))}
      </div>

      {/* ══════════ MOVEMENT LOG ══════════ */}
      {tab==='movements' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden transition-colors">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap gap-3 items-center transition-colors">
            <div className="flex gap-1 bg-slate-100 dark:bg-slate-800/50 rounded-xl p-1 transition-colors">
              {['ALL','IN','OUT'].map(d=>(
                <button key={d} onClick={()=>setFilters(f=>({...f,direction:d,type:''}))}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${filters.direction===d?(d==='IN'?'bg-emerald-600 text-white':d==='OUT'?'bg-red-600 text-white':'bg-white dark:bg-slate-700 text-slate-800 dark:text-white shadow-sm'):'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'}`}>
                  {d==='ALL'?'All':d==='IN'?'↓ In':'↑ Out'}
                </button>
              ))}
            </div>
            <select value={filters.type} onChange={e=>setFilters(f=>({...f,type:e.target.value}))} className="bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm outline-none w-44 transition-colors">
              <option value="">All Types</option>
              {Object.entries(MOVEMENT_TYPES).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}
            </select>
            <select value={filters.productId} onChange={e=>setFilters(f=>({...f,productId:e.target.value}))} className="bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm outline-none max-w-[180px] transition-colors">
              <option value="">All Products</option>
              {products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input type="date" value={filters.from} onChange={e=>setFilters(f=>({...f,from:e.target.value}))} className="bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm outline-none dark:[color-scheme:dark] transition-colors"/>
            <span className="text-slate-400 dark:text-slate-500 text-sm transition-colors">to</span>
            <input type="date" value={filters.to}   onChange={e=>setFilters(f=>({...f,to:e.target.value}))}   className="bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm outline-none dark:[color-scheme:dark] transition-colors"/>
            {(filters.type||filters.productId||filters.from||filters.to)&&(
              <button onClick={()=>setFilters({direction:'ALL',type:'',productId:'',from:'',to:''})} className="flex items-center gap-1 text-xs text-red-500 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 font-medium transition-colors"><X size={12}/>Clear</button>
            )}
            <span className="ml-auto text-xs text-slate-400 dark:text-slate-500 transition-colors">{movTotal} records</span>
          </div>

          {movLoading ? <div className="flex justify-center py-16 transition-colors"><RefreshCw size={24} className="animate-spin text-slate-400 dark:text-slate-500"/></div>
          : movements.length===0 ? (
            <div className="text-center py-16 text-slate-400 dark:text-slate-500 transition-colors"><Layers size={40} className="mx-auto mb-3 opacity-30"/><p className="font-medium">No movements found</p><p className="text-sm">Try adjusting filters or record a movement above</p></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead><tr className="bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide border-b border-slate-100 dark:border-slate-800 transition-colors">
                  <th className="text-left px-4 py-3">Product</th><th className="text-left px-4 py-3">Type</th><th className="text-left px-4 py-3">Location</th>
                  <th className="text-right px-4 py-3">Change</th><th className="text-right px-4 py-3">Balance</th><th className="text-left px-4 py-3">Reference</th><th className="text-left px-4 py-3">Date</th>
                </tr></thead>
                <tbody className="divide-y divide-slate-50 dark:divide-slate-800/50 transition-colors">
                  {movements.map((m,i)=>{
                    const cfg=MOVEMENT_TYPES[m.type]||{label:m.type,color:'bg-slate-100 text-slate-600 dark:bg-slate-800/50 dark:text-slate-300'};
                    const isIn=m.changeQty>0;
                    return (
                      <tr key={m.id||i} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                        <td className="px-4 py-3"><p className="text-sm font-semibold text-slate-800 dark:text-slate-200 transition-colors">{m.product?.name||'—'}</p>{m.product?.sku&&<p className="text-xs text-slate-400 dark:text-slate-500 transition-colors">{m.product.sku}</p>}</td>
                        <td className="px-4 py-3"><span className={`inline-flex items-center px-2 py-1 rounded-lg text-xs font-semibold transition-colors ${cfg.color}`}>{cfg.label}</span></td>
                        <td className="px-4 py-3"><span className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1 transition-colors"><MapPin size={11}/>{m.location?.name||'—'}</span></td>
                        <td className="px-4 py-3 text-right"><span className={`text-sm font-bold transition-colors ${isIn?'text-emerald-600 dark:text-emerald-400':'text-red-600 dark:text-red-400'}`}>{isIn?'+':''}{m.changeQty} {m.product?.unit||''}</span></td>
                        <td className="px-4 py-3 text-right text-sm text-slate-600 dark:text-slate-400 transition-colors">{m.newStock} {m.product?.unit||''}</td>
                        <td className="px-4 py-3"><div className="text-xs text-slate-500 dark:text-slate-400 max-w-[160px] transition-colors">{m.referenceNo&&<p className="font-medium text-slate-700 dark:text-slate-300 transition-colors">{m.referenceNo}</p>}<p className="truncate">{m.description||'—'}</p></div></td>
                        <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap transition-colors">{fmtDate(m.createdAt)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {movPages>1&&(
            <div className="flex items-center justify-between p-4 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 transition-colors">
              <span className="text-xs text-slate-500 dark:text-slate-400 transition-colors">Page {movPage} of {movPages}</span>
              <div className="flex gap-2">
                <button disabled={movPage<=1} onClick={()=>fetchMovements(movPage-1)} className="p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-lg disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"><ChevronLeft size={15}/></button>
                <button disabled={movPage>=movPages} onClick={()=>fetchMovements(movPage+1)} className="p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-lg disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"><ChevronRight size={15}/></button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ══════════ RESTOCK ALERTS ══════════ */}
      {tab==='alerts' && (
        <div className="space-y-3 transition-colors">
          {lowStock.length===0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm text-center py-16 transition-colors">
              <CheckCircle size={40} className="mx-auto mb-3 text-emerald-400 dark:text-emerald-500 transition-colors"/>
              <p className="font-semibold text-slate-700 dark:text-slate-300 transition-colors">All products well-stocked!</p><p className="text-sm text-slate-400 dark:text-slate-500 transition-colors">No items below minimum quantity</p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 transition-colors">
                <div className="flex gap-3">
                  {[{sev:'OUT_OF_STOCK',label:'Out of Stock',bg:'bg-red-50 dark:bg-red-900/20 border-red-100 dark:border-red-800/50',t:'text-red-700 dark:text-red-400'},{sev:'CRITICAL',label:'Critical',bg:'bg-orange-50 dark:bg-orange-900/20 border-orange-100 dark:border-orange-800/50',t:'text-orange-700 dark:text-orange-400'},{sev:'LOW',label:'Low',bg:'bg-yellow-50 dark:bg-yellow-900/20 border-yellow-100 dark:border-yellow-800/50',t:'text-yellow-700 dark:text-yellow-400'}].map(s=>{
                    const n=lowStock.filter(p=>p.severity===s.sev).length;
                    return n>0?(<div key={s.sev} className={`${s.bg} border rounded-2xl px-4 py-2.5 text-center min-w-[90px] transition-colors`}><p className={`text-xl font-bold transition-colors ${s.t}`}>{n}</p><p className={`text-xs transition-colors ${s.t}`}>{s.label}</p></div>):null;
                  })}
                </div>
                <div className="flex items-center gap-2 transition-colors">
                  {selected.size>0 ? (<>
                    <span className="text-sm text-slate-600 dark:text-slate-400 font-medium transition-colors">{selected.size} selected</span>
                    <button onClick={clearSel} className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors">Clear</button>
                    <button onClick={()=>setShowBatch(true)} className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold shadow-sm transition-colors"><Zap size={13}/>Restock {selected.size}</button>
                  </>) : (
                    <button onClick={selAll} className="flex items-center gap-1.5 text-sm font-medium text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 px-3 py-2 border border-blue-200 dark:border-blue-800/50 bg-white dark:bg-slate-800 rounded-xl hover:bg-blue-50 dark:hover:bg-slate-700 transition-colors"><CheckSquare size={14}/>Select All ({lowStock.length})</button>
                  )}
                </div>
              </div>

              {lowStock.map(p=>{
                const isSel=selected.has(p.id);
                const bc=p.severity==='OUT_OF_STOCK'?'border-red-200 dark:border-red-800/50 bg-red-50/20 dark:bg-red-900/10':p.severity==='CRITICAL'?'border-orange-200 dark:border-orange-800/50 bg-orange-50/20 dark:bg-orange-900/10':'border-yellow-200 dark:border-yellow-800/50 bg-yellow-50/10 dark:bg-yellow-900/10';
                const badge=p.severity==='OUT_OF_STOCK'?'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400':p.severity==='CRITICAL'?'bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400':'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-400';
                return (
                  <div key={p.id} onClick={()=>toggle(p.id)} className={`bg-white dark:bg-slate-900 rounded-2xl border shadow-sm p-4 flex flex-col sm:flex-row sm:items-center gap-4 cursor-pointer transition-all ${bc} ${isSel?'ring-2 ring-blue-400 dark:ring-blue-500':''}`}>
                    <div className={`w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0 border-2 transition-colors ${isSel?'bg-blue-600 border-blue-600 dark:bg-blue-500 dark:border-blue-500':'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'}`}>
                      {isSel&&<svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7"/></svg>}
                    </div>
                    <div className="flex-1 min-w-0 transition-colors">
                      <div className="flex items-center gap-2 flex-wrap transition-colors">
                        <p className="font-semibold text-slate-800 dark:text-slate-100 transition-colors">{p.name}</p>
                        <span className={`px-2 py-0.5 text-xs rounded-full font-semibold transition-colors ${badge}`}>{p.severity==='OUT_OF_STOCK'?'OUT OF STOCK':p.severity}</span>
                      </div>
                      {p.sku&&<p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5 transition-colors">{p.sku}</p>}
                      <div className="flex gap-4 mt-1.5 text-xs text-slate-600 dark:text-slate-400 flex-wrap transition-colors">
                        <span>Current: <strong className="text-red-600 dark:text-red-400 transition-colors">{p.currentStock} {p.unit}</strong></span>
                        <span>Min: <strong className="text-slate-700 dark:text-slate-300 transition-colors">{p.minQuantity}</strong></span>
                        <span>Deficit: <strong className="text-orange-600 dark:text-orange-400 transition-colors">{p.deficit}</strong></span>
                        <span>Suggested: <strong className="text-emerald-700 dark:text-emerald-400 transition-colors">+{p.suggestedOrder}</strong></span>
                      </div>
                      {p.locations?.length>0&&(
                        <div className="flex gap-1.5 mt-1.5 flex-wrap transition-colors">
                          {p.locations.map((l,i)=><span key={i} className="text-xs bg-slate-100 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400 px-2 py-0.5 rounded-full flex items-center gap-1 transition-colors"><MapPin size={9}/>{l.name}: <strong className="text-slate-700 dark:text-slate-300 transition-colors">{l.qty}</strong></span>)}
                        </div>
                      )}
                    </div>
                    <div onClick={e=>e.stopPropagation()} className="transition-colors">
                      <button onClick={()=>{setPrefill(p);setShowIn(true);}} className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-colors"><Plus size={13}/>Restock</button>
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>
      )}

      {/* ══════════ ORDERS TAB ══════════ */}
      {tab==='orders' && (
        <div className="space-y-4 transition-colors">
          {/* Subtabs */}
          <div className="flex items-center justify-between transition-colors">
            <div className="flex bg-slate-100 dark:bg-slate-800/50 p-1 rounded-xl gap-1 transition-colors">
              {[{id:'PENDING',label:'Pending List',Icon:ListTodo},{id:'HISTORY',label:'Sent History',Icon:History}].map(t=>(
                <button key={t.id} onClick={()=>{ setOrderTab(t.id); if(t.id==='HISTORY')fetchHistory(); else fetchOrders(); }}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-all ${orderTab===t.id?'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm':'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'}`}>
                  <t.Icon size={14}/>{t.label}
                </button>
              ))}
            </div>
            {orderTab==='PENDING'&&(
              <div className="flex gap-2 transition-colors">
                <button onClick={()=>setShowAddOrder(true)} className="flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl text-sm font-semibold transition-colors"><Plus size={14}/>Add Item</button>
                <button onClick={()=>setShowEmail(true)} disabled={orders.length===0} className="flex items-center gap-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 dark:disabled:bg-slate-700 text-white rounded-xl text-sm font-semibold shadow-sm transition-colors"><Send size={14}/>Send to Supplier</button>
              </div>
            )}
          </div>

          {/* Pending orders table */}
          {orderTab==='PENDING' && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden transition-colors">
              <table className="w-full text-sm">
                <thead><tr className="bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide border-b border-slate-100 dark:border-slate-800 transition-colors">
                  <th className="text-left px-4 py-3">Product</th><th className="text-left px-4 py-3">Current Stock</th><th className="text-center px-4 py-3">Order Qty</th><th className="text-center px-4 py-3">Action</th>
                </tr></thead>
                <tbody className="divide-y divide-slate-50 dark:divide-slate-800/50 transition-colors">
                  {orders.length===0 ? <tr><td colSpan="4" className="text-center py-12 text-slate-400 dark:text-slate-500 font-medium transition-colors">All stocks healthy — no items to order</td></tr> :
                   orders.map(o=>(
                    <tr key={o.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="px-4 py-3 transition-colors">
                        <p className="font-semibold text-slate-800 dark:text-slate-200 transition-colors">{o.product?.name}</p>
                        {o.product?.brand&&<p className="text-xs text-slate-400 dark:text-slate-500 transition-colors">{o.product.brand}</p>}
                      </td>
                      <td className="px-4 py-3 transition-colors">
                        <span className={`px-2 py-1 rounded-lg text-xs font-bold transition-colors ${(o.product?.stock||0)<=0?'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400':'bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400'}`}>{o.product?.stock||0} {o.product?.unit}</span>
                      </td>
                      <td className="px-4 py-3 transition-colors">
                        <div className="flex items-center justify-center gap-2 transition-colors">
                          <button onClick={()=>updateQty(o.id,o.finalQty-1)} className="w-7 h-7 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 rounded-lg flex items-center justify-center font-bold text-slate-600 dark:text-slate-400 transition-colors">−</button>
                          <input type="number" value={o.finalQty} onChange={e=>updateQty(o.id,Number(e.target.value))} className="w-16 text-center bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg p-1 font-bold outline-none text-sm transition-colors"/>
                          <button onClick={()=>updateQty(o.id,o.finalQty+1)} className="w-7 h-7 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 rounded-lg flex items-center justify-center font-bold text-slate-600 dark:text-slate-400 transition-colors">+</button>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center transition-colors">
                        <button onClick={()=>removeOrder(o.id)} className="p-2 text-red-400 dark:text-red-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition-colors"><Trash2 size={15}/></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Order history */}
          {orderTab==='HISTORY' && (
            <div className="space-y-4 transition-colors">
              {Object.keys(groupedHistory).length===0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm text-center py-12 text-slate-400 dark:text-slate-500 transition-colors"><History size={36} className="mx-auto mb-3 opacity-30"/><p className="font-medium">No order history</p></div>
              ) : Object.keys(groupedHistory).map((dateKey,idx)=>(
                <div key={idx} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden transition-colors">
                  <div className="bg-slate-50 dark:bg-slate-800/50 px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between transition-colors">
                    <h3 className="font-semibold text-slate-700 dark:text-slate-200 text-sm flex items-center gap-2 transition-colors"><Send size={14} className="text-blue-600 dark:text-blue-400"/>Batch Sent: {dateKey}</h3>
                    <span className="text-xs bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 font-bold px-2 py-1 rounded-full transition-colors">{groupedHistory[dateKey].length} items</span>
                  </div>
                  <div className="p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 transition-colors">
                    {groupedHistory[dateKey].map(item=>(
                      <div key={item.id} className={`border rounded-xl p-3 transition-colors ${item.status==='COMPLETED'?'border-emerald-200 dark:border-emerald-800/50 bg-emerald-50/40 dark:bg-emerald-900/10':item.status==='CANCELLED'?'border-red-200 dark:border-red-800/50 bg-red-50/40 dark:bg-red-900/10':'border-slate-200 dark:border-slate-700'}`}>
                        <div className="flex justify-between items-start mb-2 transition-colors">
                          <div><p className="font-semibold text-sm text-slate-800 dark:text-slate-200 truncate transition-colors">{item.product?.name}</p><p className="text-xs text-slate-400 dark:text-slate-500 transition-colors">{item.product?.brand||''}</p></div>
                          <span className="text-xs font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30 px-2 py-0.5 rounded transition-colors">×{item.finalQty}</span>
                        </div>
                        <select value={item.status} onChange={e=>updateStatus(item.id,e.target.value)}
                          className={`w-full text-xs font-bold p-1.5 rounded-lg border outline-none cursor-pointer transition-colors ${item.status==='COMPLETED'?'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/50':item.status==='CANCELLED'?'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800/50':'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800/50'}`}>
                          <option value="APPROVED" className="bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200">⏳ Sent / Waiting</option>
                          <option value="COMPLETED" className="bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200">✅ Delivered</option>
                          <option value="CANCELLED" className="bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200">❌ Cancelled</option>
                          <option value="PENDING" className="bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200">🔄 Back to Pending</option>
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ══════════ PURCHASES TAB ══════════ */}
      {tab==='purchases' && (
        <div className="space-y-4 transition-colors">
          <div className="flex flex-wrap gap-2 justify-end transition-colors">
            <button onClick={()=>setShowPending(true)} className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold border transition-colors ${Object.keys(pending).length>0?'bg-amber-100 dark:bg-amber-900/30 hover:bg-amber-200 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-400 border-amber-300 dark:border-amber-700/50':'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'}`}>
              <Box size={14}/>Pending Inwards {Object.keys(pending).length>0&&<span className="bg-amber-500 dark:bg-amber-600 text-white px-1.5 py-0.5 rounded-full text-[10px] transition-colors">{Object.keys(pending).length}</span>}
            </button>
            <button onClick={()=>{setEditSupplier(null);setShowSupplier(true);}} className="flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-sm font-semibold transition-colors"><Plus size={14}/>Add Supplier</button>
            <button onClick={()=>{setEditBill(null);setShowBill(true);}} className="flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold shadow-sm transition-colors"><Plus size={14}/>New Purchase Bill</button>
          </div>

          <div className="grid lg:grid-cols-3 gap-5 transition-colors">
            {/* Suppliers */}
            <div className="lg:col-span-1 space-y-3 transition-colors">
              <h2 className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2 text-sm transition-colors"><Truck size={15}/>Suppliers <span className="text-xs text-slate-400 dark:text-slate-500 font-normal transition-colors">(click for ledger)</span></h2>
              {suppliers.length===0 ? <p className="text-sm text-slate-400 dark:text-slate-500 bg-white dark:bg-slate-900 rounded-xl p-4 border border-slate-100 dark:border-slate-800 transition-colors">No suppliers yet. Add one above.</p> :
               suppliers.map(s=>(
                <div key={s.id} onClick={()=>{setLedgerSupId(s.id);setShowLedger(true);}} className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm cursor-pointer hover:border-emerald-300 dark:hover:border-emerald-700/50 hover:shadow-md transition-all group relative">
                  <div className="flex justify-between items-start transition-colors">
                    <h3 className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1 text-sm transition-colors">{s.name}<ExternalLink size={11} className="text-slate-400 dark:text-slate-600 opacity-0 group-hover:opacity-100 transition-opacity"/></h3>
                    <button onClick={e=>{e.stopPropagation();setEditSupplier(s);setShowSupplier(true);}} className="p-1 text-blue-500 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 bg-blue-50 dark:bg-blue-900/30 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors"><Edit2 size={12}/></button>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 transition-colors">{s.mobile}{s.email?` · ${s.email}`:''}</p>
                  {s.gstin&&<p className="text-xs text-slate-400 dark:text-slate-500 font-mono mt-0.5 transition-colors">{s.gstin}</p>}
                </div>
              ))}
            </div>

            {/* Purchase bills */}
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden transition-colors">
              <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 transition-colors"><p className="font-semibold text-slate-700 dark:text-slate-200 text-sm transition-colors">Purchase Bills</p></div>
              <div className="overflow-x-auto transition-colors">
                <table className="w-full text-sm">
                  <thead><tr className="bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide border-b border-slate-100 dark:border-slate-800 transition-colors">
                    <th className="text-left px-4 py-3">Date</th><th className="text-left px-4 py-3">Invoice No</th><th className="text-left px-4 py-3">Supplier</th><th className="text-right px-4 py-3">Total</th><th className="text-center px-4 py-3">Actions</th>
                  </tr></thead>
                  <tbody className="divide-y divide-slate-50 dark:divide-slate-800/50 transition-colors">
                    {purchases.length===0 ? <tr><td colSpan="5" className="text-center py-10 text-slate-400 dark:text-slate-500 transition-colors">No purchase bills yet</td></tr> :
                     purchases.map(p=>(
                      <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                        <td className="px-4 py-3 text-slate-500 dark:text-slate-400 text-xs transition-colors">{fmtD(p.date)}</td>
                        <td className="px-4 py-3 font-bold text-emerald-700 dark:text-emerald-500 transition-colors">{p.invoiceNumber}</td>
                        <td className="px-4 py-3 font-semibold text-slate-700 dark:text-slate-200 transition-colors">{p.supplier?.name||'—'}</td>
                        <td className="px-4 py-3 text-right font-black text-slate-800 dark:text-slate-100 transition-colors">₹{fmt(p.totalAmount)}</td>
                        <td className="px-4 py-3 flex justify-center gap-1 transition-colors">
                          <button onClick={()=>setViewBill(p)} className="p-1.5 text-indigo-500 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 rounded-lg transition-colors"><Eye size={15}/></button>
                          <button onClick={()=>deleteBill(p.id)} className="p-1.5 text-red-400 dark:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition-colors"><Trash2 size={15}/></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════ VALUATION TAB ══════════ */}
      {tab==='valuation' && valuation && (
        <div className="space-y-5 transition-colors">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 transition-colors">
            {[
              {label:'Purchase Value',val:`₹${fmt(valuation.summary?.totalPurchaseValue||0)}`,sub:'At cost price',t:'text-slate-800 dark:text-slate-100'},
              {label:'Sale Value',val:`₹${fmt(valuation.summary?.totalSaleValue||0)}`,sub:'At MRP',t:'text-indigo-700 dark:text-indigo-400'},
              {label:'Potential Profit',val:`₹${fmt(valuation.summary?.potentialProfit||0)}`,sub:'If all sold at MRP',t:'text-emerald-700 dark:text-emerald-400'},
              {label:'Total SKUs',val:valuation.summary?.totalProducts||0,sub:`${valuation.summary?.outOfStock||0} out of stock`,t:'text-slate-800 dark:text-slate-100'},
            ].map((s,i)=>(
              <div key={i} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm p-4 transition-colors">
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-1 transition-colors">{s.label}</p>
                <p className={`text-xl font-bold transition-colors ${s.t}`}>{s.val}</p>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 transition-colors">{s.sub}</p>
              </div>
            ))}
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden transition-colors">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between transition-colors">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200 transition-colors">Product Valuation</p>
              <span className="text-xs text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-lg transition-colors">{valuation.summary?.method}</span>
            </div>
            <div className="overflow-x-auto transition-colors">
              <table className="w-full text-sm">
                <thead><tr className="bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide border-b border-slate-100 dark:border-slate-800 transition-colors">
                  {['Product','Stock','Cost','MRP','Purch. Value','Sale Value','Margin'].map(h=><th key={h} className={`px-4 py-3 ${h==='Product'?'text-left':'text-right'}`}>{h}</th>)}
                </tr></thead>
                <tbody className="divide-y divide-slate-50 dark:divide-slate-800/50 transition-colors">
                  {(valuation.products||[]).map(p=>(
                    <tr key={p.id} className={`hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors ${p.stock===0?'opacity-50':''}`}>
                      <td className="px-4 py-3 transition-colors"><p className="font-medium text-slate-800 dark:text-slate-200 transition-colors">{p.name}</p>{p.sku&&<p className="text-xs text-slate-400 dark:text-slate-500 transition-colors">{p.sku}</p>}{p.isLowStock&&<span className="text-xs text-amber-600 dark:text-amber-500 font-medium transition-colors">⚠ Low</span>}</td>
                      <td className="px-4 py-3 text-right transition-colors"><span className={`font-semibold transition-colors ${p.stock===0?'text-red-600 dark:text-red-500':'text-slate-700 dark:text-slate-300'}`}>{p.stock} {p.unit}</span></td>
                      <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-400 transition-colors">₹{fmt(p.purchasePrice)}</td>
                      <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-400 transition-colors">₹{fmt(p.basePrice)}</td>
                      <td className="px-4 py-3 text-right font-medium text-slate-700 dark:text-slate-300 transition-colors">₹{fmt(p.purchaseValue)}</td>
                      <td className="px-4 py-3 text-right font-medium text-indigo-700 dark:text-indigo-400 transition-colors">₹{fmt(p.saleValue)}</td>
                      <td className="px-4 py-3 text-right transition-colors"><span className={`font-bold transition-colors ${p.margin>=20?'text-emerald-600 dark:text-emerald-400':p.margin>=10?'text-amber-600 dark:text-amber-400':'text-red-500 dark:text-red-400'}`}>{p.margin}%</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ══════════ ALL MODALS ══════════ */}
      {showIn && <StockInModal products={products} locations={locations} onClose={()=>{setShowIn(false);setPrefill(null);}} onSuccess={onSuccess} prefill={prefillProd}/>}
      {showOut && <StockOutModal products={products} locations={locations} onClose={()=>setShowOut(false)} onSuccess={onSuccess}/>}
      {showTransfer && <TransferModal products={products} locations={locations} onClose={()=>setShowTransfer(false)} onSuccess={onSuccess}/>}
      {showBatch && <BatchRestockModal selectedProducts={selItems} locations={locations} onClose={()=>setShowBatch(false)} onSuccess={onSuccess}/>}
      {showSupplier && <SupplierModal supplier={editSupplier} onClose={()=>{setShowSupplier(false);setEditSupplier(null);}} onSuccess={onSuccess}/>}
      {showLedger && ledgerSupId && <LedgerModal supplierId={ledgerSupId} onClose={()=>{setShowLedger(false);setLedgerSupId(null);}}/>}
      {showBill && <PurchaseBillModal bill={editBill} suppliers={suppliers} products={products} onClose={()=>{setShowBill(false);setEditBill(null);}} onSuccess={onSuccess}/>}

      {/* View Bill */}
      {viewBill && (
        <Modal title="" onClose={()=>setViewBill(null)} width="max-w-2xl">
          <div className="-mt-5 -mx-5 mb-4 p-5 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-100 dark:border-slate-800 rounded-t-2xl transition-colors">
            <h2 className="font-bold text-slate-800 dark:text-slate-100 transition-colors">Invoice: <span className="text-emerald-700 dark:text-emerald-400 transition-colors">{viewBill.invoiceNumber}</span></h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5 transition-colors">Supplier: {viewBill.supplier?.name} · {fmtD(viewBill.date)}</p>
          </div>
          <div className="overflow-x-auto transition-colors">
            <table className="w-full text-sm border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden transition-colors">
              <thead><tr className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold transition-colors">
                <th className="text-left p-3">Product</th><th className="text-center p-3">Qty</th><th className="text-right p-3">Rate</th><th className="text-right p-3">Total</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 transition-colors">
                {viewBill.items?.map(item=>(
                  <tr key={item.id} className="dark:bg-slate-900 transition-colors"><td className="p-3 font-semibold text-slate-700 dark:text-slate-200 transition-colors">{item.product?.name||item.name}</td><td className="p-3 text-center dark:text-slate-300 transition-colors">{item.quantity}</td><td className="p-3 text-right dark:text-slate-300 transition-colors">₹{fmt(item.rate)}</td><td className="p-3 text-right font-bold text-emerald-700 dark:text-emerald-400 transition-colors">₹{fmt(item.total||item.quantity*item.rate)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex justify-between items-center transition-colors"><span className="font-semibold text-slate-700 dark:text-slate-300 transition-colors">Grand Total</span><span className="text-2xl font-black text-slate-800 dark:text-slate-100 transition-colors">₹{fmt(viewBill.totalAmount)}</span></div>
          <button onClick={()=>setViewBill(null)} className="w-full mt-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors">Close</button>
        </Modal>
      )}

      {/* Pending Inwards Modal */}
      {showPending && (
        <Modal title="📦 Pending Inwards (Delivered Orders)" onClose={()=>setShowPending(false)} width="max-w-2xl">
          <div className="space-y-3 transition-colors">
            {Object.keys(pending).length===0 ? <p className="text-center text-slate-400 dark:text-slate-500 py-10 font-medium transition-colors">No pending batches to inward</p> :
             Object.keys(pending).map(batchId=>(
              <div key={batchId} className="border border-slate-200 dark:border-slate-700 rounded-xl p-4 flex justify-between items-center bg-slate-50 dark:bg-slate-800/50 hover:border-amber-300 dark:hover:border-amber-700/50 transition-colors">
                <div className="transition-colors">
                  <p className="font-bold text-slate-800 dark:text-slate-100 transition-colors">Batch: <span className="text-amber-600 dark:text-amber-500 transition-colors">{batchId}</span></p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 transition-colors">{pending[batchId].length} items · Delivered</p>
                  <div className="flex gap-1.5 mt-1 flex-wrap transition-colors">
                    {pending[batchId].map((item,i)=><span key={i} className="text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded-full transition-colors">{item.product?.name}: {item.finalQty}</span>)}
                  </div>
                </div>
                <button onClick={()=>inwardBatch(batchId)} className="flex-shrink-0 ml-4 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white rounded-xl text-sm font-semibold shadow-sm transition-colors border border-transparent dark:border-emerald-600">Inward to Stock</button>
              </div>
            ))}
          </div>
        </Modal>
      )}

      {/* Add to Order Modal */}
      {showAddOrder && !showQuickAdd && (
        <Modal title="Add Item to Order" onClose={()=>setShowAddOrder(false)}>
          <div className="space-y-3 transition-colors">
            <div className="relative transition-colors">
              <Search size={15} className="absolute left-3 top-2.5 text-slate-400 dark:text-slate-500 transition-colors"/>
              <input type="text" placeholder="Search product..." autoFocus value={searchProd} onChange={e=>setSearchProd(e.target.value)}
                className="w-full pl-9 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-400 transition-colors"/>
            </div>
            {searchProd && searchedProds.length===0 && (
              <div className="text-center py-6 bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl transition-colors">
                <p className="text-sm text-slate-500 dark:text-slate-400 mb-3 transition-colors">"{searchProd}" not found in inventory</p>
                <button onClick={()=>{setQuickForm(f=>({...f,name:searchProd}));setShowQuickAdd(true);}} className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white rounded-xl text-sm font-semibold mx-auto shadow-sm transition-colors border border-transparent dark:border-blue-600">
                  <PackagePlus size={15}/>Create & Add to Order
                </button>
              </div>
            )}
            <div className="max-h-64 overflow-y-auto space-y-1.5 custom-scrollbar transition-colors">
              {searchedProds.slice(0,10).map(p=>(
                <div key={p.id} className="flex justify-between items-center p-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 rounded-xl hover:border-blue-300 dark:hover:border-blue-700/50 transition-colors">
                  <div><p className="font-semibold text-sm text-slate-800 dark:text-slate-200 transition-colors">{p.name}</p><p className="text-xs text-slate-400 dark:text-slate-500 transition-colors">Stock: {p.stock} {p.unit}</p></div>
                  <button onClick={()=>addToOrder(p)} className="px-3 py-1.5 text-xs bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-400 rounded-lg font-bold hover:bg-blue-600 hover:text-white transition-colors border border-transparent dark:border-blue-800/50">Add</button>
                </div>
              ))}
            </div>
          </div>
        </Modal>
      )}

      {/* Quick Create Product */}
      {showQuickAdd && (
        <Modal title="🆕 Quick Create Product" onClose={()=>setShowQuickAdd(false)}>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800/50 rounded-xl p-3 transition-colors">This creates the product in inventory and adds it to your order list instantly.</p>
          <div className="space-y-3 transition-colors">
            <div><label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 transition-colors">Product Name *</label><input type="text" value={quickForm.name} onChange={e=>setQuickForm(f=>({...f,name:e.target.value}))} className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-400 font-semibold transition-colors"/></div>
            <div><label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 transition-colors">Brand (Optional)</label><input type="text" placeholder="e.g. Portronics" value={quickForm.brand} onChange={e=>setQuickForm(f=>({...f,brand:e.target.value}))} className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-400 transition-colors"/></div>
            <div><label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 transition-colors">Unit</label>
              <select value={quickForm.unit} onChange={e=>setQuickForm(f=>({...f,unit:e.target.value}))} className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-400 transition-colors">
                {UNITS.map(u=><option key={u} value={u}>{u}</option>)}
              </select>
            </div>
            <div className="flex gap-3 pt-1 transition-colors">
              <button onClick={()=>setShowQuickAdd(false)} className="flex-1 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors">Back</button>
              <button onClick={quickCreate} className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors border border-transparent dark:border-blue-600"><PackagePlus size={14}/>Create & Add</button>
            </div>
          </div>
        </Modal>
      )}

      {/* Send Email Modal */}
      {showEmailMod && (
        <Modal title="📧 Send Order to Supplier" onClose={()=>setShowEmail(false)}>
          <div className="space-y-4 transition-colors">
            <p className="text-sm text-slate-600 dark:text-slate-300 transition-colors">Sending <strong className="text-blue-600 dark:text-blue-400">{orders.length} items</strong> to your supplier.</p>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 transition-colors">Choose Supplier *</label>
              <select value={emailMode==='custom'?'custom':supplierEmail}
                onChange={e=>{ if(e.target.value==='custom'){setEmailMode('custom');setSupEmail('');}else{setEmailMode('select');setSupEmail(e.target.value);}}}
                className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-400 mb-2 transition-colors">
                <option value="">— Select a saved supplier —</option>
                {suppliers.filter(s=>s.email).map(s=><option key={s.id} value={s.email}>{s.name} ({s.email})</option>)}
                <option value="custom">+ Type a new email address</option>
              </select>
              {emailMode==='custom'&&(
                <input type="email" autoFocus placeholder="supplier@email.com" value={supplierEmail} onChange={e=>setSupEmail(e.target.value)}
                  className="w-full bg-blue-50 dark:bg-blue-900/20 text-slate-800 dark:text-slate-100 border border-blue-300 dark:border-blue-700/50 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-400 transition-colors"/>
              )}
            </div>
            <div className="flex gap-3 transition-colors">
              <button onClick={()=>setShowEmail(false)} className="flex-1 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors">Cancel</button>
              <button onClick={sendEmail} className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors border border-transparent dark:border-blue-600"><Send size={14}/>Send Order</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}