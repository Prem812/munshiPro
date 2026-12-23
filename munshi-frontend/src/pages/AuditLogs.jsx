import React, { useState } from 'react';
import { useQuery }        from '@tanstack/react-query';
import { Shield, Search, RefreshCw, Download, Filter } from 'lucide-react';
import api from '../api/axiosConfig';

const ACTION_COLORS = {
  LOGIN:             'bg-blue-100   text-blue-700   dark:bg-blue-900/30   dark:text-blue-400',
  INVOICE_CREATED:   'bg-green-100  text-green-700  dark:bg-green-900/30  dark:text-green-400',
  PRODUCT_UPDATED:   'bg-amber-100  text-amber-700  dark:bg-amber-900/30  dark:text-amber-400',
  PRODUCT_DELETED:   'bg-red-100    text-red-700    dark:bg-red-900/30    dark:text-red-400',
  SETTINGS_CHANGED:  'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400',
  EMPLOYEE_ADDED:    'bg-teal-100   text-teal-700   dark:bg-teal-900/30   dark:text-teal-400',
  STOCK_ADJUSTED:    'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
  PASSWORD_CHANGED:  'bg-pink-100   text-pink-700   dark:bg-pink-900/30   dark:text-pink-400',
};

const fmtDate = d => d
  ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  : '—';

export default function AuditLogs() {
  const today      = new Date().toISOString().split('T')[0];
  const weekAgo    = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  const [fromDate,   setFromDate]   = useState(weekAgo);
  const [toDate,     setToDate]     = useState(today);
  const [action,     setAction]     = useState('');
  const [entity,     setEntity]     = useState('');
  const [page,       setPage]       = useState(1);
  const [expandedId, setExpandedId] = useState(null);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['audit-logs', fromDate, toDate, action, entity, page],
    queryFn:  () => api.get('/audit/logs', {
      params: { fromDate, toDate, action: action || undefined, entity: entity || undefined, page, limit: 50 }
    }).then(r => r.data),
    staleTime: 1000 * 60,
  });

  const logs  = Array.isArray(data) ? data : (data?.logs || []);
  const total = data?.total || logs.length;
  const pages = data?.pages || 1;

  const downloadCSV = () => {
    const headers = ['Date', 'Action', 'Entity', 'Entity ID', 'User Role', 'IP Address'];
    const rows    = logs.map(l => [
      fmtDate(l.createdAt), l.action, l.entity || '', l.entityId || '', l.userRole || '', l.ipAddress || '',
    ]);
    const csv  = [headers, ...rows].map(r => r.map(v => `"${v}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const a    = document.createElement('a');
    a.href     = URL.createObjectURL(blob);
    a.download = `audit_logs_${fromDate}_${toDate}.csv`;
    a.click();
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5 pb-10">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Shield className="text-indigo-600 dark:text-indigo-400"/> Audit Logs
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">Har action track hota hai — kisne kya kiya, kab, kahan se</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => refetch()} className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800">
            <RefreshCw size={15} className={`text-slate-500 dark:text-slate-400 ${isLoading ? 'animate-spin' : ''}`}/>
          </button>
          <button onClick={downloadCSV} className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-800 dark:bg-slate-600 dark:hover:bg-slate-700 text-white rounded-xl text-sm font-bold" >
            <Download size={14}/> CSV Export
          </button>
        </div>
      </div>
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4">
        <div className="flex items-center gap-2 mb-3">
          <Filter size={14} className="text-slate-400 dark:text-slate-500"/>
          <span className="text-sm font-bold text-slate-600 dark:text-slate-300">Filters</span>
        </div>
        <div className="flex flex-wrap gap-3">
          <div>
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-1">From</label>
            <input type="date" value={fromDate} onChange={e => { setFromDate(e.target.value); setPage(1); }} className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-sm outline-none focus:border-indigo-500 dark:focus:border-indigo-500"/>
          </div>
          <div>
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-1">To</label>
            <input type="date" value={toDate} max={today} onChange={e => { setToDate(e.target.value); setPage(1); }} className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-sm outline-none focus:border-indigo-500 dark:focus:border-indigo-500"/>
          </div>
          <div>
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-1">Action</label>
            <select value={action} onChange={e => { setAction(e.target.value); setPage(1); }} className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-sm outline-none focus:border-indigo-500 dark:focus:border-indigo-500">
              <option value="">All actions</option>
              <option value="LOGIN">Login</option>
              <option value="INVOICE">Invoice</option>
              <option value="PRODUCT">Product</option>
              <option value="SETTINGS">Settings</option>
              <option value="EMPLOYEE">Employee</option>
              <option value="STOCK">Stock</option>
              <option value="PASSWORD">Password</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-1">Entity</label>
            <select value={entity} onChange={e => { setEntity(e.target.value); setPage(1); }}
              className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-sm outline-none focus:border-indigo-500 dark:focus:border-indigo-500">
              <option value="">All entities</option>
              <option value="Invoice">Invoice</option>
              <option value="Product">Product</option>
              <option value="Employee">Employee</option>
              <option value="Settings">Settings</option>
            </select>
          </div>
        </div>
      </div>
      <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">{isLoading ? 'Loading...' : `${total} records found`}</p>
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
        <table className="w-full">
          <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs font-black text-slate-500 dark:text-slate-400 uppercase">
            <tr>
              <th className="px-4 py-3 text-left">Time</th>
              <th className="px-4 py-3 text-left">Action</th>
              <th className="px-4 py-3 text-left">Entity</th>
              <th className="px-4 py-3 text-left">User</th>
              <th className="px-4 py-3 text-left">IP Address</th>
              <th className="px-4 py-3 text-left">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
            {isLoading ? (
              <tr><td colSpan={6} className="py-12 text-center text-slate-400 dark:text-slate-500">Loading...</td></tr>
            ) : logs.length === 0 ? (
              <tr><td colSpan={6} className="py-12 text-center text-slate-400 dark:text-slate-500">Is period me koi log nahi mila</td></tr>
            ) : (
              logs.map((log, i) => (
                <React.Fragment key={log.id || i}>
                  <tr onClick={() => setExpandedId(expandedId === log.id ? null : log.id)} className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors ${i % 2 === 0 ? '' : 'bg-slate-50/30 dark:bg-slate-800/30'}`} >
                    <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {fmtDate(log.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black
                        ${ACTION_COLORS[log.action] || 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {log.entity || '—'}
                      {log.entityId && <span className="text-slate-400 dark:text-slate-500 ml-1">#{log.entityId.slice(-6)}</span>}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      <span className="capitalize">{log.userRole || '—'}</span>
                    </td>
                    <td className="px-4 py-3 text-xs font-mono text-slate-500 dark:text-slate-400">
                      {log.ipAddress || '—'}
                    </td>
                    <td className="px-4 py-3 text-xs text-indigo-500 dark:text-indigo-400">
                      {(log.newValue || log.oldValue || log.metadata) ? (
                        expandedId === log.id ? '▲ Hide' : '▼ Show'
                      ) : '—'}
                    </td>
                  </tr>
                  {expandedId === log.id && (log.newValue || log.oldValue || log.metadata) && (
                    <tr key={`${log.id}-detail`} className="bg-indigo-50/50 dark:bg-indigo-900/10">
                      <td colSpan={6} className="px-6 py-3">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                          {log.oldValue && (
                            <div>
                              <p className="font-black text-red-600 dark:text-red-400 mb-1">Previous</p>
                              <pre className="bg-white dark:bg-slate-900 border dark:border-slate-700 rounded-lg p-2 text-slate-600 dark:text-slate-300 overflow-auto max-h-24 text-[10px]">
                                {JSON.stringify(log.oldValue, null, 2)}
                              </pre>
                            </div>
                          )}
                          {log.newValue && (
                            <div>
                              <p className="font-black text-green-600 dark:text-green-400 mb-1">New Value</p>
                              <pre className="bg-white dark:bg-slate-900 border dark:border-slate-700 rounded-lg p-2 text-slate-600 dark:text-slate-300 overflow-auto max-h-24 text-[10px]">
                                {JSON.stringify(log.newValue, null, 2)}
                              </pre>
                            </div>
                          )}
                          {log.metadata && (
                            <div>
                              <p className="font-black text-blue-600 dark:text-blue-400 mb-1">Metadata</p>
                              <pre className="bg-white dark:bg-slate-900 border dark:border-slate-700 rounded-lg p-2 text-slate-600 dark:text-slate-300 overflow-auto max-h-24 text-[10px]">
                                {JSON.stringify(log.metadata, null, 2)}
                              </pre>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))
            )}
          </tbody>
        </table>

        {pages > 1 && (
          <div className="flex items-center justify-between px-5 py-3 border-t border-slate-100 dark:border-slate-800">
            <button disabled={page <= 1} onClick={() => setPage(p => p - 1)} className="px-3 py-1.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300">Previous</button>
            <span className="text-sm text-slate-500 dark:text-slate-400">Page {page} of {pages}</span>
            <button disabled={page >= pages} onClick={() => setPage(p => p + 1)} className="px-3 py-1.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300">Next</button>
          </div>
        )}
      </div>
    </div>
  );
}