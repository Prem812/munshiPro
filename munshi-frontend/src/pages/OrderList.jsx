import React, { useState, useEffect } from 'react';
import { ShoppingCart, Send, Plus, Trash2, Search, X, History, ListTodo, CalendarClock, PackagePlus } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';
import { toList } from '../utils/list';

const OrderList = () => {
  const [activeTab, setActiveTab] = useState('PENDING'); 
  const [orders, setOrders] = useState([]);
  const [historyList, setHistoryList] = useState([]);
  const [products, setProducts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [showQuickAddModal, setShowQuickAddModal] = useState(false); // 🔥 NAYA MODAL
  
  const [supplierEmail, setSupplierEmail] = useState('');
  const [emailInputMode, setEmailInputMode] = useState('select');
  const [searchProd, setSearchProd] = useState('');

  // 🔥 NAYA: Quick Add Product Form 🔥
  const [newProdForm, setNewProdForm] = useState({ name: '', brand: '', unit: 'PCS' });

  useEffect(() => { 
    if (activeTab === 'PENDING') fetchData();
    else fetchHistory();
  }, [activeTab]);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [orderRes, prodRes, supRes] = await Promise.all([
        api.get('/order-list'), 
        api.get('/products'),
        api.get('/purchases/suppliers')
      ]);
      setOrders(toList(orderRes.data, 'orders'));
      setProducts(toList(prodRes.data, 'products'));
      setSuppliers(toList(supRes.data, 'suppliers'));
    } catch (e) { toast.error("Failed to load data"); }
    finally { setIsLoading(false); }
  };

  const fetchHistory = async () => {
    setIsLoading(true);
    try {
      const res = await api.get('/order-list/history');
      setHistoryList(toList(res.data, 'orders'));
    } catch (e) { toast.error("Failed to load history"); }
    finally { setIsLoading(false); }
  };

  const updateQty = async (id, newQty) => {
    if (newQty < 1) return;
    try {
      await api.put(`/order-list/${id}`, { finalQty: newQty });
      setOrders(orders.map(o => o.id === id ? { ...o, finalQty: newQty } : o));
    } catch(e) { toast.error("Failed to update qty"); }
  };

  const removeOrder = async (id) => {
    try {
      await api.delete(`/order-list/${id}`);
      setOrders(orders.filter(o => o.id !== id));
      toast.success("Item removed from list");
    } catch(e) { toast.error("Failed to remove item"); }
  };

  const addManualItem = async (product) => {
    try {
      await api.post('/order-list', { productId: product.id, qty: product.maxQuantity || 10 });
      toast.success("Added to Order List");
      fetchData();
      setShowAddModal(false);
    } catch(e) { toast.error("Failed to add item"); }
  };

  // 🔥 NAYA: Quick Create Product aur sidha Order List mein dalna 🔥
  const handleQuickCreateProduct = async () => {
    if (!newProdForm.name) return toast.error("Product name is required!");
    try {
      const payload = {
        name: newProdForm.name,
        brand: newProdForm.brand,
        unit: newProdForm.unit,
        purchasePrice: 0, 
        basePrice: 0,
        stock: 0,
        minQuantity: 0,
        maxQuantity: 10
      };
      
      const res = await api.post('/products', payload);
      toast.success(`${newProdForm.name} added to inventory!`);
      
      // 🔥 FIX: Backend kabhi { product: {...} } bhejta hai, toh kabhi direct {...} 🔥
      const newlyCreatedProduct = res.data.product ? res.data.product : res.data;
      
      if (!newlyCreatedProduct || !newlyCreatedProduct.id) {
        toast.error("Product added, but couldn't auto-add to order list. Refresh page.");
        return;
      }

      // Turant use Order List me add do
      await addManualItem(newlyCreatedProduct);
      
      setShowQuickAddModal(false);
      setNewProdForm({ name: '', brand: '', unit: 'PCS' });
    } catch (e) { 
      toast.error("Failed to create new product"); 
      console.error(e);
    }
  };

  const handleSendEmail = async () => {
    if (!supplierEmail) return toast.error("Please enter a valid supplier email!");
    if (orders.length === 0) return toast.error("Order list is empty!");

    const orderIds = orders.map(o => o.id);
    try {
      await api.post('/order-list/send', { supplierEmail, orderIds });
      toast.success("Order sent to supplier! 🎉");
      setShowEmailModal(false);
      setSupplierEmail('');
      setActiveTab('HISTORY'); 
    } catch(e) { toast.error("Failed to send email"); }
  };

  const handleUpdateStatus = async (id, newStatus) => {
    try {
      await api.put(`/order-list/${id}/status`, { status: newStatus });
      toast.success(`Order marked as ${newStatus}`);
      if (newStatus === 'PENDING') {
        setHistoryList(historyList.filter(item => item.id !== id));
      } else {
        setHistoryList(historyList.map(item => item.id === id ? { ...item, status: newStatus } : item));
      }
    } catch (e) { toast.error("Failed to update status"); }
  };

  const groupedHistory = historyList.reduce((groups, item) => {
    const dateObj = new Date(item.updatedAt);
    const dateKey = dateObj.toLocaleDateString('en-IN') + ' at ' + dateObj.toLocaleTimeString('en-IN', {hour: '2-digit', minute:'2-digit'});
    if (!groups[dateKey]) groups[dateKey] = [];
    groups[dateKey].push(item);
    return groups;
  }, {});

  const searchedProducts = products.filter(p => p.name.toLowerCase().includes(searchProd.toLowerCase()));

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-10 transition-colors">
      
      {/* Header & Tabs */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white dark:bg-slate-900 p-5 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800 transition-colors">
        <div className="flex items-center gap-3">
          <ShoppingCart className="text-blue-600 dark:text-blue-400 transition-colors" size={28}/>
          <div>
            <h1 className="text-xl font-black text-slate-800 dark:text-slate-100 transition-colors">Supplier Orders</h1>
            <p className="text-slate-500 dark:text-slate-400 text-xs transition-colors">Manage pending orders and track sent history.</p>
          </div>
        </div>
        
        <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200 dark:border-slate-700 transition-colors">
          <button onClick={() => setActiveTab('PENDING')} className={`flex items-center gap-2 px-6 py-2 rounded-md font-bold text-sm transition-all ${activeTab === 'PENDING' ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'}`}>
            <ListTodo size={16}/> Pending List
          </button>
          <button onClick={() => setActiveTab('HISTORY')} className={`flex items-center gap-2 px-6 py-2 rounded-md font-bold text-sm transition-all ${activeTab === 'HISTORY' ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'}`}>
            <History size={16}/> Sent History
          </button>
        </div>
      </div>

      {/* ================= PENDING TAB ================= */}
      {activeTab === 'PENDING' && (
        <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2">
          <div className="flex justify-end gap-2">
            <button onClick={() => setShowAddModal(true)} className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-transparent dark:border-slate-700 px-4 py-2 rounded-lg font-bold text-sm flex items-center gap-2 transition-colors">
              <Plus size={16}/> Add Manual Item
            </button>
            <button onClick={() => setShowEmailModal(true)} disabled={orders.length === 0} className="bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 dark:disabled:bg-slate-700 text-white px-4 py-2 rounded-lg font-bold text-sm flex items-center gap-2 shadow-sm transition-colors">
              <Send size={16}/> Send to Supplier
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden transition-colors">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 uppercase text-xs transition-colors border-b border-slate-100 dark:border-slate-800">
                  <tr>
                    <th className="p-4">Product Name</th>
                    <th className="p-4">Current Stock</th>
                    <th className="p-4 text-center">Order Qty</th>
                    <th className="p-4 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 transition-colors">
                  {isLoading ? <tr><td colSpan="4" className="text-center p-6 text-slate-400 dark:text-slate-500 transition-colors">Loading...</td></tr> : 
                   orders.length === 0 ? <tr><td colSpan="4" className="text-center p-10 font-bold text-slate-400 dark:text-slate-500 transition-colors">All stocks are healthy. No items to order!</td></tr> :
                   orders.map(order => (
                    <tr key={order.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="p-4 font-bold text-slate-800 dark:text-slate-200 transition-colors">{order.product?.name} <span className="text-xs text-slate-400 dark:text-slate-500 block transition-colors">{order.product?.brand || ''}</span></td>
                      <td className="p-4">
                        <span className={`px-2 py-1 rounded font-bold text-xs transition-colors ${order.product?.stock <= 0 ? 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400' : 'bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400'}`}>
                          {order.product?.stock} {order.product?.unit}
                        </span>
                      </td>
                      <td className="p-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button onClick={() => updateQty(order.id, order.finalQty - 1)} className="bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 p-1 rounded hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors">-</button>
                          <input type="number" value={order.finalQty} onChange={(e) => updateQty(order.id, Number(e.target.value))} className="w-16 text-center bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded font-bold outline-none transition-colors" />
                          <button onClick={() => updateQty(order.id, order.finalQty + 1)} className="bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 p-1 rounded hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors">+</button>
                        </div>
                      </td>
                      <td className="p-4 text-center">
                        <button onClick={() => removeOrder(order.id)} className="text-red-400 dark:text-red-500 hover:text-red-600 dark:hover:text-red-400 p-2 transition-colors"><Trash2 size={18}/></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================= HISTORY TAB ================= */}
      {activeTab === 'HISTORY' && (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2">
          {isLoading ? <p className="text-center p-10 text-slate-500 dark:text-slate-400 transition-colors">Loading history...</p> : 
           Object.keys(groupedHistory).length === 0 ? (
             <div className="bg-white dark:bg-slate-900 p-10 rounded-xl border border-slate-200 dark:border-slate-800 text-center text-slate-400 dark:text-slate-500 font-bold transition-colors">No order history found.</div>
           ) : (
             Object.keys(groupedHistory).map((dateKey, index) => (
               <div key={index} className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden transition-colors">
                 <div className="bg-slate-50 dark:bg-slate-800/50 p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between transition-colors">
                   <h3 className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 transition-colors"><CalendarClock size={18} className="text-blue-600 dark:text-blue-400"/> Batch Sent: {dateKey}</h3>
                   <span className="text-xs bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-400 font-bold px-3 py-1 rounded-full transition-colors">{groupedHistory[dateKey].length} Items</span>
                 </div>
                 <div className="p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                   {groupedHistory[dateKey].map(item => (
                     <div key={item.id} className={`border rounded-xl p-4 flex flex-col shadow-sm transition-colors ${item.status === 'COMPLETED' ? 'border-emerald-200 dark:border-emerald-800/50 bg-emerald-50/40 dark:bg-emerald-900/10' : item.status === 'CANCELLED' ? 'border-red-200 dark:border-red-800/50 bg-red-50/40 dark:bg-red-900/10' : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50'}`}>
                       <div className="flex justify-between items-start mb-3">
                         <div>
                           <p className="font-bold text-sm text-slate-700 dark:text-slate-200 line-clamp-1 transition-colors">{item.product?.name}</p>
                           <p className="text-[10px] text-slate-500 dark:text-slate-400 transition-colors">{item.product?.brand || 'Generic'}</p>
                         </div>
                         <p className="text-xs font-black text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30 px-2 py-1 rounded transition-colors">Qty: {item.finalQty} {item.product?.unit}</p>
                       </div>
                       <div className="mt-auto pt-3 border-t border-slate-100 dark:border-slate-700/50 flex items-center justify-between transition-colors">
                          <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest transition-colors">Mark Status:</span>
                          <select 
                            value={item.status} 
                            onChange={(e) => handleUpdateStatus(item.id, e.target.value)}
                            className={`text-xs font-bold p-1.5 rounded border outline-none cursor-pointer transition-colors ${
                              item.status === 'COMPLETED' ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/50' : 
                              item.status === 'CANCELLED' ? 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800/50' : 
                              'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800/50'
                            }`}
                          >
                            <option value="APPROVED" className="bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200">⏳ Sent / Waiting</option>
                            <option value="COMPLETED" className="bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200">✅ Delivered</option>
                            <option value="CANCELLED" className="bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200">❌ Cancelled</option>
                            <option value="PENDING" className="bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200">🔄 Move back to Pending</option>
                          </select>
                       </div>
                     </div>
                   ))}
                 </div>
               </div>
             ))
           )
          }
        </div>
      )}

      {/* ================= MODALS ================= */}
      
      {/* 1. Add Existing Item Modal */}
      {showAddModal && !showQuickAddModal && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50 transition-colors backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl w-full max-w-md overflow-hidden transition-colors">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-800/50 transition-colors">
              <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 transition-colors">Add Item to Order</h2>
              <button onClick={() => setShowAddModal(false)}><X className="text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition-colors"/></button>
            </div>
            <div className="p-4 space-y-4">
              <div className="relative">
                <Search className="absolute left-3 top-2.5 text-slate-400 dark:text-slate-500 transition-colors" size={16} />
                <input type="text" placeholder="Search product..." onChange={e=>setSearchProd(e.target.value)} className="w-full pl-9 pr-4 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-lg outline-none focus:border-blue-500 dark:focus:border-blue-400 transition-colors" autoFocus/>
              </div>

              {/* 🔥 QUICK ADD BUTTON SHOW HOGA AGAR SEARCH ME KUCH NAHI MILA 🔥 */}
              {searchProd && searchedProducts.length === 0 && (
                <div className="text-center py-6 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 transition-colors">
                  <p className="text-sm text-slate-500 dark:text-slate-400 mb-3 transition-colors">"{searchProd}" not found in inventory.</p>
                  <button onClick={() => { setNewProdForm({...newProdForm, name: searchProd}); setShowQuickAddModal(true); }} className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-bold text-sm flex items-center justify-center gap-2 mx-auto shadow-sm transition-colors">
                    <PackagePlus size={16}/> Create & Add to Order
                  </button>
                </div>
              )}

              <div className="max-h-64 overflow-y-auto space-y-2 custom-scrollbar">
                {searchedProducts.slice(0, 10).map(p => (
                  <div key={p.id} className="flex justify-between items-center p-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 rounded-lg hover:border-blue-300 dark:hover:border-blue-700 transition-colors">
                    <div>
                      <p className="font-bold text-sm text-slate-800 dark:text-slate-200 transition-colors">{p.name}</p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 transition-colors">Current Stock: {p.stock}</p>
                    </div>
                    <button onClick={() => addManualItem(p)} className="text-xs bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-400 px-3 py-1.5 rounded font-bold hover:bg-blue-600 hover:text-white transition-colors">Add</button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. 🔥 NAYA: Quick Add New Product Modal 🔥 */}
      {showQuickAddModal && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50 transition-colors backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl w-full max-w-sm overflow-hidden transition-colors">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-blue-50 dark:bg-blue-900/20 transition-colors">
              <h2 className="text-lg font-bold text-blue-900 dark:text-blue-400 flex items-center gap-2 transition-colors"><PackagePlus size={20}/> New Product</h2>
              <button onClick={() => setShowQuickAddModal(false)}><X className="text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition-colors"/></button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-500 dark:text-slate-400 transition-colors">This will add the item to your inventory and order list instantly.</p>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-1 block transition-colors">Product Name *</label>
                <input type="text" value={newProdForm.name} onChange={e=>setNewProdForm({...newProdForm, name: e.target.value})} className="w-full p-2.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg outline-none focus:border-blue-500 dark:focus:border-blue-400 font-medium transition-colors" />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-1 block transition-colors">Brand (Optional)</label>
                <input type="text" placeholder="e.g. Portronics" value={newProdForm.brand} onChange={e=>setNewProdForm({...newProdForm, brand: e.target.value})} className="w-full p-2.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg outline-none focus:border-blue-500 dark:focus:border-blue-400 font-medium transition-colors" />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-1 block transition-colors">Unit</label>
                <select value={newProdForm.unit} onChange={e=>setNewProdForm({...newProdForm, unit: e.target.value})} className="w-full p-2.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg outline-none focus:border-blue-500 dark:focus:border-blue-400 font-medium transition-colors">
                  <option value="PCS">Pieces (PCS)</option><option value="BOX">Box</option><option value="NOS">Numbers</option>
                </select>
              </div>
              <button onClick={handleQuickCreateProduct} className="w-full bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-xl font-bold flex justify-center items-center gap-2 shadow-md transition-colors mt-2">
                Create & Add to Order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Send Email Modal */}
      {showEmailModal && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50 transition-colors backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl w-full max-w-md overflow-hidden transition-colors">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-800/50 transition-colors">
              <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 transition-colors">Send Order Request</h2>
              <button onClick={() => setShowEmailModal(false)}><X className="text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition-colors"/></button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300 font-medium transition-colors">Send <b className="text-blue-600 dark:text-blue-400">{orders.length} items</b> to your supplier.</p>
              
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-1 block transition-colors">Choose Supplier *</label>
                <select 
                  value={emailInputMode === 'custom' ? 'custom' : supplierEmail}
                  onChange={(e) => {
                    if(e.target.value === 'custom') { setEmailInputMode('custom'); setSupplierEmail(''); } 
                    else { setEmailInputMode('select'); setSupplierEmail(e.target.value); }
                  }}
                  className="w-full p-2.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg outline-none focus:border-blue-500 dark:focus:border-blue-400 font-medium mb-3 transition-colors"
                >
                  <option value="">-- Select a saved Supplier --</option>
                  {suppliers.filter(s => s.email).map(s => (<option key={s.id} value={s.email}>{s.name} ({s.email})</option>))}
                  <option value="custom">+ Type a new Email Address</option>
                </select>

                {emailInputMode === 'custom' && (
                  <input type="email" placeholder="e.g. new_supplier@example.com" value={supplierEmail} onChange={e=>setSupplierEmail(e.target.value)} className="w-full p-2.5 bg-blue-50 dark:bg-blue-900/20 text-slate-800 dark:text-slate-100 border border-blue-300 dark:border-blue-700 rounded-lg outline-none focus:border-blue-600 dark:focus:border-blue-400 font-medium transition-colors" autoFocus />
                )}
              </div>

              <button onClick={handleSendEmail} className="w-full bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-xl font-bold flex justify-center items-center gap-2 shadow-md transition-colors">
                <Send size={18}/> Shoot Email Now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default OrderList;