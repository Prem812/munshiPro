import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';
import { localDate } from '../utils/date';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const box = 'px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100';

/** What a composition trader pays every three months. Such a shop files no GSTR-1 or GSTR-3B. */
const Cmp08 = () => {
  const m = Number(localDate().slice(5, 7)), fy = Number(localDate().slice(0, 4)) - (m < 4 ? 1 : 0);
  const [year, setYear] = useState(fy);
  const [quarter, setQuarter] = useState(Math.floor(((m + 8) % 12) / 3) + 1);
  const [d, setD] = useState(null);
  useEffect(() => { api.get('/gst-return/cmp08', { params: { year, quarter } }).then(r => setD(r.data)).catch(e => toast.error(e.response?.data?.message || 'Load nahi hua')); }, [year, quarter]);
  return (
    <div className="max-w-2xl mx-auto space-y-4 text-slate-800 dark:text-slate-100">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-black">Composition: CMP-08</h1>
        <div className="flex gap-2">
          <select aria-label="Saal" value={year} onChange={e => setYear(Number(e.target.value))} className={box}>{[0, 1, 2].map(k => <option key={k} value={fy - k}>FY {fy - k}-{String(fy - k + 1).slice(2)}</option>)}</select>
          <select aria-label="Timahi" value={quarter} onChange={e => setQuarter(Number(e.target.value))} className={box}>{['Apr-Jun', 'Jul-Sep', 'Oct-Dec', 'Jan-Mar'].map((q, i) => <option key={q} value={i + 1}>{q}</option>)}</select>
        </div>
      </div>
      {d && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 text-sm">
          <p className="text-slate-500 dark:text-slate-400">{d.period}</p>
          <p className="text-3xl font-black my-2">{inr(d.total)}</p>
          {[['GST wale maal ki bikri', d.taxable], ['0% wale maal ki bikri (tax nahi)', d.exempt], ['CGST 0.5%', d.cgst], ['SGST 0.5%', d.sgst]].map(([l, v]) => <div key={l} className="flex justify-between py-2 border-t border-slate-100 dark:border-slate-800"><span>{l}</span><b>{inr(v)}</b></div>)}
          <p className="mt-3">Aakhri date: <b>{new Date(d.dueDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })}</b></p>
        </div>
      )}
      <p className="text-xs text-slate-500 dark:text-slate-400">1% rate trader (dukaan) ke liye hai. Manufacturer, restaurant aur service ka hisaab alag hota hai. Reverse charge isme nahi hai. Saal ke ant me GSTR-4 bhi bharna hota hai. Bharne se pehle CA se milayein.</p>
    </div>
  );
};
export default Cmp08;
