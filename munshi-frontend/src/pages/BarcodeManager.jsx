import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Search, Printer, Download, RefreshCw, QrCode, Barcode, X, Check, ChevronDown, Package, AlertCircle, ScanLine, Copy, Camera } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';
import { toList } from '../utils/list';
import { priceWithGst } from '../utils/gst';
import { readStockMeta } from '../utils/stockMeta';
import BarcodeScanner from '../components/BarcodeScanner';

const EAN13Barcode = ({ value, width = 200, height = 80, showText = true }) => {
  const EAN13_PATTERNS = {
    L: ['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'],
    G: ['0100111','0110011','0011011','0100001','0011101','0111001','0000101','0010001','0001001','0010111'],
    R: ['1110010','1100110','1101100','1000010','1011100','1001110','1010000','1000100','1001000','1110100'],
  };
  const FIRST_DIGIT_PARITY = ['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];

  if (!value || value.length !== 13) {
    return <div className="text-red-500 text-xs">Invalid EAN-13</div>;
  }

  const firstDigit  = parseInt(value[0]);
  const leftDigits  = value.slice(1, 7);
  const rightDigits = value.slice(7, 13);
  const parity      = FIRST_DIGIT_PARITY[firstDigit];

  let bars = [];
  bars.push({ type: 'guard', bits: '101' });
  leftDigits.split('').forEach((d, i) => {
    const side = parity[i];
    bars.push({ type: 'data', bits: EAN13_PATTERNS[side][parseInt(d)], digit: d });
  });
  bars.push({ type: 'guard', bits: '01010' });
  rightDigits.split('').forEach(d => {
    bars.push({ type: 'data', bits: EAN13_PATTERNS['R'][parseInt(d)], digit: d });
  });
  bars.push({ type: 'guard', bits: '101' });

  const totalModules = 3 + 6*7 + 5 + 6*7 + 3;
  const moduleWidth  = (width - 20) / totalModules;
  const barHeight    = showText ? height - 18 : height - 4;
  const guardExtra   = showText ? 6 : 3;

  let rects = [];
  let x = 10;

  bars.forEach(bar => {
    const isGuard = bar.type === 'guard';
    const h = isGuard ? barHeight + guardExtra : barHeight;
    bar.bits.split('').forEach(bit => {
      if (bit === '1') {
        rects.push({ x, y: 2, width: moduleWidth, height: h });
      }
      x += moduleWidth;
    });
  });

  let digitX = 10;
  const digitPositions = [];
  digitPositions.push({ x: 2, digit: value[0] });
  digitX += 3 * moduleWidth;
  for (let i = 0; i < 6; i++) {
    digitPositions.push({ x: digitX + 3.5 * moduleWidth, digit: leftDigits[i] });
    digitX += 7 * moduleWidth;
  }
  digitX += 5 * moduleWidth;
  for (let i = 0; i < 6; i++) {
    digitPositions.push({ x: digitX + 3.5 * moduleWidth, digit: rightDigits[i] });
    digitX += 7 * moduleWidth;
  }

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} xmlns="http://www.w3.org/2000/svg">
      <rect width={width} height={height} fill="white"/>
      {rects.map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.width} height={r.height} fill="black"/>
      ))}
      {showText && digitPositions.map((d, i) => (
        <text key={i} x={d.x} y={height - 3} textAnchor="middle" fontSize="8" fontFamily="monospace" fill="black">
          {d.digit}
        </text>
      ))}
    </svg>
  );
};

const QRCodeDisplay = ({ value, size = 100 }) => {
  const ref = useRef(null);

  useEffect(() => {
    if (!value || !ref.current) return;
    const render = () => {
      if (!ref.current) return;
      ref.current.innerHTML = '';
      try {
        new window.QRCode(ref.current, {
          text: value, width: size, height: size,
          colorDark: '#000000', colorLight: '#ffffff',
          correctLevel: window.QRCode?.CorrectLevel?.M || 1,
        });
      } catch {}
    };
    if (window.QRCode) { render(); return; }
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
    s.onload = render;
    document.head.appendChild(s);
  }, [value, size]);

  return <div ref={ref} style={{ width: size, height: size }} />;
};

const BarcodeLabel = ({ product, barcodeType = 'EAN13', copies = 1, firmName = '' }) => {
  const labels = Array.from({ length: copies });
  return (
    <>
      {labels.map((_, i) => (
        <div key={i} className="barcode-label border border-dashed border-gray-300 p-2 m-1 inline-flex flex-col items-center bg-white" style={{ width: 200, minHeight: 120, pageBreakInside: 'avoid' }}>
          <p className="text-[9px] font-bold text-gray-700 text-center leading-tight truncate w-full">
            {firmName}
          </p>
          <p className="text-[10px] font-black text-gray-900 text-center leading-tight mt-0.5 truncate w-full">
            {product.name}
          </p>
          {product.brand && (
            <p className="text-[8px] text-gray-500 text-center">{product.brand}</p>
          )}
          <div className="my-1 flex flex-col items-center gap-1">
            {(barcodeType === 'EAN13' || barcodeType === 'BOTH') && product.barcode && (
              <EAN13Barcode value={product.barcode} width={180} height={60} showText={true} />
            )}
            {(barcodeType === 'QR' || barcodeType === 'BOTH') && (
              <QRCodeDisplay value={`MUNSHI:${product.barcode || product.sku}:${product.id}`} size={80} />
            )}
          </div>
          <div className="flex justify-between w-full mt-0.5">
            <span className="text-[8px] text-gray-500">SKU: {product.sku || '—'}</span>
            <span className="text-[10px] font-black text-gray-900">₹{(readStockMeta(product).mrp || priceWithGst(product.basePrice, product.gstRate)).toFixed(2)}</span>
          </div>
          <p className="text-[7px] text-gray-500">{readStockMeta(product).mrp ? 'MRP incl. of all taxes' : `Price incl. ${product.gstRate}% GST`}{readStockMeta(product).expiry ? ` · Exp ${readStockMeta(product).expiry.split('-').reverse().join('/')}` : ''}</p>
        </div>
      ))}
    </>
  );
};
const BarcodeManager = () => {
  const [products,       setProducts]       = useState([]);
  const [filtered,       setFiltered]       = useState([]);
  const [searchTerm,     setSearchTerm]     = useState('');
  const [selected,       setSelected]       = useState(new Set());
  const [isLoading,      setIsLoading]      = useState(true);
  const [barcodeType,    setBarcodeType]    = useState('EAN13');
  const [copies,         setCopies]         = useState(1);
  const [previewProduct, setPreviewProduct] = useState(null);
  const [scannerMode,    setScannerMode]    = useState(false);
  const [scanInput,      setScanInput]      = useState('');
  const [cameraOpen,     setCameraOpen]     = useState(false);
  const [scanResult,     setScanResult]     = useState(null);
  const [firmName,       setFirmName]       = useState('');
  const [regenerating,   setRegenerating]   = useState(null);
  const scanRef = useRef(null);
  const printRef = useRef(null);

  useEffect(() => {
    fetchProducts();
    const user = JSON.parse(localStorage.getItem('munshi_user') || '{}');
    setFirmName(user.firmName || 'munshiPro Store');
  }, []);

  useEffect(() => {
    const q = searchTerm.toLowerCase();
    setFiltered(products.filter(p =>
      p.name.toLowerCase().includes(q) ||
      (p.sku     && p.sku.toLowerCase().includes(q)) ||
      (p.barcode && p.barcode.includes(q)) ||
      (p.brand   && p.brand.toLowerCase().includes(q))
    ));
  }, [searchTerm, products]);

  useEffect(() => {
    if (scannerMode && scanRef.current) scanRef.current.focus();
  }, [scannerMode]);

  const fetchProducts = async () => {
    setIsLoading(true);
    try {
      const res = await api.get('/products');
      setProducts(toList(res.data, 'products'));
      setFiltered(toList(res.data, 'products'));
    } catch { toast.error('Failed to load products'); }
    finally  { setIsLoading(false); }
  };

  const toggleSelect = (id) => {
    setSelected(prev => {
      const s = new Set(prev);
      s.has(id) ? s.delete(id) : s.add(id);
      return s;
    });
  };

  const selectAll = () => {
    setSelected(new Set(filtered.map(p => p.id)));
  };

  const clearSelection = () => setSelected(new Set());

  const handlePrint = () => {
    const ids = selected.size > 0 ? [...selected] : (previewProduct ? [previewProduct.id] : []);
    if (ids.length === 0) { toast.error('Select at least one product'); return; }
    window.print();
  };

  const handleScanInput = async (e) => {
    if (e.key !== 'Enter') return;
    const code = scanInput.trim();
    if (!code) return;
    setScanInput('');
    try {
      const res = await api.get(`/products/barcode/${encodeURIComponent(code)}`);
      setScanResult(res.data);
      toast.success(`Found: ${res.data.name}`);
    } catch {
      // Try SKU lookup
      try {
        const res2 = await api.get(`/products/sku/${encodeURIComponent(code)}`);
        setScanResult(res2.data);
        toast.success(`Found: ${res2.data.name}`);
      } catch {
        setScanResult(null);
        toast.error(`No product found for: ${code}`);
      }
    }
  };

  const handleCameraScan = async (code) => {
    if (!code?.trim()) return;
    try {
      let product;
      try {
        const res = await api.get(`/products/barcode/${encodeURIComponent(code.trim())}`);
        product = res.data;
      } catch {
        const res = await api.get(`/products/sku/${encodeURIComponent(code.trim())}`);
        product = res.data;
      }
      setScanResult(product);
      toast.success(`📷 Found: ${product.name}`);
    } catch {
      setScanResult(null);
      toast.error(`❌ Not found: ${code}`);
    }
  };

  const handleRegenerate = async (productId) => {
    setRegenerating(productId);
    try {
      await api.post(`/products/${productId}/regenerate-barcode`);
      toast.success('Barcode regenerated!');
      fetchProducts();
    } catch { toast.error('Failed to regenerate barcode'); }
    finally  { setRegenerating(null); }
  };

  const copyBarcode = (barcode) => {
    navigator.clipboard.writeText(barcode);
    toast.success('Barcode copied!');
  };

  const selectedProducts = products.filter(p => selected.has(p.id));
  const lowStockCount = products.filter(p => p.stock <= p.minQuantity && p.minQuantity > 0).length;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 dark:from-slate-900 dark:to-slate-800 p-4">
      <style>{`
        @media print {
          body * { visibility: hidden; }
          #print-area, #print-area * { visibility: visible; }
          #print-area { position: fixed; top: 0; left: 0; width: 100%; }
          .barcode-label { border: 1px solid #ccc !important; }
          .no-print { display: none !important; }
        }
      `}</style>
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-6 no-print">
        <div>
          <h1 className="text-2xl font-black text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <span className="text-3xl">🏷️</span> Barcode Manager
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">Generate, print & scan product barcodes</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {lowStockCount > 0 && (
            <div className="flex items-center gap-1.5 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 px-3 py-1.5 rounded-lg text-sm font-semibold">
              <AlertCircle size={14}/> {lowStockCount} Low Stock
            </div>
          )}
          <button onClick={() => { setScannerMode(!scannerMode); setScanResult(null); }} className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-bold transition-all ${scannerMode ? 'bg-green-600 text-white' : 'bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'}`}>
            <ScanLine size={16}/> {scannerMode ? 'USB Mode ON' : 'USB/Type Test'}
          </button>
          <button onClick={() => setCameraOpen(true)} className="flex items-center gap-1.5 bg-blue-600 text-white px-3 py-2 rounded-lg text-sm font-bold hover:bg-blue-700 transition-all">
            <Camera size={16}/> 📷 Camera Test
          </button>
          <button onClick={fetchProducts} className="flex items-center gap-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 px-3 py-2 rounded-lg text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700">
            <RefreshCw size={16}/> Refresh
          </button>
        </div>
      </div>
      {scannerMode && (
        <div className="bg-green-50 dark:bg-green-900/20 border-2 border-green-300 dark:border-green-800 rounded-2xl p-4 mb-4 no-print">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-3 h-3 bg-green-500 rounded-full animate-pulse"/>
            <span className="font-bold text-green-800 dark:text-green-400">Scanner Active — Scan a barcode or type a code and press Enter</span>
          </div>
          <input ref={scanRef} value={scanInput} onChange={e => setScanInput(e.target.value)} onKeyDown={handleScanInput} placeholder="Scan barcode or type SKU/EAN-13..." className="w-full px-4 py-3 border-2 border-green-400 dark:border-green-600 rounded-xl text-lg font-mono focus:outline-none focus:ring-2 focus:ring-green-500 bg-white dark:bg-slate-900 dark:text-slate-100" autoFocus />
          {scanResult && (
            <div className="mt-3 bg-white dark:bg-slate-800 rounded-xl p-3 border border-green-200 dark:border-green-800 flex items-center gap-4">
              <div className="w-12 h-12 bg-green-100 dark:bg-green-900/40 rounded-xl flex items-center justify-center text-2xl">📦</div>
              <div className="flex-1">
                <p className="font-black text-slate-800 dark:text-slate-100">{scanResult.name}</p>
                <p className="text-sm text-slate-500 dark:text-slate-400">SKU: {scanResult.sku} | Stock: {scanResult.stock} {scanResult.unit}</p>
              </div>
              <div className="text-right">
                <p className="text-xl font-black text-green-700 dark:text-green-400">₹{Number(scanResult.basePrice).toFixed(2)}</p>
                <p className="text-xs text-slate-400 dark:text-slate-500">+{scanResult.gstRate}% GST</p>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 mb-4 no-print">
        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
          <div className="relative flex-1 max-w-sm">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500"/>
            <input value={searchTerm} onChange={e => setSearchTerm(e.target.value)} placeholder="Search by name, SKU, barcode..." className="w-full pl-9 pr-4 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 outline-none"/>
          </div>
          <div className="flex gap-2 flex-wrap items-center">
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 rounded-lg p-1">
              {['EAN13','QR','BOTH'].map(type => (
                <button key={type} onClick={() => setBarcodeType(type)} className={`px-3 py-1 rounded-md text-xs font-bold transition-all ${barcodeType === type ? 'bg-blue-600 text-white shadow' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'}`}>
                  {type === 'EAN13' ? '▌▌ EAN-13' : type === 'QR' ? '⊞ QR' : '▌⊞ Both'}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5 border border-slate-300 dark:border-slate-600 rounded-lg px-2 py-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">Copies:</span>
              <button onClick={() => setCopies(Math.max(1, copies-1))} className="w-5 h-5 rounded bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold flex items-center justify-center hover:bg-slate-300 dark:hover:bg-slate-600">−</button>
              <span className="text-sm font-bold w-5 text-center text-slate-800 dark:text-slate-100">{copies}</span>
              <button onClick={() => setCopies(Math.min(20, copies+1))} className="w-5 h-5 rounded bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold flex items-center justify-center hover:bg-slate-300 dark:hover:bg-slate-600">+</button>
            </div>
            <button onClick={selected.size === filtered.length ? clearSelection : selectAll} className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 px-2 py-1 border border-blue-200 dark:border-blue-800 rounded-lg">
              {selected.size === filtered.length ? 'Deselect All' : 'Select All'}
            </button>
            <button onClick={handlePrint} disabled={selected.size === 0} className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold transition-all ${selected.size > 0 ? 'bg-blue-600 text-white hover:bg-blue-700 shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'}`}>
              <Printer size={15}/>
              Print {selected.size > 0 ? `(${selected.size})` : ''}
            </button>
          </div>
        </div>
        {selected.size > 0 && (
          <div className="mt-2 text-xs text-blue-600 dark:text-blue-400 font-semibold">
            {selected.size} product{selected.size > 1 ? 's' : ''} selected — {selected.size * copies} label{selected.size * copies > 1 ? 's' : ''} will print
          </div>
        )}
      </div>
      <div className="flex gap-4">
        <div className="flex-1 no-print">
          {isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="bg-white dark:bg-slate-900 rounded-2xl p-4 animate-pulse">
                  <div className="h-4 bg-slate-200 dark:bg-slate-700 rounded mb-2 w-3/4"/>
                  <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded mb-3 w-1/2"/>
                  <div className="h-16 bg-slate-100 dark:bg-slate-800 rounded"/>
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-12 text-center border border-slate-200 dark:border-slate-700">
              <Package size={48} className="mx-auto text-slate-300 dark:text-slate-600 mb-3"/>
              <p className="text-slate-500 dark:text-slate-400 font-semibold">No products found</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filtered.map(product => {
                const isSelected = selected.has(product.id);
                const isLowStock = product.stock <= product.minQuantity && product.minQuantity > 0;
                return (
                  <div key={product.id} onClick={() => toggleSelect(product.id)} className={`bg-white dark:bg-slate-900 rounded-2xl border-2 p-4 cursor-pointer transition-all hover:shadow-md relative ${isSelected ? 'border-blue-500 shadow-md bg-blue-50 dark:bg-blue-900/20' : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-500'}`}>
                    {isSelected && (
                      <div className="absolute top-2 right-2 w-6 h-6 bg-blue-600 rounded-full flex items-center justify-center"><Check size={14} className="text-white"/></div>
                    )}
                    {isLowStock && (
                      <div className="absolute top-2 left-2 bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-400 text-[9px] font-black px-1.5 py-0.5 rounded-full">LOW STOCK</div>
                    )}

                    <div className="mt-3">
                      <h3 className="font-black text-slate-800 dark:text-slate-100 text-sm leading-tight">{product.name}</h3>
                      {product.brand && <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">{product.brand}</p>}
                      <div className="flex items-center gap-1 mt-2">
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded font-mono">
                          {product.sku || 'No SKU'}
                        </span>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500">
                          Stock: <span className={`font-bold ${isLowStock ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400'}`}>{product.stock}</span>
                        </span>
                      </div>
                      {product.barcode && (barcodeType === 'EAN13' || barcodeType === 'BOTH') && (
                        <div className="mt-2 overflow-hidden">
                          <EAN13Barcode value={product.barcode} width={160} height={40} showText={false}/>
                          <div className="flex items-center justify-between mt-1">
                            <span className="text-[9px] font-mono text-slate-400 dark:text-slate-500">{product.barcode}</span>
                            <button onClick={e => { e.stopPropagation(); copyBarcode(product.barcode); }} className="text-slate-400 dark:text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 p-0.5">
                              <Copy size={10}/>
                            </button>
                          </div>
                        </div>
                      )}
                      <div className="flex gap-2 mt-3">
                        <button onClick={e => { e.stopPropagation(); setPreviewProduct(product); }} className="flex-1 text-xs border border-slate-300 dark:border-slate-600 rounded-lg py-1.5 font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">Preview</button>
                        <button onClick={e => { e.stopPropagation(); handleRegenerate(product.id); }} disabled={regenerating === product.id} className="text-xs border border-orange-300 dark:border-orange-700 text-orange-600 dark:text-orange-400 rounded-lg px-2 py-1.5 font-semibold hover:bg-orange-50 dark:hover:bg-orange-900/20 disabled:opacity-50">
                          {regenerating === product.id ? '...' : '↺'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        {previewProduct && (
          <div className="w-72 flex-shrink-0 no-print">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 sticky top-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-black text-slate-800 dark:text-slate-100">Label Preview</h3>
                <button onClick={() => setPreviewProduct(null)} className="text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300">
                  <X size={18}/>
                </button>
              </div>
              <div className="flex justify-center mb-4 p-2 bg-slate-50 dark:bg-slate-800 rounded-xl overflow-hidden">
                <BarcodeLabel product={{
                  ...previewProduct,
                  price: previewProduct.basePrice,
                }} barcodeType={barcodeType} copies={1} firmName={firmName}/>
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Product</span>
                  <span className="font-bold text-slate-800 dark:text-slate-100 text-right ml-2 truncate max-w-[150px]">{previewProduct.name}</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>SKU</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-100">{previewProduct.sku || '—'}</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Barcode</span>
                  <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-100">{previewProduct.barcode || '—'}</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Price</span>
                  <span className="font-bold text-green-700 dark:text-green-400">₹{Number(previewProduct.basePrice).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Stock</span>
                  <span className="font-bold text-slate-800 dark:text-slate-100">{previewProduct.stock} {previewProduct.unit}</span>
                </div>
              </div>
              <button onClick={() => { setSelected(new Set([previewProduct.id])); setTimeout(handlePrint, 100); }} className="w-full mt-4 bg-blue-600 text-white py-2.5 rounded-xl font-bold text-sm hover:bg-blue-700 flex items-center justify-center gap-2">
                <Printer size={15}/> Print This Label
              </button>
            </div>
          </div>
        )}
      </div>
      <div id="print-area" className="hidden print:block">
        <div style={{ padding: 16, fontFamily: 'monospace' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap' }}>
            {selectedProducts.map(product => (
              <BarcodeLabel key={product.id} product={{ ...product, price: product.basePrice }} barcodeType={barcodeType} copies={copies} firmName={firmName} />
            ))}
          </div>
        </div>
      </div>
      {cameraOpen && (
        <BarcodeScanner title="Test Your Printed Labels" onScan={handleCameraScan} onClose={() => setCameraOpen(false)}/>
      )}
    </div>
  );
};

export default BarcodeManager;