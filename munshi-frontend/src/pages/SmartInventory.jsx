import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Brain, CalendarX, ClipboardCheck, Download, FileWarning, Layers, PackageX, RefreshCw, ShoppingCart } from 'lucide-react';
import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';
import api from '../api/axiosConfig';
import { toList } from '../utils/list';
import { localDate } from '../utils/date';
import { isOldGstRate } from '../utils/gst';
import { analyseStock, DEFAULTS, expiringBatches } from '../utils/stockInsights';

const rupee = (n) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`;
const qty   = (n) => (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('en-IN');
const get   = (url, key) => api.get(url).then(r => toList(r.data, key));

const STATUS = {
  OUT:       ['Stock khatam', 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'],
  REORDER:   ['Order karein', 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'],
  DEAD:      ['Bik nahi raha', 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'],
  OVERSTOCK: ['Zyada stock', 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300'],
  OK:        ['Theek hai', 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'],
};
const Pill = ({ status }) => <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${STATUS[status][1]}`}>{STATUS[status][0]}</span>;
const Abc  = ({ v }) => <span title={{ A: 'Sabse zyada bikri', B: 'Medium bikri', C: 'Kam bikri' }[v]} className={`inline-block w-6 text-center rounded font-black text-xs py-0.5 ${v === 'A' ? 'bg-emerald-600 text-white' : v === 'B' ? 'bg-blue-600 text-white' : 'bg-slate-300 dark:bg-slate-600 text-slate-700 dark:text-slate-200'}`}>{v}</span>;
const Name = ({ r }) => <><p className="font-bold text-slate-800 dark:text-slate-100">{r.product.name}</p><p className="text-[11px] text-slate-500 dark:text-slate-400">{[r.product.brand, r.product.sku].filter(Boolean).join(' · ')}</p></>;
const lastSale = (r) => r.lastSaleAgo === Infinity ? 'Kabhi nahi' : r.lastSaleAgo === 0 ? 'Aaj' : `${r.lastSaleAgo} din pehle`;
const input = 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-lg px-2 py-1.5 text-sm outline-none focus:border-blue-500';

const Table = ({ cols, rows, empty, rowKey }) => (
  <div className="overflow-x-auto bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
    <table className="w-full text-sm text-left">
      <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 dark:text-slate-400"><tr>{cols.map(c => <th key={c.h} className={`p-3 whitespace-nowrap ${c.num ? 'text-right' : ''}`}>{c.h}</th>)}</tr></thead>
      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
        {rows.length === 0 ? <tr><td colSpan={cols.length} className="p-10 text-center text-slate-400 dark:text-slate-500 font-medium">{empty}</td></tr>
          : rows.slice(0, 300).map(r => <tr key={rowKey(r)}>{cols.map(c => <td key={c.h} className={`p-3 ${c.num ? 'text-right tabular-nums' : ''}`}>{c.r(r)}</td>)}</tr>)}
      </tbody>
    </table>
    {rows.length > 300 && <p className="p-3 text-xs text-center text-slate-500 dark:text-slate-400">Pehle 300 dikh rahe hain. Poori list Excel me milegi.</p>}
  </div>
);

export default function SmartInventory() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [tab, setTab]           = useState('reorder');
  const [leadDays, setLeadDays] = useState(DEFAULTS.leadDays);
  const [cover, setCover]       = useState(DEFAULTS.coverDays);
  const [edited, setEdited]     = useState({});   // productId -> order qty typed by the user
  const [skipped, setSkipped]   = useState({});   // productId -> true
  const [search, setSearch]     = useState('');
  const [counts, setCounts]     = useState({});   // `${productId}|${locationId}` -> { text, system }
  const [busy, setBusy]         = useState(false);

  const products = useQuery({ queryKey: ['si-products'], queryFn: () => get('/products', 'products'), staleTime: 0 });
  const invoices = useQuery({ queryKey: ['si-invoices'], queryFn: () => api.get('/invoices/sales-history', { params: { days: DEFAULTS.windowDays } }).then(({ data }) => [
    ...(data.firstBill ? [{ date: data.firstBill, items: [] }] : []),
    ...data.rows.map(r => ({ date: `${r.day}T12:00:00`, items: [{ productId: r.productId, quantity: r.qty, rate: r.qty > 0 ? r.amount / r.qty : 0, cost: r.cost }] })),
  ]), staleTime: 0 });
  const pending  = useQuery({ queryKey: ['si-pending'],  queryFn: () => get('/order-list', 'orders'), staleTime: 0 });
  const inward   = useQuery({ queryKey: ['si-inward'],   queryFn: () => get('/order-list/pending-inwards', 'items'), staleTime: 0 });
  const queries  = [products, invoices, pending, inward];
  const loading  = queries.some(q => q.isLoading);
  const failed   = queries.some(q => q.isError);
  const refresh  = () => qc.invalidateQueries({ predicate: q => String(q.queryKey[0]).startsWith('si-') });

  // An item can show up in both lists; count each order row once
  const onOrder = useMemo(() => {
    const seen = new Map();
    [...(pending.data || []), ...(inward.data || [])].forEach(o => seen.set(o.id, o));
    const map = {};
    seen.forEach(o => {
      const id = o.productId || o.product?.id;
      if (id) map[id] = (map[id] || 0) + (Number(o.finalQty) || 0);
    });
    return map;
  }, [pending.data, inward.data]);

  const { rows, historyDays } = useMemo(
    () => analyseStock(products.data, invoices.data, onOrder, { leadDays: Math.max(1, Number(leadDays) || 1), coverDays: Math.max(1, Number(cover) || 1) }),
    [products.data, invoices.data, onOrder, leadDays, cover]);

  const match    = (r) => !search || `${r.product.name} ${r.product.sku || ''} ${r.product.brand || ''}`.toLowerCase().includes(search.toLowerCase());
  const reorder  = rows.filter(r => r.orderQty > 0).sort((a, b) => (a.daysLeft ?? 999) - (b.daysLeft ?? 999) || a.abc.localeCompare(b.abc));
  const slow     = rows.filter(r => r.dead || r.overstock).sort((a, b) => b.value - a.value);
  const expiring = expiringBatches(rows);
  const gstBad   = rows.map(r => ({ ...r, problems: [
    isOldGstRate(r.product.gstRate) && `${r.product.gstRate}% purana slab hai`,
    !String(r.product.hsnCode || '').trim() ? 'HSN code nahi hai' : !/^(\d{4}|\d{6}|\d{8})$/.test(String(r.product.hsnCode).trim()) && 'HSN 4, 6 ya 8 digit ka hona chahiye',
  ].filter(Boolean) })).filter(r => r.problems.length);
  const all      = [...rows].sort((a, b) => b.revenue - a.revenue);

  const orderQty = (r) => edited[r.product.id] ?? r.orderQty;
  const chosen   = reorder.filter(r => !skipped[r.product.id] && Number(orderQty(r)) > 0);

  const addToOrderList = async () => {
    setBusy(true);
    let ok = 0; const bad = [];
    for (const r of chosen) {
      try { await api.post('/order-list', { productId: r.product.id, qty: Number(orderQty(r)) }); ok++; }
      catch { bad.push(r.product.name); }
    }
    setBusy(false); setEdited({}); refresh();
    if (ok) toast.success(`${ok} item order list me jud gaye`);
    if (bad.length) toast.error(`${bad.length} item nahi jude: ${bad.slice(0, 3).join(', ')}`);
  };

  // ── Stock count ─────────────────────────────────────────────────────────────
  const countRows = rows.filter(match).flatMap(r => (r.product.locations || []).map(l => ({
    key: `${r.product.id}|${l.locationId || l.location?.id}`, productId: r.product.id, locationId: l.locationId || l.location?.id,
    r, place: l.location?.name || '-', system: Number(l.quantity) || 0,
  })));
  const noPlace = rows.filter(r => !(r.product.locations || []).length).length;
  const diffs = Object.entries(counts).filter(([, c]) => c.text !== '' && Number(c.text) !== c.system);

  const applyCount = async () => {
    if (!window.confirm(`${diffs.length} jagah ka stock badla jayega. Pakka?`)) return;
    setBusy(true);
    let ok = 0; const left = {}; const moved = [];
    try {
      // Sales may have happened during counting: read the stock again before changing it
      const fresh = await get('/products', 'products');
      for (const [key, c] of diffs) {
        const [productId, locationId] = key.split('|');
        const p = fresh.find(x => String(x.id) === productId);
        const nowQty = Number(p?.locations?.find(l => String(l.locationId || l.location?.id) === locationId)?.quantity);
        if (nowQty !== c.system) { moved.push(p?.name || productId); continue; }
        const diff = Math.round((Number(c.text) - c.system) * 1000) / 1000;
        try {
          await api.post(`/products/${productId}/${diff > 0 ? 'stock-in' : 'stock-out'}`, {
            type: 'MANUAL_ADJUSTMENT', qty: Math.abs(diff), locationId, reason: `Stock count ${localDate()}`,
          });
          ok++;
        } catch { left[key] = c; }
      }
      setCounts(left);
      if (ok) toast.success(`${ok} jagah ka stock sahi ho gaya`);
      if (moved.length) toast.error(`Ginti ke beech stock badla, dobara ginein: ${moved.slice(0, 3).join(', ')}`, { duration: 7000 });
      if (Object.keys(left).length) toast.error(`${Object.keys(left).length} update nahi hue, dobara try karein`);
    } catch { toast.error('Taaza stock nahi mila. Kuch bhi badla nahi gaya.'); }
    setBusy(false); refresh();
  };

  const exportExcel = () => {
    const list = { reorder, slow, expiry: expiring, gst: gstBad, all, count: rows }[tab];
    if (!list.length) return toast.error('Is list me kuch nahi hai');
    const ws = XLSX.utils.json_to_sheet(list.map(r => ({
      Product: r.product.name, SKU: r.product.sku || '', Stock: r.stock, Unit: r.product.unit, 'Bikri/din': Number(r.perDay.toFixed(2)),
      'Kitne din chalega': r.daysLeft === null ? '' : Math.floor(r.daysLeft), 'Order qty': tab === 'reorder' ? Number(orderQty(r)) : r.orderQty, 'Pehle se order': r.ordered,
      ABC: r.abc, Status: STATUS[r.status][0], 'Stock value': Math.round(r.value), 'Batch': r.batch?.batchNo ?? r.meta.batch, 'Expiry': r.batch?.expiryDate ?? r.meta.expiry, 'GST %': r.product.gstRate, HSN: r.product.hsnCode || '', ...(r.problems ? { Problem: r.problems.join(', ') } : {}),
    })));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Stock');
    XLSX.writeFile(wb, `munshiPro_${tab}_${localDate()}.xlsx`);
  };

  const TABS = [
    { id: 'reorder', label: 'Kya mangana hai', n: reorder.length, icon: ShoppingCart },
    { id: 'slow',    label: 'Fansa hua maal', n: slow.length, icon: PackageX },
    { id: 'expiry',  label: 'Expiry', n: expiring.length, icon: CalendarX },
    { id: 'gst',     label: 'GST check', n: gstBad.length, icon: FileWarning },
    { id: 'count',   label: 'Stock ginti', icon: ClipboardCheck },
    { id: 'all',     label: 'Saare items', n: rows.length, icon: Layers },
  ];
  const cards = [
    ['Stock ki value', rupee(rows.reduce((s, r) => s + r.value, 0)), 'kharid daam par'],
    ['Mangana hai', reorder.length, `lagbhag ${rupee(reorder.reduce((s, r) => s + r.orderQty * (Number(r.product.purchasePrice) || 0), 0))}`],
    ['Fansa paisa', rupee(slow.reduce((s, r) => s + r.value, 0)), `${slow.length} item`],
    ['Expiry ka khatra', rupee(expiring.reduce((s, r) => s + r.loss, 0)), `${expiring.length} batch, ${DEFAULTS.expiryDays} din me`],
  ];

  if (loading) return <div className="p-10 text-center font-bold text-slate-500 dark:text-slate-400">Stock ka hisaab lag raha hai…</div>;

  const base = [{ h: 'Product', r: r => <Name r={r}/> }, { h: 'ABC', r: r => <Abc v={r.abc}/> }];
  const stockCol = { h: 'Stock', num: true, r: r => <>{qty(r.stock)} <span className="text-[11px] text-slate-400">{r.product.unit}</span></> };
  const key = r => r.product.id;

  return (
    <div className="max-w-7xl mx-auto space-y-4 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-800 dark:text-slate-100 flex items-center gap-2"><Brain className="text-indigo-600 dark:text-indigo-400"/> Smart Inventory</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Pichhle {Math.min(historyDays, DEFAULTS.windowDays)} din ki bikri ke hisaab se</p>
        </div>
        <div className="flex gap-2">
          <button onClick={exportExcel} className="px-3 py-2 rounded-lg text-sm font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-1.5"><Download size={15}/> Excel</button>
          <button onClick={refresh} aria-label="Refresh" className="p-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"><RefreshCw size={15}/></button>
        </div>
      </div>

      {failed && <div className="flex items-center gap-2 p-3 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-sm font-medium text-red-700 dark:text-red-300"><AlertTriangle size={16}/> Kuch data load nahi hua, isliye salah adhoori ho sakti hai. Refresh karein.</div>}
      {!failed && historyDays < 30 && <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 text-sm text-blue-800 dark:text-blue-300">Abhi sirf {historyDays} din ke bills hain. 30 din ke baad salah zyada sahi hogi; tab tak Min Qty bhi dekhi ja rahi hai.</div>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map(([t, v, s]) => (
          <div key={t} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t}</p>
            <p className="text-2xl font-black text-slate-800 dark:text-slate-100 mt-1">{v}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{s}</p>
          </div>
        ))}
      </div>

      <div className="flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`flex items-center gap-1.5 px-3 py-2.5 text-sm font-bold whitespace-nowrap border-b-2 ${tab === t.id ? 'border-indigo-600 text-indigo-700 dark:text-indigo-300 dark:border-indigo-400' : 'border-transparent text-slate-500 dark:text-slate-400'}`}>
            <t.icon size={15}/> {t.label}{t.n > 0 && <span className="px-1.5 rounded-full bg-slate-200 dark:bg-slate-700 text-[11px]">{t.n}</span>}
          </button>
        ))}
      </div>

      {tab === 'reorder' && <>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap gap-4 text-sm text-slate-600 dark:text-slate-300">
            <label className="flex items-center gap-2">Maal aane me din <input type="number" min="1" max="90" value={leadDays} onChange={e => setLeadDays(e.target.value)} className={`${input} w-16`}/></label>
            <label className="flex items-center gap-2">Kitne din ka stock <input type="number" min="1" max="180" value={cover} onChange={e => setCover(e.target.value)} className={`${input} w-16`}/></label>
          </div>
          <button onClick={addToOrderList} disabled={busy || !chosen.length} className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-400 dark:disabled:bg-slate-700 text-white font-bold text-sm px-4 py-2.5 rounded-lg flex items-center gap-2">
            <ShoppingCart size={16}/> {busy ? 'Jod rahe hain…' : `${chosen.length} item order list me daalein`}
          </button>
        </div>
        <Table rowKey={key} rows={reorder} empty="Abhi kuch mangane ki zarurat nahi hai." cols={[
          { h: 'Chunein', r: r => <input type="checkbox" aria-label={`${r.product.name} chunein`} checked={!skipped[r.product.id]} onChange={e => setSkipped(s => ({ ...s, [r.product.id]: !e.target.checked }))} className="w-4 h-4 accent-indigo-600"/> },
          ...base, { h: 'Status', r: r => <Pill status={r.status}/> }, stockCol,
          { h: 'Bikri / din', num: true, r: r => <>{qty(r.perDay)}{r.lowData && r.perDay > 0 && <p className="text-[10px] text-slate-400">kam data</p>}</> },
          { h: 'Kitne din chalega', num: true, r: r => r.daysLeft === null ? '-' : `${Math.floor(r.daysLeft)} din` },
          { h: 'Aa raha hai', num: true, r: r => r.ordered ? qty(r.ordered) : '-' },
          { h: 'Order qty', num: true, r: r => <input type="number" min="0" aria-label={`${r.product.name} order quantity`} value={orderQty(r)} onChange={e => setEdited(s => ({ ...s, [r.product.id]: e.target.value }))} className={`${input} w-20 text-right font-bold`}/> },
        ]}/>
      </>}

      {tab === 'slow' && <Table rowKey={key} rows={slow} empty={historyDays < DEFAULTS.deadDays ? `Ye list ${DEFAULTS.deadDays} din ke bills hone par poori banegi.` : 'Koi maal fansa hua nahi hai.'} cols={[
        ...base, { h: 'Status', r: r => <Pill status={r.dead ? 'DEAD' : 'OVERSTOCK'}/> }, stockCol,
        { h: 'Aakhri bikri', r: lastSale }, { h: 'Fansa paisa', num: true, r: r => <b>{rupee(r.value)}</b> },
        { h: 'Kya karein', r: r => r.dead ? 'Offer ya combo me nikalein, ya supplier ko lautayein' : `${Math.floor(r.daysLeft)} din ka stock hai, abhi na mangayein` },
      ]}/>}

      {tab === 'expiry' && <Table rowKey={r => r.key} rows={expiring} empty="Agle 60 din me koi expiry nahi. Expiry date purchase bill ya Stock In me daalein." cols={[
        ...base, { h: 'Batch', r: r => r.batch.batchNo || '-' }, { h: 'Jagah', r: r => r.batch.locationName }, { h: 'Expiry', r: r => new Date(`${r.batch.expiryDate}T00:00`).toLocaleDateString('en-IN') },
        { h: 'Bache din', num: true, r: r => <b className={r.expiresIn < 0 ? 'text-red-600 dark:text-red-400' : r.expiresIn <= 15 ? 'text-amber-600 dark:text-amber-400' : ''}>{r.expiresIn < 0 ? 'Expire ho gaya' : r.expiresIn === 0 ? 'Aaj aakhri din' : `${r.expiresIn} din`}</b> },
        { h: 'Is batch me', num: true, r: r => `${qty(r.qty)} ${r.product.unit}` }, { h: 'Shayad bachega', num: true, r: r => qty(Math.ceil(r.left)) }, { h: 'Nuksan', num: true, r: r => rupee(r.loss) },
      ]}/>}

      {tab === 'gst' && <>
        <p className="text-sm text-slate-600 dark:text-slate-300">22 September 2025 se 12% aur 28% slab zyadatar saaman par khatam ho gaye. Sahi rate HSN ke hisaab se apne CA se pakka karke badlein.</p>
        <Table rowKey={key} rows={gstBad} empty="Sabhi products ka GST rate aur HSN theek lag raha hai." cols={[
          { h: 'Product', r: r => <Name r={r}/> }, { h: 'GST', num: true, r: r => `${r.product.gstRate}%` }, { h: 'HSN', r: r => r.product.hsnCode || '-' },
          { h: 'Dikkat', r: r => <ul className="text-red-600 dark:text-red-400 font-medium">{r.problems.map(p => <li key={p}>{p}</li>)}</ul> },
          { h: 'Theek karein', r: r => <button onClick={() => navigate('/inventory', { state: { editId: r.product.id } })} className="text-blue-600 dark:text-blue-400 font-bold underline">Edit</button> },
        ]}/>
      </>}

      {tab === 'count' && <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Product dhoondhein" className={`${input} w-64 max-w-full`}/>
          <button onClick={applyCount} disabled={busy || !diffs.length} className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-400 dark:disabled:bg-slate-700 text-white font-bold text-sm px-4 py-2.5 rounded-lg">{busy ? 'Update ho raha hai…' : `${diffs.length} farak stock me lagayein`}</button>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300">Dukaan me jitna maal hai wo likhein. Farak hone par stock theek hoga aur Stock Movements me record rahega.{noPlace > 0 && ` ${noPlace} product ki location set nahi hai, wo yahan nahi dikhenge.`}</p>
        <Table rowKey={c => c.key} rows={countRows} empty="Koi product nahi mila." cols={[
          { h: 'Product', r: c => <Name r={c.r}/> }, { h: 'Jagah', r: c => c.place }, { h: 'System me', num: true, r: c => qty(c.system) },
          { h: 'Gina hua', num: true, r: c => <input type="number" min="0" step="any" aria-label={`${c.r.product.name} ${c.place} ginti`} value={counts[c.key]?.text ?? ''} onChange={e => { const text = e.target.value; if (text.startsWith('-')) return; setCounts(s => ({ ...s, [c.key]: { text, system: s[c.key]?.text ? s[c.key].system : c.system } })); }} className={`${input} w-24 text-right`}/> },
          { h: 'Farak', num: true, r: c => { const n = counts[c.key]; if (!n || n.text === '') return '-'; const d = Number(n.text) - n.system; return <b className={d < 0 ? 'text-red-600 dark:text-red-400' : d > 0 ? 'text-emerald-600 dark:text-emerald-400' : ''}>{d > 0 ? '+' : ''}{qty(d)}</b>; } },
        ]}/>
      </>}

      {tab === 'all' && <>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Product dhoondhein" className={`${input} w-64 max-w-full`}/>
        <Table rowKey={key} rows={all.filter(match)} empty="Koi product nahi mila." cols={[
          ...base, { h: 'Status', r: r => <Pill status={r.status}/> }, stockCol, { h: `Bika (${DEFAULTS.windowDays} din)`, num: true, r: r => qty(r.soldQty) },
          { h: 'Bikri', num: true, r: r => rupee(r.revenue) }, { h: 'Munafa', num: true, r: r => <span className={r.profit < 0 ? 'text-red-600 dark:text-red-400 font-bold' : ''}>{rupee(r.profit)}</span> },
          { h: 'Aakhri bikri', r: lastSale }, { h: 'Reorder level', num: true, r: r => qty(r.reorderAt) },
        ]}/>
        <p className="text-xs text-slate-500 dark:text-slate-400">Munafa asli kharid daam aur discount ghata kar nikala hai (GST alag). A = bikri ka pehla 80%, B = agla 15%, C = baaki.</p>
      </>}
    </div>
  );
}
