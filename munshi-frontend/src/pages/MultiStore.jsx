import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Store, ArrowRightLeft, Plus, CheckCircle, X, RefreshCw, Package } from 'lucide-react';
import toast from 'react-hot-toast';
import api   from '../api/axiosConfig';
import { toList } from '../utils/list';

const fmt = v => `₹${Number(v||0).toLocaleString('en-IN',{minimumFractionDigits:0})}`;

export default function MultiStore() {
  const qc = useQueryClient();
  const [tab,          setTab]         = useState('stores');
  const [showAddStore,setShowAddStore]=useState(false);
  const [storeForm,   setStoreForm]  = useState({name:'',address:'',city:'',state:'Madhya Pradesh',mobile:''});
  const [showTransfer,setShowTransfer]=useState(false);
  const [txForm,      setTxForm]     = useState({fromStoreId:'',toStoreId:'',productId:'',quantity:'',note:''});
  const [productSearch,setProductSearch]=useState('');

  const {data:stores=[],isLoading:sl,refetch:refetchStores} = useQuery({
    queryKey:['stores'],queryFn:()=>api.get('/multistore/stores').then(r => toList(r.data)),staleTime:1000*60*5
  });
  const {data:transfers=[],isLoading:tl,refetch:refetchTx} = useQuery({
    queryKey:['transfers'],queryFn:()=>api.get('/multistore/transfers').then(r => toList(r.data)),staleTime:1000*60*2
  });
  const {data:summary} = useQuery({
    queryKey:['store-summary'],queryFn:()=>api.get('/multistore/inventory-summary').then(r=>r.data),staleTime:1000*60*5
  });
  const {data:products=[]} = useQuery({
    queryKey:['products-for-transfer',productSearch],
    queryFn:()=>api.get('/products',{params:{search:productSearch||undefined,limit:20}}).then(r=>Array.isArray(r.data)?r.data:(r.data?.products||[])),
    staleTime:1000*60*3
  });

  const createStoreMut = useMutation({
    mutationFn:(d)=>api.post('/multistore/stores',d).then(r=>r.data),
    onSuccess:()=>{toast.success('Store created!');qc.invalidateQueries({queryKey:['stores']});setShowAddStore(false);setStoreForm({name:'',address:'',city:'',state:'Madhya Pradesh',mobile:''});}
  });
  const transferMut = useMutation({
    mutationFn:(d)=>api.post('/multistore/transfers',d).then(r=>r.data),
    onSuccess:(d)=>{toast.success(d.message);qc.invalidateQueries({queryKey:['transfers']});qc.invalidateQueries({queryKey:['products-for-transfer']});setShowTransfer(false);}
  });
  const completeMut = useMutation({
    mutationFn:(id)=>api.patch(`/multistore/transfers/${id}/complete`).then(r=>r.data),
    onSuccess:()=>{toast.success('Transfer completed!');qc.invalidateQueries({queryKey:['transfers']});}
  });
  const cancelMut = useMutation({
    mutationFn:(id)=>api.patch(`/multistore/transfers/${id}/cancel`).then(r=>r.data),
    onSuccess:()=>{toast.success('Transfer cancelled');qc.invalidateQueries({queryKey:['transfers']});}
  });

  const STATUS_COLORS = {PENDING:'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400',COMPLETED:'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400',CANCELLED:'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400'};

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-10 transition-colors">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-slate-800 dark:text-slate-100 flex items-center gap-2 transition-colors">
            <Store className="text-blue-600 dark:text-blue-400 transition-colors"/> Multi-Store & Franchise
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5 transition-colors">Stock transfer between stores, central inventory management</p>
        </div>
        <div className="flex gap-2">
          <button onClick={()=>setShowTransfer(true)} className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-bold transition-colors">
            <ArrowRightLeft size={14}/> New Transfer
          </button>
          <button onClick={()=>setShowAddStore(true)} className="flex items-center gap-2 px-4 py-2 bg-slate-700 dark:bg-slate-600 hover:bg-slate-800 dark:hover:bg-slate-500 text-white rounded-xl text-sm font-bold transition-colors">
            <Plus size={14}/> Add Store
          </button>
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800/50 rounded-2xl p-4 text-center transition-colors">
            <p className="text-2xl font-black text-blue-700 dark:text-blue-400 transition-colors">{summary.storeCount}</p>
            <p className="text-xs font-bold text-blue-600 dark:text-blue-500 transition-colors">Active Stores</p>
          </div>
          <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800/50 rounded-2xl p-4 text-center transition-colors">
            <p className="text-2xl font-black text-green-700 dark:text-green-400 transition-colors">{summary.productCount}</p>
            <p className="text-xs font-bold text-green-600 dark:text-green-500 transition-colors">Products in Stock</p>
          </div>
          <div className="bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800/50 rounded-2xl p-4 text-center transition-colors">
            <p className="text-xl font-black text-purple-700 dark:text-purple-400 transition-colors">{fmt(summary.totalStockValue)}</p>
            <p className="text-xs font-bold text-purple-600 dark:text-purple-500 transition-colors">Total Stock Value</p>
          </div>
        </div>
      )}

      <div className="flex gap-2 border-b border-slate-200 dark:border-slate-800 transition-colors">
        {[{key:'stores',label:'Stores'},{key:'transfers',label:'Stock Transfers'}].map(t=>(
          <button key={t.key} onClick={()=>setTab(t.key)}
            className={`px-4 py-2.5 text-sm font-bold border-b-2 transition-all ${tab===t.key?'border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400':'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {tab==='stores' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sl ? <p className="text-slate-400 dark:text-slate-500 transition-colors">Loading...</p> : stores.length===0 ? (
            <div className="col-span-3 py-12 text-center text-slate-400 dark:text-slate-500 transition-colors">
              <Store size={32} className="mx-auto mb-2 opacity-20 dark:opacity-30"/><p>Koi store nahi bana</p>
            </div>
          ) : stores.map((s)=>(
            <div key={s.id} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 transition-colors">
              <div className="flex items-start justify-between mb-2">
                <h3 className="font-black text-slate-800 dark:text-slate-100 transition-colors">{s.name}</h3>
                <span className="w-2 h-2 rounded-full bg-green-400 dark:bg-green-500 mt-1.5 transition-colors"/>
              </div>
              {s.address && <p className="text-xs text-slate-500 dark:text-slate-400 mb-0.5 transition-colors">{s.address}</p>}
              {s.city  && <p className="text-xs text-slate-400 dark:text-slate-500 transition-colors">{s.city}, {s.state}</p>}
              {s.mobile  && <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 transition-colors">📞 {s.mobile}</p>}
            </div>
          ))}
        </div>
      )}

      {tab==='transfers' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden transition-colors">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between transition-colors">
            <h3 className="font-black text-slate-700 dark:text-slate-200 transition-colors">Transfer History</h3>
            <button onClick={()=>refetchTx()} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"><RefreshCw size={13} className={`text-slate-400 dark:text-slate-500 ${tl?'animate-spin':''}`}/></button>
          </div>
          {tl ? <div className="py-10 text-center text-slate-400 dark:text-slate-500 transition-colors">Loading...</div> :
           transfers.length===0 ? <div className="py-10 text-center text-slate-400 dark:text-slate-500 transition-colors">Koi transfer nahi hua</div> : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs font-black text-slate-500 dark:text-slate-400 uppercase transition-colors">
                  <tr>
                    <th className="px-4 py-3 text-left border-b border-slate-100 dark:border-slate-800">Product</th>
                    <th className="px-4 py-3 text-left border-b border-slate-100 dark:border-slate-800">From → To</th>
                    <th className="px-4 py-3 text-right border-b border-slate-100 dark:border-slate-800">Qty</th>
                    <th className="px-4 py-3 text-left border-b border-slate-100 dark:border-slate-800">Status</th>
                    <th className="px-4 py-3 text-left border-b border-slate-100 dark:border-slate-800">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50 dark:divide-slate-800/50 transition-colors">
                  {transfers.map((tx)=>(
                    <tr key={tx.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="px-4 py-3 font-bold text-slate-800 dark:text-slate-200 text-sm transition-colors">{tx.product?.name}</td>
                      <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 transition-colors">{tx.fromStore?.name} → {tx.toStore?.name}</td>
                      <td className="px-4 py-3 text-right font-black text-slate-700 dark:text-slate-300 transition-colors">{tx.quantity} {tx.product?.unit||'units'}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black transition-colors ${STATUS_COLORS[tx.status]||'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'}`}>{tx.status}</span>
                      </td>
                      <td className="px-4 py-3">
                        {tx.status==='PENDING' && (
                          <div className="flex gap-1">
                            <button onClick={()=>completeMut.mutate(tx.id)} disabled={completeMut.isPending}
                              className="px-2 py-1 bg-green-50 dark:bg-green-900/20 hover:bg-green-100 dark:hover:bg-green-900/40 border border-green-200 dark:border-green-800/50 text-green-700 dark:text-green-400 rounded-lg text-[10px] font-bold transition-colors">
                              Complete
                            </button>
                            <button onClick={()=>cancelMut.mutate(tx.id)} disabled={cancelMut.isPending}
                              className="px-2 py-1 bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/40 border border-red-200 dark:border-red-800/50 text-red-700 dark:text-red-400 rounded-lg text-[10px] font-bold transition-colors">
                              Cancel
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {showAddStore && (
        <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.6)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:50}} className="backdrop-blur-sm transition-colors">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 w-full max-w-sm shadow-2xl mx-4 transition-colors">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-black text-slate-800 dark:text-slate-100 transition-colors">New Store</h3>
              <button onClick={()=>setShowAddStore(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"><X size={18}/></button>
            </div>
            <div className="space-y-3">
              {[{k:'name',l:'Store Name',r:true,ph:'Main Branch'},{k:'address',l:'Address',r:false,ph:'Shop No. 1, MG Road'},{k:'city',l:'City',r:false,ph:'Bhopal'},{k:'mobile',l:'Store Mobile',r:false,ph:'9876543210'}].map(f=>(
                <div key={f.k}>
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1 transition-colors">{f.l}{f.r&&<span className="text-red-500 dark:text-red-400"> *</span>}</label>
                  <input type="text" value={storeForm[f.k]} placeholder={f.ph}
                    onChange={e=>setStoreForm(p=>({...p,[f.k]:e.target.value}))}
                    className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm outline-none focus:border-blue-500 dark:focus:border-blue-400 transition-colors"/>
                </div>
              ))}
            </div>
            <div className="flex gap-3 mt-4">
              <button onClick={()=>setShowAddStore(false)} className="flex-1 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">Cancel</button>
              <button onClick={()=>createStoreMut.mutate(storeForm)} disabled={createStoreMut.isPending||!storeForm.name}
                className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white rounded-xl text-sm font-bold transition-colors">
                {createStoreMut.isPending?'Creating...':'Create Store'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showTransfer && (
        <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.6)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:50}} className="backdrop-blur-sm transition-colors">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 w-full max-w-sm shadow-2xl mx-4 transition-colors">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-black text-slate-800 dark:text-slate-100 transition-colors">Stock Transfer</h3>
              <button onClick={()=>setShowTransfer(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"><X size={18}/></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1 transition-colors">From Store *</label>
                <select value={txForm.fromStoreId} onChange={e=>setTxForm(p=>({...p,fromStoreId:e.target.value}))}
                  className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm outline-none focus:border-blue-500 dark:focus:border-blue-400 transition-colors">
                  <option value="">Select store</option>
                  {stores.map((s)=><option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1 transition-colors">To Store *</label>
                <select value={txForm.toStoreId} onChange={e=>setTxForm(p=>({...p,toStoreId:e.target.value}))}
                  className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm outline-none focus:border-blue-500 dark:focus:border-blue-400 transition-colors">
                  <option value="">Select store</option>
                  {stores.filter((s)=>s.id!==txForm.fromStoreId).map((s)=><option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1 transition-colors">Product *</label>
                <input type="text" value={productSearch} onChange={e=>setProductSearch(e.target.value)} placeholder="Product search karo..."
                  className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm outline-none focus:border-blue-500 dark:focus:border-blue-400 mb-1 transition-colors"/>
                <select value={txForm.productId} onChange={e=>setTxForm(p=>({...p,productId:e.target.value}))}
                  className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm outline-none focus:border-blue-500 dark:focus:border-blue-400 transition-colors" size={4}>
                  {products.map((p)=><option key={p.id} value={p.id}>{p.name} (Stock: {p.stock})</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1 transition-colors">Quantity *</label>
                <input type="number" value={txForm.quantity} onChange={e=>setTxForm(p=>({...p,quantity:e.target.value}))} placeholder="e.g. 10"
                  className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm outline-none focus:border-blue-500 dark:focus:border-blue-400 transition-colors"/>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1 transition-colors">Note</label>
                <input type="text" value={txForm.note} onChange={e=>setTxForm(p=>({...p,note:e.target.value}))} placeholder="Optional note"
                  className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm outline-none focus:border-blue-500 dark:focus:border-blue-400 transition-colors"/>
              </div>
            </div>
            <div className="flex gap-3 mt-4">
              <button onClick={()=>setShowTransfer(false)} className="flex-1 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">Cancel</button>
              <button onClick={()=>transferMut.mutate({...txForm,quantity:Number(txForm.quantity)})}
                disabled={transferMut.isPending||!txForm.fromStoreId||!txForm.toStoreId||!txForm.productId||!txForm.quantity}
                className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white rounded-xl text-sm font-bold transition-colors">
                {transferMut.isPending?'Initiating...':'Initiate Transfer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}