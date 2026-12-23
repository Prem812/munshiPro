import React, { useState, useEffect } from 'react';
import { Package, Clock, CheckCircle, XCircle, ChevronRight } from 'lucide-react';
import api from '../api/axiosConfig';
import { toList } from '../utils/list';
import toast from 'react-hot-toast';

const CustomerOrders = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchOrders();
    const interval = setInterval(fetchOrders, 30000);
    return () => clearInterval(interval);
  }, []);

  const fetchOrders = async () => {
    try {
      const res = await api.get('/customer-orders/my-orders');
      setOrders(toList(res.data, 'orders'));
    } catch (err) {
      console.error("Orders load error");
    } finally {
      setLoading(false);
    }
  };

  const getStatusConfig = (status) => {
    switch (status) {
      case 'PENDING': 
        return { label: 'Waiting for Admin', color: 'text-amber-600 bg-amber-50 border-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:border-amber-800/50', icon: <Clock size={14}/> };
      case 'APPROVED': 
        return { label: 'Order Approved', color: 'text-blue-600 bg-blue-50 border-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:border-blue-800/50', icon: <CheckCircle size={14}/> };
      case 'COMPLETED': 
        return { label: 'Ready / Picked Up', color: 'text-emerald-600 bg-emerald-50 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 dark:border-emerald-800/50', icon: <Package size={14}/> };
      case 'CANCELLED': 
        return { label: 'Cancelled', color: 'text-red-600 bg-red-50 border-red-200 dark:bg-red-900/30 dark:text-red-400 dark:border-red-800/50', icon: <XCircle size={14}/> };
      default: 
        return { label: status, color: 'text-slate-600 bg-slate-50 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700', icon: <Package size={14}/> };
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm transition-colors">
        <h1 className="text-2xl font-black text-slate-800 dark:text-slate-100">Track My Orders</h1>
        <p className="text-slate-500 dark:text-slate-400 text-xs">Apne orders ka live status yahan dekhein.</p>
      </div>
      <div className="space-y-4">
        {loading ? (
          <p className="text-center py-10 font-bold text-slate-400 dark:text-slate-500">Loading orders...</p>
        ) : orders.length === 0 ? (
          <div className="text-center py-20 bg-white dark:bg-slate-900 rounded-3xl border-2 border-dashed border-slate-200 dark:border-slate-700 transition-colors">
             <Package size={48} className="mx-auto text-slate-200 dark:text-slate-600 mb-2"/>
             <p className="font-bold text-slate-400 dark:text-slate-500">No orders found.</p>
          </div>
        ) : (
          orders.map((order) => {
            const config = getStatusConfig(order.status);
            return (
              <div key={order.id} className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md transition-all">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <span className="text-[10px] font-black text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30 px-2 py-0.5 rounded-md uppercase">#{order.id.slice(-6)}</span>
                    <p className="text-sm font-bold text-slate-700 dark:text-slate-300 mt-1">{new Date(order.createdAt).toLocaleString()}</p>
                  </div>
                  <div className={`flex items-center gap-1.5 px-3 py-1 rounded-full border text-[10px] font-black uppercase ${config.color}`}>
                    {config.icon} {config.label}
                  </div>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-4 space-y-2 border border-transparent dark:border-slate-800 transition-colors">
                  {order.items.map((item, idx) => (
                    <div key={idx} className="flex justify-between text-xs font-bold">
                      <span className="text-slate-500 dark:text-slate-400">{item.name} x {item.qty}</span>
                      <span className="text-slate-800 dark:text-slate-200">₹{item.rate * item.qty}</span>
                    </div>
                  ))}
                  <div className="border-t border-slate-200 dark:border-slate-700 pt-2 mt-2 flex justify-between items-center">
                    <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase">Total Amount</span>
                    <span className="text-lg font-black text-slate-900 dark:text-slate-100">₹{order.totalAmount}</span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default CustomerOrders;