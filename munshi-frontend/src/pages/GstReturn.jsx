import { useState, useEffect, useCallback } from 'react';
import { getUser } from '../utils/session';
import Cmp08 from '../components/Cmp08';
import api from '../api/axiosConfig';
import { localMonth, previousMonth, financialYearStart } from '../utils/date';
import toast from 'react-hot-toast';
import {
  FileText, Download, RefreshCw, ChevronDown, ChevronRight,
  TrendingUp, Receipt, Building2, Calendar, BarChart3,
  CheckCircle, AlertCircle, Globe, Home, Send, Key,
  Loader, ExternalLink, Shield,
} from 'lucide-react';

const fmt  = v => `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
const fmtn = v => Number(v || 0).toLocaleString('en-IN');
const curMonth  = localMonth;
const prevMonth = previousMonth;
const FY_YEARS  = Array.from({ length: financialYearStart() - 2022 }, (_, i) => 2023 + i);

function StatCard({ label, value, sub, color = 'slate', icon: Icon }) {
  const colors = {
    blue:   'bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800/50 text-blue-700 dark:text-blue-400',
    green:  'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800/50 text-green-700 dark:text-green-400',
    orange: 'bg-orange-50 dark:bg-orange-900/20 border-orange-200 dark:border-orange-800/50 text-orange-700 dark:text-orange-400',
    purple: 'bg-purple-50 dark:bg-purple-900/20 border-purple-200 dark:border-purple-800/50 text-purple-700 dark:text-purple-400',
    slate:  'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300',
  };
  return (
    <div className={`rounded-xl border p-4 transition-colors ${colors[color]}`}>
      <div className="flex items-center justify-between mb-1">
        <p className="text-xs font-semibold uppercase tracking-wider opacity-70">{label}</p>
        {Icon && <Icon size={16} className="opacity-50" />}
      </div>
      <p className="text-xl font-black">{value}</p>
      {sub && <p className="text-xs opacity-60 mt-0.5">{sub}</p>}
    </div>
  );
}

function InvoiceRow({ inv, idx }) {
  const [open, setOpen] = useState(false);
  const typeColor = { 
    B2B: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400', 
    B2CS: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400', 
    B2C: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-400', 
    CDNR: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400' 
  };
  return (
    <>
      <tr className={`text-xs border-b dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/80 cursor-pointer transition-colors ${idx % 2 === 0 ? 'bg-white dark:bg-slate-900' : 'bg-slate-50/50 dark:bg-slate-800/40'}`} onClick={() => setOpen(!open)}>
        <td className="px-3 py-2 font-mono font-bold text-slate-700 dark:text-slate-200">{inv.invoiceNumber}</td>
        <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{inv.invoiceDate}</td>
        <td className="px-3 py-2"><span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${typeColor[inv.invoiceType] || 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'}`}>{inv.invoiceType}</span></td>
        <td className="px-3 py-2 truncate max-w-[140px] text-slate-800 dark:text-slate-100">{inv.partyName}</td>
        <td className="px-3 py-2 text-right font-mono text-slate-700 dark:text-slate-300">{fmt(inv.taxableValue)}</td>
        <td className="px-3 py-2 text-right font-mono text-blue-700 dark:text-blue-400">{inv.isInterState ? '-' : fmt(inv.cgst)}</td>
        <td className="px-3 py-2 text-right font-mono text-green-700 dark:text-green-400">{inv.isInterState ? '-' : fmt(inv.sgst)}</td>
        <td className="px-3 py-2 text-right font-mono text-purple-700 dark:text-purple-400">{inv.isInterState ? fmt(inv.igst) : '-'}</td>
        <td className="px-3 py-2 text-right font-black text-slate-900 dark:text-slate-100">{fmt(inv.grandTotal)}</td>
        <td className="px-3 py-2 text-slate-500 dark:text-slate-400">{open ? <ChevronDown size={12}/> : <ChevronRight size={12}/>}</td>
      </tr>
      {open && inv.hsnSummary?.length > 0 && (
        <tr className="bg-blue-50/50 dark:bg-blue-900/10">
          <td colSpan={10} className="px-6 py-2">
            <p className="text-[10px] font-bold text-blue-700 dark:text-blue-400 mb-1">HSN Breakdown</p>
            <div className="grid grid-cols-4 gap-2">
              {inv.hsnSummary.map((h, i) => (
                <div key={i} className="bg-white dark:bg-slate-800 rounded border border-blue-100 dark:border-blue-800/50 px-2 py-1 text-[10px] transition-colors">
                  <p className="font-black text-blue-800 dark:text-blue-300">HSN: {h.hsn}</p>
                  <p className="text-slate-500 dark:text-slate-400">{h.description}</p>
                  <p className="text-slate-700 dark:text-slate-300">Taxable: <span className="font-bold">{fmt(h.taxable)}</span></p>
                  <p className="text-slate-700 dark:text-slate-300">GST @{h.gstRate}%: <span className="font-bold">{fmt(h.cgst + h.sgst + h.igst)}</span></p>
                </div>
              ))}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

export default function GstReturn({ user }) {
  const isAdmin      = user?.role === 'ADMIN';
  const isSuperAdmin = user?.role === 'SUPERADMIN';
  const [tab,        setTab]      = useState(isSuperAdmin ? 'superadmin' : 'gstr3b');
  const [month,      setMonth]    = useState(prevMonth());
  const [quarter,    setQuarter]  = useState(1);
  const [year,       setYear]     = useState(financialYearStart());
  const [gstr1,      setGstr1]    = useState(null);
  const [gstr3b,     setGstr3b]   = useState(null);
  const [quarterly,  setQuarterly]= useState(null);
  const [allAdmins,  setAllAdmins]= useState(null);
  const [loading,    setLoading]  = useState(false);
  const [expanded,   setExpanded] = useState({});
  const [filingConfig, setFilingConfig] = useState(null);
  const [filing,       setFiling]       = useState(false);
  const [filedResult,  setFiledResult]  = useState(null);
  const composition = isAdmin && getUser().gstMode === 'COMPOSITION';
  const [showApiModal, setShowApiModal] = useState(false);

  useEffect(() => {
    if (isAdmin) {
      api.get('/gst-return/filing-config')
        .then(r => setFilingConfig(r.data))
        .catch(() => {});
    }
  }, [isAdmin]);

  const fileReturn = async () => {
    if (!filingConfig?.gstin) {
      toast.error('Please set your GSTIN in Settings → Profile first.');
      return;
    }
    if (!filingConfig?.hasApiKey) {
      setShowApiModal(true);
      return;
    }
    setFiling(true);
    try {
      const { data } = await api.post(`/gst-return/file-gstr1?month=${month}`);
      setFiledResult(data);
      toast.success(`GSTR-1 filed! ARN: ${data.arn || 'Received'}`);
    } catch (e) {
      const msg = e.response?.data?.message || 'Filing failed. Please try manually.';
      toast.error(msg);
    } finally { setFiling(false); }
  };

  const toggleExpanded = key => setExpanded(p => ({ ...p, [key]: !p[key] }));

  const fetchGstr3b = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get(`/gst-return/gstr3b?month=${month}`);
      setGstr3b(data);
    } catch (e) {
      if (e.response?.status === 412) toast.error('Please set your GSTIN in profile settings first.');
      else toast.error('Failed to load GSTR-3B');
    } finally { setLoading(false); }
  }, [month]);

  const fetchGstr1 = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get(`/gst-return/gstr1?month=${month}`);
      setGstr1(data);
    } catch (e) {
      if (e.response?.status === 412) toast.error('Please set your GSTIN in profile settings first.');
      else toast.error('Failed to load GSTR-1');
    } finally { setLoading(false); }
  }, [month]);

  const fetchQuarterly = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get(`/gst-return/quarterly?year=${year}&quarter=${quarter}`);
      setQuarterly(data);
    } catch { toast.error('Failed to load quarterly data'); }
    finally { setLoading(false); }
  }, [year, quarter]);

  const fetchAllAdmins = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get(`/gst-return/superadmin/all?month=${month}`);
      setAllAdmins(data);
    } catch { toast.error('Failed to load all-admin summary'); }
    finally { setLoading(false); }
  }, [month]);

  useEffect(() => {
    if (composition) return;
    if (tab === 'gstr3b' && isAdmin)      fetchGstr3b();
    if (tab === 'gstr1'  && isAdmin)      fetchGstr1();
    if (tab === 'quarterly' && isAdmin)   fetchQuarterly();
    if (tab === 'superadmin' && isSuperAdmin) fetchAllAdmins();
  }, [tab, month, quarter, year]);

  const downloadJson = async () => {
    try {
      const { data } = await api.get(`/gst-return/gstr1-json?month=${month}`, { responseType: 'blob' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(data); a.download = `GSTR1_${month}.json`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      toast.success('gst.gov.in > Returns > GSTR-1 > Prepare Offline me upload karein. Submit se pehle CA se check karayein.', { duration: 9000 });
    } catch { toast.error('JSON nahi bana. Settings me GSTIN check karein.'); }
  };

  const downloadCsv = async () => {
    try {
      const resp = await api.get(`/gst-return/download-csv?month=${month}`, { responseType: 'blob' });
      const url  = URL.createObjectURL(new Blob([resp.data]));
      const a    = document.createElement('a');
      a.href     = url;
      a.download = `GSTR1_${month}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('CSV downloaded!');
    } catch { toast.error('Download failed'); }
  };

  const TABS = [
    ...(isAdmin ? [
      { id: 'gstr3b',    label: 'GSTR-3B',  icon: BarChart3  },
      { id: 'gstr1',     label: 'GSTR-1',   icon: FileText   },
      { id: 'quarterly', label: 'Quarterly', icon: Calendar   },
    ] : []),
    ...(isSuperAdmin ? [
      { id: 'superadmin', label: 'All Admins', icon: Building2 },
    ] : []),
  ];

  const currentFY = () => {
    const now = new Date();
    const y   = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    return `${y}-${String(y + 1).slice(-2)}`;
  };

  if (composition) return <Cmp08/>;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 transition-colors">
      {showApiModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden transition-colors">
            <div className="bg-gradient-to-r from-green-600 to-emerald-600 dark:from-green-700 dark:to-emerald-700 px-6 py-4">
              <h2 className="text-white font-black text-lg flex items-center gap-2"><Key size={18}/> Setup GST Filing API</h2>
              <p className="text-green-100 text-sm">Connect a GST Suvidha Provider (GSP) to file directly from munshiPro</p>
            </div>
            <div className="p-6 space-y-4">
              <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 rounded-xl p-4 text-sm text-amber-800 dark:text-amber-300 transition-colors">
                <p className="font-black mb-1">What is a GSP API Key?</p>
                <p className="text-xs leading-relaxed">A <strong>GST Suvidha Provider (GSP)</strong> is an authorised intermediary that lets you file returns directly via API without logging into the GST portal manually. You need an account with one of the providers below.</p>
              </div>
              <div className="grid grid-cols-1 gap-3">
                {[
                  { name: 'ClearTax', url: 'https://cleartax.in/s/gst-filing-software', desc: 'Most popular — free tier available', badge: 'Recommended' },
                  { name: 'Masters India', url: 'https://www.mastersindia.in/gst-api/', desc: 'Developer-friendly API, good docs', badge: '' },
                  { name: 'Taxmann', url: 'https://www.taxmann.com/gst', desc: 'Trusted by CA firms across India', badge: '' },
                ].map(p => (
                  <a key={p.name} href={p.url} target="_blank" rel="noreferrer" className="flex items-center justify-between border dark:border-slate-700 rounded-xl px-4 py-3 hover:border-green-400 dark:hover:border-green-500 hover:bg-green-50 dark:hover:bg-green-900/20 transition-all group">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-800 dark:text-slate-100 text-sm transition-colors">{p.name}</span>
                        {p.badge && <span className="bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-400 text-[10px] font-black px-2 py-0.5 rounded-full transition-colors">{p.badge}</span>}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 transition-colors">{p.desc}</p>
                    </div>
                    <ExternalLink size={14} className="text-slate-400 dark:text-slate-500 group-hover:text-green-600 dark:group-hover:text-green-400 transition-colors"/>
                  </a>
                ))}
              </div>
              <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed transition-colors border border-transparent dark:border-slate-700">
                <p className="font-bold text-slate-700 dark:text-slate-200 mb-1">How to get your API key:</p>
                <ol className="list-decimal list-inside space-y-1">
                  <li>Sign up on any GSP above (ClearTax is easiest)</li>
                  <li>Add your GSTIN and verify via OTP from GST portal</li>
                  <li>Generate an API key from their developer dashboard</li>
                  <li>Paste it in <strong className="dark:text-slate-100">Settings → GST Filing</strong></li>
                  <li>Come back here and click <strong className="dark:text-slate-100">File Return</strong></li>
                </ol>
              </div>
              <div className="flex gap-3">
                <button onClick={() => setShowApiModal(false)} className="flex-1 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold py-2.5 rounded-xl text-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">Close</button>
                <button onClick={() => { setShowApiModal(false); window.location.hash = '/settings'; }} className="flex-1 bg-green-600 hover:bg-green-700 text-white font-bold py-2.5 rounded-xl text-sm flex items-center justify-center gap-2 transition-colors">
                  <Key size={14}/> Go to Settings
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {filedResult && (
        <div className="max-w-6xl mx-auto mb-4">
          <div className="bg-green-50 dark:bg-green-900/20 border border-green-300 dark:border-green-800/50 rounded-xl px-5 py-3 flex items-start justify-between transition-colors">
            <div className="flex items-start gap-3">
              <CheckCircle className="text-green-600 dark:text-green-400 mt-0.5 shrink-0 transition-colors" size={20}/>
              <div>
                <p className="font-black text-green-800 dark:text-green-300 transition-colors">GSTR-1 Filed Successfully via {filedResult.provider}!</p>
                {filedResult.arn && <p className="text-sm text-green-700 dark:text-green-400 mt-0.5 transition-colors">ARN: <span className="font-mono font-black">{filedResult.arn}</span></p>}
                <p className="text-xs text-green-600 dark:text-green-500 mt-0.5 transition-colors">Filed at {new Date(filedResult.filedAt).toLocaleString('en-IN')} · Keep your ARN safe for records</p>
              </div>
            </div>
            <button onClick={() => setFiledResult(null)} className="text-green-500 dark:text-green-400 hover:text-green-700 dark:hover:text-green-300 text-xs font-bold transition-colors">✕</button>
          </div>
        </div>
      )}
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div>
            <h1 className="text-2xl font-black text-slate-800 dark:text-slate-100 flex items-center gap-2 transition-colors"><Receipt className="text-green-600 dark:text-green-500" size={26}/> GST Returns</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5 transition-colors">Indian FY {currentFY()} — Auto-generated from your invoices</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(tab === 'gstr3b' || tab === 'gstr1') && (
              <input type="month" value={month} max={curMonth()} onChange={e => setMonth(e.target.value)} className="text-sm border dark:border-slate-700 rounded-lg px-3 py-2 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 dark:[color-scheme:dark] outline-none transition-colors"/>
            )}
            {tab === 'gstr1' && isAdmin && (
              <button onClick={downloadJson} className="flex items-center gap-1.5 bg-green-600 hover:bg-green-700 text-white text-sm font-bold px-4 py-2 rounded-lg"><Download size={15}/> Portal JSON</button>
            )}
            {tab === 'gstr1' && (
              <button onClick={downloadCsv} className="flex items-center gap-1.5 bg-slate-700 dark:bg-slate-700 text-white text-sm font-bold px-4 py-2 rounded-lg hover:bg-slate-800 dark:hover:bg-slate-600 transition-colors">
                <Download size={15}/> Download CSV
              </button>
            )}
            {isAdmin && (tab === 'gstr1' || tab === 'gstr3b') && (
              <button onClick={fileReturn} disabled={filing} className={`flex items-center gap-1.5 text-sm font-black px-4 py-2 rounded-lg transition-all shadow-sm
                  ${filingConfig?.hasApiKey
                    ? 'bg-green-600 hover:bg-green-700 text-white border border-transparent'
                    : 'bg-white dark:bg-slate-800 border-2 border-green-500 dark:border-green-600 text-green-700 dark:text-green-400 hover:bg-green-50 dark:hover:bg-slate-700'
                  } disabled:opacity-60`}>
                {filing
                  ? <><Loader size={15} className="animate-spin"/> Filing...</>
                  : filingConfig?.hasApiKey
                    ? <><Send size={15}/> File Return</>
                    : <><Shield size={15}/> File Return</>
                }
              </button>
            )}
            <button onClick={() => {
              if (tab === 'gstr3b') fetchGstr3b();
              else if (tab === 'gstr1') fetchGstr1();
              else if (tab === 'quarterly') fetchQuarterly();
              else if (tab === 'superadmin') fetchAllAdmins();
            }} className="p-2 rounded-lg border dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-800 transition-colors">
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''}/>
            </button>
          </div>
        </div>
        <div className="flex gap-1 bg-white dark:bg-slate-900 rounded-xl border dark:border-slate-800 p-1 mb-6 w-fit transition-colors">
          {TABS.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold transition-all
                ${tab === t.id ? 'bg-green-600 text-white shadow' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
              <t.icon size={14}/> {t.label}
            </button>
          ))}
        </div>
        {tab === 'gstr3b' && (
          <div>
            {loading && <div className="text-center py-20 text-slate-400 dark:text-slate-500 font-bold transition-colors">Loading GSTR-3B...</div>}
            {!loading && gstr3b && (
              <div className="space-y-4">
                <div className="bg-white dark:bg-slate-900 rounded-xl border dark:border-slate-800 p-5 transition-colors">
                  <div className="flex items-start justify-between">
                    <div>
                      <h2 className="font-black text-lg text-slate-800 dark:text-slate-100 transition-colors">{gstr3b.firmName}</h2>
                      <p className="text-sm text-slate-500 dark:text-slate-400 transition-colors">GSTIN: <span className="font-mono font-bold text-slate-700 dark:text-slate-300">{gstr3b.gstin || 'Not set'}</span></p>
                      <p className="text-sm text-slate-500 dark:text-slate-400 transition-colors">Period: <span className="font-bold text-slate-700 dark:text-slate-300">{gstr3b.period}</span></p>
                    </div>
                    <div className="text-right">
                      <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-black transition-colors
                        ${gstr3b.invoiceCount > 0 ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}>
                        {gstr3b.invoiceCount > 0 ? <CheckCircle size={12}/> : <AlertCircle size={12}/>}
                        {gstr3b.invoiceCount} Invoice{gstr3b.invoiceCount !== 1 ? 's' : ''}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <StatCard label="Total Sales" value={fmt(gstr3b.totalSales)} color="blue" icon={TrendingUp}/>
                  <StatCard label="Taxable Value" value={fmt(gstr3b.totalTaxable)} color="green" icon={Receipt}/>
                  <StatCard label="Total Tax" value={fmt(gstr3b.totalTax)} color="orange" icon={BarChart3} sub={`CGST ${fmt(gstr3b.totalCgst)} + SGST ${fmt(gstr3b.totalSgst)} + IGST ${fmt(gstr3b.totalIgst)}`}/>
                  <StatCard label="B2B Taxable" value={fmt(gstr3b.b2bTaxable)} color="purple" icon={Building2} sub={`B2C: ${fmt(gstr3b.b2cTaxable)}`}/>
                </div>
                {gstr3b.itc && <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-900 dark:text-emerald-200">
                  <b>Kharid par diya GST (ITC): {fmt(gstr3b.itc.total)}</b> — CGST {fmt(gstr3b.itc.cgst)}, SGST {fmt(gstr3b.itc.sgst)}, IGST {fmt(gstr3b.itc.igst)}. Sirf GSTIN wale supplier ke bill. Claim se pehle GSTR-2B se milayein.
                </div>}
                <div className="bg-white dark:bg-slate-900 rounded-xl border dark:border-slate-800 overflow-hidden transition-colors">
                  <div className="px-5 py-3 border-b dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 transition-colors">
                    <h3 className="font-black text-slate-700 dark:text-slate-200">Table 3.1 — Outward Taxable Supplies</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-100 dark:bg-slate-800 text-xs text-slate-600 dark:text-slate-300 font-bold transition-colors border-b dark:border-slate-700">
                        <tr>
                          <th className="px-4 py-2 text-left">Nature</th>
                          <th className="px-4 py-2 text-right">Taxable Value</th>
                          <th className="px-4 py-2 text-right">CGST</th>
                          <th className="px-4 py-2 text-right">SGST</th>
                          <th className="px-4 py-2 text-right">IGST</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 transition-colors">
                        <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                          <td className="px-4 py-2.5 flex items-center gap-1.5 text-slate-700 dark:text-slate-200"><Home size={13} className="text-blue-500 dark:text-blue-400"/>Intra-state (CGST+SGST)</td>
                          <td className="px-4 py-2.5 text-right font-mono text-slate-800 dark:text-slate-100">{fmt(gstr3b.intraStateTaxable)}</td>
                          <td className="px-4 py-2.5 text-right font-mono text-blue-600 dark:text-blue-400">{fmt(gstr3b.totalCgst)}</td>
                          <td className="px-4 py-2.5 text-right font-mono text-green-600 dark:text-green-400">{fmt(gstr3b.totalSgst)}</td>
                          <td className="px-4 py-2.5 text-right font-mono text-slate-400 dark:text-slate-500">—</td>
                        </tr>
                        <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                          <td className="px-4 py-2.5 flex items-center gap-1.5 text-slate-700 dark:text-slate-200"><Globe size={13} className="text-purple-500 dark:text-purple-400"/>Inter-state (IGST)</td>
                          <td className="px-4 py-2.5 text-right font-mono text-slate-800 dark:text-slate-100">{fmt(gstr3b.interStateTaxable)}</td>
                          <td className="px-4 py-2.5 text-right font-mono text-slate-400 dark:text-slate-500">—</td>
                          <td className="px-4 py-2.5 text-right font-mono text-slate-400 dark:text-slate-500">—</td>
                          <td className="px-4 py-2.5 text-right font-mono text-purple-600 dark:text-purple-400">{fmt(gstr3b.totalIgst)}</td>
                        </tr>
                        {gstr3b.nilTaxable > 0 && (
                          <tr>
                            <td className="px-4 py-2.5 text-slate-700 dark:text-slate-200">0% GST wala maal — 3.1(c)</td>
                            <td className="px-4 py-2.5 text-right font-mono text-slate-800 dark:text-slate-100">{fmt(gstr3b.nilTaxable)}</td>
                            <td colSpan={3}></td>
                          </tr>
                        )}
                        <tr className="bg-slate-50 dark:bg-slate-800/50 font-black text-slate-800 dark:text-slate-100 transition-colors border-t border-slate-200 dark:border-slate-700">
                          <td className="px-4 py-2.5">TOTAL</td>
                          <td className="px-4 py-2.5 text-right font-mono">{fmt(gstr3b.totalTaxable)}</td>
                          <td className="px-4 py-2.5 text-right font-mono text-blue-700 dark:text-blue-400">{fmt(gstr3b.totalCgst)}</td>
                          <td className="px-4 py-2.5 text-right font-mono text-green-700 dark:text-green-400">{fmt(gstr3b.totalSgst)}</td>
                          <td className="px-4 py-2.5 text-right font-mono text-purple-700 dark:text-purple-400">{fmt(gstr3b.totalIgst)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
                {gstr3b.interStateUnregistered?.length > 0 && (
                  <div className="bg-white dark:bg-slate-900 rounded-xl border dark:border-slate-800 p-4 text-sm text-slate-700 dark:text-slate-200">
                    <h3 className="font-black mb-2">Table 3.2: doosre state ke bina GSTIN wale customer</h3>
                    {gstr3b.interStateUnregistered.map(s => <div key={s.code} className="flex justify-between py-1.5 border-t border-slate-100 dark:border-slate-800"><span>{s.state} ({s.code})</span><span className="font-mono">{fmt(s.taxable)} · IGST {fmt(s.igst)}</span></div>)}
                  </div>
                )}
                {gstr3b.payable && (
                  <div className="bg-white dark:bg-slate-900 rounded-xl border dark:border-slate-800 p-4 text-sm text-slate-700 dark:text-slate-200">
                    <h3 className="font-black mb-1">Jama karna hoga: {fmt(gstr3b.payable.cash.total)}</h3>
                    <p>IGST {fmt(gstr3b.payable.cash.igst)} · CGST {fmt(gstr3b.payable.cash.cgst)} · SGST {fmt(gstr3b.payable.cash.sgst)}</p>
                    {gstr3b.payable.creditLeft.total > 0 && <p className="text-emerald-700 dark:text-emerald-400">Agle mahine ke liye credit bachega: {fmt(gstr3b.payable.creditLeft.total)}</p>}
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Sirf is mahine ki bikri aur kharid se. Portal par pada purana credit, late fee, byaj aur reverse charge isme nahi hai.</p>
                  </div>
                )}
                <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 rounded-xl px-4 py-3 text-xs text-amber-700 dark:text-amber-400 font-medium transition-colors">
                  ⚠️ This is a <strong className="dark:text-amber-200">system-generated summary</strong> based on your invoices. Please verify against your official GST portal before filing. Download GSTR-1 CSV for portal upload.
                </div>
              </div>
            )}
          </div>
        )}
        {tab === 'gstr1' && (
          <div>
            {loading && <div className="text-center py-20 text-slate-400 dark:text-slate-500 font-bold transition-colors">Loading GSTR-1...</div>}
            {!loading && gstr1 && (
              <div className="space-y-4">
                <div className="bg-white dark:bg-slate-900 rounded-xl border dark:border-slate-800 p-5 flex flex-col md:flex-row md:items-start justify-between gap-3 transition-colors">
                  <div>
                    <h2 className="font-black text-lg text-slate-800 dark:text-slate-100 transition-colors">{gstr1.firmName}</h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400 transition-colors">GSTIN: <span className="font-mono font-bold text-slate-700 dark:text-slate-300">{gstr1.gstin}</span> · Period: <span className="font-bold text-slate-700 dark:text-slate-300">{gstr1.period}</span></p>
                    <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5 transition-colors">Generated: {new Date(gstr1.generatedAt).toLocaleString('en-IN')}</p>
                  </div>
                  <button onClick={downloadCsv} className="flex items-center justify-center gap-1.5 bg-green-600 hover:bg-green-700 text-white text-xs font-black px-3 py-1.5 rounded-lg transition-colors w-full md:w-auto">
                    <Download size={13}/> Download CSV
                  </button>
                </div>
                {gstr1.issues?.length > 0 ? (
                  <div className="rounded-xl border border-red-200 dark:border-red-800 bg-white dark:bg-slate-900 p-4 text-sm space-y-2 text-slate-700 dark:text-slate-200">
                    <h3 className="font-black">Upload se pehle ye theek karein</h3>
                    {gstr1.issues.map(x => <div key={x.text} className={`border-l-4 pl-3 ${x.level === 'ERROR' ? 'border-red-500' : 'border-amber-400'}`}><p>{x.text}</p><p className="text-xs text-slate-500 dark:text-slate-400">{x.items.join(', ')}</p></div>)}
                  </div>
                ) : <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400">HSN, rate aur credit note ki jaanch me koi kami nahi mili.</p>}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <StatCard label="Total Invoices" value={fmtn(gstr1.invoiceCount)} color="blue"/>
                  <StatCard label="Taxable" value={fmt(gstr1.totals?.taxable)} color="green"/>
                  <StatCard label="Total GST" value={fmt((gstr1.totals?.cgst || 0) + (gstr1.totals?.sgst || 0) + (gstr1.totals?.igst || 0))} color="orange"/>
                  <StatCard label="Grand Total" value={fmt(gstr1.totals?.total)} color="purple"/>
                </div>
                {gstr1.b2b?.length > 0 && (
                  <div className="bg-white dark:bg-slate-900 rounded-xl border dark:border-slate-800 overflow-hidden transition-colors">
                    <button className="w-full px-5 py-3 border-b dark:border-slate-800 bg-blue-50 dark:bg-blue-900/20 text-left flex items-center justify-between transition-colors"
                      onClick={() => toggleExpanded('b2b')}>
                      <span className="font-black text-blue-800 dark:text-blue-400 flex items-center gap-2 transition-colors"><Building2 size={14}/> B2B — Registered Buyers ({gstr1.b2b.length})</span>
                      {expanded.b2b ? <ChevronDown size={14} className="text-blue-800 dark:text-blue-400"/> : <ChevronRight size={14} className="text-blue-800 dark:text-blue-400"/>}
                    </button>
                    {expanded.b2b && (
                      <div className="overflow-x-auto">
                        <table className="w-full">
                          <thead className="bg-slate-100 dark:bg-slate-800/50 text-xs text-slate-600 dark:text-slate-300 font-bold border-b dark:border-slate-700 transition-colors">
                            <tr>
                              <th className="px-3 py-2 text-left">Invoice No.</th><th className="px-3 py-2 text-left">Date</th>
                              <th className="px-3 py-2 text-left">Type</th><th className="px-3 py-2 text-left">Party</th>
                              <th className="px-3 py-2 text-right">Taxable</th><th className="px-3 py-2 text-right">CGST</th>
                              <th className="px-3 py-2 text-right">SGST</th><th className="px-3 py-2 text-right">IGST</th>
                              <th className="px-3 py-2 text-right">Total</th><th className="px-3 py-2"/>
                            </tr>
                          </thead>
                          <tbody>
                            {gstr1.b2b.map((inv, i) => <InvoiceRow key={i} inv={inv} idx={i}/>)}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
                {gstr1.b2cs?.length > 0 && (
                  <div className="bg-white dark:bg-slate-900 rounded-xl border dark:border-slate-800 overflow-hidden transition-colors">
                    <button className="w-full px-5 py-3 border-b dark:border-slate-800 bg-green-50 dark:bg-green-900/20 text-left flex items-center justify-between transition-colors"
                      onClick={() => toggleExpanded('b2cs')}>
                      <span className="font-black text-green-800 dark:text-green-400 flex items-center gap-2 transition-colors"><Home size={14}/> B2CS — Unregistered Buyers ({gstr1.b2cs.length})</span>
                      {expanded.b2cs ? <ChevronDown size={14} className="text-green-800 dark:text-green-400"/> : <ChevronRight size={14} className="text-green-800 dark:text-green-400"/>}
                    </button>
                    {expanded.b2cs && (
                      <div className="overflow-x-auto">
                        <table className="w-full">
                          <thead className="bg-slate-100 dark:bg-slate-800/50 text-xs text-slate-600 dark:text-slate-300 font-bold border-b dark:border-slate-700 transition-colors">
                            <tr>
                              <th className="px-3 py-2 text-left">Invoice No.</th><th className="px-3 py-2 text-left">Date</th>
                              <th className="px-3 py-2 text-left">Type</th><th className="px-3 py-2 text-left">Party</th>
                              <th className="px-3 py-2 text-right">Taxable</th><th className="px-3 py-2 text-right">CGST</th>
                              <th className="px-3 py-2 text-right">SGST</th><th className="px-3 py-2 text-right">IGST</th>
                              <th className="px-3 py-2 text-right">Total</th><th className="px-3 py-2"/>
                            </tr>
                          </thead>
                          <tbody>
                            {gstr1.b2cs.map((inv, i) => <InvoiceRow key={i} inv={inv} idx={i}/>)}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
                {[['b2cl', 'B2CL — doosre state ke bade bill (₹1 lakh se upar)'], ['creditNotes', 'Credit note (wapsi)']].map(([k, title]) => gstr1[k]?.length > 0 && (
                  <div key={k} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                    <p className="font-black text-sm text-slate-700 dark:text-slate-200 mb-2">{title} ({gstr1[k].length})</p>
                    <div className="overflow-x-auto"><table className="w-full text-xs text-slate-700 dark:text-slate-300"><tbody>{gstr1[k].map(x => <tr key={x.number || x.invoiceNumber} className="border-t border-slate-100 dark:border-slate-800"><td className="py-1.5 font-mono font-bold">{x.number || x.invoiceNumber}</td><td>{x.date || x.invoiceDate}</td><td>{x.partyName}</td><td>{x.number ? `Bill ${x.invoiceNumber}` : x.placeOfSupply}</td><td className="text-right">{fmt(x.taxable ?? x.taxableValue)}</td><td className="text-right font-bold">{fmt(x.total ?? x.grandTotal)}</td></tr>)}</tbody></table></div>
                  </div>
                ))}
                {gstr1.hsnSummary?.length > 0 && (
                  <div className="bg-white dark:bg-slate-900 rounded-xl border dark:border-slate-800 overflow-hidden transition-colors">
                    <button className="w-full px-5 py-3 border-b dark:border-slate-800 bg-purple-50 dark:bg-purple-900/20 text-left flex items-center justify-between transition-colors"
                      onClick={() => toggleExpanded('hsn')}>
                      <span className="font-black text-purple-800 dark:text-purple-400 flex items-center gap-2 transition-colors"><BarChart3 size={14}/> HSN-wise Summary ({gstr1.hsnSummary.length} codes)</span>
                      {expanded.hsn ? <ChevronDown size={14} className="text-purple-800 dark:text-purple-400"/> : <ChevronRight size={14} className="text-purple-800 dark:text-purple-400"/>}
                    </button>
                    {expanded.hsn && (
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead className="bg-slate-100 dark:bg-slate-800/50 font-bold text-slate-600 dark:text-slate-300 border-b dark:border-slate-700 transition-colors">
                            <tr>
                              <th className="px-3 py-2 text-left">HSN</th><th className="px-3 py-2 text-left">Description</th>
                              <th className="px-3 py-2 text-right">GST Rate</th><th className="px-3 py-2 text-right">Taxable</th>
                              <th className="px-3 py-2 text-right">CGST</th><th className="px-3 py-2 text-right">SGST</th><th className="px-3 py-2 text-right">IGST</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 transition-colors">
                            {gstr1.hsnSummary.map((h, i) => (
                              <tr key={i} className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${i % 2 === 0 ? 'bg-white dark:bg-slate-900' : 'bg-slate-50/50 dark:bg-slate-800/30'}`}>
                                <td className="px-3 py-2 font-mono font-black text-purple-700 dark:text-purple-400">{h.hsn}</td>
                                <td className="px-3 py-2 text-slate-700 dark:text-slate-200">{h.description}</td>
                                <td className="px-3 py-2 text-right text-slate-700 dark:text-slate-200">{h.gstRate}%</td>
                                <td className="px-3 py-2 text-right font-mono text-slate-800 dark:text-slate-100">{fmt(h.taxable)}</td>
                                <td className="px-3 py-2 text-right font-mono text-blue-600 dark:text-blue-400">{fmt(h.cgst)}</td>
                                <td className="px-3 py-2 text-right font-mono text-green-600 dark:text-green-400">{fmt(h.sgst)}</td>
                                <td className="px-3 py-2 text-right font-mono text-purple-600 dark:text-purple-400">{fmt(h.igst)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
        {tab === 'quarterly' && (
          <div>
            <div className="flex flex-wrap items-center gap-3 mb-4">
              <select value={year} onChange={e => setYear(Number(e.target.value))} className="border dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 outline-none transition-colors">
                {FY_YEARS.map(y => <option key={y} value={y}>{y}-{String(y+1).slice(-2)}</option>)}
              </select>
              <select value={quarter} onChange={e => setQuarter(Number(e.target.value))} className="border dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 outline-none transition-colors">
                <option value={1}>Q1 (Apr-Jun)</option>
                <option value={2}>Q2 (Jul-Sep)</option>
                <option value={3}>Q3 (Oct-Dec)</option>
                <option value={4}>Q4 (Jan-Mar)</option>
              </select>
              <button onClick={fetchQuarterly} className="bg-green-600 text-white text-sm font-bold px-4 py-2 rounded-lg hover:bg-green-700 transition-colors">
                Load
              </button>
            </div>
            {loading && <div className="text-center py-20 text-slate-400 dark:text-slate-500 font-bold transition-colors">Loading quarterly data...</div>}
            {!loading && quarterly && (
              <div className="space-y-4">
                <div className="bg-white dark:bg-slate-900 rounded-xl border dark:border-slate-800 p-5 transition-colors">
                  <h2 className="font-black text-lg text-slate-800 dark:text-slate-100">{quarterly.quarterLabel}</h2>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3">
                    <StatCard label="Total Sales"    value={fmt(quarterly.totals?.sales)}   color="blue"/>
                    <StatCard label="Taxable Value"  value={fmt(quarterly.totals?.taxable)} color="green"/>
                    <StatCard label="Total GST"      value={fmt(quarterly.totals?.tax)}     color="orange"/>
                    <StatCard label="Invoices"       value={fmtn(quarterly.totals?.invoices)} color="purple"/>
                  </div>
                </div>
                {quarterly.months?.map((m, i) => (
                  <div key={i} className="bg-white dark:bg-slate-900 rounded-xl border dark:border-slate-800 p-4 transition-colors">
                    <h3 className="font-black text-slate-700 dark:text-slate-200 mb-2">{m.period}</h3>
                    <div className="grid grid-cols-4 gap-2 text-xs">
                      <div><p className="text-slate-500 dark:text-slate-400">Sales</p><p className="font-bold text-slate-800 dark:text-slate-100">{fmt(m.totalSales)}</p></div>
                      <div><p className="text-slate-500 dark:text-slate-400">Taxable</p><p className="font-bold text-slate-800 dark:text-slate-100">{fmt(m.totalTaxable)}</p></div>
                      <div><p className="text-slate-500 dark:text-slate-400">GST</p><p className="font-bold text-orange-600 dark:text-orange-400">{fmt(m.totalTax)}</p></div>
                      <div><p className="text-slate-500 dark:text-slate-400">Invoices</p><p className="font-bold text-slate-800 dark:text-slate-100">{m.invoiceCount}</p></div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {tab === 'superadmin' && isSuperAdmin && (
          <div>
            <div className="flex items-center gap-3 mb-4">
              <input type="month" value={month} max={curMonth()} onChange={e => setMonth(e.target.value)} className="text-sm border dark:border-slate-700 rounded-lg px-3 py-2 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 dark:[color-scheme:dark] outline-none transition-colors"/>
              <button onClick={fetchAllAdmins} className="bg-green-600 text-white text-sm font-bold px-4 py-2 rounded-lg hover:bg-green-700 transition-colors">
                Load
              </button>
            </div>
            {loading && <div className="text-center py-20 text-slate-400 dark:text-slate-500 font-bold transition-colors">Loading all-admin data...</div>}
            {!loading && allAdmins && (
              <div className="space-y-4">
                <div className="bg-white dark:bg-slate-900 rounded-xl border dark:border-slate-800 p-5 transition-colors">
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <h2 className="font-black text-lg text-slate-800 dark:text-slate-100 transition-colors">Platform GST Overview — {allAdmins.period}</h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 transition-colors">{allAdmins.adminCount} total admins · {allAdmins.adminsWithData} with invoices this month</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <StatCard label="Platform Sales"   value={fmt(allAdmins.platformTotals?.sales)}   color="blue"/>
                    <StatCard label="Total Taxable"    value={fmt(allAdmins.platformTotals?.taxable)} color="green"/>
                    <StatCard label="Total GST Collected" value={fmt(allAdmins.platformTotals?.tax)}  color="orange"/>
                    <StatCard label="Total Invoices"   value={fmtn(allAdmins.platformTotals?.invoices)} color="purple"/>
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 rounded-xl border dark:border-slate-800 overflow-hidden transition-colors">
                  <div className="px-5 py-3 border-b dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 transition-colors">
                    <h3 className="font-black text-slate-700 dark:text-slate-200">Per-Admin Breakdown</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-100 dark:bg-slate-800/50 text-xs font-bold text-slate-600 dark:text-slate-300 border-b dark:border-slate-700 transition-colors">
                        <tr>
                          <th className="px-4 py-2 text-left">Firm</th>
                          <th className="px-4 py-2 text-left">GSTIN</th>
                          <th className="px-4 py-2 text-right">Sales</th>
                          <th className="px-4 py-2 text-right">Taxable</th>
                          <th className="px-4 py-2 text-right">CGST</th>
                          <th className="px-4 py-2 text-right">SGST</th>
                          <th className="px-4 py-2 text-right">IGST</th>
                          <th className="px-4 py-2 text-right">Invoices</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 transition-colors">
                        {allAdmins.adminSummaries?.filter(s => s.invoiceCount > 0).map((s, i) => (
                          <tr key={i} className={`border-b dark:border-slate-700 text-xs transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/80 ${i % 2 === 0 ? 'bg-white dark:bg-slate-900' : 'bg-slate-50/50 dark:bg-slate-800/40'}`}>
                            <td className="px-4 py-2.5 font-bold text-slate-800 dark:text-slate-100">{s.firmName || '-'}</td>
                            <td className="px-4 py-2.5 font-mono text-slate-500 dark:text-slate-400 text-[11px]">{s.gstin}</td>
                            <td className="px-4 py-2.5 text-right font-mono text-slate-700 dark:text-slate-200">{fmt(s.totalSales)}</td>
                            <td className="px-4 py-2.5 text-right font-mono text-slate-700 dark:text-slate-200">{fmt(s.totalTaxable)}</td>
                            <td className="px-4 py-2.5 text-right font-mono text-blue-600 dark:text-blue-400">{fmt(s.totalCgst)}</td>
                            <td className="px-4 py-2.5 text-right font-mono text-green-600 dark:text-green-400">{fmt(s.totalSgst)}</td>
                            <td className="px-4 py-2.5 text-right font-mono text-purple-600 dark:text-purple-400">{fmt(s.totalIgst)}</td>
                            <td className="px-4 py-2.5 text-right font-black text-slate-900 dark:text-slate-100">{s.invoiceCount}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}