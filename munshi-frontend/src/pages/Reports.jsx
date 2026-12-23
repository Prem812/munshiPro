import React, { useState, useEffect } from 'react';
import { BarChart, Download, AlertTriangle, FileText, Calendar } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';
import { localMonth } from '../utils/date';
import { toList } from '../utils/list';
import { fetchEveryInvoice } from '../api/invoices';
import * as XLSX from 'xlsx';

const Reports = () => {
  const [invoices, setInvoices] = useState([]);
  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  
  // Naya State: Current month default set rahega (e.g. "2023-10")
  const [selectedMonth, setSelectedMonth] = useState(localMonth());

  useEffect(() => {
    const [y, m] = selectedMonth.split('-').map(Number);
    if (!y || !m) return;
    let active = true;                       // a slower answer for the month chosen before must not win
    setIsLoading(true);
    Promise.all([fetchEveryInvoice({ dateFrom: `${selectedMonth}-01`, dateTo: `${selectedMonth}-${new Date(y, m, 0).getDate()}` }), api.get('/products')])
      .then(([list, prodRes]) => {
        if (!active) return;
        setInvoices(list);
        setProducts(toList(prodRes.data, 'products'));
      })
      .catch(() => active && toast.error("Failed to load data"))
      .finally(() => active && setIsLoading(false));
    return () => { active = false; };
  }, [selectedMonth]);

  const exportGSTR1 = () => {
    if (!selectedMonth) return toast.error("Please select a month first!");

    // 🔥 Filter Invoices based on Selected Month 🔥
    const filteredInvoices = invoices.filter(inv => {
      const invDate = new Date(inv.date);
      const invMonthString = `${invDate.getFullYear()}-${String(invDate.getMonth() + 1).padStart(2, '0')}`;
      return invMonthString === selectedMonth;
    });

    if (filteredInvoices.length === 0) {
      return toast.error(`No sales data found for ${selectedMonth}!`);
    }

    const data = filteredInvoices.map(inv => ({
      "Invoice No": inv.invoiceNumber,
      "Date": new Date(inv.date).toLocaleDateString('en-IN'),
      "Customer Name": inv.partyName || 'Cash Sale',
      "GSTIN": inv.party?.gstin || "URP",
      "Total Taxable Value": inv.totalTaxable.toFixed(2),
      "CGST": inv.totalCgst.toFixed(2),
      "SGST": inv.totalSgst.toFixed(2),
      "IGST": inv.totalIgst.toFixed(2),
      "Grand Total": inv.grandTotal.toFixed(2)
    }));
    
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "GSTR-1_Sales");
    
    // File ke naam me month aur year aayega
    XLSX.writeFile(wb, `GSTR-1_${selectedMonth}.xlsx`);
    toast.success(`GSTR-1 for ${selectedMonth} Downloaded!`);
  };

  const lowStockProducts = products.filter(p => p.stock <= p.minQuantity && p.minQuantity > 0);

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-10 transition-colors">
      <div className="bg-white dark:bg-slate-900 p-5 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800 flex items-center gap-3 transition-colors">
        <BarChart className="text-indigo-600 dark:text-indigo-400 transition-colors" size={28}/>
        <div>
          <h1 className="text-xl font-black text-slate-800 dark:text-slate-100 transition-colors">Reports & Analytics</h1>
          <p className="text-slate-500 dark:text-slate-400 text-xs mt-1 transition-colors">Export GST reports and monitor business health.</p>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {/* GST Export Card */}
        <div className="bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800/50 rounded-xl p-6 flex flex-col justify-between transition-colors">
          <div>
            <h3 className="text-lg font-bold text-indigo-800 dark:text-indigo-300 flex items-center gap-2 transition-colors"><FileText size={20}/> Tax & CA Reports</h3>
            <p className="text-xs text-indigo-600 dark:text-indigo-400 mt-2 mb-4 transition-colors">Select a month to download the GSTR-1 Excel sheet containing all sales data for GST filing.</p>
            
            {/* 🔥 MONTH PICKER 🔥 */}
            <div className="mb-6">
              <label className="text-xs font-bold text-indigo-800 dark:text-indigo-300 mb-1 flex items-center gap-1 transition-colors"><Calendar size={14}/> Select Filing Period</label>
              <input 
                type="month" 
                value={selectedMonth} 
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="w-full p-2.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-indigo-300 dark:border-indigo-700/50 rounded-lg outline-none focus:border-indigo-600 dark:focus:border-indigo-400 text-sm font-bold dark:[color-scheme:dark] transition-colors"
              />
            </div>
          </div>

          <button onClick={exportGSTR1} className="w-full bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white py-3 rounded-lg font-bold flex items-center justify-center gap-2 shadow-md transition-colors border border-transparent dark:border-indigo-500">
            <Download size={18}/> Export GSTR-1 ({selectedMonth})
          </button>
        </div>

        {/* Low Stock Alert Card */}
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/50 rounded-xl p-6 transition-colors">
          <h3 className="text-lg font-bold text-red-800 dark:text-red-400 flex items-center gap-2 mb-4 transition-colors"><AlertTriangle size={20}/> Low Stock Alerts</h3>
          <div className="max-h-56 overflow-y-auto custom-scrollbar space-y-2 pr-2">
            {lowStockProducts.length === 0 ? <p className="text-sm text-red-400 dark:text-red-500 font-medium transition-colors">Stock levels are healthy.</p> : 
              lowStockProducts.map(p => (
                <div key={p.id} className="bg-white dark:bg-slate-800 p-3 rounded-lg border border-red-100 dark:border-red-900/50 flex justify-between items-center shadow-sm transition-colors">
                  <div>
                    <span className="font-bold text-slate-700 dark:text-slate-200 text-sm block transition-colors">{p.name}</span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 transition-colors">Min Req: {p.minQuantity}</span>
                  </div>
                  <span className="text-xs font-black text-white bg-red-500 dark:bg-red-600 px-2 py-1 rounded transition-colors">Stock: {p.stock}</span>
                </div>
              ))
            }
          </div>
        </div>
      </div>
    </div>
  );
};
export default Reports;