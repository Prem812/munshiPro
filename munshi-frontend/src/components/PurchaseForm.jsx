import React, { useEffect, useState } from 'react';
import { ChevronDown, Save, Search, Trash2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';
import { gstRateOptions } from '../utils/gst';
import { localDate } from '../utils/date';
import { placeName } from '../utils/places';
import { factorOf, inBoth, unitsOf } from '../utils/units';

const box = 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded px-2 py-1.5 text-sm outline-none focus:border-emerald-500';
const label = 'text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-0.5';
const money = (n) => (Math.round(n * 100) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 });
const serialList = (s) => [...new Set(String(s || '').split(/[\s,;]+/).filter(Boolean))];

/** A supplier's bill: stock, batch, cost price and GST credit all come from here */
const PurchaseForm = ({ bill, suppliers, products, onClose, onSaved }) => {
  const [form, setForm] = useState(() => ({
    id: bill?.id || null, invoiceNumber: bill?.invoiceNumber || '', supplierId: bill?.supplierId || '', paidAmount: bill?.paidAmount || '', paymentMode: 'CASH', charges: bill?.charges || '',
    date: bill?.date ? localDate(new Date(bill.date)) : localDate(), updatePrice: true, orderListIds: bill?.orderListIds || [],
    items: (bill?.items || []).map(i => ({ productId: i.productId, name: i.product?.name || i.name, quantity: i.quantity, unit: i.unit || i.product?.unit, rate: i.rate, gstRate: i.gstRate ?? products.find(p => p.id === i.productId)?.gstRate ?? 0, batchNo: i.batchNo || '', expiryDate: (i.expiryDate || '').slice(0, 10), mrp: i.mrp || '', newSalePrice: '', locationId: i.locationId || '', serials: (i.serials || []).join('\n') })),
  }));
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(false);
  const [places, setPlaces] = useState([]);
  useEffect(() => { api.get('/locations').then(r => setPlaces(r.data)).catch(() => {}); }, []);
  // Bought by the box: the rate typed is for a box, stock and cost are worked out per piece
  const inUnit = (p, unit) => ({ unit, rate: Math.round((Number(p.purchasePrice) || 0) * factorOf(p, unit) * 100) / 100 });
  const supplier = suppliers.find(s => s.id === form.supplierId);
  const set = (patch) => setForm(f => ({ ...f, ...patch }));
  const edit = (k, patch) => setForm(f => ({ ...f, items: f.items.map((x, i) => i === k ? { ...x, ...patch } : x) }));
  const add = (p) => {
    if (form.items.some(i => i.productId === p.id && !p.trackSerial && !i.batchNo)) return toast.error('Pehle se bill me hai');
    set({ items: [...form.items, { productId: p.id, name: p.name, quantity: 1, ...inUnit(p, unitsOf(p).at(-1)), gstRate: p.gstRate ?? 0, batchNo: '', expiryDate: '', mrp: '', newSalePrice: '', locationId: p.locations?.[0]?.locationId || '', serials: '' }] });
    setSearch('');
  };
  const goods = form.items.reduce((s, i) => s + (Number(i.quantity) || 0) * (Number(i.rate) || 0), 0), up = goods > 0 ? 1 + (Number(form.charges) || 0) / goods : 1;   // freight is spread over the goods
  const taxable = goods * up;
  const tax = form.items.reduce((s, i) => s + (Number(i.quantity) || 0) * (Number(i.rate) || 0) * up * (Number(i.gstRate) || 0) / 100, 0);

  const submit = async () => {
    if (!form.invoiceNumber.trim() || !form.supplierId || !form.items.length) return toast.error('Bill number, supplier aur item zaroori hain');
    if (form.items.some(i => !(Number(i.quantity) > 0))) return toast.error('Har item ki quantity daalein');
    setBusy(true);
    const { id, ...rest } = form;
    const body = { ...rest, paidAmount: Number(form.paidAmount) || 0, charges: Number(form.charges) || 0, items: form.items.map(i => ({ productId: i.productId, quantity: Number(i.quantity), unit: i.unit || undefined, rate: Number(i.rate) || 0, gstRate: Number(i.gstRate) || 0, batchNo: i.batchNo, expiryDate: i.expiryDate || undefined, locationId: i.locationId || undefined, mrp: Number(i.mrp) || undefined, newSalePrice: Number(i.newSalePrice) || undefined, serials: serialList(i.serials).length ? serialList(i.serials) : undefined })) };
    try {
      const { data } = id ? await api.put(`/purchases/${id}`, body) : await api.post('/purchases', body);
      toast.success(data.message); if (data.warning) toast(data.warning, { icon: '⚠️', duration: 9000 }); onSaved();
    } catch (e) { toast.error(e.response?.data?.message || 'Save nahi hua', { duration: 6000 }); }
    finally { setBusy(false); }
  };
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const found = words.length ? products.filter(p => words.every(w => `${p.name} ${p.sku || ''} ${p.barcode || ''}`.toLowerCase().includes(w))).slice(0, 8) : [];

  return (
    <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-2 sm:p-4 z-50">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl w-full max-w-4xl max-h-[94vh] flex flex-col text-slate-800 dark:text-slate-100">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
          <h2 className="text-lg font-bold">{form.id ? 'Purchase bill badlein' : 'Naya purchase bill'}</h2>
          <button onClick={onClose} aria-label="Band karein" className="text-slate-400 hover:text-red-500"><X/></button>
        </div>
        <div className="p-4 overflow-y-auto space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <label><span className={label}>Supplier *</span><select value={form.supplierId} onChange={e => set({ supplierId: e.target.value })} className={`${box} w-full`}><option value="">Chunein</option>{suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
            <label><span className={label}>Bill number *</span><input value={form.invoiceNumber} onChange={e => set({ invoiceNumber: e.target.value })} className={`${box} w-full`}/></label>
            <label><span className={label}>Bill date</span><input type="date" max={localDate()} value={form.date} onChange={e => set({ date: e.target.value })} className={`${box} w-full`}/></label>
            <label><span className={label}>Abhi diya (₹)</span><span className="flex gap-1"><input type="number" min="0" value={form.paidAmount} onChange={e => set({ paidAmount: e.target.value })} className={`${box} w-full min-w-0`}/><select aria-label="Payment mode" value={form.paymentMode} onChange={e => set({ paymentMode: e.target.value })} className={box}><option value="CASH">Cash</option><option value="UPI">UPI</option><option value="BANK">Bank</option></select></span></label>
          </div>
          {supplier && !supplier.gstin && tax > 0 && <p className="text-sm text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">{supplier.name} ka GSTIN nahi hai. Bina GSTIN wala supplier GST nahi le sakta aur iska input credit nahi milega. Bill par GST hai to pehle supplier me GSTIN daalein, warna GST 0% karein.</p>}
          <div className="relative">
            <Search size={15} className="absolute left-3 top-2.5 text-slate-400"/>
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Product jodne ke liye naam, SKU ya barcode" className={`${box} w-full pl-9 py-2`}/>
            {words.length > 0 && <div className="absolute z-10 left-0 right-0 mt-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg overflow-hidden">
              {found.length ? found.map(p => <button key={p.id} onClick={() => add(p)} className="w-full text-left px-3 py-2 text-sm hover:bg-emerald-50 dark:hover:bg-emerald-900/20 flex justify-between"><span className="font-semibold">{p.name}</span><span className="text-slate-500 dark:text-slate-400">stock {inBoth(p, p.stock) || `${p.stock} ${p.unit}`}</span></button>) : <p className="px-3 py-3 text-sm text-slate-500">Nahi mila. Pehle Inventory me product banayein.</p>}
            </div>}
          </div>
          {form.items.length === 0 ? <p className="text-center text-sm text-slate-400 py-8">Abhi koi item nahi</p> : form.items.map((i, k) => {
            const p = products.find(x => x.id === i.productId), n = serialList(i.serials).length;
            return (
              <div key={k} className="border border-slate-200 dark:border-slate-700 rounded-lg p-3">
                <div className="flex flex-wrap items-end gap-2">
                  <p className="font-bold text-sm flex-1 min-w-[140px] pb-1.5">{i.name}{p && factorOf(p, i.unit) !== 1 && Number(i.quantity) > 0 && <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">= {Math.round(i.quantity * factorOf(p, i.unit) * 1000) / 1000} {p.unit}, ₹{Math.round((Number(i.rate) || 0) * up / factorOf(p, i.unit) * 10000) / 10000}/{p.unit} pada</span>}</p>
                  <label><span className={label}>Qty</span><input type="number" min="0" step="any" aria-label={`${i.name} qty`} value={i.quantity} onChange={e => edit(k, { quantity: e.target.value })} className={`${box} w-20`}/></label>
                  {p && unitsOf(p).length > 1 && <label><span className={label}>Unit</span><select aria-label={`${i.name} unit`} value={i.unit || p.unit} onChange={e => edit(k, inUnit(p, e.target.value))} className={box}>{unitsOf(p).map(u => <option key={u}>{u}</option>)}</select></label>}
                  <label><span className={label}>Rate, bina GST</span><input type="number" min="0" step="any" aria-label={`${i.name} rate`} value={i.rate} onChange={e => edit(k, { rate: e.target.value })} className={`${box} w-24`}/></label>
                  <label><span className={label}>GST %</span><select aria-label={`${i.name} gst`} value={String(i.gstRate)} onChange={e => edit(k, { gstRate: e.target.value })} className={box}>{gstRateOptions(i.gstRate).map(r => <option key={r} value={String(r)}>{r}%</option>)}</select></label>
                  <span className="w-24 text-right font-black pb-1.5">₹{money((Number(i.quantity) || 0) * (Number(i.rate) || 0) * (1 + (Number(i.gstRate) || 0) / 100))}</span>
                  {places.length > 1 && <label><span className={label}>Kahan rakhein</span><select aria-label={`${i.name} jagah`} value={i.locationId} onChange={e => edit(k, { locationId: e.target.value })} className={`${box} max-w-[150px]`}><option value="">Apne aap</option>{places.map(l => <option key={l.id} value={l.id}>{placeName(l, places)}</option>)}</select></label>}
                  <button onClick={() => setOpen(open === k ? null : k)} className="pb-2 text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center">Batch / expiry <ChevronDown size={14} className={open === k ? 'rotate-180' : ''}/></button>
                  <button onClick={() => set({ items: form.items.filter((_, j) => j !== k) })} aria-label={`${i.name} hatayein`} className="pb-2 text-red-500"><Trash2 size={16}/></button>
                </div>
                {(open === k || p?.trackSerial) && (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-3 pt-3 border-t border-dashed border-slate-200 dark:border-slate-700">
                    <label><span className={label}>Batch no.</span><input value={i.batchNo} onChange={e => edit(k, { batchNo: e.target.value })} className={`${box} w-full`}/></label>
                    <label><span className={label}>Expiry</span><input type="date" value={i.expiryDate} onChange={e => edit(k, { expiryDate: e.target.value })} className={`${box} w-full`}/></label>
                    <label><span className={label}>MRP</span><input type="number" min="0" value={i.mrp} onChange={e => edit(k, { mrp: e.target.value })} className={`${box} w-full`}/></label>
                    <label><span className={label}>Naya sale rate{p?.altUnit ? ` (1 ${p.unit})` : ''}, bina GST</span><input type="number" min="0" placeholder={p ? String(p.basePrice) : ''} value={i.newSalePrice} onChange={e => edit(k, { newSalePrice: e.target.value })} className={`${box} w-full`}/></label>
                    {(p?.trackSerial || i.serials) && <label className="col-span-2 md:col-span-4"><span className={label}>Serial / IMEI, ek line me ek ({n}/{i.quantity})</span><textarea rows={3} aria-label={`${i.name} serials`} value={i.serials} onChange={e => edit(k, { serials: e.target.value })} className={`${box} w-full font-mono`}/></label>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-4">
          <label className="text-sm flex items-center gap-2"><input type="checkbox" checked={form.updatePrice} onChange={e => set({ updatePrice: e.target.checked })}/> Product ka kharid daam bhi badle</label>
          <label className="text-sm flex items-center gap-2">Bhada / loading (bill me) ₹<input type="number" min="0" step="any" aria-label="Bhada" value={form.charges} onChange={e => set({ charges: e.target.value })} className={`${box} w-24`}/></label>
          <div className="ml-auto text-right text-sm"><span className="text-slate-500 dark:text-slate-400">₹{money(taxable)} + GST ₹{money(tax)} = </span><b className="text-xl">₹{money(taxable + tax)}</b></div>
          <button onClick={submit} disabled={busy} className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 text-white font-bold px-5 py-2.5 rounded-lg flex items-center justify-center gap-2"><Save size={16}/> {busy ? 'Save ho raha hai…' : 'Bill save, stock andar'}</button>
        </div>
      </div>
    </div>
  );
};
export default PurchaseForm;
