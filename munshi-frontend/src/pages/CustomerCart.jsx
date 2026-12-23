import React, { useState, useEffect } from 'react';
import {
  Search, ShoppingCart, Plus, Minus, Trash2, ShieldAlert,
  CheckCircle, Smartphone, CreditCard, X, Info, Tag, IndianRupee,
  Store, ArrowRight, Loader2
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';
import { toList } from '../utils/list';

const CustomerCart = () => {
  const [products, setProducts]                   = useState([]);
  const [cart, setCart]                           = useState([]);
  const [searchTerm, setSearchTerm]               = useState('');
  const [loading, setLoading]                     = useState(false);
  const [adminState, setAdminState]               = useState('');
  const [couponCode, setCouponCode]               = useState('');
  const [appliedCoupon, setAppliedCoupon]         = useState(null);
  const [couponLoading, setCouponLoading]         = useState(false);
  const [showPayModal, setShowPayModal]           = useState(false);
  const [payMode, setPayMode]                     = useState('UPI');
  const [txnId, setTxnId]                         = useState('');
  const [paidAmt, setPaidAmt]                     = useState('');
  const [linkedAdmins, setLinkedAdmins]           = useState([]);
  const [selectedAdminId, setSelectedAdminId]     = useState(null);

  const currentUser   = JSON.parse(localStorage.getItem('munshi_user')) || {};
  const customerState = currentUser.state || '';

  useEffect(() => {
    fetchLinkedAdmins();
  }, []);

  useEffect(() => {
    if (selectedAdminId) {
      fetchProducts();
      fetchAdminState();
    }
  }, [selectedAdminId]);

  const fetchLinkedAdmins = async () => {
    try {
      const res = await api.get('/customers/my-stores');
      const stores = toList(res.data, 'stores');
      setLinkedAdmins(stores);
      if (stores.length > 0 && !selectedAdminId) {
        setSelectedAdminId(stores[0].adminId);
      }
    } catch {
      try {
        const profile = await api.get('/auth/profile');
        if (profile.data?.parentId) setSelectedAdminId(profile.data.parentId);
      } catch {}
    }
  };

  const fetchProducts = async () => {
    if (!selectedAdminId) return;
    try {
      const res = await api.get(`/products/public?adminId=${selectedAdminId}`);
      setProducts(toList(res.data, 'products'));
    } catch {
      toast.error("Products load nahi ho paye.");
    }
  };

  const fetchAdminState = async () => {
    try {
      const res = await api.get('/auth/profile');
      setAdminState(res.data?.adminState || res.data?.parentState || '');
    } catch {
    }
  };

  const isSameState = adminState && customerState && adminState.toLowerCase().trim() === customerState.toLowerCase().trim();

  const getTaxLabel = (gstRate) => {
    if (!adminState) return `GST @${gstRate}%`;
    if (isSameState) return `CGST ${gstRate / 2}% + SGST ${gstRate / 2}%`;
    return `IGST ${gstRate}%`;
  };

  const getItemBreakdown = (item) => {
    const gstRate   = item.gstRate || 0;
    const basePrice = item.basePrice;                       
    const gstPerUnit = (basePrice * gstRate) / 100;         
    const priceWithTax = basePrice + gstPerUnit;            
    const gstTotal  = gstPerUnit * item.qty;
    const baseTotal = basePrice * item.qty;
    const lineTotal = priceWithTax * item.qty;
    return { gstRate, basePrice, gstPerUnit, gstTotal, baseTotal, lineTotal, priceWithTax };
  };

  const addToCart = (product) => {
    const existing = cart.find(i => i.id === product.id);
    if (existing) {
      if (existing.qty >= product.stock) return toast.error(`Only ${product.stock} in stock!`);
      setCart(cart.map(i => i.id === product.id ? {...i, qty: i.qty + 1} : i));
    } else {
      setCart([...cart, { ...product, qty: 1 }]);
    }
  };

  const changeQty = (id, delta) => {
    setCart(prev => prev.map(item => {
      if (item.id !== id) return item;
      const newQty = Math.max(1, item.qty + delta);
      if (delta > 0 && newQty > item.stock) { toast.error(`Only ${item.stock} in stock!`); return item; }
      return { ...item, qty: newQty };
    }));
  };

  const removeItem = (id) => setCart(prev => prev.filter(i => i.id !== id));
  const cartTotals = cart.reduce((acc, item) => {
    const { baseTotal, gstTotal, lineTotal } = getItemBreakdown(item);
    return {
      taxable: acc.taxable + baseTotal,
      gst:     acc.gst     + gstTotal,
      total:   acc.total   + lineTotal,
    };
  }, { taxable: 0, gst: 0, total: 0 });

  let discount = 0;
  if (appliedCoupon) {
    discount = appliedCoupon.discountAmount ?? 0;
    discount = Math.min(discount, cartTotals.total);
  }

  const grandTotal = Math.max(0, cartTotals.total - discount);

  const applyCoupon = async () => {
    if (!couponCode.trim()) return;
    setCouponLoading(true);
    try {
      const res = await api.post('/coupons/validate', {
        code:        couponCode.trim().toUpperCase(),
        orderAmount: cartTotals.total,
        amount:      cartTotals.total,
      });
      setAppliedCoupon({ ...res.data, code: res.data.code || couponCode.trim().toUpperCase() });
      toast.success(`Coupon applied!`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Invalid coupon");
      setAppliedCoupon(null);
    } finally {
      setCouponLoading(false);
    }
  };

  const openPayModal = () => {
    if (cart.length === 0) return toast.error("Cart empty hai!");
    setPaidAmt(grandTotal.toFixed(2));
    setShowPayModal(true);
  };

  const handlePlaceOrder = async () => {
    if (payMode === 'UPI') {
      if (!txnId.trim())               return toast.error("Transaction ID daalna zaroori hai!");
      if (!paidAmt || Number(paidAmt) <= 0) return toast.error("Paid amount enter karein.");
    }

    setLoading(true);
    try {
      const payload = {
        adminId:       selectedAdminId,  // 🔥 Which store this order is for
        totalAmount:   grandTotal,
        couponCode:    appliedCoupon?.code || null,
        discount:      discount,
        items: cart.map(i => ({
          productId: i.id,
          name:      i.name,
          qty:       i.qty,
          rate:      i.basePrice,  // ex-tax basePrice sent to backend
          gstRate:   i.gstRate || 0,
        })),
        paymentMode:   payMode,
        ...(payMode === 'UPI' && {
          transactionId: txnId.trim(),
          paidAmount:    Number(paidAmt),
        }),
      };

      await api.post('/customer-orders', payload);
      toast.success(payMode === 'UPI'
        ? "Order placed! Admin TXN verify karke approve karega. 🎉"
        : "Order placed! Store visit karein."
      );
      setCart([]);
      setAppliedCoupon(null); setCouponCode('');
      setTxnId(''); setPaidAmt('');
      setShowPayModal(false);
    } catch (err) {
      toast.error(err.response?.data?.message || "Order place nahi ho paya.");
    } finally {
      setLoading(false);
    }
  };

  const filtered = products.filter(p =>
    (p.name || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="flex flex-col lg:flex-row gap-6" style={{ minHeight: 'calc(100vh - 8rem)' }}>
      {linkedAdmins.length > 1 && (
        <div className="w-full flex items-center gap-3 bg-white dark:bg-slate-900 border border-indigo-100 dark:border-indigo-900/50 rounded-2xl px-4 py-3 shadow-sm transition-colors">
          <span className="text-xs font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider shrink-0">Shopping at:</span>
          <div className="flex gap-2 flex-wrap">
            {linkedAdmins.map(store => (
              <button key={store.adminId} onClick={() => { setSelectedAdminId(store.adminId); setCart([]); }} className={`px-4 py-1.5 rounded-full text-xs font-black border transition-all ${
                  selectedAdminId === store.adminId
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-500'
                }`} >
                {store.firmName || store.adminId.slice(-6)}
              </button>
            ))}
          </div>
          <span className="text-[10px] text-slate-400 dark:text-slate-500 ml-auto">Cart clears on store switch</span>
        </div>
      )}
      <div className="flex-1 flex flex-col bg-white dark:bg-slate-900 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden transition-colors">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-3 text-slate-400 dark:text-slate-500" size={18}/>
            <input type="text" placeholder="Search products..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400 text-sm font-medium transition-colors" />
          </div>
          {adminState && (
            <div className={`text-[10px] font-black px-3 py-1.5 rounded-lg shrink-0 border ${
              isSameState
                ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 border-emerald-100 dark:border-emerald-800/50'
                : 'bg-orange-50 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400 border-orange-100 dark:border-orange-800/50'
            }`}>
              {isSameState ? '🟢 CGST+SGST' : '🟠 IGST Applies'}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 custom-scrollbar">
          {filtered.length === 0 && (
            <div className="col-span-3 flex flex-col items-center justify-center py-20 text-slate-300 dark:text-slate-600">
              <Search size={48} className="opacity-30 mb-3"/>
              <p className="font-bold text-slate-400 dark:text-slate-500">No products found</p>
            </div>
          )}
          {filtered.map(p => {
            const inCart    = cart.find(i => i.id === p.id);
            const gstRate   = p.gstRate || 0;
            const gstAmt    = (p.basePrice * gstRate) / 100;  // ✅ GST on top of base
            const totalPrice = p.basePrice + gstAmt;

            return (
              <div key={p.id} className="p-4 border border-slate-100 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 hover:border-blue-200 dark:hover:border-blue-800/50 hover:shadow-md transition-all flex flex-col justify-between">
                <div>
                  <h4 className="font-bold text-slate-800 dark:text-slate-100 truncate">{p.name}</h4>
                  {p.brand && <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">{p.brand}</p>}
                  <div className="mt-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl p-2.5 space-y-1 text-[11px] border border-transparent dark:border-slate-700">
                    <div className="flex justify-between text-slate-500 dark:text-slate-400">
                      <span>Base Price (ex-tax)</span>
                      <span>₹{p.basePrice.toFixed(2)}</span>
                    </div>
                    {gstRate > 0 && (
                      <div className="flex justify-between text-slate-400 dark:text-slate-500">
                        <span>{getTaxLabel(gstRate)}</span>
                        <span className="text-orange-500 dark:text-orange-400">+ ₹{gstAmt.toFixed(2)}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-black text-slate-800 dark:text-slate-200 border-t border-slate-200 dark:border-slate-700 pt-1 mt-1">
                      <span>You Pay</span>
                      <span className="text-blue-600 dark:text-blue-400">₹{totalPrice.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center">
                  <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500">
                    {p.stock > 5 ? `${p.stock} in stock`
                      : p.stock > 0 ? <span className="text-amber-500 dark:text-amber-400">Only {p.stock} left!</span>
                      : <span className="text-red-500 dark:text-red-400">Out of stock</span>}
                  </span>
                  {inCart ? (
                    <div className="flex items-center gap-2">
                      <button onClick={() => changeQty(p.id, -1)} className="p-1.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/30 hover:text-red-500 dark:hover:text-red-400 transition-colors"><Minus size={14}/></button>
                      <span className="font-black text-slate-800 dark:text-slate-100 w-5 text-center text-sm">{inCart.qty}</span>
                      <button onClick={() => changeQty(p.id, +1)} className="p-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"><Plus size={14}/></button>
                    </div>
                  ) : (
                    <button disabled={p.stock === 0} onClick={() => addToCart(p)} className="bg-blue-600 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-500 text-white px-4 py-1.5 rounded-lg text-xs font-bold hover:bg-blue-700 transition-colors flex items-center gap-1">
                      <Plus size={14}/> Add
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="w-full lg:w-96 flex flex-col bg-white dark:bg-slate-900 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden transition-colors">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 font-black text-slate-800 dark:text-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2"><ShoppingCart size={20} className="text-blue-600 dark:text-blue-400"/> My Cart</div>
          <span className="text-[10px] bg-blue-600 text-white px-2 py-0.5 rounded-full font-black">{cart.length} items</span>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
          {cart.length === 0 ? (
            <div className="h-48 flex flex-col items-center justify-center text-slate-300 dark:text-slate-600">
              <ShoppingCart size={40} className="opacity-20 mb-3"/>
              <p className="font-bold text-slate-400 dark:text-slate-500 text-sm">Cart is empty</p>
            </div>
          ) : cart.map(item => {
            const { gstRate, baseTotal, gstTotal, lineTotal } = getItemBreakdown(item);
            return (
              <div key={item.id} className="bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 rounded-2xl p-3 space-y-2">
                <div className="flex justify-between items-start">
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100 flex-1 pr-2">{item.name}</p>
                  <button onClick={() => removeItem(item.id)} className="text-slate-300 dark:text-slate-600 hover:text-red-500 dark:hover:text-red-400 transition-colors"><Trash2 size={14}/></button>
                </div>
                <div className="text-[10px] text-slate-400 dark:text-slate-500 space-y-0.5 bg-white dark:bg-slate-900 rounded-lg p-2 border border-slate-100 dark:border-slate-800">
                  <div className="flex justify-between">
                    <span>Base ×{item.qty}</span>
                    <span>₹{baseTotal.toFixed(2)}</span>
                  </div>
                  {gstRate > 0 && (
                    <div className="flex justify-between text-orange-500 dark:text-orange-400">
                      <span>{getTaxLabel(gstRate)}</span>
                      <span>+ ₹{gstTotal.toFixed(2)}</span>
                    </div>
                  )}
                </div>
                <div className="flex justify-between items-center pt-1 border-t border-slate-200 dark:border-slate-700">
                  <div className="flex items-center gap-2">
                    <button onClick={() => changeQty(item.id, -1)} className="p-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/30 hover:text-red-500 dark:hover:text-red-400 transition-colors"><Minus size={12}/></button>
                    <span className="font-black text-slate-800 dark:text-slate-100 text-xs w-5 text-center">{item.qty}</span>
                    <button onClick={() => changeQty(item.id, +1)} className="p-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-900/30 hover:text-blue-500 dark:hover:text-blue-400 transition-colors"><Plus size={12}/></button>
                  </div>
                  <span className="font-black text-slate-900 dark:text-slate-100 text-sm">₹{lineTotal.toFixed(2)}</span>
                </div>
              </div>
            );
          })}
        </div>
        {cart.length > 0 && (
          <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="absolute left-3 top-2.5 text-slate-400 dark:text-slate-500" size={14}/>
                <input type="text" placeholder="Coupon code..." value={couponCode} onChange={e => setCouponCode(e.target.value.toUpperCase())} className="w-full pl-8 pr-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400 uppercase transition-colors" />
              </div>
              <button onClick={applyCoupon} disabled={couponLoading} className="px-3 py-2 bg-slate-800 dark:bg-slate-700 text-white text-xs font-black rounded-xl hover:bg-black dark:hover:bg-slate-600 transition-colors disabled:opacity-50">
                {couponLoading ? '...' : 'Apply'}
              </button>
              {appliedCoupon && (
                <button onClick={() => { setAppliedCoupon(null); setCouponCode(''); }} className="p-2 text-slate-400 dark:text-slate-500 hover:text-red-500 dark:hover:text-red-400 transition-colors"><X size={16}/></button>
              )}
            </div>
            {appliedCoupon && (
              <div className="bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-100 dark:border-emerald-800/50 rounded-xl px-3 py-2 flex items-center gap-2">
                <CheckCircle size={14} className="text-emerald-500 dark:text-emerald-400 shrink-0"/>
                <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">"{appliedCoupon.code}" — ₹{discount.toFixed(2)} off!</p>
              </div>
            )}
            <div className="bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-3 space-y-1.5 text-[12px] border border-transparent dark:border-slate-700">
              <div className="flex justify-between text-slate-500 dark:text-slate-400">
                <span>Taxable Amount (ex-tax)</span>
                <span>₹{cartTotals.taxable.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-orange-500 dark:text-orange-400 font-medium">
                <span>Total GST</span>
                <span>+ ₹{cartTotals.gst.toFixed(2)}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-bold">
                  <span>Coupon Discount</span>
                  <span>- ₹{discount.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between font-black text-slate-900 dark:text-slate-100 text-base border-t border-slate-200 dark:border-slate-700 pt-2 mt-1">
                <span>Grand Total</span>
                <span className="text-blue-600 dark:text-blue-400">₹{grandTotal.toFixed(2)}</span>
              </div>
            </div>
            <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-800/50 rounded-xl px-3 py-2 flex gap-2 items-start">
              <ShieldAlert className="text-amber-500 dark:text-amber-400 shrink-0 mt-0.5" size={14}/>
              <p className="text-[10px] text-amber-700 dark:text-amber-300 leading-tight">UPI se pay karke transaction ID submit karein. Admin verify karke order approve karega.</p>
            </div>
            <button onClick={openPayModal} className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white py-4 rounded-2xl font-black text-base shadow-lg shadow-blue-100 dark:shadow-none hover:shadow-xl hover:scale-[1.01] transition-all flex items-center justify-center gap-2">
              <IndianRupee size={20}/> Proceed to Pay — ₹{grandTotal.toFixed(2)}
            </button>
          </div>
        )}
      </div>
      {showPayModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-3xl shadow-2xl overflow-hidden transition-colors">
            <div className="p-6 bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-700 dark:to-indigo-700 text-white flex justify-between items-center">
              <div>
                <h2 className="text-xl font-black">Complete Payment</h2>
                <p className="text-blue-200 dark:text-blue-300 text-xs mt-1">Choose your payment method</p>
              </div>
              <button onClick={() => setShowPayModal(false)} className="p-2 hover:bg-white/20 rounded-xl transition-colors"><X size={20}/></button>
            </div>
            <div className="p-6 space-y-5">
              <div className="bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-4 text-center border border-slate-100 dark:border-slate-700">
                <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-1">Total Payable</p>
                <p className="text-4xl font-black text-slate-900 dark:text-slate-100">₹{grandTotal.toFixed(2)}</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { key: 'UPI', label: 'UPI / Online', icon: <Smartphone size={20}/>, desc: 'Pay now, share TXN ID' },
                  { key: 'COD', label: 'Pay at Store', icon: <CreditCard size={20}/>,  desc: 'Admin collects payment' },
                ].map(m => (
                  <button key={m.key} onClick={() => setPayMode(m.key)} className={`p-4 rounded-2xl border-2 text-left transition-all ${
                      payMode === m.key 
                        ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400' 
                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 text-slate-600 dark:text-slate-300'
                    }`}>
                    <div className="mb-2">{m.icon}</div>
                    <p className="font-black text-sm">{m.label}</p>
                    <p className="text-[10px] opacity-70 mt-0.5">{m.desc}</p>
                  </button>
                ))}
              </div>
              {payMode === 'UPI' && (
                <div className="space-y-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800/50 rounded-2xl p-4">
                  <p className="text-xs font-black text-blue-700 dark:text-blue-400 flex items-center gap-1.5">
                    <Info size={14}/> UPI se pay kar ke TXN ID fill karein — admin verify karega
                  </p>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase">Transaction ID *</label>
                    <input type="text" placeholder="e.g. 425698741236" value={txnId} onChange={e => setTxnId(e.target.value)} className="w-full p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400 font-mono transition-colors" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase">Amount Paid (₹) *</label>
                    <input type="number" placeholder={grandTotal.toFixed(2)} value={paidAmt} onChange={e => setPaidAmt(e.target.value)} className="w-full p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400 transition-colors" />
                  </div>
                </div>
              )}
              {payMode === 'COD' && (
                <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-800/50 rounded-2xl p-4 flex gap-3">
                  <ShieldAlert className="text-amber-500 dark:text-amber-400 shrink-0 mt-0.5" size={18}/>
                  <div>
                    <p className="text-sm font-black text-amber-800 dark:text-amber-300">Store pe payment karein</p>
                    <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">Admin order approve karne ke baad payment collect karega.</p>
                  </div>
                </div>
              )}
              <button onClick={handlePlaceOrder} disabled={loading} className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 disabled:from-slate-400 disabled:to-slate-400 dark:disabled:from-slate-700 dark:disabled:to-slate-700 text-white py-4 rounded-2xl font-black text-base shadow-lg shadow-blue-100 dark:shadow-none hover:shadow-xl transition-all flex items-center justify-center gap-2">
                <CheckCircle size={20}/>
                {loading ? 'Placing...' : payMode === 'UPI' ? 'Confirm & Place Order' : 'Place Order (Pay at Store)'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CustomerCart;