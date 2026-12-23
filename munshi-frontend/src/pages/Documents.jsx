import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Printer, Receipt, RefreshCw, Undo2, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';
import InvoicePrint from '../components/InvoicePrint';
import { toList } from '../utils/list';
import { getUser } from '../utils/session';

const rs = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
const day = (d) => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
const STATUS = {
  OPEN: ['Baaki', 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'], BILLED: ['Bill ban gaya', 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'],
  CANCELLED: ['Cancel', 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'], EXPIRED: ['Date nikal gayi', 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'],
};
const TABS = [['quotations', 'Quotation'], ['challans', 'Delivery challan'], ['credit-notes', 'Credit note (wapsi)'], ['debit-notes', 'Debit note (supplier)']];

export default function Documents() {
  const user = getUser();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [tab, setTab] = useState('quotations');
  const [search, setSearch] = useState('');
  const [print, setPrint] = useState(null);
  const tabs = TABS.filter(([id]) => id !== 'debit-notes' || user.role === 'ADMIN' || user.permissions?.canManagePurchases);
  const list = useQuery({ queryKey: ['docs', tab], queryFn: () => api.get(`/${tab}`).then(r => toList(r.data)), staleTime: 0 });
  const shop = useQuery({ queryKey: ['bill-settings'], queryFn: () => api.get('/settings/bill').then(r => r.data), staleTime: 60000 });
  const isDoc = tab === 'quotations' || tab === 'challans';

  const rows = (list.data || []).filter(d => `${d.number} ${d.partyName || ''} ${d.supplier?.name || ''} ${d.party?.mobile || ''} ${d.invoiceNumber || ''}`.toLowerCase().includes(search.toLowerCase()));
  const cancel = async (d) => {
    if (!window.confirm(tab === 'challans' ? `${d.number} cancel karein? Maal stock me wapas aa jayega.` : `${d.number} cancel karein?`)) return;
    try { toast.success((await api.post(`/${tab}/${d.id}/cancel`)).data.message); qc.invalidateQueries({ queryKey: ['docs'] }); }
    catch (e) { toast.error(e.response?.data?.message || 'Nahi hua'); }
  };
  const open = (d) => {
    if (isDoc) return setPrint(d);
    if (tab === 'credit-notes') return setPrint({ ...d, isCreditNote: true, invoiceNumber: d.number, against: d.invoiceNumber, againstDate: d.invoiceDate, discount: 0, totalTaxable: d.taxable, totalCgst: d.cgst, totalSgst: d.sgst, totalIgst: d.igst, grandTotal: d.total, items: d.items.map(i => ({ ...i, id: i.itemId, product: i })) });
    return undefined;
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-black text-slate-800 dark:text-slate-100 flex items-center gap-2"><FileText className="text-indigo-600 dark:text-indigo-400"/> Quotation, challan aur notes</h1>
        <div className="flex gap-2">
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Number, naam ya mobile" className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-500"/>
          <button onClick={() => list.refetch()} aria-label="Refresh" className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300"><RefreshCw size={15}/></button>
        </div>
      </div>
      <div className="flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
        {tabs.map(([id, l]) => <button key={id} onClick={() => setTab(id)} className={`px-3 py-2.5 text-sm font-bold whitespace-nowrap border-b-2 ${tab === id ? 'border-indigo-600 text-indigo-700 dark:text-indigo-300' : 'border-transparent text-slate-500 dark:text-slate-400'}`}>{l}</button>)}
      </div>
      {isDoc && <p className="text-sm text-slate-500 dark:text-slate-400">Naya banane ke liye Billing me cart bharein aur "{tab === 'quotations' ? 'Quotation' : 'Challan'}" dabayein. {tab === 'challans' ? 'Challan par maal turant stock se nikalta hai.' : 'Quotation se stock nahi ghatta.'}</p>}
      {list.isError && <p className="p-3 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 text-sm">List nahi aayi. Refresh karein.</p>}
      <div className="overflow-x-auto bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-sm text-left text-slate-700 dark:text-slate-300">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 dark:text-slate-400"><tr><th className="p-3">Number</th><th className="p-3">Date</th><th className="p-3">{tab === 'debit-notes' ? 'Supplier' : 'Customer'}</th><th className="p-3">{isDoc ? 'Item' : 'Kis bill par'}</th><th className="p-3 text-right">Total</th><th className="p-3">{isDoc ? 'Status' : 'Hisaab'}</th><th className="p-3"/></tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {list.isLoading ? <tr><td colSpan={7} className="p-10 text-center text-slate-400">Aa raha hai…</td></tr> : rows.length === 0 ? <tr><td colSpan={7} className="p-10 text-center text-slate-400">Abhi kuch nahi hai</td></tr> : rows.map(d => (
              <tr key={d.id}>
                <td className="p-3 font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">{d.number}</td><td className="p-3 whitespace-nowrap">{day(d.date)}</td>
                <td className="p-3"><p className="font-semibold">{d.party?.firmName || d.partyName || d.supplier?.name}</p><p className="text-xs text-slate-500 dark:text-slate-400">{d.party?.mobile || d.supplier?.mobile}</p></td>
                <td className="p-3">{isDoc ? `${d.items.length} item${d.vehicleNo ? ` · ${d.vehicleNo}` : ''}` : tab === 'credit-notes' ? d.invoiceNumber : d.purchase?.invoiceNumber}</td>
                <td className="p-3 text-right font-bold tabular-nums">{rs(d.grandTotal ?? d.total)}</td>
                <td className="p-3">{isDoc ? <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${STATUS[d.status]?.[1]}`}>{STATUS[d.status]?.[0]}</span> : tab === 'credit-notes' ? <span className="text-xs">{d.dueReduced > 0 && `Udhaar -${rs(d.dueReduced)} `}{d.refunded > 0 && `Refund ${rs(d.refunded)}`}</span> : <span className="text-xs">{d.reason || '-'}</span>}</td>
                <td className="p-3"><div className="flex justify-end gap-3 whitespace-nowrap">
                  {isDoc && ['OPEN', 'EXPIRED'].includes(d.status) && <><button onClick={() => navigate('/billing', { state: { doc: d } })} className="font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1"><Receipt size={15}/> Bill banayein</button><button onClick={() => cancel(d)} aria-label="Cancel" title="Cancel" className="text-red-500">{tab === 'challans' ? <Undo2 size={16}/> : <XCircle size={16}/>}</button></>}
                  {tab !== 'debit-notes' && <button onClick={() => open(d)} aria-label="Print" title="Dekhein / print" className="text-indigo-600 dark:text-indigo-400"><Printer size={16}/></button>}
                </div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {print && <InvoicePrint invoice={print} shop={shop.data?.profile || {}} layout={shop.data?.config?.invoiceLayout || 'MODERN'} theme={shop.data?.theme} onClose={() => setPrint(null)}/>}
    </div>
  );
}
