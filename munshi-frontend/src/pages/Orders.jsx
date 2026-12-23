import React, { useState, useEffect } from 'react';
import {
  ShoppingBag, CheckCircle, XCircle, Phone, Clock, User, Package,
  RefreshCw, Smartphone, CreditCard, IndianRupee, ShieldCheck, AlertTriangle
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';
import { toList } from '../utils/list';

const Orders = () => {
  const [onlineOrders, setOnlineOrders] = useState([]);
  const [isLoading, setIsLoading]       = useState(true);
  const [filter, setFilter]             = useState('PENDING');

  useEffect(() => {
    fetchIncomingOrders();
    // Auto-refresh every 30s so admin sees new orders without manual refresh
    const interval = setInterval(fetchIncomingOrders, 30000);
    return () => clearInterval(interval);
  }, []);

  const fetchIncomingOrders = async () => {
    setIsLoading(true);
    try {
      const res = await api.get('/customer-orders/admin-incoming');
      setOnlineOrders(toList(res.data, 'orders'));
    } catch {
      toast.error("Incoming orders load nahi ho paye");
    } finally {
      setIsLoading(false);
    }
  };

  const handleApproveAndBill = async (orderId) => {
    if (!window.confirm("Confirm: Approve order and generate Tax Invoice?")) return;
    try {
      await api.patch(`/customer-orders/${orderId}/approve`);
      toast.success("Order Approved! Bill is now in your Invoices list.");
      fetchIncomingOrders();
    } catch (err) {
      const msg = err.response?.data?.message || "Approval failed!";
      toast.error(msg);
    }
  };

  const handleCancel = async (orderId) => {
    if (!window.confirm("Are you sure you want to cancel this order?")) return;
    try {
      await api.patch(`/customer-orders/${orderId}/cancel`);
      toast.success("Order has been cancelled.");
      fetchIncomingOrders();
    } catch {
      toast.error("Cancellation failed!");
    }
  };

  const filteredOrders = onlineOrders.filter(o => o.status === filter);

  const tabCounts = {
    PENDING:   onlineOrders.filter(o => o.status === 'PENDING').length,
    APPROVED:  onlineOrders.filter(o => o.status === 'APPROVED').length,
    CANCELLED: onlineOrders.filter(o => o.status === 'CANCELLED').length,
  };

  // Payment badge helper
  const PaymentBadge = ({ order }) => {
    const mode = order.paymentMode;
    const txnId = order.transactionId;
    const paid  = order.paidAmount;

    if (!mode) return null;

    if (mode === 'UPI' && txnId) {
      return (
        <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800/50 rounded-xl p-3 space-y-1.5 transition-colors">
          <div className="flex items-center gap-2">
            <Smartphone size={14} className="text-blue-500 dark:text-blue-400"/>
            <span className="text-[10px] font-black text-blue-600 dark:text-blue-400 uppercase tracking-widest transition-colors">UPI Payment</span>
            <span className="ml-auto text-[10px] font-black text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-100 dark:border-emerald-800/50 px-2 py-0.5 rounded-full transition-colors">
              Verify Required
            </span>
          </div>
          <div className="flex justify-between text-xs transition-colors">
            <span className="text-slate-500 dark:text-slate-400 font-bold">TXN ID:</span>
            <span className="font-black text-slate-800 dark:text-slate-100 font-mono tracking-wider">{txnId}</span>
          </div>
          {paid && (
            <div className="flex justify-between text-xs transition-colors">
              <span className="text-slate-500 dark:text-slate-400 font-bold">Claimed Paid:</span>
              <span className="font-black text-emerald-600 dark:text-emerald-400">₹{Number(paid).toFixed(2)}</span>
            </div>
          )}
        </div>
      );
    }

    if (mode === 'COD') {
      return (
        <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-800/50 rounded-xl px-3 py-2 flex items-center gap-2 transition-colors">
          <CreditCard size={14} className="text-amber-500 dark:text-amber-400"/>
          <span className="text-xs font-bold text-amber-700 dark:text-amber-400 transition-colors">Pay at Store / Collect on Delivery</span>
        </div>
      );
    }

    return null;
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto transition-colors">

      {/* Header */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row justify-between items-center gap-4 transition-colors">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-blue-600 dark:bg-blue-500 text-white rounded-2xl shadow-lg shadow-blue-100 dark:shadow-none transition-colors">
            <ShoppingBag size={24}/>
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-800 dark:text-slate-100 tracking-tight transition-colors">Online Orders</h1>
            <p className="text-slate-500 dark:text-slate-400 text-xs font-medium transition-colors">
              Customer Portal se aane wale orders. UPI orders mein TXN verify karein pehle.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button onClick={fetchIncomingOrders}
            className="p-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors" title="Refresh">
            <RefreshCw size={18} className={isLoading ? 'animate-spin text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'}/>
          </button>
          <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl border border-slate-200 dark:border-slate-700 transition-colors">
            {['PENDING', 'APPROVED', 'CANCELLED'].map(tab => (
              <button key={tab} onClick={() => setFilter(tab)}
                className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5 ${
                  filter === tab ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'
                }`}>
                {tab}
                {tabCounts[tab] > 0 && (
                  <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-black transition-colors ${
                    filter === tab ? 'bg-blue-600 dark:bg-blue-500 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                  }`}>{tabCounts[tab]}</span>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* PENDING UPI alert banner */}
      {filter === 'PENDING' && onlineOrders.filter(o => o.status === 'PENDING' && o.paymentMode === 'UPI').length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 rounded-2xl px-5 py-3 flex items-center gap-3 transition-colors">
          <AlertTriangle size={20} className="text-amber-500 dark:text-amber-400 shrink-0"/>
          <p className="text-sm font-bold text-amber-800 dark:text-amber-300 transition-colors">
            {onlineOrders.filter(o => o.status === 'PENDING' && o.paymentMode === 'UPI').length} UPI order(s) pending verification — approve karne se pehle TXN ID check karein.
          </p>
        </div>
      )}

      {/* Orders */}
      <div className="grid grid-cols-1 gap-4">
        {isLoading ? (
          <div className="bg-white dark:bg-slate-900 p-20 rounded-3xl border border-slate-200 dark:border-slate-800 text-center transition-colors">
            <RefreshCw size={40} className="mx-auto text-blue-600 dark:text-blue-500 animate-spin mb-4"/>
            <p className="font-bold text-slate-400 dark:text-slate-500 tracking-widest uppercase text-xs transition-colors">Fetching orders...</p>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 p-20 rounded-3xl border-2 border-dashed border-slate-200 dark:border-slate-700 text-center transition-colors">
            <Package size={48} className="mx-auto text-slate-200 dark:text-slate-700 mb-4 transition-colors"/>
            <p className="text-slate-400 dark:text-slate-500 font-bold uppercase tracking-widest text-xs transition-colors">No {filter.toLowerCase()} orders</p>
          </div>
        ) : filteredOrders.map(order => (
          <div key={order.id} className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm hover:border-blue-200 dark:hover:border-blue-700/50 transition-all">
            <div className="flex flex-col lg:flex-row gap-6">

              {/* Customer info */}
              <div className="flex items-center gap-4 flex-1">
                <div className="w-14 h-14 bg-blue-50 dark:bg-blue-900/30 rounded-2xl flex items-center justify-center text-blue-600 dark:text-blue-400 font-black text-xl border border-blue-100 dark:border-blue-800/50 shrink-0 transition-colors">
                  {order.customer?.name?.charAt(0) || <User size={24}/>}
                </div>
                <div>
                  <h3 className="font-black text-slate-800 dark:text-slate-100 text-lg leading-tight transition-colors">
                    {order.customer?.name || 'Customer'}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1 bg-slate-50 dark:bg-slate-800 px-2 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 transition-colors">
                      <Phone size={12} className="text-blue-500 dark:text-blue-400"/> {order.customer?.mobile || 'N/A'}
                    </p>
                    {order.customer?.gstin && (
                      <p className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/30 border border-indigo-100 dark:border-indigo-800/50 px-2 py-0.5 rounded-lg transition-colors">
                        B2B · {order.customer.gstin}
                      </p>
                    )}
                    <p className="text-xs font-bold text-slate-400 dark:text-slate-500 flex items-center gap-1 transition-colors">
                      <Clock size={12}/> {new Date(order.createdAt).toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>
              </div>

              {/* Items */}
              <div className="flex-1 bg-slate-50/50 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 transition-colors">
                <p className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase mb-2 tracking-widest transition-colors">Order Items</p>
                <div className="space-y-1">
                  {order.items?.map((item, idx) => (
                    <div key={idx} className="flex justify-between text-xs font-bold text-slate-600 dark:text-slate-300 transition-colors">
                      <span>{item.name} <span className="text-slate-400 dark:text-slate-500 font-medium">×{item.qty}</span></span>
                      <span>₹{(item.rate * item.qty).toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right: Total + Payment + Actions */}
              <div className="flex flex-col gap-3 min-w-[220px]">
                {/* Total */}
                <div className="text-right">
                  <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase transition-colors">Order Total</p>
                  <p className="text-2xl font-black text-slate-900 dark:text-slate-100 transition-colors">₹{Number(order.totalAmount).toFixed(2)}</p>
                  {(order.discount || 0) > 0 && (
                    <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 transition-colors">- ₹{order.discount} discount applied</p>
                  )}
                </div>

                {/* Payment info */}
                <PaymentBadge order={order}/>

                {/* Action buttons */}
                {filter === 'PENDING' && (
                  <div className="flex gap-2">
                    <button onClick={() => handleCancel(order.id)}
                      className="p-3 text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-2xl transition-all border border-transparent hover:border-red-100 dark:hover:border-red-800/50"
                      title="Cancel Order">
                      <XCircle size={22}/>
                    </button>
                    <button onClick={() => handleApproveAndBill(order.id)}
                      className="flex-1 bg-emerald-600 dark:bg-emerald-500 text-white px-4 py-3 rounded-2xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-emerald-700 dark:hover:bg-emerald-600 shadow-lg shadow-emerald-100 dark:shadow-none active:scale-95 transition-all">
                      {order.paymentMode === 'UPI'
                        ? <><ShieldCheck size={16}/> Verify & Approve</>
                        : <><CheckCircle size={16}/> Approve & Bill</>
                      }
                    </button>
                  </div>
                )}

                {filter === 'APPROVED' && (
                  <div className="flex items-center gap-2 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-100 dark:border-emerald-800/50 rounded-xl px-3 py-2 transition-colors">
                    <CheckCircle size={14} className="text-emerald-500 dark:text-emerald-400"/>
                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 transition-colors">Bill Generated</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default Orders;