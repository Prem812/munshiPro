import React, { useState } from 'react';
import { MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';

const box = 'px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500';

/** Every shelf, rack or corner where goods are kept, store by store, with what lies there */
const RackManager = ({ locations, products, onChange }) => {
  const stores = [...new Map(locations.filter(l => l.store).map(l => [l.store.id, l.store])).values()];
  const [name, setName] = useState('');
  const [storeId, setStoreId] = useState('');
  const [open, setOpen] = useState(null);
  const run = async (f, ok) => { try { await f(); toast.success(ok); onChange(); return true; } catch (e) { toast.error(e.response?.data?.message || 'Nahi hua', { duration: 6000 }); return false; } };
  const add = async (e) => { e.preventDefault(); if (name.trim() && await run(() => api.post('/locations', { name, storeId: storeId || undefined }), 'Jagah jud gayi')) setName(''); };
  const rename = (l) => { const n = window.prompt('Naya naam', l.name); if (n?.trim() && n.trim() !== l.name) run(() => api.put(`/locations/${l.id}`, { name: n, description: l.description || undefined }), 'Naam badal gaya'); };
  const here = (id) => products.flatMap(p => { const x = p.locations?.find(l => l.locationId === id); return x ? [{ id: p.id, name: p.name, unit: p.unit, quantity: x.quantity }] : []; });
  const homeless = products.filter(p => p.stock > 0 && !p.locations?.length);
  return (
    <div className="space-y-4">
      <form onSubmit={add} className="flex flex-wrap gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
        <input value={name} onChange={e => setName(e.target.value)} maxLength={60} aria-label="Nayi jagah" placeholder="Nayi jagah, jaise Rack A-1" className={`${box} flex-1 min-w-[180px]`}/>
        {stores.length > 1 && <select value={storeId} onChange={e => setStoreId(e.target.value)} aria-label="Store" className={box}>{stores.map((s, i) => <option key={s.id} value={i ? s.id : ''}>{s.name}</option>)}</select>}
        <button className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm px-4 py-2 rounded-lg flex items-center gap-1"><Plus size={15}/> Jodein</button>
      </form>
      {homeless.length > 0 && <p className="text-sm text-red-600 dark:text-red-400">In product ki jagah tay nahi: {homeless.map(p => p.name).join(', ')}</p>}
      {stores.map(s => (
        <div key={s.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <h3 className="px-4 py-2.5 font-black text-slate-800 dark:text-slate-100 bg-slate-50 dark:bg-slate-800/50">{s.name}</h3>
          {locations.filter(l => l.store?.id === s.id).map(l => {
            const goods = here(l.id);
            return (
              <div key={l.id} className="border-t border-slate-100 dark:border-slate-800 px-4 py-2.5 text-sm text-slate-700 dark:text-slate-200">
                <div className="flex items-center gap-2">
                  <button onClick={() => setOpen(open === l.id ? null : l.id)} className="flex-1 text-left flex items-center gap-2 font-bold"><MapPin size={14} className="text-blue-600 dark:text-blue-400"/>{l.name}<span className="font-normal text-xs text-slate-500 dark:text-slate-400">{goods.length ? `${goods.length} product` : 'khaali'}{l.description && ` · ${l.description}`}</span></button>
                  <button onClick={() => rename(l)} aria-label={`${l.name} ka naam badlein`} className="p-1.5 text-slate-500"><Pencil size={14}/></button>
                  {!goods.length && <button onClick={() => window.confirm(`${l.name} hatayein?`) && run(() => api.delete(`/locations/${l.id}`), 'Jagah hata di')} aria-label={`${l.name} hatayein`} className="p-1.5 text-red-500"><Trash2 size={14}/></button>}
                </div>
                {open === l.id && goods.length > 0 && <ul className="mt-2 pl-6 text-xs grid sm:grid-cols-2 gap-x-6 gap-y-1">{goods.map(g => <li key={g.id} className="flex justify-between"><span>{g.name}</span><b>{g.quantity} {g.unit}</b></li>)}</ul>}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
};
export default RackManager;
