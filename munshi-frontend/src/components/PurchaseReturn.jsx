import React, { useState } from 'react';
import { Undo2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';

/** Goods going back to the supplier: makes a debit note */
const PurchaseReturn = ({ bill, onDone }) => {
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState({});
  const [serials, setSerials] = useState({});
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const rows = (bill.items || []).map(i => ({ ...i, left: Math.round((i.quantity - (i.returnedQty || 0)) * 1000) / 1000 })).filter(i => i.left > 0);
  const box = 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded px-2 py-1.5 text-sm outline-none';
  const save = async () => {
    const items = rows.filter(i => Number(qty[i.id]) > 0).map(i => ({ itemId: i.id, qty: Number(qty[i.id]), ...(i.serials?.length && { serials: (serials[i.id] || '').split(/[\s,;]+/).filter(Boolean) }) }));
    if (!items.length) return toast.error('Kitna wapas karna hai, likhein');
    setBusy(true);
    try { const { data } = await api.post(`/purchases/${bill.id}/return`, { reason, items }); toast.success(data.message, { duration: 6000 }); onDone(); }
    catch (e) { toast.error(e.response?.data?.message || 'Nahi hua'); }
    finally { setBusy(false); }
  };
  if (!rows.length) return <p className="text-sm text-slate-500 mt-4">Is bill ka saara maal wapas ho chuka hai.</p>;
  if (!open) return <button onClick={() => setOpen(true)} className="mt-4 text-sm font-bold text-orange-600 dark:text-orange-400 flex items-center gap-1.5"><Undo2 size={15}/> Supplier ko maal wapas (debit note)</button>;
  return (
    <div className="mt-4 p-3 rounded-lg border border-orange-200 dark:border-orange-800 bg-orange-50 dark:bg-orange-900/20 space-y-2 text-sm text-slate-800 dark:text-slate-100">
      {rows.map(i => (
        <div key={i.id} className="flex flex-wrap items-center gap-2">
          <span className="flex-1 font-semibold">{i.product?.name} <span className="font-normal text-slate-500 dark:text-slate-400">({i.left} wapas ho sakta hai)</span></span>
          <input type="number" min="0" max={i.left} step="any" aria-label={`${i.product?.name} wapsi`} value={qty[i.id] || ''} onChange={e => setQty({ ...qty, [i.id]: e.target.value })} placeholder="0" className={`${box} w-24`}/>
          {i.serials?.length > 0 && <input value={serials[i.id] || ''} onChange={e => setSerials({ ...serials, [i.id]: e.target.value })} placeholder="Serial number" className={`${box} w-full font-mono`}/>}
        </div>
      ))}
      <div className="flex gap-2"><input value={reason} onChange={e => setReason(e.target.value)} placeholder="Kaaran (kharab, galat maal…)" className={`${box} flex-1`}/><button onClick={save} disabled={busy} className="bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white font-bold px-4 rounded-lg">Debit note banayein</button></div>
    </div>
  );
};
export default PurchaseReturn;
