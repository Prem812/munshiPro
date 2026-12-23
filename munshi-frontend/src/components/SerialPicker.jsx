import React, { useState } from 'react';
import { ScanLine } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';

const split = (s) => [...new Set(s.split(/[\s,;]+/).map(x => x.trim()).filter(Boolean))];

/** Serial / IMEI numbers for one line: type or scan them, or pick from stock */
const SerialPicker = ({ productId, name, need, value = [], onChange }) => {
  const [text, setText] = useState('');
  const [stock, setStock] = useState(null);
  const add = (list) => { onChange([...new Set([...value, ...list])]); setText(''); };
  const load = async () => {
    try { setStock((await api.get(`/products/${productId}/serials?status=IN_STOCK`)).data); }
    catch { toast.error('Serial list nahi mili'); }
  };
  const left = (stock || []).filter(s => !value.includes(s.serial));
  return (
    <div className="mt-1.5 rounded-lg px-2 py-1.5 border border-violet-200 dark:border-violet-800 bg-violet-50 dark:bg-violet-900/20 text-[11px]">
      <div className="flex items-center gap-1.5">
        <ScanLine size={12} className="text-violet-600 dark:text-violet-300"/>
        <input value={text} aria-label={`${name} serial`} onChange={e => setText(e.target.value)} onBlur={() => text && add(split(text))}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(split(text)); } }} placeholder="Serial / IMEI + Enter"
          className="flex-1 min-w-0 bg-transparent outline-none font-mono text-slate-800 dark:text-slate-100"/>
        <span className={`font-bold ${value.length === need ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>{value.length}/{need}</span>
        <button type="button" onClick={load} className="font-bold text-violet-700 dark:text-violet-300 underline">List</button>
      </div>
      {value.length > 0 && <div className="flex flex-wrap gap-1 mt-1">{value.map(s => <button type="button" key={s} title="Hatayein" onClick={() => onChange(value.filter(x => x !== s))} className="font-mono px-1.5 rounded bg-violet-600 text-white">{s} ×</button>)}</div>}
      {stock && <div className="flex flex-wrap gap-1 mt-1 max-h-20 overflow-y-auto">{left.length ? left.map(s => <button type="button" key={s.id} onClick={() => add([s.serial])} className="font-mono px-1.5 rounded border border-violet-300 dark:border-violet-700 text-violet-800 dark:text-violet-200">{s.serial}</button>) : <span className="text-slate-500 dark:text-slate-400">Stock me koi aur serial darj nahi hai</span>}</div>}
    </div>
  );
};
export default SerialPicker;
