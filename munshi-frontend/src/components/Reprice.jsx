import React, { useState } from 'react';
import { Percent, X } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';

const box = 'w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-lg px-3 py-2 text-sm outline-none focus:border-blue-500';
const label = 'text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1';

/** New price list from a company: a whole brand or category moves at once, seen before it is saved */
const Reprice = ({ products, onClose, onDone }) => {
  const [form, setForm] = useState({ brand: '', category: '', percent: '', roundTo: '1' });
  const [seen, setSeen] = useState(null);
  const [busy, setBusy] = useState(false);
  const names = (k) => [...new Map(products.filter(p => p[k]?.trim()).map(p => [p[k].trim().toLowerCase(), p[k].trim()])).values()].sort((a, b) => a.localeCompare(b));
  const set = (patch) => { setForm({ ...form, ...patch }); setSeen(null); };
  const run = async (preview) => {
    if (!form.brand && !form.category) return toast.error('Brand ya category chunein');
    if (!Number(form.percent)) return toast.error('Kitna % badhana ya ghatana hai, likhein');
    setBusy(true);
    try {
      const { data } = await api.post('/products/reprice', { ...form, percent: Number(form.percent), roundTo: Number(form.roundTo), preview });
      if (preview) setSeen(data); else { toast.success(data.message); onDone(); }
    } catch (e) { toast.error(e.response?.data?.message || 'Nahi hua'); }
    finally { setBusy(false); }
  };
  return (
    <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-2 sm:p-4 z-50">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col text-slate-800 dark:text-slate-100">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center"><h2 className="text-lg font-bold flex items-center gap-2"><Percent size={18}/> Brand ka rate badlein</h2><button onClick={onClose} aria-label="Band karein" className="text-slate-400 hover:text-red-500"><X/></button></div>
        <div className="p-4 overflow-y-auto space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[['brand', 'Brand'], ['category', 'Category']].map(([k, l]) => <label key={k}><span className={label}>{l}</span><select aria-label={l} value={form[k]} onChange={e => set({ [k]: e.target.value })} className={box}><option value="">Sabhi</option>{names(k).map(x => <option key={x}>{x}</option>)}</select></label>)}
            <label><span className={label}>Kitna % (ghatane ko -5)</span><input type="number" step="any" aria-label="Kitna percent" value={form.percent} onChange={e => set({ percent: e.target.value })} className={box}/></label>
            <label><span className={label}>Round (GST ke saath)</span><select aria-label="Round" value={form.roundTo} onChange={e => set({ roundTo: e.target.value })} className={box}><option value="0">Nahi</option><option value="1">₹1</option><option value="5">₹5</option><option value="10">₹10</option></select></label>
          </div>
          {seen && <>
            <p className="text-sm font-bold">{seen.message}{seen.products.some(p => p.belowCost) && <span className="text-red-600 dark:text-red-400"> · {seen.products.filter(p => p.belowCost).length} kharid daam se neeche jayenge</span>}</p>
            <table className="w-full text-sm"><thead><tr className="text-left text-xs text-slate-500 dark:text-slate-400"><th className="py-1">Product</th><th className="text-right">Abhi</th><th className="text-right">Naya</th></tr></thead>
              <tbody>{seen.products.slice(0, 100).map(p => <tr key={p.id} className="border-t border-slate-100 dark:border-slate-800"><td className="py-1.5">{p.name}</td><td className="text-right whitespace-nowrap">₹{p.old}/{p.unit}{p.oldAlt !== null && <><br/>₹{p.oldAlt}/{p.altUnit}</>}</td><td className={`text-right font-bold whitespace-nowrap ${p.belowCost ? 'text-red-600 dark:text-red-400' : ''}`}>₹{p.price}{p.altPrice !== null && <><br/>₹{p.altPrice}</>}</td></tr>)}</tbody></table>
            {seen.products.length > 100 && <p className="text-xs text-slate-500 dark:text-slate-400">Aur {seen.products.length - 100} product</p>}
          </>}
          <p className="text-xs text-slate-500 dark:text-slate-400">Sirf bikri ka rate badlega. Kisi customer ke liye tay kiya special rate waisa hi rahega.</p>
        </div>
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex gap-3">
          <button onClick={() => run(true)} disabled={busy} className="flex-1 border border-slate-300 dark:border-slate-700 font-bold rounded-lg py-2.5">Pehle dekhein</button>
          <button onClick={() => run(false)} disabled={busy || !seen} className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 dark:disabled:bg-slate-700 text-white font-bold rounded-lg py-2.5">Rate badal dein</button>
        </div>
      </div>
    </div>
  );
};
export default Reprice;
