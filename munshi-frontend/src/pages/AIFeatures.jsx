import {
  Zap, 
  Bot,
  Send, 
  Clock, 
  Package, 
  Megaphone, 
  RefreshCw,
  CheckCircle, 
  TrendingDown, 
  AlertTriangle, 
} from 'lucide-react';
import React, { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import api   from '../api/axiosConfig';

const fmt = v => `₹${Number(v||0).toLocaleString('en-IN',{minimumFractionDigits:0})}`;

export default function AIFeatures() {
  const qc = useQueryClient();
  const [tab,         setTab]       = useState('command');
  const [command,     setCommand]   = useState('');
  const [cmdResult,   setCmdResult] = useState(null);
  const [cmdLoading,  setCmdLoading]= useState(false);
  const cmdInputRef = useRef(null);

  const EXAMPLE_COMMANDS = [
    'Add 10 units of Sugar',
    'Reduce 2 kg of Rice',
    'How much Soap is in stock?',
    'Set price of Biscuit to 30',
  ];

  const { data: predictions, isLoading: predLoading, refetch: refetchPred } = useQuery({
    queryKey: ['ai-predictions'],
    queryFn:  () => api.get('/ai/predictions').then(r => r.data),
    staleTime: 1000 * 60 * 10,
    enabled: tab === 'predictions',
  });

  const { data: marketing, isLoading: mktLoading, refetch: refetchMkt } = useQuery({
    queryKey: ['ai-marketing'],
    queryFn:  () => api.get('/ai/auto-marketing').then(r => r.data),
    staleTime: 1000 * 60 * 5,
    enabled: tab === 'marketing',
  });

  const executeCommand = async () => {
    if (!command.trim()) return;
    setCmdLoading(true);
    setCmdResult(null);
    try {
      const { data } = await api.post('/ai/command', { command });
      setCmdResult(data);
      if (data.success) toast.success(data.message);
    } catch (e) {
      toast.error(e.response?.data?.message || 'Command fail ho gaya');
    } finally {
      setCmdLoading(false);
    }
  };

  const confirmPrice = async () => {
    if (!cmdResult?.data) return;
    try {
      const { data } = await api.post('/ai/confirm-price', {
        productId: cmdResult.data.product.id,
        newPrice:  cmdResult.data.newPrice,
      });
      toast.success(data.message);
      setCmdResult(null);
      setCommand('');
      qc.invalidateQueries({ queryKey: ['products'] });
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed');
    }
  };

  const RESTOCK_COLORS = {
    URGENT: 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800 text-red-700 dark:text-red-400',
    SOON:   'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-400',
    OK:     'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800 text-green-700 dark:text-green-400',
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5 pb-10">
      <div>
        <h1 className="text-2xl font-black text-slate-800 dark:text-slate-100 flex items-center gap-2"><Bot className="text-indigo-600 dark:text-indigo-400"/> AI Features</h1>
        <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">Command mode, stock predictions, auto-marketing</p>
      </div>
      <div className="flex gap-2 border-b border-slate-200 dark:border-slate-700">
        {[
          { key:'command',     label:'Command Mode',    icon: Zap       },
          { key:'predictions', label:'Stock Prediction',icon: TrendingDown },
          { key:'marketing',   label:'Auto-Marketing',  icon: Megaphone },
        ].map(t => (
          <button key={t.key} onClick={()=>setTab(t.key)} className={`flex items-center gap-2 px-4 py-2.5 text-sm font-bold border-b-2 transition-all ${tab===t.key?'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400':'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'}`}>
            <t.icon size={14}/> {t.label}
          </button>
        ))}
      </div>

      {tab === 'command' && (
        <div className="space-y-4">
          <div className="bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800 rounded-2xl p-5">
            <h3 className="font-black text-indigo-800 dark:text-indigo-300 mb-1 flex items-center gap-2"><Zap size={16}/> AI Command Mode</h3>
            <p className="text-xs text-indigo-600 dark:text-indigo-400 mb-4">Natural language me command do — AI database update karega</p>
            <div className="flex gap-2 mb-3">
              <input ref={cmdInputRef} type="text" value={command} onChange={e=>setCommand(e.target.value)} onKeyDown={e=>{ if(e.key==='Enter') executeCommand(); }} placeholder="e.g. Add 5 units of Soap..." className="flex-1 border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-900 dark:text-slate-100 rounded-xl px-4 py-3 text-sm outline-none focus:border-indigo-500 dark:focus:border-indigo-500" />
              <button onClick={executeCommand} disabled={cmdLoading||!command.trim()} className="px-4 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white rounded-xl font-bold transition-colors">
                {cmdLoading ? <RefreshCw size={16} className="animate-spin"/> : <Send size={16}/>}
              </button>
            </div>

            <div>
              <p className="text-xs text-indigo-500 dark:text-indigo-400 font-bold mb-2">Examples:</p>
              <div className="flex flex-wrap gap-2">
                {EXAMPLE_COMMANDS.map((ex, i) => (
                  <button key={i} onClick={()=>{setCommand(ex);cmdInputRef.current?.focus();}} className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 rounded-xl text-xs font-medium hover:bg-indigo-50 dark:hover:bg-indigo-900/30 transition-colors">{ex}</button>
                ))}
              </div>
            </div>
          </div>

          {cmdResult && (
            <div className={`rounded-2xl border p-5 ${cmdResult.success ? 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800' : 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800'}`}>
              <div className="flex items-start gap-3">
                {cmdResult.success
                  ? <CheckCircle size={20} className="text-green-600 dark:text-green-400 flex-shrink-0 mt-0.5"/>
                  : <AlertTriangle size={20} className="text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5"/>
                }
                <div className="flex-1">
                  <p className={`font-bold text-sm ${cmdResult.success?'text-green-800 dark:text-green-400':'text-amber-800 dark:text-amber-400'}`}>{cmdResult.message}</p>
                  {cmdResult.data && cmdResult.action !== 'PRICE_UPDATE' && (
                    <div className="mt-2 bg-white dark:bg-slate-800 rounded-xl p-3 text-xs text-slate-600 dark:text-slate-300">
                      <pre className="whitespace-pre-wrap">{JSON.stringify(cmdResult.data, null, 2)}</pre>
                    </div>
                  )}

                  {cmdResult.needsConfirm && (
                    <div className="flex gap-2 mt-3">
                      <button onClick={confirmPrice}className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-sm font-bold">Yes, Update it.</button>
                      <button onClick={()=>setCmdResult(null)} className="px-4 py-2 border border-amber-300 dark:border-amber-600 text-amber-700 dark:text-amber-400 rounded-xl text-sm font-bold">Cancel</button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'predictions' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500 dark:text-slate-400">90-day sales history se stock khatam hone ka prediction</p>
            <button onClick={()=>refetchPred()} className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800">
              <RefreshCw size={14} className={`text-slate-400 dark:text-slate-500 ${predLoading?'animate-spin':''}`}/>
            </button>
          </div>

          {predLoading ? (
            <div className="py-12 text-center text-slate-400 dark:text-slate-500">AI data analyze kar raha hai...</div>
          ) : !predictions?.predictions?.length ? (
            <div className="py-12 text-center text-slate-400 dark:text-slate-500">
              <TrendingDown size={32} className="mx-auto mb-2 opacity-20"/>
              <p>{predictions?.message || 'Kafi sales data nahi hai abhi'}</p>
            </div>
          ) : (
            <>
              {predictions.aiInsight && (
                <div className="bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800 rounded-2xl p-4">
                  <p className="text-xs font-black text-indigo-700 dark:text-indigo-400 uppercase mb-1 flex items-center gap-1"><Bot size={11}/> AI Insight</p>
                  <p className="text-sm text-indigo-800 dark:text-indigo-200 whitespace-pre-wrap">{predictions.aiInsight}</p>
                </div>
              )}
              <div className="grid grid-cols-1 gap-3">
                {predictions.predictions.map((p) => (
                  <div key={p.productId} className={`rounded-2xl border p-4 ${RESTOCK_COLORS[p.restockStatus]}`}>
                    <div className="flex items-center justify-between">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <Package size={14}/>
                          <h3 className="font-black text-sm">{p.productName}</h3>
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-black
                            ${p.restockStatus==='URGENT'?'bg-red-200 dark:bg-red-900/40 text-red-800 dark:text-red-300':p.restockStatus==='SOON'?'bg-amber-200 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300':'bg-green-200 dark:bg-green-900/40 text-green-800 dark:text-green-300'}`}>
                            {p.restockStatus==='URGENT'?'URGENT':p.restockStatus==='SOON'?'SOON':'OK'}
                          </span>
                        </div>
                        <p className="text-xs opacity-80">Stock: {p.currentStock} units | Daily rate: {p.dailySalesRate}/day</p>
                      </div>
                      <div className="text-right flex-shrink-0 ml-4">
                        <p className="text-xl font-black">{p.daysUntilEmpty === 999 ? '∞' : p.daysUntilEmpty}</p>
                        <p className="text-[10px] opacity-70">days left</p>
                        <p className="text-xs font-bold mt-0.5">Order: {p.suggestedOrderQty} units</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'marketing' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500 dark:text-slate-400">Jo products nahi bik rahe — unke liye AI discount campaigns generate karega</p>
            <button onClick={()=>refetchMkt()} className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800">
              <RefreshCw size={14} className={`text-slate-400 dark:text-slate-500 ${mktLoading?'animate-spin':''}`}/>
            </button>
          </div>

          {mktLoading ? (
            <div className="py-12 text-center text-slate-400 dark:text-slate-500">Dead stock dhundh raha hai...</div>
          ) : !marketing?.campaigns?.length ? (
            <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-2xl p-6 text-center">
              <CheckCircle size={32} className="text-green-500 dark:text-green-400 mx-auto mb-2"/>
              <p className="font-bold text-green-700 dark:text-green-400">{marketing?.message || 'Sab products bikk rahe hain!'}</p>
            </div>
          ) : (
            <>
              <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-2xl p-4">
                <p className="font-bold text-amber-800 dark:text-amber-400 text-sm">{marketing.message}</p>
              </div>

              {marketing.campaigns.map((camp, i) => (
                <div key={i} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5">
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <h3 className="font-black text-slate-800 dark:text-slate-100">{camp.productName}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Stock: {camp.currentStock} units | Discount: {camp.suggestedDiscount}% off</p>
                    </div>
                    <span className="px-3 py-1 bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 rounded-full text-xs font-black">{camp.suggestedDiscount}% OFF</span>
                  </div>
                  <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl p-3 mb-3">
                    <p className="text-[10px] font-black text-green-700 dark:text-green-400 mb-1">WhatsApp Message Preview:</p>
                    <p className="text-xs text-green-800 dark:text-green-300 whitespace-pre-wrap">{camp.waMessage}</p>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => {navigator.clipboard.writeText(camp.waMessage); toast.success('Message copied! WhatsApp pe paste karo.'); }} className="flex-1 py-2 bg-green-600 hover:bg-green-700 text-white rounded-xl text-xs font-bold" >Copy WhatsApp Message</button>
                    <button className="flex-1 py-2 bg-indigo-50 dark:bg-indigo-900/30 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 border border-indigo-200 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 rounded-xl text-xs font-bold">Create Coupon</button>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}