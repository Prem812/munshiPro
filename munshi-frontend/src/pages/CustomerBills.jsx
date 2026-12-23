import React, { useState, useEffect } from 'react';
import { FileText, Printer, Search, ShoppingCart, RefreshCw, Check, X } from 'lucide-react';
import api from '../api/axiosConfig';
import { toList } from '../utils/list';
import toast from 'react-hot-toast';

function ReorderModal({ invoice, onClose, onConfirm, loading }) {
  const items = invoice?.items || [];

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md transition-colors overflow-hidden">
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
          <div>
            <h3 className="font-black text-slate-800 dark:text-slate-100">Re-order from #{invoice?.invoiceNumber}</h3>
            <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">Yeh items cart mein add ho jayenge</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"><X size={18} /></button>
        </div>
        <div className="p-5 space-y-2 max-h-64 overflow-y-auto custom-scrollbar">
          {items.map((item, i) => {
            const name = item.product?.name || item.name || 'Item';
            const qty  = Number(item.quantity || item.qty || 0);
            const rate = Number(item.rate || 0);
            return (
              <div key={i} className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800 last:border-0">
                <div>
                  <p className="font-bold text-slate-800 dark:text-slate-200 text-sm">{name}</p>
                  <p className="text-xs text-slate-400 dark:text-slate-500">₹{rate.toFixed(2)} × {qty}</p>
                </div>
                <p className="font-black text-slate-700 dark:text-slate-300 text-sm">₹{(rate * qty).toFixed(2)}</p>
              </div>
            );
          })}
        </div>

        <div className="p-5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
          <div className="flex items-center gap-2 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 rounded-xl p-3 mb-4">
            <ShoppingCart size={14} className="text-amber-600 dark:text-amber-400 flex-shrink-0"/>
            <p className="text-amber-700 dark:text-amber-300 text-xs font-medium">Prices may have changed since your last purchase. Final price will be confirmed at checkout.</p>
          </div>
          <div className="flex gap-3">
            <button onClick={onClose} className="flex-1 py-3 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-transparent dark:border-slate-700 rounded-xl font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
              Cancel
            </button>
            <button onClick={onConfirm} disabled={loading}className="flex-1 py-3 bg-blue-600 text-white rounded-xl font-black hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2 transition-colors">
              {loading
                ? <><RefreshCw size={14} className="animate-spin"/> Placing...</>
                : <><ShoppingCart size={14}/> Place Order</>
              }
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const CustomerBills = () => {
  const [invoices,    setInvoices]    = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [searchTerm,  setSearchTerm]  = useState('');
  const [reorderInv,  setReorderInv]  = useState(null);  
  const [reordering,  setReordering]  = useState(false);
  const [reordered,   setReordered]   = useState({});    

  useEffect(() => { fetchBills(); }, []);

  const fetchBills = async () => {
    try {
      const res = await api.get('/invoices/my-bills');
      setInvoices(toList(res.data, 'invoices'));
    } catch {
      toast.error('Bills load nahi ho paye');
    } finally {
      setLoading(false);
    }
  };

  const handleReorder = async () => {
    if (!reorderInv) return;
    setReordering(true);
    try {
      const items = (reorderInv.items || []).map(item => ({
        productId: item.productId,
        qty:       Number(item.quantity || item.qty || 1),
        rate:      Number(item.rate || 0),
        name:      item.product?.name || item.name || 'Item',
      })).filter(i => i.productId); // Only items with a product ID

      if (items.length === 0) {
        toast.error('Is bill mein koi re-orderable item nahi hai');
        setReordering(false);
        return;
      }

      await api.post('/customer-orders', {
        items,
        adminId: reorderInv.adminId,
        notes:   `Re-order from invoice ${reorderInv.invoiceNumber}`,
      });

      toast.success(`Order place ho gaya! Admin approve karega.`);
      setReordered(prev => ({ ...prev, [reorderInv.id]: true }));
      setReorderInv(null);
    } catch (e) {
      toast.error(e.response?.data?.message || 'Re-order fail ho gaya');
    } finally {
      setReordering(false);
    }
  };

  const handlePrint = (invoice) => {
    const printWindow   = window.open('', '_blank');
    const firmName      = invoice.admin?.firmName  || 'STORE';
    const adminState    = invoice.admin?.state     || '';
    const adminGstin    = invoice.admin?.gstin     || 'N/A';
    const adminPhone    = invoice.admin?.mobile    || '';
    const customerName  = invoice.partyName || invoice.party?.name || 'Customer';
    const customerPhone = invoice.party?.mobile   || '';
    const customerGstin = invoice.party?.gstin    || '';
    const customerFirm  = invoice.party?.firmName || '';
    const isB2B         = !!customerGstin;
    const hasIgst       = (invoice.totalIgst || 0) > 0;
    const totalCgst     = Number(invoice.totalCgst || 0);
    const totalSgst     = Number(invoice.totalSgst || 0);
    const totalIgst     = Number(invoice.totalIgst || 0);

    const itemsHtml = (invoice.items || []).map(item => {
      const productName = item.product?.name || item.name || 'Item';
      const gstRate     = item.product?.gstRate || 0;
      const qty         = Number(item.quantity || item.qty || 0);
      const rate        = Number(item.rate || 0);
      const gstAmt      = Number(item.cgstAmt||0) + Number(item.sgstAmt||0) + Number(item.igstAmt||0);
      const total       = Number(item.total || 0);
      const taxLabel    = hasIgst ? `IGST @${gstRate}%` : `CGST ${gstRate/2}%+SGST ${gstRate/2}%`;
      return `<tr class="item-row">
        <td style="padding:5px 2px;vertical-align:top;">
          <div style="font-weight:700;">${productName}</div>
          ${gstRate>0?`<div style="font-size:9px;color:#666;">${taxLabel}: +₹${gstAmt.toFixed(2)}</div>`:''}
        </td>
        <td style="padding:5px 2px;text-align:center;vertical-align:top;">${qty}</td>
        <td style="padding:5px 2px;text-align:right;vertical-align:top;font-weight:600;">₹${total.toFixed(2)}</td>
      </tr>`;
    }).join('');

    const taxSummaryHtml = hasIgst
      ? `<div class="total-row"><span>IGST</span><span>₹${totalIgst.toFixed(2)}</span></div>`
      : `<div class="total-row"><span>CGST</span><span>₹${totalCgst.toFixed(2)}</span></div>
         <div class="total-row"><span>SGST</span><span>₹${totalSgst.toFixed(2)}</span></div>`;
    const discountHtml = (invoice.discount||0)>0
      ? `<div class="total-row" style="color:#e53e3e;"><span>Discount</span><span>- ₹${Number(invoice.discount).toFixed(2)}</span></div>` : '';
    const dueHtml = (invoice.dueAmount||0)>0
      ? `<div class="total-row" style="color:#e53e3e;font-weight:700;"><span>Due Amount</span><span>₹${Number(invoice.dueAmount).toFixed(2)}</span></div>` : '';
    const billType = isB2B ? 'TAX INVOICE (B2B)' : 'RETAIL INVOICE (B2C)';

    const htmlContent = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Invoice ${invoice.invoiceNumber}</title>
        <style>
          *{margin:0;padding:0;box-sizing:border-box;}
          body{font-family:'Courier New',Courier,monospace;font-size:11px;background:#fff;color:#000;display:flex;justify-content:center;padding:8px;}
          .receipt{width:72mm;max-width:72mm;line-height:1.45;}
          .inv-banner{background:#1a1a1a;color:#fff;padding:6px 8px;border-radius:4px 4px 0 0;text-align:center;}
          .inv-number{font-size:14px;font-weight:800;letter-spacing:1px;}
          .inv-date{font-size:9px;color:#aaa;margin-top:2px;}
          .bill-type{font-size:9px;color:#86efac;margin-top:2px;letter-spacing:1px;}
          .parties{display:grid;grid-template-columns:1fr 1fr;border:1px solid #000;border-top:none;margin-bottom:6px;}
          .party-box{padding:5px 6px;font-size:10px;}
          .party-box:first-child{border-right:1px solid #000;}
          .party-label{font-size:8px;font-weight:800;text-transform:uppercase;color:#555;margin-bottom:3px;letter-spacing:1px;}
          .party-name{font-weight:800;font-size:11px;}
          .party-sub{font-size:9px;color:#444;margin-top:2px;line-height:1.4;}
          .dash{border-top:1px dashed #000;margin:5px 0;}
          .solid{border-top:1px solid #000;margin:5px 0;}
          table{width:100%;border-collapse:collapse;font-size:10px;}
          th{border-bottom:1px solid #000;padding:3px 2px;text-align:left;font-size:9px;font-weight:800;text-transform:uppercase;}
          th:nth-child(2){text-align:center;}th:nth-child(3){text-align:right;}
          .item-row td{border-bottom:1px dashed #ddd;}
          .totals{font-size:10px;margin-top:4px;}
          .total-row{display:flex;justify-content:space-between;padding:2px 0;}
          .grand-total-row{display:flex;justify-content:space-between;font-size:14px;font-weight:800;padding:5px 0 3px;}
          @media print{body{padding:0;}@page{margin:2mm;size:80mm auto;}}
        </style>
      </head>
      <body>
        <div class="receipt">
          <div class="inv-banner">
            <div class="inv-number">#${invoice.invoiceNumber}</div>
            <div class="inv-date">${new Date(invoice.date).toLocaleString('en-IN',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})}</div>
            <div class="bill-type">${billType}</div>
          </div>
          <div class="parties">
            <div class="party-box">
              <div class="party-label">From (Seller)</div>
              <div class="party-name">${firmName}</div>
              <div class="party-sub">${adminState?adminState+'<br/>':''}${adminPhone?'Ph: '+adminPhone+'<br/>':''}GSTIN: ${adminGstin}</div>
            </div>
            <div class="party-box" style="background:#f9f9f9;">
              <div class="party-label">Billed To</div>
              <div class="party-name">${isB2B?(customerFirm||customerName):customerName}</div>
              <div class="party-sub">${isB2B&&customerFirm?customerName+'<br/>':''}${customerPhone?'Ph: '+customerPhone+'<br/>':''}${isB2B?'GSTIN: '+customerGstin:''}</div>
            </div>
          </div>
          <table>
            <thead><tr>
              <th style="width:55%">Item</th>
              <th style="width:10%;text-align:center;">Qty</th>
              <th style="width:35%;text-align:right;">Total</th>
            </tr></thead>
            <tbody>${itemsHtml}</tbody>
          </table>
          <div class="solid"></div>
          <div class="totals">
            <div class="total-row"><span>Taxable Amount</span><span>₹${Number(invoice.totalTaxable||0).toFixed(2)}</span></div>
            ${taxSummaryHtml}
            ${discountHtml}
          </div>
          <div class="solid"></div>
          <div class="grand-total-row"><span>GRAND TOTAL</span><span>₹${Number(invoice.grandTotal||0).toFixed(2)}</span></div>
          <div class="totals">
            <div class="total-row" style="color:#166534;"><span>Paid</span><span>₹${Number(invoice.paidAmount||0).toFixed(2)}</span></div>
            ${dueHtml}
          </div>
          <div class="dash"></div>
          <div style="text-align:center;font-size:10px;margin-top:4px;">
            <div>Thank you for shopping with us!</div><div>Visit Again</div>
            <div style="font-size:8px;color:#888;margin-top:3px;">Powered by munshiPro</div>
          </div>
        </div>
        <script>window.onload=()=>{window.print();}</script>
      </body>
    </html>`;
    printWindow.document.write(htmlContent);
    printWindow.document.close();
  };

  const filteredInvoices = invoices.filter(inv =>
    inv.invoiceNumber.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6 max-w-6xl mx-auto px-4 py-6">
      <div className="bg-white dark:bg-slate-900 p-6 rounded-[2.5rem] border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row justify-between items-center gap-4 transition-colors">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-blue-600 text-white rounded-2xl shadow-lg shadow-blue-100 dark:shadow-blue-900/20">
            <FileText size={24}/>
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-800 dark:text-slate-100 tracking-tight">Purchase History</h1>
            <p className="text-slate-500 dark:text-slate-400 text-xs">Aapke saare tax invoices aur bills yahan hain.</p>
          </div>
        </div>
        <div className="relative w-full md:w-64">
          <Search className="absolute left-3 top-3 text-slate-400 dark:text-slate-500" size={18}/>
          <input type="text" placeholder="Search Invoice No..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl outline-none focus:ring-2 focus:ring-blue-500 font-bold text-sm text-slate-600 dark:text-slate-200 transition-colors"/>
        </div>
      </div>
      <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm transition-colors">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 uppercase text-[10px] font-black tracking-widest border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="p-5">Invoice Details</th>
                <th className="p-5">Store</th>
                <th className="p-5">Items</th>
                <th className="p-5 text-right">Amount</th>
                <th className="p-5">Status</th>
                <th className="p-5 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr><td colSpan="6" className="p-20 text-center font-black text-slate-300 dark:text-slate-600">LOADING...</td></tr>
              ) : filteredInvoices.length === 0 ? (
                <tr><td colSpan="6" className="p-20 text-center font-bold text-slate-400 dark:text-slate-500">Koi bill nahi mila.</td></tr>
              ) : filteredInvoices.map(inv => {
                const hasReordered = reordered[inv.id];
                const hasItems     = (inv.items || []).some(i => i.productId);
                return (
                  <tr key={inv.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-all">
                    <td className="p-5">
                      <p className="font-black text-blue-600 dark:text-blue-400 mb-0.5">{inv.invoiceNumber}</p>
                      <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500">{new Date(inv.date).toLocaleDateString('en-IN')}</p>
                      <span className="text-[9px] font-bold text-slate-300 dark:text-slate-600">{inv.party?.gstin?'B2B':'B2C'}</span>
                    </td>
                    <td className="p-5">
                      <p className="font-black text-slate-700 dark:text-slate-200">{inv.admin?.firmName||'Store'}</p>
                      <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500">GSTIN: {inv.admin?.gstin||'N/A'}</p>
                      {inv.admin?.mobile&&<p className="text-[10px] font-bold text-slate-400 dark:text-slate-500">Ph: {inv.admin.mobile}</p>}
                    </td>
                    <td className="p-5">
                      <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                        {(inv.items||[]).length} item{(inv.items||[]).length !== 1 ? 's' : ''}
                      </p>
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 truncate max-w-[140px]">
                        {(inv.items||[]).slice(0,2).map(i => i.product?.name || 'Item').join(', ')}
                        {(inv.items||[]).length > 2 ? ` +${(inv.items||[]).length - 2} more` : ''}
                      </p>
                    </td>
                    <td className="p-5 text-right">
                      <p className="font-black text-slate-900 dark:text-slate-100 text-base">₹{Number(inv.grandTotal).toFixed(2)}</p>
                      {(inv.dueAmount||0)>0&&<p className="text-[10px] font-bold text-red-500 dark:text-red-400">Due: ₹{Number(inv.dueAmount).toFixed(2)}</p>}
                    </td>
                    <td className="p-5">
                      <span className={`px-3 py-1.5 rounded-full text-[10px] font-black border ${
                        inv.paymentStatus==='PAID'?'bg-emerald-50 text-emerald-600 border-emerald-100 dark:bg-emerald-900/30 dark:text-emerald-400 dark:border-emerald-800/50':
                        inv.paymentStatus==='PARTIAL'?'bg-amber-50 text-amber-600 border-amber-100 dark:bg-amber-900/30 dark:text-amber-400 dark:border-amber-800/50':
                        'bg-red-50 text-red-600 border-red-100 dark:bg-red-900/30 dark:text-red-400 dark:border-red-800/50'}`}>{inv.paymentStatus}</span>
                    </td>
                    <td className="p-5">
                      <div className="flex items-center justify-center gap-2">
                        <button onClick={() => handlePrint(inv)} className="p-2.5 bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-xl hover:bg-blue-600 dark:hover:bg-blue-600 hover:text-white transition-all" title="Print bill">
                          <Printer size={16}/>
                        </button>
                        {hasItems && (
                          hasReordered ? (
                            <div className="p-2.5 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 rounded-xl" title="Order placed!">
                              <Check size={16}/>
                            </div>
                          ) : (
                            <button onClick={() => setReorderInv(inv)} className="p-2.5 bg-violet-50 dark:bg-violet-900/30 text-violet-600 dark:text-violet-400 rounded-xl hover:bg-violet-600 dark:hover:bg-violet-600 hover:text-white transition-all" title="Re-order these items">
                              <ShoppingCart size={16}/>
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      {reorderInv && (
        <ReorderModal invoice={reorderInv} loading={reordering} onClose={() => setReorderInv(null)} onConfirm={handleReorder} />
      )}
    </div>
  );
};
export default CustomerBills;