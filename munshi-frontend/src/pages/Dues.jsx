import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, ChevronDown, IndianRupee, MessageCircle, Wallet } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';

const rs = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const day = (d) => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' });
const age = (d) => Math.floor((Date.now() - new Date(d).getTime()) / 86400000);

export default function Dues() {
  const qc = useQueryClient();
  const { data, isLoading, isError } = useQuery({ queryKey: ['dues'], queryFn: () => api.get('/dues').then(r => r.data), staleTime: 0 });
  const [open, setOpen] = useState(null);
  const [pay, setPay] = useState({ amount: '', mode: 'CASH', ref: '' });
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const all = data?.customers || [];
  const rows = all.filter(c => `${c.name} ${c.mobile} ${c.firmName || ''}`.toLowerCase().includes(search.toLowerCase()));
  const old = all.filter(c => age(c.oldest) > 30);
  const box = 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-lg px-3 py-2 text-sm outline-none focus:border-blue-500';

  const receive = async (c) => {
    setBusy(true);
    try { toast.success((await api.post(`/dues/${c.customerId}/pay`, { amount: Number(pay.amount), paymentMode: pay.mode, referenceNo: pay.ref })).data.message); setOpen(null); qc.invalidateQueries({ queryKey: ['dues'] }); }
    catch (e) { toast.error(e.response?.data?.message || 'Save nahi hua'); }
    finally { setBusy(false); }
  };
  const remindAll = async () => {
    const list = rows.filter(c => !c.lastReminderAt || age(c.lastReminderAt) >= 1);
    if (!list.length) return toast('Aaj sabko reminder ja chuka hai');
    if (!window.confirm(`${list.length} customer ko payment ka reminder bhejein?`)) return;
    setBusy(true); let sent = 0;
    for (const c of list) { try { if ((await api.post(`/dues/${c.customerId}/remind`)).data.sent) sent++; } catch { /* counted below */ } }
    setBusy(false); qc.invalidateQueries({ queryKey: ['dues'] });
    if (sent) toast.success(`${sent} ko reminder gaya`);
    if (sent < list.length) toast.error(`${list.length - sent} ko nahi gaya. Unhe WhatsApp button se bhejein.`);
  };

  if (isLoading) return <div className="p-10 text-center text-slate-500 dark:text-slate-400 font-bold">Udhaar ka hisaab aa raha hai…</div>;
  return (
    <div className="max-w-5xl mx-auto space-y-4 pb-10">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h1 className="text-xl font-black text-slate-800 dark:text-slate-100 flex items-center gap-2"><Wallet className="text-red-500"/> Udhaar khata</h1>
        <div className="flex gap-2"><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Naam ya mobile" className={box}/>
          {data?.whatsappReady && <button onClick={remindAll} disabled={busy} className="bg-green-600 hover:bg-green-700 disabled:opacity-60 text-white font-bold text-sm px-4 rounded-lg flex items-center gap-1.5"><Bell size={15}/> Sabko reminder</button>}</div>
      </div>
      {isError && <p className="p-3 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 text-sm">Hisaab nahi aaya. Page refresh karein.</p>}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[['Kul udhaar', rs(data?.total)], ['Customer', all.length], ['30 din se purana', rs(old.reduce((s, c) => s + c.totalDue, 0))], ['Tareekh nikal gayi', rs(all.reduce((s, c) => s + (c.overdue || 0), 0))]].map(([l, v]) => <div key={l} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4"><p className="text-xs text-slate-500 dark:text-slate-400">{l}</p><p className="text-lg sm:text-2xl font-black text-slate-800 dark:text-slate-100">{v}</p></div>)}
      </div>
      {!data?.whatsappReady && all.length > 0 && <p className="text-xs text-slate-500 dark:text-slate-400">WhatsApp button se message khulega, bhejna aapko hai. Apne aap bhejne ke liye Settings &gt; Integrations me WhatsApp API jodein.</p>}
      {rows.length === 0 ? <p className="p-10 text-center text-slate-400 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">{all.length ? 'Is naam ka koi nahi mila' : 'Kisi par udhaar nahi hai 🎉'}</p> : rows.map(c => (
        <div key={c.customerId} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="p-4 flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-[160px]"><p className="font-bold text-slate-800 dark:text-slate-100">{c.firmName || c.name}</p><p className="text-xs text-slate-500 dark:text-slate-400">{c.mobile} · {c.invoices.length} bill · sabse purana {age(c.oldest)} din{c.creditLimit > 0 && ` · limit ${rs(c.creditLimit)}`}{c.overdue > 0 && <b className="text-red-600 dark:text-red-400"> · {rs(c.overdue)} ki tareekh nikal gayi</b>}{c.lastReminderAt && ` · reminder ${day(c.lastReminderAt)}`}</p></div>
            <p className={`text-xl font-black ${age(c.oldest) > 30 ? 'text-red-600 dark:text-red-400' : 'text-slate-800 dark:text-slate-100'}`}>{rs(c.totalDue)}</p>
            <a href={c.link} target="_blank" rel="noreferrer" className="px-3 py-2 rounded-lg bg-green-600 hover:bg-green-700 text-white text-sm font-bold flex items-center gap-1.5"><MessageCircle size={15}/> WhatsApp</a>
            <button onClick={() => { setOpen(open === c.customerId ? null : c.customerId); setPay({ amount: String(c.totalDue), mode: 'CASH', ref: '' }); }} className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold flex items-center gap-1.5"><IndianRupee size={15}/> Paisa mila <ChevronDown size={14} className={open === c.customerId ? 'rotate-180' : ''}/></button>
          </div>
          {open === c.customerId && (
            <div className="px-4 pb-4 space-y-3">
              <div className="flex flex-wrap gap-2">
                <input type="number" min="0" aria-label="Amount" value={pay.amount} onChange={e => setPay({ ...pay, amount: e.target.value })} className={`${box} w-32`}/>
                <select aria-label="Mode" value={pay.mode} onChange={e => setPay({ ...pay, mode: e.target.value })} className={box}><option value="CASH">Cash</option><option value="UPI">UPI</option><option value="BANK">Bank</option><option value="CARD">Card</option></select>
                {pay.mode !== 'CASH' && <input placeholder="Ref no." value={pay.ref} onChange={e => setPay({ ...pay, ref: e.target.value })} className={`${box} w-36`}/>}
                <button disabled={busy || !(Number(pay.amount) > 0)} onClick={() => receive(c)} className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm px-4 rounded-lg">Jama karein</button>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Sabse purane bill se pehle katega.</p>
              <table className="w-full text-sm text-slate-700 dark:text-slate-300"><tbody>{c.invoices.map(i => <tr key={i.id} className="border-t border-slate-100 dark:border-slate-800"><td className="py-1.5 font-semibold">{i.invoiceNumber}</td><td>{day(i.date)}{i.site && <span className="block text-xs text-slate-500 dark:text-slate-400">{i.site}</span>}</td><td className={i.dueDate && new Date(i.dueDate) < new Date() ? 'text-red-600 dark:text-red-400 font-bold' : ''}>{i.dueDate ? `${day(i.dueDate)} tak` : ''}</td><td className="text-right">{rs(i.grandTotal)}</td><td className="text-right font-bold text-red-600 dark:text-red-400">{rs(i.dueAmount)}</td></tr>)}</tbody></table>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
