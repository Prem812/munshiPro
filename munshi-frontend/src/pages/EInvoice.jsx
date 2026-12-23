import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  FileText, Truck, QrCode, Download, CheckCircle,
  AlertCircle, Loader, Search, RefreshCw, X,
  Hash, Calendar, Package, Send,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { getUser } from '../utils/session';
import { ewayLimit } from '../utils/gst';
import api  from '../api/axiosConfig';

const fmt  = v => `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 0 })}`;
const fmtDate = d => d ? new Date(d).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' }) : '—';

/** The number the government portal gave back, entered by hand */
const PortalNumber = ({ fields, onSave, onDone }) => {
  const [v, setV] = useState({});
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { toast.success((await onSave(v)).data.message); onDone(); } catch (e) { toast.error(e.response?.data?.message || 'Save nahi hua'); } finally { setBusy(false); }
  };
  return (
    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
      <p className="text-xs font-bold text-slate-600 dark:text-slate-300">Portal se mila number</p>
      {fields.map(([k, l, type]) => <input key={k} type={type || 'text'} aria-label={l} placeholder={l} value={v[k] || ''} onChange={e => setV({ ...v, [k]: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 outline-none"/>)}
      <button onClick={save} disabled={busy || !v[fields[0][0]]} className="w-full py-2 rounded-lg bg-emerald-600 disabled:opacity-50 text-white font-bold text-sm">Save karein</button>
    </div>
  );
};

export default function EInvoice() {
  const [tab,          setTab]          = useState('einvoice');   // 'einvoice' | 'ewaybill'
  const [search,       setSearch]       = useState('');
  const [selectedInv,  setSelectedInv]  = useState(null);
  const [gstStatus,    setGstStatus]    = useState(null);
  const [loadingStatus,setLoadingStatus]= useState(false);
  const [showWBForm,   setShowWBForm]   = useState(false);

  const [wbForm, setWbForm] = useState({
    transMode:       '1',
    transDistance:   '1',
    transporterName: '',
    transporterId:   '',
    vehicleNo:       '',
    vehicleType:     'R',
    transDocNo:      '',
    transDocDate:    '',
  });

  const qc = useQueryClient();

  const { data: invoicesData, isLoading: invLoading } = useQuery({
    queryKey: ['invoices-einvoice', search],
    queryFn:  () => api.get('/invoices', {
      params: { search, limit: 30 }
    }).then(r => r.data),
    staleTime: 1000 * 60 * 2,
  });

  const invoices = Array.isArray(invoicesData) ? invoicesData : Array.isArray(invoicesData?.invoices) ? invoicesData.invoices : [];

  const loadGstStatus = async (inv) => {
    setSelectedInv(inv);
    setGstStatus(null);
    setLoadingStatus(true);
    try {
      const { data } = await api.get(`/gst-return/invoice-status/${inv.id}`);
      setGstStatus(data);
    } catch (e) {
      toast.error('Status load nahi ho paya');
    } finally {
      setLoadingStatus(false);
    }
  };

  const eInvMut = useMutation({
    mutationFn: (invoiceId) =>
      api.post(`/gst-return/e-invoice/${invoiceId}`).then(r => r.data),
    onSuccess: (data) => {
      if (data.success) {
        toast.success(data.message);
        loadGstStatus(selectedInv);
      } else {
        portalFile(data);
      }
    },
    onError: (e) => toast.error(e.response?.data?.message || 'E-Invoice generate nahi ho paya'),
  });

  const eWBMut = useMutation({
    mutationFn: ({ invoiceId, details }) =>
      api.post(`/gst-return/e-way-bill/${invoiceId}`, details).then(r => r.data),
    onSuccess: (data) => {
      if (data.success) {
        toast.success(data.message);
        loadGstStatus(selectedInv);
        setShowWBForm(false);
      } else {
        portalFile(data);
        if (!data.missing?.length) setShowWBForm(false);
      }
    },
    onError: (e) => toast.error(e.response?.data?.message || 'E-Way Bill generate nahi ho paya'),
  });

  /** Direct filing needs a paid GSP account, so the file goes to the portal by hand */
  const portalFile = (data) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data.json, null, 2)], { type: 'application/json' }));
    a.download = data.fileName; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    if (data.missing?.length) toast.error(data.message, { duration: 9000 }); else toast.success(data.message, { duration: 9000 });
  };

  return (
    <div className="max-w-7xl mx-auto space-y-4 pb-10 transition-colors">
      <div>
        <h1 className="text-2xl font-black text-slate-800 dark:text-slate-100 flex items-center gap-2 transition-colors">
          <FileText className="text-indigo-600 dark:text-indigo-400" /> E-Invoicing & E-Way Bill
        </h1>
        <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5 transition-colors">JSON banayein, sarkari portal par upload karein, IRN yahan daalein</p>
      </div>
      <div className="bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800 rounded-xl p-4 text-sm text-indigo-700 dark:text-indigo-300 transition-colors">
        <p className="font-bold mb-1">Ye features kab use kare?</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
          <div className="flex items-start gap-2">
            <span className="mt-0.5 text-indigo-500 dark:text-indigo-400">●</span>
            <span><strong>E-Invoice (IRN):</strong> B2B invoices ke liye — jab buyer ke paas GSTIN ho. 5 crore+ turnover pe mandatory. Bill par IRN aur QR chhapna zaroori hai.</span>
          </div>
          <div className="flex items-start gap-2">
            <span className="mt-0.5 text-indigo-500 dark:text-indigo-400">●</span>
            <span><strong>E-Way Bill:</strong> Doosre state me ₹50,000 se zyada ka maal. Apne state me seema alag ho sakti hai (MP me ₹1 lakh). Vehicle number + transporter details chahiye.</span>
          </div>
        </div>
      </div>
      <div className="flex gap-2 border-b border-slate-200 dark:border-slate-700 transition-colors">
        {[
          { key: 'einvoice', label: 'E-Invoice (IRN)', icon: QrCode },
          { key: 'ewaybill', label: 'E-Way Bill',      icon: Truck  },
        ].map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-bold border-b-2 transition-all ${
              tab === t.key
                ? 'border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'
            }`} >
            <t.icon size={15}/> {t.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden transition-colors">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 transition-colors">
            <h2 className="font-black text-slate-700 dark:text-slate-300 text-sm mb-2 transition-colors">Invoice Select Karo</h2>
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 transition-colors"/>
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Invoice number ya party naam..." className="w-full pl-8 pr-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:border-indigo-500 dark:focus:border-indigo-500 transition-colors" />
            </div>
          </div>
          <div className="overflow-y-auto max-h-[480px] custom-scrollbar">
            {invLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader size={20} className="animate-spin text-slate-400 dark:text-slate-500"/>
              </div>
            ) : invoices.length === 0 ? (
              <p className="text-center text-slate-400 dark:text-slate-500 py-12 text-sm">Koi invoice nahi mili</p>
            ) : (
              invoices.map(inv => {
                const hasIRN    = !!(inv.irn);
                const hasEWB    = !!(inv.eWayBillNo);
                const isB2B     = !!(inv.party?.gstin || inv.partyGstin);
                const isHighVal = Number(inv.grandTotal) > (inv.isInterState ? 50000 : ewayLimit(getUser().state));

                return (
                  <div key={inv.id} onClick={() => loadGstStatus(inv)} className={`px-4 py-3 border-b border-slate-50 dark:border-slate-800/50 cursor-pointer transition-colors ${selectedInv?.id === inv.id ? 'bg-indigo-50 dark:bg-indigo-900/30 border-l-2 border-l-indigo-500' : 'hover:bg-slate-50 dark:hover:bg-slate-800/30 border-l-2 border-l-transparent'}`} >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-bold text-slate-800 dark:text-slate-200 text-sm font-mono transition-colors">{inv.invoiceNumber}</p>
                          {hasIRN && (
                            <span className="bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-400 text-[10px] font-black px-1.5 py-0.5 rounded-full transition-colors">IRN ✓</span>
                          )}
                          {hasEWB && (
                            <span className="bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-400 text-[10px] font-black px-1.5 py-0.5 rounded-full transition-colors">EWB ✓</span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate transition-colors">
                          {inv.party?.firmName || inv.party?.name || inv.partyName || 'Walk-in'}
                          {isB2B && <span className="ml-1 text-indigo-500 dark:text-indigo-400 font-bold transition-colors">(B2B)</span>}
                        </p>
                        <p className="text-xs text-slate-400 dark:text-slate-500 transition-colors">{fmtDate(inv.date)}</p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <p className="font-black text-slate-800 dark:text-slate-200 text-sm transition-colors">{fmt(inv.grandTotal)}</p>
                        {isHighVal && <p className="text-[10px] text-amber-600 dark:text-amber-500 font-bold transition-colors">EWB eligible</p>}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
        <div className="space-y-3">
          {!selectedInv && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center py-16 gap-3 transition-colors">
              <FileText size={40} className="text-slate-200 dark:text-slate-700 transition-colors"/>
              <p className="text-slate-400 dark:text-slate-500 font-medium text-sm transition-colors">Baayi taraf se invoice select karo</p>
            </div>
          )}

          {loadingStatus && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-center py-12 transition-colors">
              <Loader size={24} className="animate-spin text-indigo-500 dark:text-indigo-400 transition-colors"/>
            </div>
          )}
          {selectedInv && gstStatus && !loadingStatus && (
            <div className="space-y-3">
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 transition-colors">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-black text-slate-800 dark:text-slate-100 transition-colors">{gstStatus.invoice?.invoiceNumber}</h3>
                  <button onClick={() => loadGstStatus(selectedInv)} className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
                    <RefreshCw size={13} className="text-slate-500 dark:text-slate-400 transition-colors"/>
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-300 mb-3 transition-colors">
                  <div><span className="text-slate-400 dark:text-slate-500 transition-colors">Date:</span> {fmtDate(gstStatus.invoice?.date)}</div>
                  <div><span className="text-slate-400 dark:text-slate-500 transition-colors">Amount:</span> {fmt(gstStatus.invoice?.grandTotal)}</div>
                  <div><span className="text-slate-400 dark:text-slate-500 transition-colors">E-Invoice eligible:</span>
                    <span className={`ml-1 font-bold ${gstStatus.isEligible?.eInvoice ? 'text-green-600 dark:text-green-400' : 'text-slate-400 dark:text-slate-500'} transition-colors`}>
                      {gstStatus.isEligible?.eInvoice ? 'Haan (B2B)' : 'Nahi'}
                    </span>
                  </div>
                  <div><span className="text-slate-400 dark:text-slate-500 transition-colors">E-Way Bill eligible:</span>
                    <span className={`ml-1 font-bold ${gstStatus.isEligible?.eWayBill ? 'text-green-600 dark:text-green-400' : 'text-slate-400 dark:text-slate-500'} transition-colors`}>
                      {gstStatus.isEligible?.eWayBill ? `Haan (₹${gstStatus.isEligible.eWayLimit.toLocaleString('en-IN')} se zyada)` : `Nahi (seema ₹${Number(gstStatus.isEligible?.eWayLimit || 50000).toLocaleString('en-IN')})`}
                    </span>
                  </div>
                </div>
              </div>
              {gstStatus.missing?.length > 0 && <div className="p-3 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300"><b>Portal ke liye ye baaki hai:</b><ul className="list-disc pl-4 mt-1">{gstStatus.missing.map(m => <li key={m}>{m}</li>)}</ul></div>}
              {tab === 'einvoice' && (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 transition-colors">
                  <h3 className="font-black text-slate-700 dark:text-slate-200 mb-3 flex items-center gap-2 transition-colors">
                    <QrCode size={16} className="text-indigo-600 dark:text-indigo-400 transition-colors"/> E-Invoice (IRN)
                  </h3>
                  {gstStatus.eInvoice ? (
                    <div className="space-y-2">
                      <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800/50 rounded-xl p-3 transition-colors">
                        <p className="text-xs font-black text-green-700 dark:text-green-400 mb-2 flex items-center gap-1 transition-colors"><CheckCircle size={12}/> IRN Generated</p>
                        <div className="space-y-1 text-xs text-green-800 dark:text-green-300 transition-colors">
                          <div className="flex items-start gap-2">
                            <span className="text-green-500 dark:text-green-500 shrink-0 transition-colors">IRN:</span>
                            <span className="font-mono break-all text-[10px]">{gstStatus.eInvoice.irn}</span>
                          </div>
                          <p><span className="text-green-500 dark:text-green-500 transition-colors">Ack No:</span> {gstStatus.eInvoice.ackNo}</p>
                          <p><span className="text-green-500 dark:text-green-500 transition-colors">Ack Date:</span> {fmtDate(gstStatus.eInvoice.ackDate)}</p>
                        </div>
                      </div>
                      <button onClick={() => {const text = `IRN: ${gstStatus.eInvoice.irn}\nAck No: ${gstStatus.eInvoice.ackNo}`; navigator.clipboard.writeText(text); toast.success('IRN copy ho gaya!'); }} className="w-full py-2 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center justify-center gap-2 transition-colors">
                        <Hash size={12}/> IRN Copy Karo
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {!gstStatus.isEligible?.eInvoice && (
                        <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 rounded-xl p-3 text-xs text-amber-700 dark:text-amber-400 transition-colors">
                          E-invoice sirf GSTIN wale customer ke tax invoice ka hota hai.
                        </div>
                      )}

                      <button onClick={() => eInvMut.mutate(selectedInv.id)} disabled={eInvMut.isPending || !gstStatus.isEligible?.eInvoice} className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-colors">
                        {eInvMut.isPending
                          ? <><Loader size={15} className="animate-spin"/> Generating...</>
                          : <><Send size={15}/> E-Invoice JSON banayein</>
                        }
                      </button>

                      <p className="text-xs text-slate-500 dark:text-slate-400">1. JSON download karein. 2. <a className="underline font-bold" href="https://einvoice1.gst.gov.in" target="_blank" rel="noreferrer">einvoice1.gst.gov.in</a> par Bulk Upload karein. 3. Portal se mila IRN neeche save karein.</p>
                      <PortalNumber key={`irn-${selectedInv.id}`} fields={[['irn', 'IRN (64 akshar)'], ['ackNo', 'Ack number'], ['ackDate', 'Ack date', 'date'], ['signedQr', 'Signed QR ka text (portal ki file se)']]} onSave={b => api.put(`/gst-return/e-invoice/${selectedInv.id}`, b)} onDone={() => loadGstStatus(selectedInv)}/>
                    </div>
                  )}
                </div>
              )}
              {tab === 'ewaybill' && (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 transition-colors">
                  <h3 className="font-black text-slate-700 dark:text-slate-200 mb-3 flex items-center gap-2 transition-colors">
                    <Truck size={16} className="text-blue-600 dark:text-blue-400 transition-colors"/> E-Way Bill
                  </h3>
                  {gstStatus.eWayBill ? (
                    <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800/50 rounded-xl p-3 space-y-1 text-xs text-blue-800 dark:text-blue-300 transition-colors">
                      <p className="font-black text-blue-700 dark:text-blue-400 flex items-center gap-1 mb-2 transition-colors"><CheckCircle size={12}/> E-Way Bill Generated</p>
                      <p><span className="text-blue-500 dark:text-blue-500 transition-colors">EWB No:</span> <span className="font-mono font-bold">{gstStatus.eWayBill.no}</span></p>
                      <p><span className="text-blue-500 dark:text-blue-500 transition-colors">Valid upto:</span> {fmtDate(gstStatus.eWayBill.expiry)}</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {!gstStatus.isEligible?.eWayBill && (
                        <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 rounded-xl p-3 text-xs text-amber-700 dark:text-amber-400 transition-colors">
                          Invoice value ₹50,000 se kam hai — E-Way Bill optional hai. Fir bhi generate kar sakte ho.
                        </div>
                      )}

                      <PortalNumber key={`ewb-${selectedInv.id}`} fields={[['no', 'E-way bill number (12 digit)'], ['expiry', 'Kab tak valid', 'date']]} onSave={b => api.put(`/gst-return/e-way-bill/${selectedInv.id}`, b)} onDone={() => loadGstStatus(selectedInv)}/>
                      {!showWBForm ? (
                        <button onClick={() => setShowWBForm(true)} className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-colors">
                          <Truck size={15}/> Transport Details Bharo
                        </button>
                      ) : (
                        <div className="space-y-3">
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1 transition-colors">Transport Mode</label>
                              <select value={wbForm.transMode} onChange={e => setWbForm(p => ({...p, transMode: e.target.value}))} className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs outline-none focus:border-blue-500 dark:focus:border-blue-500 transition-colors">
                                <option value="1">Road</option>
                                <option value="2">Rail</option>
                                <option value="3">Air</option>
                                <option value="4">Ship</option>
                              </select>
                            </div>
                            <div>
                              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1 transition-colors">Distance (KM)</label>
                              <input type="number" value={wbForm.transDistance} onChange={e => setWbForm(p => ({...p, transDistance: e.target.value}))} className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs outline-none focus:border-blue-500 dark:focus:border-blue-500 transition-colors" />
                            </div>
                            <div>
                              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1 transition-colors">Vehicle No.</label>
                              <input type="text" value={wbForm.vehicleNo} onChange={e => setWbForm(p => ({...p, vehicleNo: e.target.value.toUpperCase()}))} placeholder="MP09AB1234" className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs outline-none focus:border-blue-500 dark:focus:border-blue-500 transition-colors" />
                            </div>
                            <div>
                              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1 transition-colors">Transporter Name</label>
                              <input type="text" value={wbForm.transporterName} onChange={e => setWbForm(p => ({...p, transporterName: e.target.value}))} placeholder="Optional" className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs outline-none focus:border-blue-500 dark:focus:border-blue-500 transition-colors" />
                            </div>
                            <div>
                              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1 transition-colors">LR/RR No. (optional)</label>
                              <input type="text" value={wbForm.transDocNo} onChange={e => setWbForm(p => ({...p, transDocNo: e.target.value}))} placeholder="LR/Airway Bill No" className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs outline-none focus:border-blue-500 dark:focus:border-blue-500 transition-colors" />
                            </div>
                            <div>
                              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1 transition-colors">LR/RR Date (optional)</label>
                              <input type="date" value={wbForm.transDocDate} onChange={e => setWbForm(p => ({...p, transDocDate: e.target.value}))} className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs outline-none focus:border-blue-500 dark:focus:border-blue-500 transition-colors" />
                            </div>
                          </div>
                          <div className="flex gap-2">
                            <button onClick={() => setShowWBForm(false)} className="flex-1 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors" >Cancel</button>
                            <button onClick={() => eWBMut.mutate({
                                invoiceId: selectedInv.id,
                                details: {
                                  ...wbForm,
                                  transDistance: Number(wbForm.transDistance),
                                }
                              })}
                              disabled={eWBMut.isPending}
                              className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors" >
                              {eWBMut.isPending
                                ? <><Loader size={13} className="animate-spin"/> Generating...</>
                                : <><Send size={13}/> E-way bill JSON banayein</>
                              }
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}