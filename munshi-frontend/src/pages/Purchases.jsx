import React, { useState, useEffect } from 'react';
import { Truck, Plus, Save, Search, X, Trash2, Edit2, Box, Eye, CreditCard, ExternalLink } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';
import { toList } from '../utils/list';

const Purchases = () => {
  const [purchases, setPurchases] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [pendingBatches, setPendingBatches] = useState({});
  
  const [showAddModal, setShowAddModal] = useState(false);
  const [showSupplierModal, setShowSupplierModal] = useState(false);
  const [showLedgerModal, setShowLedgerModal] = useState(false);
  const [showPendingModal, setShowPendingModal] = useState(false);
  const [viewBill, setViewBill] = useState(null); // 🔥 NAYA: Bill dekhne ke liye

  // Forms
  const [newSupplier, setNewSupplier] = useState({ id: null, name: '', mobile: '', email: '', gstin: '' });
  const [billForm, setBillForm] = useState({ id: null, invoiceNumber: '', supplierId: '', paidAmount: 0, items: [], orderListIds: [] });
  const [searchProd, setSearchProd] = useState('');
  
  // Ledger State
  const [selectedLedger, setSelectedLedger] = useState(null);
  const [paymentForm, setPaymentForm] = useState({ amount: '', paymentMode: 'CASH', remarks: '' });

  useEffect(() => { fetchData(); }, []);

  const fetchData = async () => {
    try {
      const [purRes, supRes, prodRes, pendingRes] = await Promise.all([
        api.get('/purchases'), 
        api.get('/purchases/suppliers'), 
        api.get('/products'),
        api.get('/order-list/pending-inwards') 
      ]);
      setPurchases(toList(purRes.data, 'purchases')); 
      setSuppliers(toList(supRes.data, 'suppliers')); 
      setProducts(toList(prodRes.data, 'products'));

      const grouped = toList(pendingRes.data, 'items').reduce((acc, item) => {
        const key = item.batchId || 'Unbatched';
        if (!acc[key]) acc[key] = [];
        acc[key].push(item);
        return acc;
      }, {});
      setPendingBatches(grouped);
    } catch (e) { toast.error("Failed to load purchase data"); }
  };

  // 🔥 SUPPLIER MANAGEMENT 🔥
  const handleSaveSupplier = async () => {
    if (!newSupplier.name || !newSupplier.mobile) return toast.error("Name and mobile are required!");
    try {
      if (newSupplier.id) await api.put(`/purchases/suppliers/${newSupplier.id}`, newSupplier);
      else await api.post('/purchases/suppliers', newSupplier);
      toast.success("Supplier saved!");
      setShowSupplierModal(false); fetchData();
    } catch (e) { toast.error("Error saving supplier"); }
  };

  const openLedger = async (supplierId) => {
    try {
      const res = await api.get(`/purchases/suppliers/${supplierId}/ledger`);
      setSelectedLedger(res.data);
      setShowLedgerModal(true);
    } catch (e) { toast.error("Failed to load ledger"); }
  };

  const handlePayment = async () => {
    if (!paymentForm.amount || paymentForm.amount <= 0) return toast.error("Enter valid amount");
    try {
      await api.post(`/purchases/suppliers/${selectedLedger.id}/payment`, paymentForm);
      toast.success("Payment recorded!");
      setPaymentForm({ amount: '', paymentMode: 'CASH', remarks: '' });
      openLedger(selectedLedger.id); 
    } catch (e) { toast.error("Payment failed"); }
  };

  // 🔥 BILLING & INWARDING 🔥
  const addItemToBill = (prod) => {
    if(billForm.items.find(i => i.productId === prod.id)) return toast.error("Item already added!");
    setBillForm({...billForm, items: [...billForm.items, { productId: prod.id, name: prod.name, quantity: 1, rate: prod.purchasePrice || 0 }]});
  };

  const inwardBatch = (batchId) => {
    const items = pendingBatches[batchId];
    const orderIds = items.map(i => i.id);
    const prefilledItems = items.map(i => ({
      productId: i.productId,
      name: i.product?.name,
      quantity: i.finalQty,
      rate: i.product?.purchasePrice || 0
    }));

    setBillForm({ id: null, invoiceNumber: '', supplierId: '', paidAmount: 0, items: prefilledItems, orderListIds: orderIds });
    setShowPendingModal(false);
    setShowAddModal(true);
  };

  const submitPurchase = async () => {
    if(!billForm.invoiceNumber || !billForm.supplierId || billForm.items.length === 0) return toast.error("Fill required fields!");
    const totalAmount = billForm.items.reduce((sum, item) => sum + (item.quantity * item.rate), 0);
    try {
      if (billForm.id) {
        await api.put(`/purchases/${billForm.id}`, { ...billForm, totalAmount });
      } else {
        await api.post('/purchases', { ...billForm, totalAmount });
      }
      toast.success("Bill Saved & Stock Inwarded!");
      setShowAddModal(false); fetchData();
    } catch (e) { toast.error("Failed to save purchase"); }
  };

  const handleDeleteBill = async (id) => {
    if(!window.confirm("Delete this bill? Reverted stock will be permanently removed.")) return;
    try {
      await api.delete(`/purchases/${id}`);
      toast.success("Purchase bill deleted!");
      fetchData();
    } catch(e) { toast.error("Failed to delete bill"); }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-10 transition-colors">
      
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white dark:bg-slate-900 p-5 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800 transition-colors">
        <div className="flex items-center gap-3">
          <Truck className="text-emerald-600 dark:text-emerald-500 transition-colors" size={28}/>
          <div>
            <h1 className="text-xl font-black text-slate-800 dark:text-slate-100 transition-colors">Purchases & Suppliers</h1>
            <p className="text-slate-500 dark:text-slate-400 text-xs transition-colors">Manage stock inwards and supplier ledgers.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {/* 🔥 Auto Inward Button 🔥 */}
          <button onClick={() => setShowPendingModal(true)} className="bg-amber-100 dark:bg-amber-900/30 hover:bg-amber-200 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-400 px-4 py-2 rounded-lg font-bold text-sm flex items-center gap-2 border border-amber-300 dark:border-amber-700/50 transition-colors">
            <Box size={16}/> Pending Inwards {Object.keys(pendingBatches).length > 0 && <span className="bg-amber-500 dark:bg-amber-600 text-white px-1.5 py-0.5 rounded-full text-[10px] transition-colors">{Object.keys(pendingBatches).length}</span>}
          </button>
          
          <button onClick={() => {setNewSupplier({ id: null, name: '', mobile: '', email: '', gstin: '' }); setShowSupplierModal(true);}} className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 px-4 py-2 rounded-lg font-bold text-sm transition-colors border border-transparent dark:border-slate-700">
            Add Supplier
          </button>
          <button onClick={() => {setBillForm({ id: null, invoiceNumber: '', supplierId: '', paidAmount: 0, items: [], orderListIds: [] }); setShowAddModal(true);}} className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-bold text-sm flex items-center gap-2 shadow-sm transition-colors border border-transparent dark:border-emerald-700">
            <Plus size={16}/> New Purchase Bill
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Left Side: Supplier List */}
        <div className="lg:col-span-1 space-y-3">
          <h2 className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2 transition-colors"><Truck size={18}/> Your Suppliers (Click to View Ledger)</h2>
          {suppliers.length === 0 ? <p className="text-sm text-slate-400 dark:text-slate-500 transition-colors">No suppliers added.</p> : suppliers.map(s => (
            <div key={s.id} onClick={() => openLedger(s.id)} className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm cursor-pointer hover:border-emerald-300 dark:hover:border-emerald-700/50 hover:shadow-md transition-all group relative">
              <div className="flex justify-between items-start">
                <h3 className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1 transition-colors">{s.name} <ExternalLink size={12} className="text-slate-400 dark:text-slate-600 opacity-0 group-hover:opacity-100 transition-opacity"/></h3>
                <button onClick={(e) => {e.stopPropagation(); setNewSupplier(s); setShowSupplierModal(true);}} className="text-blue-500 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 p-1 bg-blue-50 dark:bg-blue-900/30 rounded transition-colors"><Edit2 size={12}/></button>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 transition-colors">{s.mobile} {s.email && `| ${s.email}`}</p>
            </div>
          ))}
        </div>

        {/* Right Side: Purchase Bills */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden h-fit transition-colors">
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 uppercase text-xs transition-colors border-b border-slate-200 dark:border-slate-800">
                <tr><th className="p-4">Date</th><th className="p-4">Invoice No</th><th className="p-4">Supplier</th><th className="p-4 text-right">Total Amt</th><th className="p-4 text-center">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50 transition-colors">
                {purchases.map(p => (
                  <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                    <td className="p-4 font-medium text-slate-600 dark:text-slate-400 transition-colors">{new Date(p.date).toLocaleDateString('en-IN')}</td>
                    <td className="p-4 font-bold text-emerald-700 dark:text-emerald-500 transition-colors">{p.invoiceNumber}</td>
                    <td className="p-4 font-bold text-slate-800 dark:text-slate-200 transition-colors">{p.supplier?.name}</td>
                    <td className="p-4 text-right font-black text-slate-900 dark:text-slate-100 transition-colors">₹{p.totalAmount.toFixed(2)}</td>
                    <td className="p-4 flex justify-center gap-2">
                      {/* 🔥 View Bill Button 🔥 */}
                      <button onClick={() => setViewBill(p)} className="text-indigo-500 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 p-1.5 rounded transition-colors"><Eye size={16}/></button>
                      <button onClick={() => handleDeleteBill(p.id)} className="text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 p-1.5 rounded transition-colors"><Trash2 size={16}/></button>
                    </td>
                  </tr>
                ))}
                {purchases.length === 0 && <tr><td colSpan="5" className="text-center p-6 text-slate-400 dark:text-slate-500 transition-colors">No purchases found.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* ================= MODALS ================= */}

      {/* 🔥 NAYA: View Bill Details Modal 🔥 */}
      {viewBill && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50 transition-colors backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col transition-colors">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-800/50 transition-colors">
              <div>
                <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 transition-colors">Invoice: {viewBill.invoiceNumber}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium transition-colors">Supplier: {viewBill.supplier?.name} | Date: {new Date(viewBill.date).toLocaleDateString()}</p>
              </div>
              <button onClick={()=>setViewBill(null)} className="text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition-colors"><X/></button>
            </div>
            <div className="p-4 overflow-y-auto max-h-[60vh] custom-scrollbar">
              <table className="w-full text-left text-sm border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden transition-colors">
                <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors">
                  <tr><th className="p-3">Product Name</th><th className="p-3 text-center">Qty</th><th className="p-3 text-right">Rate</th><th className="p-3 text-right">Total</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50 transition-colors">
                  {viewBill.items.map(item => (
                    <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="p-3 font-bold text-slate-700 dark:text-slate-200 transition-colors">{item.product?.name || 'Unknown Item'}</td>
                      <td className="p-3 text-center text-slate-800 dark:text-slate-300 transition-colors">{item.quantity}</td>
                      <td className="p-3 text-right text-slate-800 dark:text-slate-300 transition-colors">₹{item.rate.toFixed(2)}</td>
                      <td className="p-3 text-right font-bold text-emerald-600 dark:text-emerald-400 transition-colors">₹{item.total.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-4 text-right">
                <p className="text-sm font-bold text-slate-500 dark:text-slate-400 uppercase transition-colors">Grand Total</p>
                <p className="text-2xl font-black text-slate-800 dark:text-slate-100 transition-colors">₹{viewBill.totalAmount.toFixed(2)}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 1. Pending Inwards (Auto-Inward) Modal */}
      {showPendingModal && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50 transition-colors backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl w-full max-w-2xl max-h-[80vh] flex flex-col transition-colors">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-amber-50 dark:bg-amber-900/20 transition-colors">
              <h2 className="text-lg font-bold text-amber-900 dark:text-amber-500 flex items-center gap-2 transition-colors"><Box/> Delivered Orders (Ready to Inward)</h2>
              <button onClick={()=>setShowPendingModal(false)} className="text-amber-700 dark:text-amber-500 hover:text-red-500 dark:hover:text-red-400 transition-colors"><X/></button>
            </div>
            <div className="p-4 overflow-y-auto space-y-4 custom-scrollbar">
              {Object.keys(pendingBatches).length === 0 ? <p className="text-center text-slate-400 dark:text-slate-500 py-10 font-bold transition-colors">No pending batches to inward.</p> :
                Object.keys(pendingBatches).map(batchId => (
                  <div key={batchId} className="border border-slate-200 dark:border-slate-700 rounded-lg p-4 shadow-sm flex justify-between items-center bg-slate-50 dark:bg-slate-800/50 hover:border-amber-300 dark:hover:border-amber-700/50 transition-colors">
                    <div>
                      <p className="font-bold text-slate-800 dark:text-slate-200 transition-colors">Batch Ref: <span className="text-amber-600 dark:text-amber-500 transition-colors">{batchId}</span></p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 transition-colors">{pendingBatches[batchId].length} Items • Delivered recently</p>
                    </div>
                    <button onClick={() => inwardBatch(batchId)} className="bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white px-4 py-2 rounded font-bold text-sm shadow-sm transition-colors border border-transparent dark:border-emerald-700">
                      Inward to Stock
                    </button>
                  </div>
                ))
              }
            </div>
          </div>
        </div>
      )}

      {/* 2. Supplier Ledger Modal */}
      {showLedgerModal && selectedLedger && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50 transition-colors backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden transition-colors">
            <div className="p-5 border-b border-slate-700 dark:border-slate-800 flex justify-between items-center bg-slate-800 dark:bg-slate-950 text-white flex-shrink-0 relative transition-colors">
              <div>
                <h2 className="text-xl font-bold">{selectedLedger.name} <span className="text-xs font-normal text-slate-400 ml-2">({selectedLedger.mobile})</span></h2>
                <p className="text-sm text-slate-300 mt-1">Total Purchased: ₹{selectedLedger.totalPurchased.toFixed(2)} | Total Paid: ₹{selectedLedger.totalPaid.toFixed(2)}</p>
              </div>
              <div className="text-right pr-8">
                <p className="text-xs uppercase text-slate-400 font-bold tracking-widest">{selectedLedger.balance > 0 ? 'Total Due' : 'Advance Given'}</p>
                <p className={`text-2xl font-black transition-colors ${selectedLedger.balance > 0 ? 'text-red-400 dark:text-red-500' : 'text-emerald-400 dark:text-emerald-500'}`}>₹{Math.abs(selectedLedger.balance).toFixed(2)}</p>
              </div>
              <button onClick={()=>setShowLedgerModal(false)} className="absolute top-4 right-4 text-slate-400 hover:text-white transition-colors"><X size={24}/></button>
            </div>
            
            <div className="flex-1 overflow-y-auto custom-scrollbar p-5 grid md:grid-cols-2 gap-6 bg-slate-50 dark:bg-slate-900 transition-colors">
              {/* Payment Form */}
              <div className="bg-white dark:bg-slate-800 p-5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm h-fit transition-colors">
                <h3 className="font-bold text-slate-700 dark:text-slate-200 mb-4 flex items-center gap-2 transition-colors"><CreditCard size={18}/> Make Payment to Supplier</h3>
                <div className="space-y-3">
                  <input type="number" placeholder="Amount (₹)" value={paymentForm.amount} onChange={e=>setPaymentForm({...paymentForm, amount: e.target.value})} className="w-full p-2.5 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded outline-none focus:border-blue-500 dark:focus:border-blue-400 font-bold transition-colors"/>
                  <select value={paymentForm.paymentMode} onChange={e=>setPaymentForm({...paymentForm, paymentMode: e.target.value})} className="w-full p-2.5 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded outline-none focus:border-blue-500 dark:focus:border-blue-400 text-sm transition-colors">
                    <option value="CASH">Cash</option><option value="UPI">UPI</option><option value="BANK">Bank Transfer</option>
                  </select>
                  <input type="text" placeholder="Remarks (Optional) e.g. Advance" value={paymentForm.remarks} onChange={e=>setPaymentForm({...paymentForm, remarks: e.target.value})} className="w-full p-2.5 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded outline-none focus:border-blue-500 dark:focus:border-blue-400 text-sm transition-colors"/>
                  <button onClick={handlePayment} className="w-full bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-lg font-bold transition-colors shadow-sm border border-transparent dark:border-blue-600">Record Payment</button>
                </div>
              </div>

              {/* Payment History */}
              <div className="bg-white dark:bg-slate-800 p-5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm transition-colors">
                <h3 className="font-bold text-slate-700 dark:text-slate-200 mb-4 transition-colors">Payment History</h3>
                <div className="space-y-2 max-h-64 overflow-y-auto custom-scrollbar pr-2">
                  {selectedLedger.payments.length === 0 ? <p className="text-sm text-slate-400 dark:text-slate-500 transition-colors">No payments made yet.</p> :
                   selectedLedger.payments.map(pay => (
                     <div key={pay.id} className="p-3 border border-slate-100 dark:border-slate-700 rounded-lg flex justify-between items-center text-sm shadow-sm bg-slate-50 dark:bg-slate-800/50 transition-colors">
                       <div>
                         <p className="font-bold text-emerald-700 dark:text-emerald-500 text-lg transition-colors">₹{pay.amount.toFixed(2)} <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 rounded ml-1 transition-colors">{pay.paymentMode}</span></p>
                         {pay.remarks && <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 italic transition-colors">"{pay.remarks}"</p>}
                       </div>
                       <span className="text-xs font-bold text-slate-400 dark:text-slate-500 transition-colors">{new Date(pay.createdAt).toLocaleDateString()}</span>
                     </div>
                   ))
                  }
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. Add/Edit Supplier Modal */}
      {showSupplierModal && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-50 transition-colors backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 p-6 rounded-xl w-96 shadow-2xl transition-colors">
            <h2 className="font-bold text-slate-800 dark:text-slate-100 text-lg mb-4 transition-colors">{newSupplier.id ? 'Edit Supplier' : 'Add Supplier'}</h2>
            <input type="text" placeholder="Name *" value={newSupplier.name} onChange={e=>setNewSupplier({...newSupplier, name: e.target.value})} className="w-full p-2.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded mb-3 outline-none focus:border-emerald-500 dark:focus:border-emerald-400 font-medium transition-colors" />
            <input type="text" placeholder="Mobile *" value={newSupplier.mobile} onChange={e=>setNewSupplier({...newSupplier, mobile: e.target.value})} className="w-full p-2.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded mb-3 outline-none focus:border-emerald-500 dark:focus:border-emerald-400 font-medium transition-colors" />
            <input type="email" placeholder="Email Address (For Orders)" value={newSupplier.email || ''} onChange={e=>setNewSupplier({...newSupplier, email: e.target.value})} className="w-full p-2.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded mb-3 outline-none focus:border-emerald-500 dark:focus:border-emerald-400 font-medium transition-colors" />
            <input type="text" placeholder="GSTIN (Optional)" value={newSupplier.gstin || ''} onChange={e=>setNewSupplier({...newSupplier, gstin: e.target.value})} className="w-full p-2.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded mb-4 outline-none focus:border-emerald-500 dark:focus:border-emerald-400 font-medium uppercase transition-colors" />
            <div className="flex justify-end gap-3">
              <button onClick={()=>setShowSupplierModal(false)} className="px-5 py-2.5 bg-slate-100 dark:bg-slate-800 rounded-lg font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors border border-transparent dark:border-slate-700">Cancel</button>
              <button onClick={handleSaveSupplier} className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold transition-colors shadow-md border border-transparent dark:border-emerald-700">Save</button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Purchase Bill Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50 transition-colors backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col transition-colors">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-800/50 transition-colors">
              <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 transition-colors">{billForm.id ? 'Edit Purchase Bill' : 'New Purchase Bill'}</h2>
              <button onClick={()=>setShowAddModal(false)} className="text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition-colors"><X/></button>
            </div>
            <div className="p-4 flex-1 overflow-y-auto custom-scrollbar flex flex-col lg:flex-row gap-6">
              <div className="w-full lg:w-1/3 border-r border-slate-200 dark:border-slate-800 pr-4 transition-colors">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400 mb-1 block transition-colors">Invoice Number</label>
                <input type="text" value={billForm.invoiceNumber} placeholder="Bill No." onChange={e=>setBillForm({...billForm, invoiceNumber: e.target.value})} className="w-full p-2.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded mb-4 font-bold outline-none focus:border-emerald-500 dark:focus:border-emerald-400 transition-colors" />
                
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400 mb-1 block transition-colors">Select Supplier</label>
                <select value={billForm.supplierId} onChange={e=>setBillForm({...billForm, supplierId: e.target.value})} className="w-full p-2.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded mb-4 outline-none focus:border-emerald-500 dark:focus:border-emerald-400 font-medium transition-colors">
                  <option value="">-- Choose Supplier --</option>
                  {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                
                <div className="relative mb-3">
                  <Search size={16} className="absolute left-3 top-3 text-slate-400 dark:text-slate-500 transition-colors"/>
                  <input type="text" placeholder="Search product to add..." onChange={e=>setSearchProd(e.target.value)} className="w-full pl-9 p-2.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded text-sm outline-none focus:border-emerald-500 dark:focus:border-emerald-400 transition-colors"/>
                </div>
                <div className="h-48 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg p-1 bg-slate-50 dark:bg-slate-800/50 space-y-1 custom-scrollbar transition-colors">
                  {products.filter(p=>p.name.toLowerCase().includes(searchProd.toLowerCase())).slice(0,10).map(p => (
                    <div key={p.id} onClick={()=>addItemToBill(p)} className="p-2 bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 cursor-pointer hover:border-emerald-400 dark:hover:border-emerald-500 text-xs font-bold rounded flex justify-between shadow-sm transition-colors text-slate-800 dark:text-slate-200">
                      <span className="truncate pr-2">{p.name}</span>
                      <span className="text-emerald-600 dark:text-emerald-400 text-lg leading-none">+</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="w-full lg:w-2/3 flex flex-col">
                <h3 className="font-bold text-slate-700 dark:text-slate-300 mb-3 text-sm border-b border-slate-200 dark:border-slate-800 pb-2 transition-colors">Items in Bill</h3>
                <div className="space-y-2 flex-1 overflow-y-auto pr-2 custom-scrollbar">
                  {billForm.items.length === 0 ? <p className="text-sm text-slate-400 dark:text-slate-500 text-center py-10 transition-colors">No items added yet.</p> : billForm.items.map((item, idx) => (
                    <div key={idx} className="flex gap-3 items-center bg-slate-50 dark:bg-slate-800/50 p-3 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm transition-colors">
                      <span className="flex-1 font-bold text-sm text-slate-800 dark:text-slate-200 truncate transition-colors">{item.name}</span>
                      <div className="flex flex-col">
                        <label className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase transition-colors">Qty</label>
                        <input type="number" value={item.quantity} onChange={e=>{const newItems=[...billForm.items]; newItems[idx].quantity=Number(e.target.value); setBillForm({...billForm, items:newItems})}} className="w-16 p-1.5 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-600 rounded text-sm font-bold outline-none focus:border-emerald-500 dark:focus:border-emerald-400 text-center transition-colors"/>
                      </div>
                      <div className="flex flex-col">
                        <label className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase transition-colors">Rate (₹)</label>
                        <input type="number" value={item.rate} onChange={e=>{const newItems=[...billForm.items]; newItems[idx].rate=Number(e.target.value); setBillForm({...billForm, items:newItems})}} className="w-20 p-1.5 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-600 rounded text-sm font-bold outline-none focus:border-emerald-500 dark:focus:border-emerald-400 text-right transition-colors"/>
                      </div>
                      <div className="flex flex-col w-20 text-right">
                        <label className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase transition-colors">Total</label>
                        <span className="font-black text-emerald-700 dark:text-emerald-400 transition-colors">₹{(item.quantity*item.rate).toFixed(2)}</span>
                      </div>
                      <button onClick={()=>{const newItems = billForm.items.filter((_, i) => i !== idx); setBillForm({...billForm, items: newItems})}} className="text-red-400 hover:text-red-600 dark:hover:text-red-500 mt-4 p-1 transition-colors"><Trash2 size={16}/></button>
                    </div>
                  ))}
                </div>
                <div className="mt-4 pt-4 border-t border-slate-200 dark:border-emerald-800/50 flex justify-between items-center bg-emerald-50 dark:bg-emerald-900/20 p-4 rounded-xl border border-emerald-200 dark:border-emerald-800/50 transition-colors">
                  <span className="font-bold text-emerald-800 dark:text-emerald-500 uppercase tracking-wide transition-colors">Total Invoice Value:</span>
                  <span className="font-black text-2xl text-emerald-700 dark:text-emerald-400 transition-colors">₹{billForm.items.reduce((s,i)=>s+(i.quantity*i.rate),0).toFixed(2)}</span>
                </div>
                <button onClick={submitPurchase} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 mt-4 rounded-xl flex justify-center gap-2 transition-colors shadow-md border border-transparent dark:border-emerald-600">
                  <Save size={18}/> {billForm.orderListIds.length > 0 ? 'Inward Batch & Save Bill' : 'Process Inward Bill'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default Purchases;