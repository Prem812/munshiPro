import React, { useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';
import api from '../api/axiosConfig';
import { localDate } from '../utils/date';

const inr = (n) => `${n < 0 ? '-' : ''}₹${Math.abs(Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const card = 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 text-sm break-inside-avoid';
const MODE = { CASH: 'Cash', UPI: 'UPI', CARD: 'Card', BANK: 'Bank', CHEQUE: 'Cheque', RAZORPAY: 'Razorpay', ONLINE: 'Online', ADVANCE: 'Pehle ka advance' };

const Lines = ({ title, rows, note }) => (
  <section className={card}>
    <h2 className="font-black text-base mb-2">{title}</h2>
    {rows.filter(Boolean).map(([l, v, bold]) => <div key={l} className={`flex justify-between gap-4 py-1.5 border-t border-slate-100 dark:border-slate-800 ${bold ? 'font-black text-base' : ''}`}><span>{l}</span><span className="font-mono whitespace-nowrap">{typeof v === 'number' ? inr(v) : v}</span></div>)}
    {note && <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">{note}</p>}
  </section>
);

/** One financial year on one page, for the CA who fills the income tax return */
const AnnualReport = () => {
  const now = localDate(), fyNow = Number(now.slice(0, 4)) - (Number(now.slice(5, 7)) < 4 ? 1 : 0);
  const [fy, setFy] = useState(fyNow);
  const [d, setD] = useState(null);
  useEffect(() => { setD(null); api.get('/reports/annual', { params: { fy } }).then(r => setD(r.data)).catch(e => toast.error(e.response?.data?.message || 'Load nahi hua')); }, [fy]);

  const t = d?.trading;
  const trading = d && [['Bikri (GST ke bina)', t.sales], t.returns > 0 && ['Wapsi (credit note)', -t.returns], ['Turnover', t.turnover, true], ['Aakhri stock', t.closing], ['Shuru ka stock', -t.opening], ['Kharid', -t.purchases], t.purchasesWithoutBill > 0 && ['Bina bill aaya maal', -t.purchasesWithoutBill], ['Gross profit', t.grossProfit, true]];
  const pl = d && [['Gross profit', t.grossProfit], ...d.expenses.map(e => [e.name, -e.amount]), d.salary > 0 && ['Salary', -d.salary], ['Net profit', d.netProfit, true]];
  const excel = () => {
    const rows = [[d.firmName, d.label], ['GSTIN', d.gstin || '-'], [], ['Trading account', ''], ...trading.filter(Boolean).map(r => r.slice(0, 2)), [], ['Profit and loss', ''], ...pl.filter(Boolean).map(r => r.slice(0, 2)), [], ['Receipts', ''], ...Object.entries(d.receipts).map(([k, v]) => [MODE[k] || k, v]), [], ['GST output', d.gst.output], ['GST input credit', d.gst.input], [], ['Debtors (today)', d.today.debtors], ['Creditors (today)', d.today.creditors], [], ['Cash above 10,000 a day', ''], ...d.bigCash.map(x => [`${x.date} ${x.name}`, x.amount])];
    const wb = XLSX.utils.book_new(), ws = XLSX.utils.aoa_to_sheet(rows); ws['!cols'] = [{ wch: 38 }, { wch: 18 }];
    XLSX.utils.book_append_sheet(wb, ws, d.label); XLSX.writeFile(wb, `munshipro-${d.label.replace(/\s/g, '-')}.xlsx`);
  };
  const btn = 'px-3 py-2 rounded-lg text-sm font-bold flex items-center gap-1.5 disabled:opacity-50';
  return (
    <div className="max-w-6xl mx-auto space-y-4 pb-10 text-slate-800 dark:text-slate-100">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-xl font-black">Saal ka hisaab</h1><p className="text-xs text-slate-500 dark:text-slate-400">ITR bharne ke liye CA ko dene wala panna</p></div>
        <div className="flex gap-2 print:hidden">
          <select aria-label="Financial year" value={fy} onChange={e => setFy(Number(e.target.value))} className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">{[0, 1, 2, 3].map(k => <option key={k} value={fyNow - k}>FY {fyNow - k}-{String(fyNow - k + 1).slice(2)}</option>)}</select>
          <button onClick={excel} disabled={!d} className={`${btn} bg-emerald-600 text-white`}><Download size={15}/> Excel</button>
          <button onClick={() => window.print()} disabled={!d} className={`${btn} bg-slate-200 dark:bg-slate-700`}><Printer size={15}/> Print</button>
        </div>
      </div>
      {!d ? <p className="py-16 text-center text-slate-400">Hisaab lag raha hai…</p> : <>
        {d.issues.length > 0 && <ul className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 text-amber-900 dark:text-amber-200 text-sm p-4 pl-8 list-disc space-y-1">{d.issues.map(i => <li key={i}>{i}</li>)}</ul>}
        <div className="grid lg:grid-cols-2 gap-4">
          <Lines title={`Trading account, ${d.label}`} rows={trading} note={`Gross margin ${t.grossPercent}%.${t.stockLost > 0 ? ` Isme ₹${t.stockLost} ka toota, expire ya chori hua maal shamil hai.` : ''} Stock kharid daam par.`}/>
          <Lines title="Profit and loss" rows={pl} note="Depreciation, loan ka byaj, apna nikala paisa aur doosri kamai isme nahi hai."/>
          <Lines title="Paisa kaise aaya" rows={[...Object.entries(d.receipts).map(([k, v]) => [MODE[k] || k, v]), ['Cash ka hissa', `${d.cashShare}%`, true]]} note={`${d.bills} bill. GST samet asli paisa, udhaar nahi.`}/>
          <Lines title={`Andaaz se tax wali scheme (dhara ${d.presumptive.section})`} rows={[['Turnover ki seema', d.presumptive.limit], ['Kam se kam dikhani wali kamai', d.presumptive.income, true], ['Aapka asli net profit', d.netProfit]]} note={`${d.presumptive.law}: digital bikri par 6%, baaki par 8%. ${d.presumptive.eligible ? 'Turnover seema ke andar hai.' : 'Turnover seema se zyada hai, ye scheme nahi milegi.'} Kaunsa raasta sahi hai, CA batayenge.`}/>
          <Lines title="GST, poora saal" rows={[['Bikri par GST', d.gst.output], ['Kharid par credit', -d.gst.input], ['Antar', d.gst.net, true]]}/>
          <Lines title="Aaj ki sthiti" rows={[['Customer se lena', d.today.debtors], ['Supplier ko dena', d.today.creditors]]}/>
        </div>
        {d.bigCash.length > 0 && <Lines title="₹10,000 se zyada cash, ek din me ek ko" rows={d.bigCash.map(x => [`${x.date.split('-').reverse().join('/')} · ${x.name}`, x.amount])} note="Income tax me itna cash kharcha aam taur par nahi mana jaata."/>}
        <p className="text-xs text-slate-500 dark:text-slate-400">Ye ITR nahi hai. ITR incometax.gov.in par bharta hai. Isme sirf wahi hai jo app me likha gaya.</p>
      </>}
    </div>
  );
};
export default AnnualReport;
