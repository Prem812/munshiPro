import React, { useEffect, useState } from 'react';
import { KeyRound, MessageCircle, Pencil, Tags, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';
import { getUser } from '../utils/session';
import { toList } from '../utils/list';

const box = 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-lg px-2.5 py-1.5 text-sm outline-none focus:border-blue-500';
const fail = (e) => toast.error(e.response?.data?.message || 'Nahi hua');

/** Edit, agreed rates and online-shop login for one customer */
const CustomerTools = ({ customer, onChanged }) => {
  const owner = getUser().role === 'ADMIN';
  const [panel, setPanel] = useState(null);
  const [form, setForm] = useState({});
  const [rates, setRates] = useState([]);
  const [products, setProducts] = useState([]);
  const [brands, setBrands] = useState([]);
  const [search, setSearch] = useState('');
  const [login, setLogin] = useState(null);

  useEffect(() => { setPanel(null); setLogin(null); }, [customer.id]);
  const loadRates = () => api.get(`/rates/${customer.id}`).then(r => setRates(toList(r.data))).catch(fail);
  const loadBrands = () => api.get(`/brand-discounts/${customer.id}`).then(r => setBrands(toList(r.data))).catch(fail);
  useEffect(() => { if (panel === 'rates') { loadRates(); loadBrands(); } }, [panel]);
  const setBrand = async (brand, percent) => { if (!brand.trim()) return; try { toast.success((await api.put(`/brand-discounts/${customer.id}`, { brand: brand.trim(), percent: Number(percent) || 0 })).data.message); loadBrands(); } catch (e) { fail(e); } };
  useEffect(() => {
    if (panel !== 'rates' || search.trim().length < 2) return setProducts([]);
    const t = setTimeout(() => api.get('/products', { params: { search, limit: 6 } }).then(r => setProducts(toList(r.data, 'products'))).catch(() => {}), 250);
    return () => clearTimeout(t);
  }, [search, panel]);

  const open = (p) => { setPanel(panel === p ? null : p); if (p === 'edit') setForm({ name: customer.name || '', mobile: customer.mobile, email: customer.email || '', firmName: customer.firmName || '', gstin: customer.gstin || '', address: customer.address || '', ...(owner && { creditLimit: customer.creditLimit ?? '', creditDays: customer.creditDays ?? '' }) }); };
  const save = async () => { try { await api.put(`/customers/admin/${customer.id}`, { ...form, ...(owner && { creditLimit: Number(form.creditLimit) || 0, creditDays: Number(form.creditDays) || 0 }) }); toast.success('Customer update ho gaya'); setPanel(null); onChanged?.(); } catch (e) { fail(e); } };
  const setRate = async (productId, rate) => { if (!(Number(rate) > 0)) return; try { await api.put(`/rates/${customer.id}`, { productId, rate: Number(rate) }); toast.success('Rate save'); setSearch(''); loadRates(); } catch (e) { fail(e); } };
  const giveLogin = async () => {
    if (!window.confirm(`${customer.name} ko online shop ka login dein? Wo apne bill dekh sakenge aur order kar sakenge.`)) return;
    try { const { data } = await api.post(`/customers/admin/${customer.id}/login`); setLogin(data); setPanel('login'); if (!data.password) toast.success(data.message); } catch (e) { fail(e); }
  };
  const btn = 'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button onClick={() => open('edit')} className={btn}><Pencil size={13}/> Badlein</button>
        <button onClick={() => open('rates')} className={btn}><Tags size={13}/> Special rate, chhoot</button>
        {owner && <button onClick={giveLogin} className={btn}><KeyRound size={13}/> Online login dein</button>}
      </div>
      {panel === 'edit' && <div className="grid grid-cols-2 gap-2">
        {[['name', 'Naam'], ['mobile', 'Mobile'], ['email', 'Email'], ['firmName', 'Firm'], ['gstin', 'GSTIN']].map(([k, l]) => <input key={k} aria-label={l} placeholder={l} value={form[k]} onChange={e => setForm({ ...form, [k]: e.target.value })} className={box}/>)}
        <input aria-label="Pata" placeholder="Pata, PIN ke saath" value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} className={`${box} col-span-2`}/>
        {owner && [['creditLimit', 'Udhaar limit ₹ (khaali = koi limit nahi)'], ['creditDays', 'Kitne din ka udhaar']].map(([k, l]) => <label key={k} className="text-xs text-slate-500 dark:text-slate-400">{l}<input type="number" min="0" aria-label={k === 'creditLimit' ? 'Udhaar limit' : 'Udhaar din'} value={form[k]} onChange={e => setForm({ ...form, [k]: e.target.value })} className={`${box} w-full mt-1`}/></label>)}
        <button onClick={save} className="col-span-2 bg-blue-600 text-white font-bold rounded-lg py-2 text-sm">Save</button>
      </div>}
      {panel === 'rates' && <div className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
        <p className="font-bold">Brand par chhoot</p>
        {brands.map(b => <div key={b.brand} className="flex items-center gap-2"><span className="flex-1">{b.brand}</span><input type="number" step="any" min="0" max="90" aria-label={`${b.brand} chhoot`} defaultValue={b.percent} disabled={!owner} onBlur={e => Number(e.target.value) !== b.percent && setBrand(b.brand, e.target.value)} className={`${box} w-20`}/>%{owner && <button aria-label={`${b.brand} chhoot hatayein`} onClick={() => setBrand(b.brand, 0)} className="text-red-500"><Trash2 size={15}/></button>}</div>)}
        {!brands.length && !owner && <p className="text-slate-400">Koi chhoot nahi</p>}
        {owner && <form onSubmit={e => { e.preventDefault(); const f = e.target; setBrand(f.brand.value, f.percent.value); f.reset(); }} className="flex items-center gap-2"><input name="brand" required aria-label="Chhoot ka brand" placeholder="Brand, jaise Asian Paints" className={`${box} flex-1 min-w-0`}/><input name="percent" required type="number" step="any" min="0" max="90" aria-label="Chhoot percent" placeholder="%" className={`${box} w-20`}/><button className="bg-emerald-600 text-white font-bold rounded-lg px-3 py-1.5">Jodein</button></form>}
        <p className="font-bold pt-2">Ek-ek product ka rate</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">Is customer ke bill me ye rate apne aap lagenge (GST alag).</p>
        {rates.map(r => <div key={r.id} className="flex items-center gap-2"><span className="flex-1">{r.name} <span className="text-xs text-slate-400">aam rate ₹{r.basePrice}</span></span>
          <input type="number" aria-label={`${r.name} special rate`} defaultValue={r.rate} disabled={!owner} onBlur={e => Number(e.target.value) !== r.rate && setRate(r.productId, e.target.value)} className={`${box} w-24`}/>
          {owner && <button aria-label={`${r.name} rate hatayein`} onClick={() => api.delete(`/rates/${customer.id}/${r.productId}`).then(loadRates).catch(fail)} className="text-red-500"><Trash2 size={15}/></button>}</div>)}
        {!rates.length && <p className="text-slate-400">Abhi koi special rate nahi</p>}
        {owner && <><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Product dhoondh kar jodein" className={`${box} w-full`}/>
          {products.filter(p => !rates.some(r => r.productId === p.id)).map(p => <form key={p.id} onSubmit={e => { e.preventDefault(); setRate(p.id, e.target.rate.value); }} className="flex items-center gap-2"><span className="flex-1">{p.name} <span className="text-xs text-slate-400">₹{p.basePrice}</span></span><input name="rate" type="number" step="any" min="0" aria-label={`${p.name} naya rate`} placeholder="Rate" className={`${box} w-24`}/><button className="bg-emerald-600 text-white font-bold rounded-lg px-3 py-1.5">Jodein</button></form>)}</>}
      </div>}
      {panel === 'login' && login?.password && <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-sm text-amber-900 dark:text-amber-200 space-y-1">
        <p>Mobile <b className="font-mono">{login.mobile}</b> · Password <b className="font-mono">{login.password}</b></p><p className="text-xs">Password dobara nahi dikhega.</p>
        <a href={login.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-bold text-green-700 dark:text-green-400"><MessageCircle size={14}/> WhatsApp par bhejein</a></div>}
    </div>
  );
};
export default CustomerTools;
