import React, { useState, useEffect, useRef } from 'react';
import { Percent,
  Package, Plus, Edit, Trash2, Search, X, MapPin, ListPlus, Filter,
  History, ChevronLeft, ChevronRight, LayoutGrid, LayoutList, Eye,
  Tag, AlertTriangle, CheckCircle, XCircle, TrendingDown, Barcode,
  Info, ChevronDown, SlidersHorizontal, RefreshCw, Download, Upload,
  ArrowUpDown, Star, Layers
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';
import { placeName } from '../utils/places';
import { toList } from '../utils/list';
import { useLocation } from 'react-router-dom';
import { GST_RATES, gstRateOptions, isOldGstRate, priceWithoutGst, taxedOnMrp } from '../utils/gst';
import { daysToExpiry, META_KEYS, readStockMeta } from '../utils/stockMeta';
import * as XLSX from 'xlsx';
import VariantMaker from '../components/VariantMaker';
import { getUser } from '../utils/session';
import { inBoth, UNITS } from '../utils/units';
import { HARDWARE_HSN } from '../utils/hardware';
import Reprice from '../components/Reprice';

// ── Tiny EAN barcode SVG renderer ────────────────────────────────────────────
function EanBarcode({ value = '', width = 180, height = 60 }) {
  if (!value || value.length < 8) return <div className="text-xs text-slate-400 dark:text-slate-500 italic">No barcode</div>;
  const bars = value.split('').flatMap(ch => {
    const patterns = {
      '0':'3211','1':'2221','2':'2122','3':'1411','4':'1132',
      '5':'1231','6':'1114','7':'1312','8':'1213','9':'3112'
    };
    return (patterns[ch] || '1111').split('').map(Number);
  });
  let x = 10; const rects = [];
  bars.forEach((w, i) => {
    if (i % 2 === 0) rects.push({ x, w: w * 2 });
    x += w * 2;
  });
  return (
    <svg width={width} height={height} viewBox={`0 0 ${x+10} ${height}`} className="mx-auto bg-white dark:bg-transparent rounded px-1">
      {rects.map((r, i) => <rect key={i} x={r.x} y={0} width={r.w} height={height - 12} fill="currentColor" className="text-slate-800 dark:text-slate-200"/>)}
      <text x={(x+10)/2} y={height-1} textAnchor="middle" fontSize="9" fill="currentColor" className="text-slate-600 dark:text-slate-400 font-mono">{value}</text>
    </svg>
  );
}

function StockBadge({ product, size = 'sm' }) {
  const isOut = product.stock === 0;
  const isLow = product.stock > 0 && product.stock <= (product.minQuantity || 0);
  const cls = size === 'sm' ? 'px-2 py-0.5 text-[10px]' : 'px-3 py-1 text-xs';
  if (isOut) return <span className={`${cls} bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 font-black rounded-full border border-red-200 dark:border-red-800/50 transition-colors`}>OUT OF STOCK</span>;
  if (isLow) return <span className={`${cls} bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 font-black rounded-full border border-amber-200 dark:border-amber-800/50 transition-colors`}>⚠ LOW</span>;
  return <span className={`${cls} bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 font-black rounded-full border border-green-200 dark:border-green-800/50 transition-colors`}>IN STOCK</span>;
}

function ExpiryBadge({ product }) {
  const d = product.stock > 0 ? daysToExpiry(product) : null;
  if (d === null || d > 30) return null;
  return <span className={`ml-1 px-2 py-0.5 text-[10px] font-black rounded-full whitespace-nowrap ${d < 0 ? 'bg-red-600 text-white' : 'bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-300'}`}>{d < 0 ? 'EXPIRED' : d === 0 ? 'EXPIRES TODAY' : `EXP ${d}d`}</span>;
}

const Inventory = () => {
  const [products,           setProducts]           = useState([]);
  const [isLoading,          setIsLoading]          = useState(true);
  const [isModalOpen,        setIsModalOpen]        = useState(false);
  const [availableLocations, setAvailableLocations] = useState([]);
  const [viewMode,     setViewMode]     = useState('card');  
  const [previewProd,  setPreviewProd]  = useState(null);    
  const [ledgerData,   setLedgerData]   = useState([]);
  const [ledgerLoading,setLedgerLoading]= useState(false);
  const [searchTerm,    setSearchTerm]    = useState('');
  const [stockFilter,   setStockFilter]   = useState('ALL');
  const [gstFilter,     setGstFilter]     = useState('ALL');
  const [locationFilter,setLocationFilter]= useState('ALL');
  const [sortBy,        setSortBy]        = useState('name_asc');
  const [showFilters,   setShowFilters]   = useState(false);
  const [currentPage,  setCurrentPage]   = useState(1);
  const itemsPerPage = viewMode === 'card' ? 12 : 15;
  const [editingId,          setEditingId]          = useState(null);
  const fileInputRef = useRef(null);
  const searchInputRef = useRef(null);

  const initialFormState = {
    name:'', brand:'', category:'', sku:'', hsnCode:'', unit:'PCS', altUnit:'', altFactor:'', altPrice:'',
    purchasePrice:'', basePrice:'', gstRate:'18',
    minQuantity:'0', maxQuantity:'0', trackSerial:false
  };
  const [serialText, setSerialText] = useState('');
  const [showReprice, setShowReprice] = useState(false);
  const [showVariants, setShowVariants] = useState(false);
  const me = getUser();
  const canEdit = me.role !== 'EMPLOYEE' || !!me.permissions?.canManageInventory;
  const [formData,         setFormData]         = useState(initialFormState);
  const [locations,        setLocations]        = useState([{ isExisting:false, locationId:'', name:'', description:'', quantity:'' }]);
  const [additionalDetails,setAdditionalDetails]= useState([{ key:'', value:'' }]);
  const [meta, setMeta] = useState({});          // expiry, batch, MRP, lead days (saved inside additionalInfo)
  const [finalPrice, setFinalPrice] = useState(null); // price incl. GST while it is being typed
  const routeState = useLocation().state;
  const openedFromLink = useRef(false);

  const fetchProducts = async () => {
    setIsLoading(true);
    try {
      const res = await api.get('/products');
      const list = toList(res.data, 'products');
      setProducts(list);
      setAvailableLocations(toList((await api.get('/locations')).data, 'locations'));
    } catch { toast.error('Failed to load products'); }
    finally { setIsLoading(false); }
  };

  useEffect(() => { fetchProducts(); }, []);

  useEffect(() => {
    const handler = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || isModalOpen || previewProd) return;
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isModalOpen, previewProd]);

  useEffect(() => { setCurrentPage(1); }, [searchTerm, stockFilter, gstFilter, locationFilter, sortBy]);

  const fetchLedger = async (productId) => {
    setLedgerLoading(true);
    setLedgerData([]);
    try {
      const res = await api.get(`/products/${productId}/ledger`);
      setLedgerData(toList(res.data, 'movements'));
    } catch { toast.error('Failed to fetch stock history'); }
    finally { setLedgerLoading(false); }
  };

  const openPreview = async (product) => {
    setPreviewProd(product);
    fetchLedger(product.id);
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this product? This cannot be undone.')) return;
    try {
      await api.delete(`/products/${id}`);
      toast.success('Product deleted');
      if (previewProd?.id === id) setPreviewProd(null);
      fetchProducts();
    } catch { toast.error('Delete failed'); }
  };

  const handleEditClick = (product) => {
    setEditingId(product.id);
    setFormData({
      name: product.name, brand: product.brand||'', category: product.category||'', altUnit: product.altUnit||'', altFactor: product.altFactor||'', altPrice: product.altPrice||'', sku: product.sku||'',
      hsnCode: product.hsnCode||'', unit: product.unit,
      purchasePrice: product.purchasePrice||'', basePrice: product.basePrice||'',
      gstRate: String(product.gstRate ?? '18'), minQuantity: product.minQuantity||'0',
      maxQuantity: product.maxQuantity||'0', trackSerial: !!product.trackSerial
    });
    setSerialText('');
    setLocations(product.locations?.length
      ? product.locations.map(pl => ({ isExisting:true, locationId:pl.location.id, name:pl.location.name, description:pl.location.description||'', quantity:pl.quantity }))
      : [{ isExisting:false, locationId:'', name:'', description:'', quantity:'' }]
    );
    const extra = Object.entries(product.additionalInfo || {}).filter(([k]) => !Object.values(META_KEYS).includes(k));
    setAdditionalDetails(extra.length ? extra.map(([k,v]) => ({ key:k, value:String(v ?? '') })) : [{ key:'', value:'' }]);
    const m = readStockMeta(product);
    setMeta({ ...m, mrp: m.mrp ?? '', leadDays: m.leadDays ?? '' });
    setFinalPrice(null);
    setIsModalOpen(true);
  };

  // "Edit" on the Smart Inventory page opens that product here
  useEffect(() => {
    const p = !openedFromLink.current && routeState?.editId && products.find(x => x.id === routeState.editId);
    if (p) { openedFromLink.current = true; handleEditClick(p); }
  }, [products, routeState]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const infoJson = {};
      additionalDetails.forEach(d => { if (d.key.trim() && String(d.value).trim()) infoJson[d.key.trim()] = d.value; });
      Object.entries(META_KEYS).forEach(([field, key]) => { const v = String(meta[field] ?? '').trim(); if (v) infoJson[key] = v; });
      const validLocs = locations.filter(l => (l.isExisting ? l.locationId : l.name.trim()) && l.quantity !== '');
      const payload = {
        ...formData,
        purchasePrice: Number(formData.purchasePrice),
        basePrice: Number(formData.basePrice),
        altFactor: Number(formData.altFactor) || undefined, altPrice: Number(formData.altPrice) || undefined,
        gstRate: Number(formData.gstRate),
        stock: validLocs.reduce((s, l) => s + Number(l.quantity), 0),
        minQuantity: Number(formData.minQuantity),
        maxQuantity: Number(formData.maxQuantity),
        // On edit an empty object is sent too, otherwise a removed expiry date would stay
        additionalInfo: editingId || Object.keys(infoJson).length ? infoJson : undefined,
        serials: serialText.trim() ? serialText.split(/[\s,;]+/).filter(Boolean) : undefined,
        locations: validLocs.map(l => ({ isExisting:l.isExisting, locationId:l.locationId, name:l.name, description:l.description, quantity:Number(l.quantity) }))
      };
      if (editingId) { await api.put(`/products/${editingId}`, payload); toast.success('Updated!'); }
      else { await api.post('/products', payload); toast.success('Product added!'); }
      setIsModalOpen(false); setEditingId(null); fetchProducts();
    } catch (err) { toast.error(err.response?.data?.message || 'Save failed'); }
  };

  const handleExport = () => {
    const data = products.map(p => ({
      'Product Name': p.name, 'Brand': p.brand||'', 'Category': p.category||'', 'SKU': p.sku||'',
      'HSN Code': p.hsnCode||'', 'Unit': p.unit, 'Purchase Price': p.purchasePrice,
      'Base Price': p.basePrice, 'Bada Unit': p.altUnit||'', '1 Bade Unit me': p.altFactor||'', 'Bade Unit ka Rate': p.altPrice||'', 'GST %': p.gstRate, 'Total Stock': p.stock,
      'Min Stock': p.minQuantity, 'Expiry Date': readStockMeta(p).expiry, 'Batch No': readStockMeta(p).batch, 'MRP': readStockMeta(p).mrp ?? '',
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Inventory');
    XLSX.writeFile(wb, 'munshiPro_Inventory.xlsx');
    toast.success('Excel exported!');
  };

  const handleImport = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const wb = XLSX.read(evt.target.result, { type:'binary' });
        const data = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
        const formatted = data.map(r => ({
          name: r['Product Name'], brand: r['Brand'], category: r['Category'], sku: r['SKU'],
          hsnCode: r['HSN Code'], unit: r['Unit']||'PCS',
          purchasePrice: r['Purchase Price']||0, basePrice: r['Base Price']||0,
          altUnit: r['Bada Unit'] ? String(r['Bada Unit']).trim().toUpperCase() : undefined, altFactor: Number(r['1 Bade Unit me']) || undefined, altPrice: Number(r['Bade Unit ka Rate']) || undefined,
          gstRate: Number(r['GST %'] ?? 18), stock: r['Total Stock']||0, minQuantity: r['Min Stock']||0, maxQuantity:0
        })).filter(r => r.name);
        if (!formatted.length) { toast.error('Empty or wrong format'); return; }
        toast.loading(`Importing ${formatted.length} products...`, { id:'imp' });
        const res = await api.post('/products/bulk', { products: formatted });
        toast.success(`✅ ${res.data.successCount} imported, ❌ ${res.data.errorCount} failed`, { id:'imp' });
        if (res.data.errors?.length) toast.error(res.data.errors.slice(0, 4).map(x => `Row ${x.row + 1} ${x.name}: ${x.message}`).join('\n'), { duration: 12000 });
        fetchProducts();
      } catch (err) { toast.error(err.response?.data?.message || 'Import failed', { id:'imp' }); }
      finally { if (fileInputRef.current) fileInputRef.current.value = ''; }
    };
    reader.readAsBinaryString(file);
  };

  const filteredProducts = products.filter(p => {
    if (searchTerm) {
      const s = searchTerm.toLowerCase();
      if (!( (p.name||'').toLowerCase().includes(s) || (p.sku||'').toLowerCase().includes(s) ||
             (p.brand||'').toLowerCase().includes(s) || (p.hsnCode||'').toLowerCase().includes(s) ||
             (p.barcode||'').toLowerCase().includes(s) )) return false;
    }
    if (stockFilter === 'OUT'  && p.stock !== 0)                               return false;
    if (stockFilter === 'LOW'  && !(p.stock > 0 && p.stock <= p.minQuantity))  return false;
    if (stockFilter === 'GOOD' && !(p.stock > (p.minQuantity || 0)))           return false;
    if (stockFilter === 'HI'   && p.stock < (p.maxQuantity || 999999))         return false;
    if (gstFilter !== 'ALL'    && String(p.gstRate) !== gstFilter)             return false;
    if (locationFilter !== 'ALL' && !p.locations?.some(l => l.location?.id === locationFilter)) return false;
    return true;
  }).sort((a, b) => {
    if (sortBy === 'name_asc')    return a.name.localeCompare(b.name);
    if (sortBy === 'name_desc')   return b.name.localeCompare(a.name);
    if (sortBy === 'stock_asc')   return a.stock - b.stock;
    if (sortBy === 'stock_desc')  return b.stock - a.stock;
    if (sortBy === 'price_asc')   return a.basePrice - b.basePrice;
    if (sortBy === 'price_desc')  return b.basePrice - a.basePrice;
    return 0;
  });

  const totalPages    = Math.ceil(filteredProducts.length / itemsPerPage);
  const paginated     = filteredProducts.slice((currentPage-1)*itemsPerPage, currentPage*itemsPerPage);
  const activeFilters = [stockFilter!=='ALL', gstFilter!=='ALL', locationFilter!=='ALL'].filter(Boolean).length;

  const disableWheel = e => e.target.blur();
  const blockNeg     = e => { if (['-','e','E'].includes(e.key)) e.preventDefault(); };
  const calcFinal    = () => formData.basePrice ? (Number(formData.basePrice) * (1 + Number(formData.gstRate)/100)).toFixed(2) : '0.00';
  const ic           = 'w-full p-2.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400 outline-none text-sm transition-colors';

  // ── Stat counts ─────────────────────────────────────────────────────────────
  const stats = {
    total: products.length,
    inStock: products.filter(p => p.stock > (p.minQuantity||0)).length,
    low:     products.filter(p => p.stock > 0 && p.stock <= (p.minQuantity||0)).length,
    out:     products.filter(p => p.stock === 0).length,
  };
  return (
    <div className="max-w-7xl mx-auto space-y-4 pb-10 transition-colors">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-800 dark:text-slate-100 flex items-center gap-2 transition-colors">
            <Package className="text-blue-600 dark:text-blue-400"/> Master Inventory
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5 transition-colors">{products.length} products · {stats.out} out of stock · {stats.low} low stock</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <input type="file" accept=".xlsx,.xls,.csv" ref={fileInputRef} onChange={handleImport} className="hidden"/>
          <button onClick={() => fileInputRef.current.click()} className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2 rounded-lg font-medium flex items-center gap-1.5 text-sm transition-colors shadow-sm">
            <Upload size={15}/> Import
          </button>
          <button onClick={handleExport} className="bg-slate-700 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 text-white px-3 py-2 rounded-lg font-medium flex items-center gap-1.5 text-sm transition-colors shadow-sm">
            <Download size={15}/> Export
          </button>
          {me.role === 'ADMIN' && <button onClick={() => setShowReprice(true)} className="bg-amber-600 hover:bg-amber-700 text-white px-3 py-2 rounded-lg font-medium flex items-center gap-1.5 text-sm transition-colors shadow-sm"><Percent size={15}/> Brand ka rate</button>}
          {canEdit && <button onClick={() => setShowVariants(true)} className="bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-2 rounded-lg font-medium flex items-center gap-1.5 text-sm transition-colors shadow-sm"><Layers size={15}/> Size / colour</button>}
          <button onClick={() => { setSerialText(''); setEditingId(null); setMeta({}); setFinalPrice(null); setFormData(initialFormState); setLocations([{isExisting:false,locationId:'',name:'',description:'',quantity:''}]); setAdditionalDetails([{key:'',value:''}]); setIsModalOpen(true); }} className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium flex items-center gap-1.5 text-sm transition-colors shadow-sm">
            <Plus size={16}/> Add Product
          </button>
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label:'Total Products', value: stats.total,   icon:<Package size={18}/>,    color:'blue',  filter:'ALL'  },
          { label:'In Stock',       value: stats.inStock, icon:<CheckCircle size={18}/>, color:'green', filter:'GOOD' },
          { label:'Low Stock',      value: stats.low,     icon:<AlertTriangle size={18}/>, color:'amber', filter:'LOW' },
          { label:'Out of Stock',   value: stats.out,     icon:<XCircle size={18}/>,    color:'red',   filter:'OUT'  },
        ].map(s => (
          <button key={s.label} onClick={() => setStockFilter(f => f === s.filter ? 'ALL' : s.filter)} className={`bg-white dark:bg-slate-900 rounded-xl border p-3 text-left hover:shadow-md transition-all cursor-pointer ${stockFilter===s.filter ? `border-${s.color}-400 dark:border-${s.color}-500 ring-2 ring-${s.color}-200 dark:ring-${s.color}-900/50` : 'border-slate-200 dark:border-slate-800'}`}>
            <div className={`text-${s.color}-500 dark:text-${s.color}-400 mb-1 transition-colors`}>{s.icon}</div>
            <p className="text-2xl font-black text-slate-800 dark:text-slate-100 transition-colors">{s.value}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium transition-colors">{s.label}</p>
          </button>
        ))}
      </div>
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm transition-colors">
        <div className="p-3 flex flex-wrap gap-2 items-center">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 transition-colors" size={16}/>
            <input ref={searchInputRef} type="text" placeholder="Search by name, SKU, brand, barcode..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="w-full pl-9 pr-3 py-2 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400 outline-none text-sm transition-colors"/>
          </div>
          <div className="flex items-center gap-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-lg px-2 py-1.5 transition-colors">
            <ArrowUpDown size={13} className="text-slate-400 dark:text-slate-500 transition-colors"/>
            <select value={sortBy} onChange={e => setSortBy(e.target.value)} className="text-xs outline-none bg-transparent text-slate-600 dark:text-slate-300 font-medium transition-colors">
              <option value="name_asc">Name A→Z</option>
              <option value="name_desc">Name Z→A</option>
              <option value="stock_asc">Stock Low→High</option>
              <option value="stock_desc">Stock High→Low</option>
              <option value="price_asc">Price Low→High</option>
              <option value="price_desc">Price High→Low</option>
            </select>
          </div>
          <button onClick={() => setShowFilters(v => !v)} className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-bold transition-colors ${showFilters ? 'bg-blue-600 text-white border-blue-600 dark:border-blue-500' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 bg-white dark:bg-slate-800'}`}>
            <SlidersHorizontal size={13}/> Filters
            {activeFilters > 0 && <span className="bg-red-500 text-white text-[9px] px-1.5 py-0.5 rounded-full">{activeFilters}</span>}
          </button>
          <div className="flex border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden transition-colors">
            <button onClick={() => setViewMode('card')} className={`p-2 transition-colors ${viewMode==='card' ? 'bg-blue-600 text-white' : 'bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700'}`}><LayoutGrid size={15}/></button>
            <button onClick={() => setViewMode('table')} className={`p-2 transition-colors ${viewMode==='table' ? 'bg-blue-600 text-white' : 'bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700'}`}><LayoutList size={15}/></button>
          </div>
          <button onClick={fetchProducts} className="p-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors">
            <RefreshCw size={15}/>
          </button>
        </div>
        {showFilters && (
          <div className="px-3 pb-3 pt-0 flex flex-wrap gap-2 border-t border-slate-100 dark:border-slate-800 transition-colors">
            <div className="flex items-center gap-1.5">
              <Tag size={12} className="text-slate-400 dark:text-slate-500"/>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium transition-colors">GST:</span>
              {['ALL', ...new Set([...GST_RATES, ...products.map(p => String(p.gstRate ?? 0))].sort((a, b) => a - b))].map(g => (
                <button key={g} onClick={() => setGstFilter(g)} className={`px-2.5 py-1 text-[10px] font-bold rounded-full border transition-colors ${gstFilter===g ? 'bg-blue-600 text-white border-blue-600 dark:border-blue-500' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700'}`}>
                  {g === 'ALL' ? 'All' : `${g}%`}
                </button>
              ))}
            </div>
            {availableLocations.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <MapPin size={12} className="text-slate-400 dark:text-slate-500"/>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-medium transition-colors">Location:</span>
                <button onClick={() => setLocationFilter('ALL')} className={`px-2.5 py-1 text-[10px] font-bold rounded-full border transition-colors ${locationFilter==='ALL' ? 'bg-blue-600 text-white border-blue-600 dark:border-blue-500' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700'}`}>
                  All
                </button>
                {availableLocations.map(l => (
                  <button key={l.id} onClick={() => setLocationFilter(l.id)} className={`px-2.5 py-1 text-[10px] font-bold rounded-full border transition-colors ${locationFilter===l.id ? 'bg-blue-600 text-white border-blue-600 dark:border-blue-500' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700'}`}>
                    {l.name}
                  </button>
                ))}
              </div>
            )}
            {(activeFilters > 0 || searchTerm) && (
              <button onClick={() => { setStockFilter('ALL'); setGstFilter('ALL'); setLocationFilter('ALL'); setSearchTerm(''); }} className="px-2.5 py-1 text-[10px] font-bold rounded-full border border-red-200 dark:border-red-800/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 bg-white dark:bg-slate-800 transition-colors ml-auto">
                ✕ Clear All
              </button>
            )}
          </div>
        )}
      </div>
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 transition-colors">
        <span>Showing <b className="text-slate-700 dark:text-slate-300">{paginated.length}</b> of <b className="text-slate-700 dark:text-slate-300">{filteredProducts.length}</b> products</span>
        {filteredProducts.length !== products.length && <span className="text-blue-600 dark:text-blue-400 font-bold transition-colors">Filters active</span>}
      </div>
      {viewMode === 'card' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {isLoading ? (
            Array.from({length:8}).map((_,i) => (
              <div key={i} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 animate-pulse space-y-3 transition-colors">
                <div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-3/4"/>
                <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded w-1/2"/>
                <div className="h-8 bg-slate-100 dark:bg-slate-800 rounded"/>
              </div>
            ))
          ) : paginated.length === 0 ? (
            <div className="col-span-full flex flex-col items-center justify-center py-16 text-slate-400 dark:text-slate-500 gap-3 transition-colors">
              <Package size={48} className="opacity-30"/>
              <p className="font-semibold">No products found</p>
              <button onClick={() => { setSearchTerm(''); setStockFilter('ALL'); setGstFilter('ALL'); setLocationFilter('ALL'); }} className="text-xs text-blue-500 dark:text-blue-400 hover:underline transition-colors">Clear filters</button>
            </div>
          ) : (
            paginated.map(product => {
              const isOut = product.stock === 0;
              const isLow = product.stock > 0 && product.stock <= (product.minQuantity||0);
              return (
                <div key={product.id} className={`bg-white dark:bg-slate-900 rounded-xl border shadow-sm hover:shadow-md transition-all group cursor-pointer relative overflow-hidden ${isOut ? 'border-red-200 dark:border-red-800/50' : isLow ? 'border-amber-200 dark:border-amber-800/50' : 'border-slate-200 dark:border-slate-700'}`} onClick={() => openPreview(product)}>
                  <div className={`h-1 w-full transition-colors ${isOut ? 'bg-red-400 dark:bg-red-600' : isLow ? 'bg-amber-400 dark:bg-amber-500' : 'bg-emerald-400 dark:bg-emerald-500'}`}/>
                  <div className="p-3">
                    <div className="mb-2">
                      <h3 className="font-black text-slate-800 dark:text-slate-100 text-sm leading-tight group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors line-clamp-2">{product.name}</h3>
                      {product.brand && <p className="text-[10px] text-blue-500 dark:text-blue-400 font-bold mt-0.5 transition-colors">{product.brand}</p>}
                    </div>
                    <div className="flex items-end justify-between mb-2.5">
                      <div>
                        <p className="text-[9px] text-slate-400 dark:text-slate-500 uppercase tracking-wide transition-colors">Base Price</p>
                        <p className="text-lg font-black text-slate-900 dark:text-slate-100 transition-colors">₹{product.basePrice}</p>
                        <p className="text-[9px] text-slate-400 dark:text-slate-500 transition-colors">+{product.gstRate}% GST → ₹{(product.basePrice * (1 + product.gstRate/100)).toFixed(0)}</p>
                      </div>
                      <StockBadge product={product}/><ExpiryBadge product={product}/>
                    </div>
                    <div className="mb-2">
                      <div className="flex justify-between items-center mb-1">
                        <span className="text-[9px] text-slate-400 dark:text-slate-500 font-medium uppercase tracking-wide transition-colors">Stock</span>
                        <span className={`text-xs font-black transition-colors ${isOut ? 'text-red-600 dark:text-red-400' : isLow ? 'text-amber-600 dark:text-amber-400' : 'text-slate-800 dark:text-slate-200'}`}>
                          {product.stock} {product.unit}{inBoth(product, product.stock) && <span className="block text-[10px] font-normal">{inBoth(product, product.stock)}</span>}
                        </span>
                      </div>
                      {(product.maxQuantity||0) > 0 && (
                        <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden transition-colors">
                          <div className={`h-full rounded-full transition-all ${isOut ? 'bg-red-400 dark:bg-red-500' : isLow ? 'bg-amber-400 dark:bg-amber-500' : 'bg-emerald-500 dark:bg-emerald-500'}`}
                            style={{ width: `${Math.min(100, (product.stock / product.maxQuantity) * 100)}%` }}/>
                        </div>
                      )}
                    </div>
                    {product.locations?.length > 0 && (
                      <div className="flex flex-wrap gap-1 mb-2">
                        {product.locations.map((loc, i) => (
                          <span key={i} className="inline-flex items-center gap-0.5 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 text-[9px] font-bold px-1.5 py-0.5 rounded-full border border-indigo-100 dark:border-indigo-800/50 transition-colors">
                            <MapPin size={7}/> {placeName(loc, availableLocations)}: {loc.quantity}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="flex gap-2 text-[9px] text-slate-400 dark:text-slate-500 mb-3 transition-colors">
                      {product.sku && <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded transition-colors">SKU: {product.sku}</span>}
                      {product.hsnCode && <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded transition-colors">HSN: {product.hsnCode}</span>}
                    </div>
                    <div className="flex gap-1.5" onClick={e => e.stopPropagation()}>
                      <button onClick={() => openPreview(product)} className="flex-1 flex items-center justify-center gap-1 py-1.5 bg-blue-50 dark:bg-blue-900/30 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-400 rounded-lg text-[10px] font-bold transition-colors border border-blue-100 dark:border-blue-800/50">
                        <Eye size={11}/> Preview
                      </button>
                      <button onClick={() => handleEditClick(product)} className="flex-1 flex items-center justify-center gap-1 py-1.5 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-[10px] font-bold transition-colors border border-slate-200 dark:border-slate-700">
                        <Edit size={11}/> Edit
                      </button>
                      <button onClick={() => handleDelete(product.id)} className="p-1.5 bg-red-50 dark:bg-red-900/30 hover:bg-red-100 dark:hover:bg-red-900/50 text-red-600 dark:text-red-400 rounded-lg border border-red-100 dark:border-red-800/50 transition-colors">
                        <Trash2 size={12}/>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
      {viewMode === 'table' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden transition-colors">
          <div className="overflow-x-auto">
            <table className="w-full text-left min-w-[900px]">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 font-black uppercase tracking-wide transition-colors">
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3 text-right">Price</th>
                  <th className="px-4 py-3 text-center">Stock</th>
                  <th className="px-4 py-3">Locations</th>
                  <th className="px-4 py-3">Details</th>
                  <th className="px-4 py-3 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 transition-colors">
                {isLoading ? (
                  <tr><td colSpan={6} className="py-10 text-center text-slate-400 dark:text-slate-500 transition-colors">Loading...</td></tr>
                ) : paginated.length === 0 ? (
                  <tr><td colSpan={6} className="py-10 text-center text-slate-400 dark:text-slate-500 transition-colors">No products found</td></tr>
                ) : paginated.map(product => (
                  <tr key={product.id} onClick={() => openPreview(product)} className="hover:bg-blue-50/60 dark:hover:bg-blue-900/20 cursor-pointer transition-colors group">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-800 dark:text-slate-200 group-hover:text-blue-700 dark:group-hover:text-blue-400 text-sm transition-colors">{product.name}</p>
                      {product.brand && <p className="text-[10px] text-blue-500 dark:text-blue-400 font-medium transition-colors">{product.brand}</p>}
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 font-mono transition-colors">{product.sku && `SKU: ${product.sku}`}</p>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <p className="font-black text-slate-800 dark:text-slate-100 transition-colors">₹{product.basePrice}</p>
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 transition-colors">+{product.gstRate}% GST</p>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <StockBadge product={product}/><ExpiryBadge product={product}/>
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-300 mt-1 transition-colors">{product.stock} {product.unit}{inBoth(product, product.stock) && ` (${inBoth(product, product.stock)})`}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {product.locations?.map((l,i) => (
                          <span key={i} className="text-[10px] bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 px-1.5 py-0.5 rounded-full border border-indigo-100 dark:border-indigo-800/50 font-bold transition-colors">
                            {placeName(l, availableLocations)}: {l.quantity}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {product.additionalInfo && Object.keys(product.additionalInfo).length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {Object.entries(product.additionalInfo).slice(0,2).map(([k,v]) => (
                            <span key={k} className="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-1.5 py-0.5 rounded transition-colors">{k}: {v}</span>
                          ))}
                          {Object.keys(product.additionalInfo).length > 2 && (
                            <span className="text-[10px] text-slate-400 dark:text-slate-500 transition-colors">+{Object.keys(product.additionalInfo).length - 2} more</span>
                          )}
                        </div>
                      ) : <span className="text-[10px] text-slate-300 dark:text-slate-600 italic transition-colors">—</span>}
                    </td>
                    <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                      <div className="flex items-center justify-center gap-1.5">
                        <button onClick={() => openPreview(product)} className="p-1.5 bg-blue-50 dark:bg-blue-900/30 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-blue-600 dark:text-blue-400 rounded-lg transition-colors" title="Preview"><Eye size={14}/></button>
                        <button onClick={() => handleEditClick(product)} className="p-1.5 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-lg transition-colors" title="Edit"><Edit size={14}/></button>
                        <button onClick={() => handleDelete(product.id)} className="p-1.5 bg-red-50 dark:bg-red-900/30 hover:bg-red-100 dark:hover:bg-red-900/50 text-red-600 dark:text-red-400 rounded-lg transition-colors" title="Delete"><Trash2 size={14}/></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {!isLoading && filteredProducts.length > itemsPerPage && (
        <div className="flex items-center justify-between bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-3 shadow-sm transition-colors">
          <span className="text-xs text-slate-500 dark:text-slate-400 transition-colors">
            Page <b className="text-slate-700 dark:text-slate-300">{currentPage}</b> of <b className="text-slate-700 dark:text-slate-300">{totalPages}</b> · {filteredProducts.length} results
          </span>
          <div className="flex items-center gap-1.5">
            <button onClick={() => setCurrentPage(1)} disabled={currentPage===1} className="px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 transition-colors">«</button>
            <button onClick={() => setCurrentPage(p => p-1)} disabled={currentPage===1} className="p-1.5 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 transition-colors"><ChevronLeft size={14}/></button>
            {Array.from({length: Math.min(5, totalPages)}, (_, i) => {
              const page = Math.max(1, Math.min(currentPage - 2, totalPages - 4)) + i;
              return (
                <button key={page} onClick={() => setCurrentPage(page)} className={`w-8 h-8 text-xs rounded-lg border transition-colors ${page===currentPage ? 'bg-blue-600 text-white border-blue-600 dark:border-blue-500' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
                  {page}
                </button>
              );
            })}
            <button onClick={() => setCurrentPage(p => p+1)} disabled={currentPage===totalPages} className="p-1.5 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 transition-colors"><ChevronRight size={14}/></button>
            <button onClick={() => setCurrentPage(totalPages)} disabled={currentPage===totalPages} className="px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 transition-colors">»</button>
          </div>
        </div>
      )}
      {showReprice && <Reprice products={products} onClose={() => setShowReprice(false)} onDone={() => { setShowReprice(false); fetchProducts(); }}/>}
      {showVariants && <VariantMaker onClose={() => setShowVariants(false)} onSaved={() => { setShowVariants(false); fetchProducts(); }}/>}
      {previewProd && (
        <div className="fixed inset-0 z-50 flex">
          <div className="flex-1 bg-black/60 backdrop-blur-sm" onClick={() => setPreviewProd(null)}/>
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 shadow-2xl flex flex-col overflow-hidden transition-colors">
            <div className="flex items-center justify-between px-5 py-4 bg-gradient-to-r from-slate-800 to-slate-700 dark:from-slate-900 dark:to-slate-800 border-b border-slate-700 dark:border-slate-700 text-white flex-shrink-0 transition-colors">
              <div className="min-w-0">
                <h2 className="font-black text-base truncate text-slate-100">{previewProd.name}</h2>
                {previewProd.brand && <p className="text-blue-300 dark:text-blue-400 text-xs font-medium transition-colors">{previewProd.brand}</p>}
              </div>
              <div className="flex items-center gap-2 flex-shrink-0 ml-3">
                <button onClick={() => { handleEditClick(previewProd); setPreviewProd(null); }} className="flex items-center gap-1 px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 rounded-lg text-xs font-bold transition-colors shadow-sm">
                  <Edit size={12}/> Edit
                </button>
                <button onClick={() => handleDelete(previewProd.id)} className="flex items-center gap-1 px-2.5 py-1.5 bg-red-600 hover:bg-red-700 rounded-lg text-xs font-bold transition-colors shadow-sm">
                  <Trash2 size={12}/> Delete
                </button>
                <button onClick={() => setPreviewProd(null)} className="p-1.5 hover:bg-slate-600 dark:hover:bg-slate-700 rounded-lg transition-colors ml-1 text-slate-300 hover:text-white">
                  <X size={16}/>
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto custom-scrollbar">
              <div className="p-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 transition-colors">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <p className="text-xs text-slate-400 dark:text-slate-500 uppercase tracking-wide font-bold mb-1 transition-colors">Selling Price (incl. GST)</p>
                    <p className="text-3xl font-black text-slate-900 dark:text-slate-100 transition-colors">₹{(previewProd.basePrice * (1 + previewProd.gstRate/100)).toFixed(0)}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 transition-colors">Base ₹{previewProd.basePrice} + {previewProd.gstRate}% GST</p>
                  </div>
                  <div className="text-right">
                    <StockBadge product={previewProd} size="lg"/>
                    <p className="text-2xl font-black text-slate-800 dark:text-slate-200 mt-1 transition-colors">{previewProd.stock} <span className="text-base text-slate-500 dark:text-slate-400 transition-colors">{previewProd.unit}</span></p>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[10px] text-slate-500 dark:text-slate-400 font-medium transition-colors">
                    <span>Min Alert: <b className="text-amber-600 dark:text-amber-500">{previewProd.minQuantity || 0}</b></span>
                    <span>Max Capacity: <b className="text-blue-600 dark:text-blue-500">{previewProd.maxQuantity || '—'}</b></span>
                    <span>Purchase: <b className="text-slate-700 dark:text-slate-300">₹{previewProd.purchasePrice || '—'}</b></span>
                  </div>
                  {(previewProd.maxQuantity||0) > 0 && (
                    <div className="h-2.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden transition-colors">
                      <div className={`h-full rounded-full transition-all ${previewProd.stock === 0 ? 'bg-red-400 dark:bg-red-500' : previewProd.stock <= previewProd.minQuantity ? 'bg-amber-400 dark:bg-amber-500' : 'bg-emerald-500 dark:bg-emerald-500'}`}
                        style={{ width: `${Math.min(100, (previewProd.stock/(previewProd.maxQuantity||1))*100)}%` }}/>
                    </div>
                  )}
                </div>
              </div>
              <div className="p-5 border-b border-slate-100 dark:border-slate-800 transition-colors">
                <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-3 transition-colors">Product Identity</p>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label:'SKU',      value: previewProd.sku      || '—' },
                    { label:'HSN Code', value: previewProd.hsnCode   || '—' },
                    { label:'Unit',     value: previewProd.altUnit ? `1 ${previewProd.altUnit} = ${previewProd.altFactor} ${previewProd.unit}` : previewProd.unit || '—' },
                    { label:'GST Rate', value: `${previewProd.gstRate}%` },
                  ].map(item => (
                    <div key={item.label} className="bg-slate-50 dark:bg-slate-800/50 rounded-xl px-3 py-2.5 border border-slate-100 dark:border-slate-800 transition-colors">
                      <p className="text-[9px] text-slate-400 dark:text-slate-500 uppercase tracking-wide font-bold transition-colors">{item.label}</p>
                      <p className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-0.5 font-mono transition-colors">{item.value}</p>
                    </div>
                  ))}
                </div>
              </div>
              <div className="p-5 border-b border-slate-100 dark:border-slate-800 transition-colors">
                <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-3 transition-colors">Barcode / EAN</p>
                <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-center transition-colors">
                  {previewProd.barcode || previewProd.sku ? (
                    <>
                      <EanBarcode value={previewProd.barcode || previewProd.sku} width={220} height={65}/>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 font-mono font-bold transition-colors">{previewProd.barcode || previewProd.sku}</p>
                      {previewProd.barcodeType && (
                        <span className="inline-block mt-1 text-[9px] bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 px-2 py-0.5 rounded-full font-bold transition-colors">{previewProd.barcodeType}</span>
                      )}
                    </>
                  ) : (
                    <div className="py-3 text-slate-400 dark:text-slate-500 transition-colors">
                      <Barcode size={32} className="mx-auto mb-2 opacity-30"/>
                      <p className="text-xs">No barcode assigned</p>
                      <p className="text-[10px] text-slate-300 dark:text-slate-600 mt-0.5">Go to Barcodes & Labels to generate one</p>
                    </div>
                  )}
                </div>
              </div>
              {(previewProd.batches || []).some(b => b.batchNo || b.expiryDate) && (
                <div className="p-5 border-b border-slate-100 dark:border-slate-800">
                  <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-3">Batch (upar wala pehle bikega)</p>
                  <table className="w-full text-xs text-slate-700 dark:text-slate-300"><tbody>{previewProd.batches.map(b => (
                    <tr key={b.id} className="border-t border-slate-100 dark:border-slate-800"><td className="py-1.5 font-bold">{b.batchNo || 'Bina batch'}</td><td className={b.expired ? 'text-red-600 dark:text-red-400 font-bold' : ''}>{b.expiryDate ? `${b.expired ? 'Expired' : 'Exp'} ${b.expiryDate.split('-').reverse().join('/')}` : '-'}</td><td>{b.locationName}</td><td className="text-right font-bold">{b.quantity} {previewProd.unit}</td></tr>
                  ))}</tbody></table>
                </div>
              )}
              <div className="p-5 border-b border-slate-100 dark:border-slate-800 transition-colors">
                <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-3 transition-colors">
                  Stock Locations ({previewProd.locations?.length || 0} locations)
                </p>
                {previewProd.locations?.length > 0 ? (
                  <div className="space-y-2">
                    {previewProd.locations.map((loc, i) => {
                      const pct = previewProd.stock > 0 ? Math.round((loc.quantity / previewProd.stock) * 100) : 0;
                      return (
                        <div key={i} className="bg-gradient-to-r from-indigo-50 to-blue-50 dark:from-indigo-900/20 dark:to-blue-900/20 rounded-xl px-4 py-3 border border-indigo-100 dark:border-indigo-800/50 transition-colors">
                          <div className="flex items-center justify-between mb-1.5">
                            <div className="flex items-center gap-2">
                              <div className="w-7 h-7 rounded-lg bg-indigo-100 dark:bg-indigo-800/50 flex items-center justify-center transition-colors">
                                <MapPin size={13} className="text-indigo-600 dark:text-indigo-400"/>
                              </div>
                              <div>
                                <p className="font-black text-indigo-900 dark:text-indigo-200 text-sm transition-colors">{loc.location?.name}</p>
                                {loc.location?.description && <p className="text-[10px] text-indigo-400 dark:text-indigo-500 transition-colors">{loc.location.description}</p>}
                              </div>
                            </div>
                            <div className="text-right">
                              <p className="text-xl font-black text-indigo-700 dark:text-indigo-300 transition-colors">{loc.quantity}</p>
                              <p className="text-[9px] text-indigo-400 dark:text-indigo-500 transition-colors">{pct}% of total</p>
                            </div>
                          </div>
                          <div className="h-1.5 bg-indigo-100 dark:bg-indigo-900/50 rounded-full overflow-hidden transition-colors">
                            <div className="h-full bg-indigo-400 dark:bg-indigo-500 rounded-full transition-all" style={{ width: `${pct}%` }}/>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 dark:text-slate-500 italic py-2 transition-colors">No locations assigned</p>
                )}
              </div>
              {previewProd.additionalInfo && Object.keys(previewProd.additionalInfo).length > 0 && (
                <div className="p-5 border-b border-slate-100 dark:border-slate-800 transition-colors">
                  <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-3 transition-colors">Specifications</p>
                  <div className="grid grid-cols-2 gap-2">
                    {Object.entries(previewProd.additionalInfo).map(([k,v]) => (
                      <div key={k} className="bg-slate-50 dark:bg-slate-800/50 rounded-lg px-3 py-2 border border-slate-100 dark:border-slate-800 transition-colors">
                        <p className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase transition-colors">{k}</p>
                        <p className="text-sm font-bold text-slate-800 dark:text-slate-200 transition-colors">{v}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="p-5">
                <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-3 transition-colors">Stock History</p>
                {ledgerLoading ? (
                  <div className="flex items-center gap-2 text-slate-400 dark:text-slate-500 py-4 transition-colors">
                    <div className="w-4 h-4 border-2 border-slate-200 dark:border-slate-700 border-t-slate-400 dark:border-t-slate-400 rounded-full animate-spin"/>
                    <span className="text-xs">Loading history...</span>
                  </div>
                ) : ledgerData.length === 0 ? (
                  <p className="text-xs text-slate-400 dark:text-slate-500 italic py-2 transition-colors">No stock history yet</p>
                ) : (
                  <div className="space-y-1.5 max-h-64 overflow-y-auto custom-scrollbar">
                    {ledgerData.map((entry, i) => (
                      <div key={i} className="flex items-start gap-3 p-2.5 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-100 dark:border-slate-800 transition-colors">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 text-xs font-black transition-colors
                          ${entry.changeQty > 0 ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400' : entry.changeQty < 0 ? 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}>
                          {entry.changeQty > 0 ? `+${entry.changeQty}` : entry.changeQty}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className={`text-[10px] font-black px-2 py-0.5 rounded-full transition-colors
                              ${entry.type==='SALE' ? 'bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-400' : entry.type==='INITIAL'||entry.type==='IMPORT' ? 'bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-400' : 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-400'}`}>
                              {entry.type}
                            </span>
                            <span className="text-[9px] text-slate-400 dark:text-slate-500 flex-shrink-0 transition-colors">
                              {new Date(entry.createdAt).toLocaleDateString('en-IN', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' })}
                            </span>
                          </div>
                          {entry.description && <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate transition-colors">{entry.description}</p>}
                          <p className="text-[9px] text-slate-400 dark:text-slate-500 mt-0.5 transition-colors">Stock after: <b className="text-slate-600 dark:text-slate-300 transition-colors">{entry.newStock}</b></p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/70 flex items-center justify-center p-4 z-50 backdrop-blur-sm transition-colors">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col transition-colors">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-800/50 rounded-t-xl transition-colors">
              <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 transition-colors">{editingId ? 'Edit Product' : 'Add New Product'}</h2>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 dark:text-slate-500 hover:text-red-500 dark:hover:text-red-400 transition-colors"><X size={24}/></button>
            </div>
            <form onSubmit={handleSubmit} className="overflow-y-auto p-6 flex-1 custom-scrollbar space-y-8 bg-white dark:bg-slate-900 transition-colors">
              <div>
                <h3 className="text-md font-semibold text-blue-800 dark:text-blue-400 mb-3 border-b border-slate-200 dark:border-slate-800 pb-2 transition-colors">1. Basic Information & Pricing</h3>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1 transition-colors">Product Name *</label>
                    <input type="text" required value={formData.name} onChange={e => setFormData({...formData, name:e.target.value})} className={ic} placeholder="e.g. Copper Wire 2.5mm"/>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1 transition-colors">Brand</label>
                    <input type="text" value={formData.brand} onChange={e => setFormData({...formData, brand:e.target.value})} className={ic} placeholder="e.g. Havells"/>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Category</label>
                    <input type="text" aria-label="Category" list="category-hints" value={formData.category} onChange={e => setFormData({...formData, category:e.target.value})} className={ic} placeholder="Plumbing, Paint, Fasteners…"/>
                    <datalist id="category-hints">{[...new Set(products.map(p => p.category).filter(Boolean))].map(c => <option key={c} value={c}/>)}</datalist>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1 transition-colors">SKU</label>
                    <input type="text" value={formData.sku} onChange={e => setFormData({...formData, sku:e.target.value})} className={ic}/>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1 transition-colors">HSN Code</label>
                    <input type="text" value={formData.hsnCode} onChange={e => { const h = HARDWARE_HSN.find(x => x[1] === e.target.value); setFormData({...formData, hsnCode:e.target.value, ...(h && !editingId && { gstRate: String(h[2]) })}); }} list="hsn-hints" aria-label="HSN Code" placeholder="Code ya cheez ka naam" className={ic}/>
                    <datalist id="hsn-hints">{HARDWARE_HSN.map(([n, h, g]) => <option key={h} value={h}>{n} · {g}%</option>)}</datalist>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{HARDWARE_HSN.find(x => x[1] === String(formData.hsnCode).slice(0, 4))?.[0] || ''}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1 transition-colors">Purchase Price *</label>
                    <input type="number" min="0" step="any" aria-label="Purchase price" onWheel={disableWheel} onKeyDown={blockNeg} required value={formData.purchasePrice} onChange={e => setFormData({...formData, purchasePrice:e.target.value})} className={ic}/>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1 transition-colors">Base Price *</label>
                    <input type="number" min="0" step="any" aria-label="Base price" onWheel={disableWheel} onKeyDown={blockNeg} required value={formData.basePrice} onChange={e => { setFinalPrice(null); setFormData({...formData, basePrice:e.target.value}); }} className={ic}/>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1 transition-colors">GST Rate *</label>
                    <select value={formData.gstRate} onChange={e => setFormData({...formData, gstRate:e.target.value, ...(finalPrice ? { basePrice: priceWithoutGst(finalPrice, e.target.value) } : {})})} className={ic}>
                      {gstRateOptions(formData.gstRate).map(r => <option key={r} value={r}>{r}%{isOldGstRate(r) ? ' (purana)' : ''}</option>)}
                    </select>
                    {taxedOnMrp(formData.hsnCode) && <p className="text-[11px] text-red-600 dark:text-red-400 mt-1">Is HSN (pan masala / tambaku) par GST chhapi MRP par lagta hai (rule 31D). Ye app bikri ke daam par lagata hai: CA se poochhe bina is maal ka tax bill na banayein.</p>}
                    {isOldGstRate(formData.gstRate) && <p className="text-[11px] text-red-600 dark:text-red-400 mt-1">Ye slab Sept 2025 me badal chuka hai. CA se naya rate pakka karein.</p>}</div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Customer price (GST ke saath)</label>
                    <input type="number" min="0" step="any" onWheel={disableWheel} onKeyDown={blockNeg} aria-label="Customer price"
                      value={finalPrice ?? (formData.basePrice ? calcFinal() : '')}
                      onChange={e => { setFinalPrice(e.target.value); setFormData({...formData, basePrice: e.target.value ? priceWithoutGst(e.target.value, formData.gstRate) : ''}); }} className={ic}/>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{(getUser().gstMode ?? 'REGULAR') === 'REGULAR' ? 'Ye likhne par bina GST wala price apne aap banega.' : 'Aapki dukaan bill par GST nahi le sakti, isliye customer Base Price hi dega.'}</p>
                  </div>
                  {Number(formData.basePrice) > 0 && Number(formData.basePrice) < Number(formData.purchasePrice) && (
                    <p className="md:col-span-2 self-center text-sm font-bold text-red-600 dark:text-red-400">Sale price kharid daam se kam hai, har piece par nuksan hoga.</p>
                  )}
                </div>
              </div>
              <div className="bg-amber-50 dark:bg-amber-900/10 p-4 rounded-xl border border-amber-200 dark:border-amber-800/50 transition-colors">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-md font-bold text-amber-800 dark:text-amber-500 flex items-center gap-2 transition-colors"><MapPin size={18}/> 2. Locations & Stock</h3>
                  <button type="button" onClick={() => setLocations([...locations, {isExisting:false,locationId:'',name:'',description:'',quantity:''}])} className="text-amber-700 dark:text-amber-400 bg-amber-100 dark:bg-amber-900/30 hover:bg-amber-200 dark:hover:bg-amber-900/50 px-3 py-1.5 rounded-md text-sm font-semibold flex items-center gap-1 transition-colors">
                    <Plus size={16}/> Add Location
                  </button>
                </div>
                {locations.map((loc, idx) => (
                  <div key={idx} className="flex flex-col md:flex-row gap-3 mb-4 items-start md:items-end border-b border-amber-200 dark:border-amber-800/50 pb-3 transition-colors">
                    <div className="w-full md:w-1/4">
                      <label className="block text-xs font-semibold text-amber-900 dark:text-amber-400 mb-1 transition-colors">Type</label>
                      <select value={loc.isExisting} onChange={e => {
                        const val = e.target.value === 'true';
                        const nl = [...locations]; nl[idx].isExisting = val;
                        if (val && availableLocations.length) nl[idx].locationId = availableLocations[0].id;
                        setLocations(nl);
                      }} className="w-full p-2 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-amber-300 dark:border-amber-700/50 rounded outline-none text-sm transition-colors">
                        <option value={false}>New Location</option>
                        {availableLocations.length > 0 && <option value={true}>Existing</option>}
                      </select>
                    </div>
                    <div className="flex-1 w-full">
                      {loc.isExisting ? (
                        <div>
                          <label className="block text-xs font-semibold text-amber-900 dark:text-amber-400 mb-1 transition-colors">Choose</label>
                          <select required value={loc.locationId} onChange={e => { const nl=[...locations]; nl[idx].locationId=e.target.value; setLocations(nl); }} className="w-full p-2 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-amber-300 dark:border-amber-700/50 rounded outline-none transition-colors">
                            {availableLocations.map(l => <option key={l.id} value={l.id}>{placeName(l, availableLocations)}{l.description ? ` (${l.description})`:''}</option>)}
                          </select>
                        </div>
                      ) : (
                        <div className="flex gap-2">
                          <div className="flex-1"><label className="block text-xs font-semibold text-amber-900 dark:text-amber-400 mb-1 transition-colors">Name *</label>
                            <input type="text" required value={loc.name} onChange={e => { const nl=[...locations]; nl[idx].name=e.target.value; setLocations(nl); }} className="w-full p-2 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-amber-300 dark:border-amber-700/50 rounded outline-none transition-colors" placeholder="e.g. Rack A"/>
                          </div>
                          <div className="flex-1"><label className="block text-xs font-semibold text-amber-900 dark:text-amber-400 mb-1 transition-colors">Warehouse</label>
                            <input type="text" value={loc.description} onChange={e => { const nl=[...locations]; nl[idx].description=e.target.value; setLocations(nl); }} className="w-full p-2 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-amber-300 dark:border-amber-700/50 rounded outline-none transition-colors" placeholder="e.g. Main Godown"/>
                          </div>
                        </div>
                      )}
                    </div>
                    <div className="w-full md:w-28"><label className="block text-xs font-semibold text-amber-900 dark:text-amber-400 mb-1 transition-colors">Qty *</label>
                      <input type="number" min="0" step="any" onWheel={disableWheel} onKeyDown={blockNeg} required value={loc.quantity} onChange={e => { const nl=[...locations]; nl[idx].quantity=e.target.value; setLocations(nl); }} className="w-full p-2 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-amber-300 dark:border-amber-700/50 rounded outline-none transition-colors"/>
                    </div>
                    {locations.length > 1 && (
                      <button type="button" onClick={() => setLocations(locations.filter((_,i) => i!==idx))} className="p-2.5 text-red-500 dark:text-red-400 bg-white dark:bg-slate-800 border border-red-200 dark:border-red-800/50 rounded hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"><Trash2 size={16}/></button>
                    )}
                  </div>
                ))}
                <div className="mt-3 pt-3 border-t border-amber-200 dark:border-amber-800/50 flex gap-4 flex-wrap items-end justify-between transition-colors">
                  <div className="flex gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1 transition-colors">Min Qty Alert</label>
                      <input type="number" min="0" step="any" onWheel={disableWheel} onKeyDown={blockNeg} value={formData.minQuantity} onChange={e => setFormData({...formData, minQuantity:e.target.value})} className="w-24 p-1.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded text-sm transition-colors"/>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1 transition-colors">Max Capacity</label>
                      <input type="number" min="0" step="any" onWheel={disableWheel} onKeyDown={blockNeg} value={formData.maxQuantity} onChange={e => setFormData({...formData, maxQuantity:e.target.value})} className="w-24 p-1.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded text-sm transition-colors"/>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1 transition-colors">Unit</label>
                      <select aria-label="Unit" value={formData.unit} onChange={e => setFormData({...formData, unit:e.target.value})} className="w-24 p-1.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded text-sm outline-none transition-colors">
                        {[...new Set([...UNITS, formData.unit])].filter(Boolean).map(u => <option key={u}>{u}</option>)}
                      </select>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-medium text-amber-800 dark:text-amber-500 transition-colors">Total Stock: </span>
                    <span className="text-2xl font-black text-amber-700 dark:text-amber-400 transition-colors">{Math.round(locations.reduce((s,l)=>s+Number(l.quantity||0),0)*1000)/1000} {formData.unit}</span>
                  </div>
                </div>
                {!formData.trackSerial && <div className="mt-3 pt-3 border-t border-amber-200 dark:border-amber-800/50 text-sm text-slate-700 dark:text-slate-200">
                  <p className="font-bold mb-2">Bada unit <span className="font-normal text-xs text-slate-500 dark:text-slate-400">(box, bundle ya poori length me bhi aata ya bikta ho to)</span></p>
                  <div className="flex flex-wrap items-end gap-3">
                    <label className="text-xs font-medium">1<select aria-label="Bada unit" value={formData.altUnit} onChange={e => setFormData({...formData, altUnit:e.target.value, ...(!e.target.value && { altFactor:'', altPrice:'' })})} className="ml-2 p-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-sm"><option value="">Nahi hai</option>{[...new Set([...UNITS, formData.altUnit])].filter(u => u && u !== formData.unit).map(u => <option key={u}>{u}</option>)}</select></label>
                    {formData.altUnit && <>
                      <label className="text-xs font-medium">= <input type="number" min="0" step="any" required aria-label="Kitne chhote unit" onWheel={disableWheel} onKeyDown={blockNeg} value={formData.altFactor} onChange={e => setFormData({...formData, altFactor:e.target.value})} className="w-24 mx-1 p-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-sm"/> {formData.unit}</label>
                      <label className="text-xs font-medium">1 {formData.altUnit} ka rate, bina GST <input type="number" min="0" step="any" aria-label="Bade unit ka rate" onWheel={disableWheel} onKeyDown={blockNeg} placeholder={Number(formData.altFactor) > 0 ? String(Math.round(Number(formData.basePrice || 0) * formData.altFactor * 100) / 100) : ''} value={formData.altPrice} onChange={e => setFormData({...formData, altPrice:e.target.value})} className="w-28 ml-1 p-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-sm"/></label>
                    </>}
                  </div>
                  {formData.altUnit && <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">Stock, min qty aur upar ke daam {formData.unit} me likhein. {formData.altUnit} ka rate khaali chhodein to hisaab se lagega.</p>}
                </div>}
              </div>
              <div className="bg-indigo-50 dark:bg-indigo-900/10 p-4 rounded-xl border border-indigo-200 dark:border-indigo-800/50">
                <h3 className="text-md font-bold text-indigo-900 dark:text-indigo-300 mb-3">Expiry aur order ki jaankari (optional)</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {[['expiry','Expiry date','date',''],['batch','Batch no.','text','B-102'],['mrp','MRP (₹)','number','120'],['leadDays','Maal aane me din','number','5']].map(([k,label,type,ph]) => (
                    <label key={k} className="text-xs font-medium text-slate-600 dark:text-slate-300">{label}
                      <input type={type} min={type === 'number' ? '0' : undefined} step={k === 'mrp' ? 'any' : undefined} placeholder={ph} value={meta[k] ?? ''} onChange={e => setMeta({...meta, [k]: e.target.value})} className="mt-1 w-full p-2 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded text-sm outline-none dark:[color-scheme:dark]"/>
                    </label>
                  ))}
                </div>
                {editingId && new Set((products.find(p => p.id === editingId)?.batches || []).map(b => `${b.batchNo}|${b.expiryDate}`)).size > 1 && <p className="text-xs text-amber-700 dark:text-amber-400 mt-2">Is product ke kai batch hain. Expiry aur batch yahan se nahi badlenge; upar "Dekhein" me batch list hai.</p>}
                <label className="flex items-center gap-2 mt-3 text-sm font-medium text-slate-700 dark:text-slate-200"><input type="checkbox" checked={!!formData.trackSerial} onChange={e => setFormData({ ...formData, trackSerial: e.target.checked })}/> Har piece ka serial / IMEI number hai (mobile, TV…)</label>
                {formData.trackSerial && <label className="block mt-2 text-xs font-medium text-slate-600 dark:text-slate-300">Naye serial number, ek line me ek<textarea rows={3} aria-label="Serial numbers" value={serialText} onChange={e => setSerialText(e.target.value)} className="mt-1 w-full p-2 font-mono text-sm rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 outline-none"/></label>}
                {Number(meta.mrp) > 0 && Number(calcFinal()) > Number(meta.mrp) && <p className="text-xs font-bold text-red-600 dark:text-red-400 mt-2">Customer price MRP se zyada hai.</p>}
              </div>
              <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-200 dark:border-slate-700 transition-colors">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-md font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 transition-colors"><ListPlus size={18}/> 3. Extra Specifications</h3>
                  <button type="button" onClick={() => setAdditionalDetails([...additionalDetails, {key:'',value:''}])} className="text-indigo-600 dark:text-indigo-400 bg-indigo-100 dark:bg-indigo-900/30 hover:bg-indigo-200 dark:hover:bg-indigo-900/50 px-3 py-1.5 rounded-md text-sm font-semibold flex items-center gap-1 transition-colors">
                    <Plus size={16}/> Add
                  </button>
                </div>
                {additionalDetails.map((d,idx) => (
                  <div key={idx} className="flex gap-3 mb-3 items-center">
                    <input type="text" value={d.key} onChange={e => { const nd=[...additionalDetails]; nd[idx].key=e.target.value; setAdditionalDetails(nd); }} className="w-1/3 p-2 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:ring-2 focus:ring-indigo-400 dark:focus:ring-indigo-500 outline-none text-sm transition-colors" placeholder="Color, RAM, Length..."/>
                    <input type="text" value={d.value} onChange={e => { const nd=[...additionalDetails]; nd[idx].value=e.target.value; setAdditionalDetails(nd); }} className="flex-1 p-2 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:ring-2 focus:ring-indigo-400 dark:focus:ring-indigo-500 outline-none text-sm transition-colors" placeholder="Red, 8GB, 100m..."/>
                    {additionalDetails.length > 1 && (
                      <button type="button" onClick={() => setAdditionalDetails(additionalDetails.filter((_,i)=>i!==idx))} className="p-2 text-red-500 dark:text-red-400 bg-white dark:bg-slate-900 border border-red-200 dark:border-red-800/50 rounded hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"><Trash2 size={16}/></button>
                    )}
                  </div>
                ))}
              </div>
            </form>
            <div className="p-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 rounded-b-xl flex justify-end gap-3 transition-colors">
              <button type="button" onClick={() => setIsModalOpen(false)} className="px-5 py-2.5 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg font-medium transition-colors">Cancel</button>
              <button onClick={handleSubmit} className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium shadow-sm flex items-center gap-2 transition-colors">
                <Package size={18}/> {editingId ? 'Update Product' : 'Save Product'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Inventory;