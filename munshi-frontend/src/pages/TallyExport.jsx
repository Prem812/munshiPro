import React, { useState } from 'react';
import { Download, FileText, ShoppingCart, Bell, CheckCircle, AlertCircle } from 'lucide-react';
import toast  from 'react-hot-toast';
import api    from '../api/axiosConfig';
import { localDate } from '../utils/date';
import { usePushNotifications } from '../hooks/usePushNotifications';

export default function TallyExport() {
  const today      = localDate();
  const monthStart = `${today.slice(0, 7)}-01`;

  const [fromDate,  setFromDate]  = useState(monthStart);
  const [toDate,    setToDate]    = useState(today);
  const [loading,   setLoading]   = useState({ sales: false, purchases: false });

  const { isSupported, isSubscribed, isLoading: pushLoading, error: pushError, subscribe, testNotification } = usePushNotifications();

  // ── Download helper ───────────────────────────────────────────────
  const downloadXML = async (type) => {
    setLoading(prev => ({ ...prev, [type]: true }));
    try {
      const resp = await api.get(`/tally/${type}`, {
        params:       { from: fromDate, to: toDate },
        responseType: 'blob',
      });

      const count    = resp.headers['x-invoice-count'] || '?';
      const blob     = new Blob([resp.data], { type: 'application/xml' });
      const url      = URL.createObjectURL(blob);
      const filename = resp.headers['content-disposition']
        ?.match(/filename="(.+)"/)?.[1]
        || `tally_${type}_${fromDate}_${toDate}.xml`;

      const a  = document.createElement('a');
      a.href   = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);

      toast.success(`${count} ${type === 'sales' ? 'invoices' : 'purchases'} exported! Tally me import karo.`);
    } catch (err) {
      const msg = err.response?.status === 404
        ? 'Is date range me koi data nahi mila.'
        : err.response?.data?.message || 'Export fail ho gaya.';
      toast.error(msg);
    } finally {
      setLoading(prev => ({ ...prev, [type]: false }));
    }
  };

  const handleTestPush = async () => {
    try {
      const res = await testNotification();
      toast.success(res.message);
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-10 transition-colors">

      {/* Header */}
      <div>
        <h1 className="text-2xl font-black text-slate-800 dark:text-slate-100 flex items-center gap-2 transition-colors">
          <FileText className="text-teal-600 dark:text-teal-500" /> Tally Export & Notifications
        </h1>
        <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5 transition-colors">
          Tally ERP 9 / Tally Prime ke liye XML export karo
        </p>
      </div>

      {/* Tally Export */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 transition-colors">
        <h2 className="font-black text-slate-800 dark:text-slate-100 mb-1 flex items-center gap-2 transition-colors">
          <FileText size={18} className="text-teal-600 dark:text-teal-500" /> Tally XML Export
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-5 transition-colors">
          Vouchers download karo aur Tally me import karo:
          <span className="font-bold text-slate-700 dark:text-slate-300 transition-colors"> Gateway → Import Data → Vouchers → Browse</span>
        </p>

        {/* Date range */}
        <div className="flex flex-wrap gap-3 mb-5 transition-colors">
          <div>
            <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1 transition-colors">From Date</label>
            <input
              type="date"
              value={fromDate}
              onChange={e => setFromDate(e.target.value)}
              className="bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm outline-none
                         focus:border-teal-500 dark:focus:border-teal-400 transition-colors dark:[color-scheme:dark]"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1 transition-colors">To Date</label>
            <input
              type="date"
              value={toDate}
              max={today}
              onChange={e => setToDate(e.target.value)}
              className="bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm outline-none
                         focus:border-teal-500 dark:focus:border-teal-400 transition-colors dark:[color-scheme:dark]"
            />
          </div>
        </div>

        {/* Export buttons */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 transition-colors">

          {/* Sales export */}
          <div className="bg-teal-50 dark:bg-teal-900/20 border border-teal-200 dark:border-teal-800/50 rounded-xl p-4 transition-colors">
            <div className="flex items-center gap-2 mb-2 transition-colors">
              <FileText size={18} className="text-teal-700 dark:text-teal-400" />
              <h3 className="font-black text-teal-800 dark:text-teal-300 transition-colors">Sales Vouchers</h3>
            </div>
            <p className="text-xs text-teal-600 dark:text-teal-400 mb-3 transition-colors">
              GST invoices → Tally Sales Vouchers (B2B + B2C)
            </p>
            <button
              onClick={() => downloadXML('sales')}
              disabled={loading.sales}
              className="w-full py-2.5 bg-teal-600 hover:bg-teal-700 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:bg-slate-300 dark:disabled:bg-slate-700
                         text-white rounded-xl font-bold text-sm flex items-center
                         justify-center gap-2 transition-colors"
            >
              {loading.sales
                ? <><span className="animate-spin">⏳</span> Generating...</>
                : <><Download size={15} /> Sales XML Download</>
              }
            </button>
          </div>

          {/* Purchase export */}
          <div className="bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800/50 rounded-xl p-4 transition-colors">
            <div className="flex items-center gap-2 mb-2 transition-colors">
              <ShoppingCart size={18} className="text-purple-700 dark:text-purple-400" />
              <h3 className="font-black text-purple-800 dark:text-purple-300 transition-colors">Purchase Vouchers</h3>
            </div>
            <p className="text-xs text-purple-600 dark:text-purple-400 mb-3 transition-colors">
              Purchase bills → Tally Purchase Vouchers
            </p>
            <button
              onClick={() => downloadXML('purchases')}
              disabled={loading.purchases}
              className="w-full py-2.5 bg-purple-600 hover:bg-purple-700 dark:bg-purple-600 dark:hover:bg-purple-500 disabled:bg-slate-300 dark:disabled:bg-slate-700
                         text-white rounded-xl font-bold text-sm flex items-center
                         justify-center gap-2 transition-colors"
            >
              {loading.purchases
                ? <><span className="animate-spin">⏳</span> Generating...</>
                : <><Download size={15} /> Purchase XML Download</>
              }
            </button>
          </div>
        </div>

        {/* How to import guide */}
        <div className="mt-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl p-4 transition-colors">
          <p className="text-xs font-black text-slate-600 dark:text-slate-300 mb-2 uppercase tracking-wider transition-colors">
            Tally me kaise import karein
          </p>
          <ol className="text-xs text-slate-500 dark:text-slate-400 space-y-1 list-decimal list-inside transition-colors">
            <li>XML file download karo</li>
            <li>Tally kholo → apni company select karo</li>
            <li>Gateway of Tally → Import Data → Vouchers</li>
            <li>File browse karo aur select karo → Import dabao</li>
            <li>Vouchers automatically create ho jaayenge</li>
          </ol>
        </div>
      </div>

      {/* Push Notifications */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 transition-colors">
        <h2 className="font-black text-slate-800 dark:text-slate-100 mb-1 flex items-center gap-2 transition-colors">
          <Bell size={18} className="text-amber-600 dark:text-amber-500" /> Push Notifications
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-5 transition-colors">
          Browser/Phone pe notifications allow karo — new order, low stock alerts milenge
        </p>

        {!isSupported ? (
          <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 rounded-xl p-4 flex items-center gap-3 transition-colors">
            <AlertCircle size={18} className="text-amber-600 dark:text-amber-500 flex-shrink-0 transition-colors" />
            <p className="text-sm text-amber-700 dark:text-amber-400 transition-colors">
              Ye browser push notifications support nahi karta. Chrome ya Edge use karo.
            </p>
          </div>
        ) : isSubscribed ? (
          <div className="space-y-3 transition-colors">
            <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800/50 rounded-xl p-4 flex items-center gap-3 transition-colors">
              <CheckCircle size={18} className="text-green-600 dark:text-green-500 flex-shrink-0 transition-colors" />
              <div className="transition-colors">
                <p className="font-bold text-green-700 dark:text-green-400 text-sm transition-colors">Push notifications active hain!</p>
                <p className="text-xs text-green-600 dark:text-green-400 transition-colors">New orders aur low stock pe notifications aayenge</p>
              </div>
            </div>
            <button
              onClick={handleTestPush}
              className="px-4 py-2 bg-amber-50 dark:bg-amber-900/30 hover:bg-amber-100 dark:hover:bg-amber-900/50 border border-amber-200 dark:border-amber-800/50
                         text-amber-700 dark:text-amber-400 rounded-xl text-sm font-bold transition-colors"
            >
              Test Notification Bhejo
            </button>
          </div>
        ) : (
          <div className="space-y-3 transition-colors">
            {pushError && (
              <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/50 rounded-xl p-3 text-xs text-red-700 dark:text-red-400 transition-colors">
                {pushError}
              </div>
            )}

            {/* Backend not configured warning */}
            <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 rounded-xl p-4 text-xs text-amber-700 dark:text-amber-400 transition-colors">
              <p className="font-bold mb-1 transition-colors">Setup required:</p>
              <ol className="list-decimal list-inside space-y-0.5 transition-colors">
                <li>Backend me run karo: <code className="bg-amber-100 dark:bg-amber-900/50 px-1 rounded transition-colors">npm install web-push</code></li>
                <li>VAPID keys generate karo (command backend pe)</li>
                <li>.env me VAPID_PUBLIC_KEY aur VAPID_PRIVATE_KEY add karo</li>
                <li>Phir "Allow Notifications" dabao</li>
              </ol>
            </div>

            <button
              onClick={subscribe}
              disabled={pushLoading}
              className="w-full py-3 bg-amber-600 hover:bg-amber-700 dark:bg-amber-600 dark:hover:bg-amber-500 disabled:bg-slate-300 dark:disabled:bg-slate-700
                         text-white rounded-xl font-bold text-sm flex items-center
                         justify-center gap-2 transition-colors border border-transparent dark:border-amber-600"
            >
              {pushLoading
                ? <><span className="animate-spin">⏳</span> Setting up...</>
                : <><Bell size={15} /> Allow Notifications</>
              }
            </button>
          </div>
        )}
      </div>

    </div>
  );
}