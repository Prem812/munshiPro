import React, { useState, useEffect } from 'react';
import { ShoppingBag, Wallet, Clock, AlertCircle, TrendingUp, ReceiptText } from 'lucide-react';
import api from '../api/axiosConfig';

const CustomerDashboard = () => {
  const [stats, setStats] = useState({ totalOrders: 0, totalPaid: 0, totalDue: 0 });
  const user = JSON.parse(localStorage.getItem('munshi_user')) || {};

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await api.get('/users/customer/stats');
        setStats(res.data);
      } catch (err) { console.error("Stats load failed"); }
    };
    fetchStats();
  }, []);

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row justify-between items-center gap-4 transition-colors">
        <div>
          <h1 className="text-2xl font-black text-slate-800 dark:text-slate-100">Namaste, {user.name}! 🙏</h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm">Track your orders and payments here.</p>
        </div>
        <div className="flex gap-2">
           <div className="bg-indigo-50 dark:bg-indigo-900/30 px-4 py-2 rounded-2xl border border-indigo-100 dark:border-indigo-800/50 text-center transition-colors">
              <p className="text-[9px] font-black text-indigo-400 dark:text-indigo-400 uppercase">Total Bills</p>
              <p className="text-xl font-black text-indigo-700 dark:text-indigo-300">{stats.totalOrders}</p>
           </div>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-emerald-50 dark:bg-emerald-900/20 p-6 rounded-3xl border border-emerald-100 dark:border-emerald-800/50 flex items-center gap-4 shadow-sm transition-colors">
          <div className="p-3 bg-white dark:bg-emerald-900/50 rounded-2xl text-emerald-600 dark:text-emerald-400 shadow-inner"><Wallet size={24}/></div>
          <div>
            <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase">Total Paid</p>
            <h2 className="text-2xl font-black text-emerald-800 dark:text-emerald-300">₹{stats.totalPaid}</h2>
          </div>
        </div>
        <div className="bg-red-50 dark:bg-red-900/20 p-6 rounded-3xl border border-red-100 dark:border-red-800/50 flex items-center gap-4 shadow-sm transition-colors">
          <div className="p-3 bg-white dark:bg-red-900/50 rounded-2xl text-red-600 dark:text-red-400 shadow-inner"><Clock size={24}/></div>
          <div>
            <p className="text-xs font-bold text-red-600 dark:text-red-400 uppercase">Total Due</p>
            <h2 className="text-2xl font-black text-red-800 dark:text-red-300">₹{stats.totalDue}</h2>
          </div>
        </div>
        <div className="bg-blue-50 dark:bg-blue-900/20 p-6 rounded-3xl border border-blue-100 dark:border-blue-800/50 flex items-center gap-4 shadow-sm transition-colors">
          <div className="p-3 bg-white dark:bg-blue-900/50 rounded-2xl text-blue-600 dark:text-blue-400 shadow-inner"><TrendingUp size={24}/></div>
          <div>
            <p className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase">Advance Balance</p>
            <h2 className="text-2xl font-black text-blue-800 dark:text-blue-300">₹{user.totalAdvancedPayment || 0}</h2>
          </div>
        </div>
      </div>
      <div className="bg-amber-50 dark:bg-amber-900/20 border-2 border-amber-200 dark:border-amber-800/50 p-5 rounded-3xl flex gap-4 items-start transition-colors">
        <AlertCircle className="text-amber-600 dark:text-amber-400 shrink-0 mt-1" />
        <div className="text-sm text-amber-900 dark:text-amber-200">
          <p className="font-black mb-1">Queue-Cutting Order System Notice</p>
          <p className="opacity-80 leading-relaxed">
            Online orders are provided only to help you save time and avoid long queues. 
            Please collect your orders from the shop. Delivery is subject to store consultation. 
            <b className="dark:text-amber-100"> munshiPro takes no liability for delivery services.</b>
          </p>
        </div>
      </div>
    </div>
  );
};

export default CustomerDashboard;