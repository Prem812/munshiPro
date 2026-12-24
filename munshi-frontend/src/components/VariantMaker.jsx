import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';
import { UNITS } from '../utils/units';
import { GST_RATES } from '../utils/gst';

const parts = (s) => [...new Set(s.split(',').map(x => x.trim()).filter(Boolean))];
const box = 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-lg px-3 py-2 text-sm outline-none focus:border-blue-500 w-full';

/** Makes one product per size and colour in a single go */
const VariantMaker = ({ onClose, onSaved }) => {
  const [base, setBase] = useState({ name: '', brand: '', hsnCode: '', unit: 'PCS', purchasePrice: '', basePrice: '', gstRate: '18', minQuantity: '' });
  const [sizes, setSizes] = useState('');
  const [colours, setColours] = useState('');
  const [rows, setRows] = useState({});
  const [busy, setBusy] = useState(false);
  const list = useMemo(() => {
    const s = parts(sizes), c = parts(colours);
    return (s.length ? s : [null]).flatMap(size => (c.length ? c : [null]).map(col => ({ key: `${size}|${col}`, attrs: { ...(size && { Size: size }), ...(col && { Colour: col }) } }))).filter(v => Object.keys(v.attrs).length);
  }, [sizes, colours]);
  const row = (k, patch) => setRows(r => ({ ...r, [k]: { ...r[k], ...patch } }));
  const save = async () => {
    if (!base.name.trim() || !list.length) return toast.error('Naam aur kam se kam ek size ya colour likhein');
    setBusy(true);
    try {
      const { data } = await api.post('/products/variants', {
        base: { ...base, purchasePrice: Number(base.purchasePrice) || 0, basePrice: Number(base.basePrice) || 0, gstRate: Number(base.gstRate), minQuantity: Number(base.minQuantity) || 0 },
        variants: list.map(v => ({ attrs: v.attrs, sku: rows[v.key]?.sku, basePrice: Number(rows[v.key]?.price) || undefined, stock: Number(rows[v.key]?.stock) || 0 })),
      });
      toast.success(data.message); onSaved();
    } catch (e) { toast.error(e.response?.data?.message || 'Nahi bana'); }
    finally { setBusy(false); }
  };
  const field = (k, l, type = 'text') => <label className="text-xs font-bold text-slate-500 dark:text-slate-400">{l}<input type={type} aria-label={l} value={base[k]} onChange={e => setBase({ ...base, [k]: e.target.value })} className={box}/></label>;
  return (
    <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-2 sm:p-4 z-50">
      <div className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 rounded-xl w-full max-w-3xl max-h-[92vh] flex flex-col">
        <div className="p-4 flex justify-between border-b border-slate-200 dark:border-slate-800"><h2 className="font-bold text-lg">Size / colour wale product</h2><button onClick={onClose} aria-label="Band karein"><X/></button></div>
        <div className="p-4 overflow-y-auto space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3"><div className="col-span-2">{field('name', 'Product ka naam')}</div>{field('brand', 'Brand')}{field('hsnCode', 'HSN')}{field('purchasePrice', 'Kharid daam', 'number')}{field('basePrice', 'Sale rate, bina GST', 'number')}
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400">GST<select value={base.gstRate} onChange={e => setBase({ ...base, gstRate: e.target.value })} className={box}>{GST_RATES.map(r => <option key={r} value={String(r)}>{r}%</option>)}</select></label>{field('minQuantity', 'Min stock (har ek)', 'number')}
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400">Unit<select aria-label="Unit" value={base.unit} onChange={e => setBase({ ...base, unit: e.target.value })} className={box}>{UNITS.map(u => <option key={u}>{u}</option>)}</select></label></div>
          <div className="grid md:grid-cols-2 gap-3">
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400">Size, comma se alag<input aria-label="Sizes" value={sizes} onChange={e => setSizes(e.target.value)} placeholder="S, M, L ya 1/2 inch, 3/4 inch" className={box}/></label>
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400">Colour, comma se alag<input aria-label="Colours" value={colours} onChange={e => setColours(e.target.value)} placeholder="Red, Blue" className={box}/></label>
          </div>
          {list.length > 0 && <table className="w-full text-sm"><thead className="text-left text-xs text-slate-500 dark:text-slate-400"><tr><th className="py-1">Variant</th><th>Stock</th><th>Alag rate</th><th>SKU</th></tr></thead><tbody>
            {list.map(v => <tr key={v.key} className="border-t border-slate-100 dark:border-slate-800"><td className="py-1.5 font-semibold">{Object.values(v.attrs).join(' / ')}</td>
              <td className="pr-2"><input type="number" min="0" aria-label={`${Object.values(v.attrs).join(' / ')} stock`} value={rows[v.key]?.stock ?? ''} onChange={e => row(v.key, { stock: e.target.value })} className={box}/></td><td className="pr-2"><input type="number" min="0" placeholder={base.basePrice} value={rows[v.key]?.price ?? ''} onChange={e => row(v.key, { price: e.target.value })} className={box}/></td><td><input value={rows[v.key]?.sku ?? ''} onChange={e => row(v.key, { sku: e.target.value })} className={box}/></td></tr>)}
          </tbody></table>}
        </div>
        <div className="p-4 border-t border-slate-200 dark:border-slate-800"><button onClick={save} disabled={busy} className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold rounded-lg py-2.5">{busy ? 'Ban rahe hain…' : `${list.length} product banayein`}</button></div>
      </div>
    </div>
  );
};
export default VariantMaker;
