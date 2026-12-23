import React, { useState, useEffect, useRef } from 'react';
import { Search, ShoppingCart, User, Receipt, Plus, Minus, Trash2, Tag, FileText, RefreshCcw, Eye, ChevronDown, X, Wallet, Bell, Printer, PauseCircle, PlayCircle, BookOpen, PowerOff, MapPin, ScanLine, Zap, Camera, Package, Crown, CheckCircle2, Scale } from 'lucide-react'; 
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';
import { enqueue } from '../api/offlineStore';
import { toList } from '../utils/list';
import * as XLSX from 'xlsx';
import BarcodeScanner from '../components/BarcodeScanner';

const INDIA_STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana", 
  "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", 
  "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", 
  "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal", "Andaman and Nicobar Islands", "Chandigarh", 
  "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Lakshadweep", "Puducherry", "Ladakh", "Jammu and Kashmir"
];

const StaticUpiQr = ({ upiId, firmName, amount, note }) => {
  const ref = React.useRef(null);
  const [copied, setCopied] = React.useState(false);

  const upiLink = React.useMemo(() => {
    const p = new URLSearchParams({ pa: upiId, pn: firmName || 'Store', cu: 'INR' });
    if (amount && Number(amount) > 0) p.set('am', Number(amount).toFixed(2));
    if (note)   p.set('tn', String(note).slice(0, 50));
    return `upi://pay?${p.toString()}`;
  }, [upiId, firmName, amount, note]);

  React.useEffect(() => {
    if (!upiLink || !ref.current) return;
    const renderQR = () => {
      if (!ref.current) return;
      ref.current.innerHTML = '';
      try {
        new window.QRCode(ref.current, {
          text: upiLink, width: 200, height: 200,
          colorDark: '#1e293b', colorLight: '#ffffff',
          correctLevel: window.QRCode?.CorrectLevel?.M || 1,
        });
      } catch {}
    };
    if (window.QRCode) { renderQR(); return; }
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
    s.onload = renderQR;
    document.head.appendChild(s);
  }, [upiLink]);

  const copyLink = () => {
    navigator.clipboard.writeText(upiLink).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="bg-white p-3 rounded-2xl border-2 border-orange-200 dark:border-orange-800 shadow-md relative">
        <div ref={ref} />
        {amount > 0 && (
          <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 bg-green-600 text-white text-xs font-black px-3 py-1 rounded-full shadow-md whitespace-nowrap">
            ₹{Number(amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })} pre-filled
          </div>
        )}
      </div>
      <div className="h-2"/>
      <div className="bg-orange-50 dark:bg-orange-900/20 rounded-xl px-4 py-2 text-center w-full">
        <p className="text-[10px] text-orange-500 dark:text-orange-400 font-bold uppercase tracking-wide">Paying to</p>
        <p className="font-black text-orange-900 dark:text-orange-100 text-sm">{upiId}</p>
        <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">{firmName}</p>
      </div>
      <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-2.5 w-full">
        <p className="text-[11px] text-slate-600 dark:text-slate-300 font-bold mb-1">Customer steps:</p>
        <ol className="text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5 list-decimal list-inside">
          <li>Open PhonePe / GPay / Paytm</li>
          <li>Tap <b>Scan QR</b> and scan this code</li>
          <li>Amount ₹{Number(amount||0).toFixed(2)} is auto-filled — tap <b>Pay</b></li>
          <li>Show you the <b>success screen</b></li>
        </ol>
      </div>
      <button onClick={copyLink}
        className="w-full border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 text-xs font-bold py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center gap-1 transition-colors">
        {copied ? '✅ Copied!' : '📋 Copy UPI Link (share via WhatsApp)'}
      </button>
    </div>
  );
};

const Billing = () => {
  const [currentUser, setCurrentUser] = useState(JSON.parse(localStorage.getItem('munshi_user')) || {});
  const [isSyncing, setIsSyncing] = useState(true);
  const ADMIN_STATE = currentUser.state || 'Madhya Pradesh';
  const [products, setProducts] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [cart, setCart] = useState([]);
  const [scanMode,       setScanMode]       = useState(false);
  const [scanInput,      setScanInput]      = useState('');
  const [scanPulse,      setScanPulse]      = useState(false); 
  const [cameraOpen,     setCameraOpen]     = useState(false); 
  const scanInputRef = useRef(null);
  const [customerType, setCustomerType] = useState('B2C'); 
  const [customer, setCustomer] = useState({ mobile: '', name: '', email: '', firmName: '', gstin: '', state: ADMIN_STATE, id: null });
  const [suggestedCoupons, setSuggestedCoupons] = useState([]);
  const [couponCode, setCouponCode] = useState('');
  const [appliedDiscount, setAppliedDiscount] = useState({ type: 'NONE', amount: 0, code: '' }); 
  const [manualDiscountInput, setManualDiscountInput] = useState('');
  const [manualDiscountType, setManualDiscountType] = useState('FLAT'); 
  const [paymentMode, setPaymentMode] = useState('CASH');
  const [isFullPayment, setIsFullPayment] = useState(true); 
  const [paidAmount, setPaidAmount] = useState(''); 
  const [referenceNo, setReferenceNo] = useState(''); 
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showBillsModal, setShowBillsModal] = useState(false);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [showDueModal, setShowDueModal] = useState(false);
  const [selectedDueInvoice, setSelectedDueInvoice] = useState(null);
  const [dueAmountInput, setDueAmountInput] = useState('');
  const [duePaymentMode, setDuePaymentMode] = useState('CASH');
  const [dueRefNo, setDueRefNo] = useState('');
  const [showPayModal,   setShowPayModal]   = useState(false);
  const [payModalFor,    setPayModalFor]    = useState(null);   
  const [payConfig,      setPayConfig]      = useState(null);   
  const [payQrData,      setPayQrData]      = useState(null);   
  const [payQrTimer,     setPayQrTimer]     = useState(0);
  const [payQrLoading,   setPayQrLoading]   = useState(false);
  const [paySuccess,     setPaySuccess]     = useState(false);
  const [upiTxnId,       setUpiTxnId]       = useState('');     
  const [upiTxnStep,     setUpiTxnStep]     = useState('qr');   
  const payTimerRef = React.useRef(null);
  const payPollRef  = React.useRef(null);
  const [printInvoice, setPrintInvoice] = useState(null);
  const [heldBills, setHeldBills] = useState([]);
  const [productLocations, setProductLocations] = useState({});
  const [showDayBook, setShowDayBook] = useState(false);
  const [dayBookData, setDayBookData] = useState(null);
  const [allInvoices, setAllInvoices] = useState([]);
  const [expandedInvoiceId, setExpandedInvoiceId] = useState(null); 
  const [searchInvoiceNo, setSearchInvoiceNo] = useState('');
  const [returnInvoice, setReturnInvoice] = useState(null);
  const [returnItems, setReturnItems] = useState({});
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgradeMessage, setUpgradeMessage] = useState('');
  const [tarazuConnected, setTarazuConnected] = useState(false);
  const [liveWeight, setLiveWeight] = useState(0);
  const [showTarazuInstructions, setShowTarazuInstructions] = useState(false);
  const readerRef = useRef(null);
  const portRef = useRef(null);

  useEffect(() => { fetchProducts(); fetchAllInvoices(); fetchProductLocations(); }, []);

  const connectTarazu = async () => {
    setShowTarazuInstructions(false);
    try {
      const port = await navigator.serial.requestPort();
      portRef.current = port;
      await port.open({ baudRate: 9600 });
      setTarazuConnected(true);
      toast.success("⚖️ Tarazu Connected Successfully!");
      
      const textDecoder = new TextDecoderStream();
      const readableStreamClosed = port.readable.pipeTo(textDecoder.writable);
      const reader = textDecoder.readable.getReader();
      readerRef.current = reader;

      let buffer = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) {
          reader.releaseLock();
          break;
        }
        buffer += value;
        if (buffer.includes("\n") || buffer.includes("\r")) {
          const cleanWeight = parseFloat(buffer.replace(/[^\d.-]/g, ''));
          if (!isNaN(cleanWeight)) {
            setLiveWeight(cleanWeight);
          }
          buffer = "";
        }
      }
    } catch (error) {
      console.error("Serial Error:", error);
      toast.error("Tarazu connect nahi ho paya. Cable check karein!");
      setTarazuConnected(false);
    }
  };

  const disconnectTarazu = async () => {
    try {
      if (readerRef.current) await readerRef.current.cancel();
      if (portRef.current) await portRef.current.close();
      setTarazuConnected(false);
      setLiveWeight(0);
      toast.success("Tarazu disconnected.");
    } catch (error) {
      console.error("Disconnect Error:", error);
    }
  };

  const loadPayConfig = async () => {
    if (payConfig) return payConfig;
    try {
      const [rzpRes, upiRes] = await Promise.allSettled([
        api.get('/payments/razorpay-key'),
        api.get('/payments/upi-qr'),
      ]);
      const cfg = {
        hasRzp:   rzpRes.status === 'fulfilled',
        keyId:    rzpRes.status === 'fulfilled' ? rzpRes.value.data.keyId : null,
        hasUpi:   upiRes.status === 'fulfilled' && !!upiRes.value.data.upiId,
        upiId:    upiRes.status === 'fulfilled' ? upiRes.value.data.upiId  : null,
        firmName: upiRes.status === 'fulfilled' ? upiRes.value.data.firmName : (currentUser.firmName || 'Store'),
      };
      setPayConfig(cfg);
      return cfg;
    } catch { return { hasRzp: false, hasUpi: false }; }
  };

  const openPayModal = async (forWhat) => {
    setPaySuccess(false); setPayQrData(null); setPayQrLoading(false);
    setUpiTxnId(''); setUpiTxnStep('qr');
    setPayModalFor(forWhat);
    await loadPayConfig();
    setShowPayModal(true);
  };

  const closePayModal = () => {
    setShowPayModal(false); setPayQrData(null); setPaySuccess(false);
    setUpiTxnId(''); setUpiTxnStep('qr');
    clearInterval(payTimerRef.current); clearInterval(payPollRef.current);
  };

  const loadRzpScript = () => new Promise(resolve => {
    if (window.Razorpay) return resolve(true);
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve(true); s.onerror = () => resolve(false);
    document.head.appendChild(s);
  });

  const loadQrScript = () => new Promise(resolve => {
    if (window.QRCode) return resolve(true);
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
    s.onload = () => resolve(true); s.onerror = () => resolve(false);
    document.head.appendChild(s);
  });

  const renderQr = async (elementId, text) => {
    await loadQrScript();
    const el = document.getElementById(elementId);
    if (!el || !window.QRCode) return;
    el.innerHTML = '';
    try { new window.QRCode(el, { text, width: 220, height: 220, colorDark: '#1e293b', colorLight: '#ffffff' }); }
    catch {}
  };

  const startRazorpayCheckout = async (invoiceId, amount, description) => {
    const cfg = payConfig || await loadPayConfig();
    if (!cfg.hasRzp) { toast.error('Razorpay not configured. Add keys in Settings.'); return; }
    const loaded = await loadRzpScript();
    if (!loaded) { toast.error('Could not load Razorpay. Check internet.'); return; }
    setPayQrLoading(true);
    try {
      const { data: order } = await api.post(`/payments/invoice/${invoiceId}/create-order`);
      setPayQrLoading(false);
      const rzp = new window.Razorpay({
        key:         order.keyId,
        amount:      Math.round(order.amount * 100),
        currency:    'INR',
        name:        currentUser.firmName || 'munshiPro',
        description,
        order_id:    order.razorpayOrderId,
        theme:       { color: '#10b981' },
        config: { display: { blocks: { banks: { name: 'Pay via UPI', instruments: [{ method: 'upi' }] } }, sequence: ['block.banks'], preferences: { show_default_blocks: true } } },
        handler: async (response) => {
          try {
            await api.post('/payments/invoice/verify', {
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            setPaySuccess(true);
            toast.success('✅ Payment received!');
            setTimeout(() => { closePayModal(); fetchAllInvoices(); }, 1800);
          } catch { toast.error('Payment captured but verification failed. Check manually.'); }
        },
        modal: { ondismiss: () => setPayQrLoading(false) },
      });
      rzp.open();
    } catch (e) {
      setPayQrLoading(false);
      toast.error(e.response?.data?.message || 'Could not create order');
    }
  };

  const generateRazorpayQr = async (invoiceId) => {
    setPayQrLoading(true);
    try {
      const { data: qr } = await api.post(`/payments/invoice/${invoiceId}/upi-qr`);
      setPayQrData(qr);
      let t = 900;
      setPayQrTimer(t);
      clearInterval(payTimerRef.current);
      payTimerRef.current = setInterval(() => { setPayQrTimer(v => v <= 1 ? (clearInterval(payTimerRef.current), 0) : v - 1); }, 1000);
      clearInterval(payPollRef.current);
      payPollRef.current = setInterval(async () => {
        try {
          const { data: inv } = await api.get(`/invoices/${invoiceId}`).catch(() => ({ data: null }));
          if (inv?.paymentStatus === 'PAID') { clearInterval(payPollRef.current); setPaySuccess(true); toast.success('✅ UPI payment received!'); setTimeout(() => { closePayModal(); fetchAllInvoices(); }, 1800); }
        } catch {}
      }, 5000);
      if (qr.qrImageUrl) return; 
      setTimeout(() => renderQr('billing-rzp-qr', qr.upiLink || ''), 200);
    } catch (e) {
      toast.error(e.response?.data?.message || 'Could not generate QR. Use Razorpay Checkout instead.');
    } finally { setPayQrLoading(false); }
  };

  const confirmUpiPayment = async (invoiceId, amount, txnId) => {
    try {
      if (invoiceId) {
        await api.post(`/invoices/${invoiceId}/pay`, {
          amount:      Number(amount),
          paymentMode: 'UPI',
          referenceNo: txnId?.trim() || 'UPI-MANUAL',
        });
      }
      setPaySuccess(true);
      toast.success('✅ UPI payment confirmed!');
      setTimeout(() => { closePayModal(); fetchAllInvoices(); }, 1800);
    } catch (e) {
      toast.error(e.response?.data?.message || 'Could not save payment');
    }
  };

  const startRazorpayForNewBill = async () => {
    if (cart.length === 0)                  return toast.error('Cart is empty!');
    if (customer.mobile.length !== 10)      return toast.error('Enter 10-digit mobile number!');
    if (cart.some(item => !(item.qty > 0))) return toast.error('Har item ki quantity 0 se zyada honi chahiye!');
    if (!customer.name)                     return toast.error('Customer name is required!');
    if (customerType === 'B2B' && !customer.gstin) return toast.error('GSTIN required for B2B!');

    const cfg = payConfig || await loadPayConfig();
    if (!cfg.hasRzp) return toast.error('Razorpay not configured. Add keys in Settings.');

    const loaded = await loadRzpScript();
    if (!loaded) return toast.error('Could not load Razorpay. Check internet connection.');

    setPayQrLoading(true);

    try {
      const { data: order } = await api.post('/payments/create-temp-order', {
        amount:      grandTotal,
        description: `Bill for ${customer.name}`,
      });
      setPayQrLoading(false);

      const rzp = new window.Razorpay({
        key:         order.keyId,
        amount:      Math.round(grandTotal * 100),  
        currency:    'INR',
        name:        currentUser.firmName || 'munshiPro',
        description: `Bill — ${cart.length} item${cart.length > 1 ? 's' : ''}`,
        order_id:    order.razorpayOrderId,
        prefill: {
          name:    customer.name,
          contact: customer.mobile,
          email:   customer.email || '',
        },
        notes: {
          customerName:   customer.name,
          customerMobile: customer.mobile,
        },
        theme: { color: '#10b981' },
        config: {
          display: {
            blocks: {
              utib:  { name: 'Pay via UPI', instruments: [{ method: 'upi' }] },
              other: { name: 'Other Methods', instruments: [{ method: 'card' }, { method: 'netbanking' }] },
            },
            sequence: ['block.utib', 'block.other'],
            preferences: { show_default_blocks: false },
          },
        },
        handler: async (response) => {
          try {
            const payload = {
              customerMobile:   customer.mobile,
              customerName:     customer.name,
              customerEmail:    customer.email,
              customerFirmName: customerType === 'B2B' ? customer.firmName : undefined,
              customerGstin:    customerType === 'B2B' ? customer.gstin    : undefined,
              customerState:    customer.state,
              items:            cart.map(item => ({ productId: item.productId, quantity: item.qty, rate: item.rate })),
              discount:         discountAmount,
              paidAmount:       grandTotal,       
              paymentMode:      'RAZORPAY',
              referenceNo:      response.razorpay_payment_id, 
              razorpayOrderId:   response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            };

            const { data } = await api.post('/invoices', payload);
            toast.success(`✅ Payment received! ₹${grandTotal.toFixed(2)} · TxnID: ${response.razorpay_payment_id.slice(-8)}`);
            setPrintInvoice(data.invoice);
            
            if (currentUser.role !== 'SUPERADMIN') {
              const updatedUser = { ...currentUser, billsGeneratedThisMonth: (currentUser.billsGeneratedThisMonth || 0) + 1 };
              setCurrentUser(updatedUser);
              localStorage.setItem('munshi_user', JSON.stringify(updatedUser));
            }

            setCart([]);
            setCustomer({ mobile: '', name: '', email: '', firmName: '', gstin: '', state: ADMIN_STATE, id: null });
            setAppliedDiscount({ type: 'NONE', amount: 0, code: '' });
            setPaidAmount(''); setIsFullPayment(true); setReferenceNo('');
            fetchProducts(); fetchAllInvoices();
            closePayModal();
          } catch (err) {
            toast.error(`Payment received (${response.razorpay_payment_id}) but bill creation failed. Note the Txn ID and create bill manually.`);
          }
        },
        modal: {
          ondismiss: () => {
            setPayQrLoading(false);
            toast('Payment cancelled.', { icon: 'ℹ️' });
          },
        },
      });

      rzp.open();

    } catch (e) {
      setPayQrLoading(false);
      
      if (e.response?.status === 403 && e.response?.data?.message) {
        setUpgradeMessage(e.response.data.message);
        setShowUpgradeModal(true);
      } else {
        toast.error(e.response?.data?.message || 'Could not initiate payment. Try again.');
      }
    }
  };

  const fetchProducts = async () => {
    try {
      const response = await api.get('/products?limit=500');
      const productList = toList(response.data, 'products');
      setProducts(productList);
      localStorage.setItem('munshi_products_cache', JSON.stringify(productList));
    } catch (error) { 
      const cachedProducts = localStorage.getItem('munshi_products_cache');
      if (cachedProducts) {
        setProducts(JSON.parse(cachedProducts));
      }
    }
  };

  const fetchAllInvoices = async () => {
    try {
      const res = await api.get('/invoices');
      setAllInvoices(toList(res.data, 'invoices'));
      localStorage.setItem('munshi_invoices_cache', JSON.stringify(res.data));
    } catch (err) { 
      const cachedInvoices = localStorage.getItem('munshi_invoices_cache');
      if (cachedInvoices) {
        setAllInvoices(JSON.parse(cachedInvoices));
      }
    }
  };

  const fetchProductLocations = async () => {
    try {
      const res = await api.get('/locations/products');
      const locMap = {};
      toList(res.data, 'products').forEach(item => {
        const validLocs = (item.locations || []).filter(l => l.quantity > 0);
        if (validLocs.length > 0) {
          locMap[item.productId] = validLocs;
        }
      });
      setProductLocations(locMap);
    } catch (err) {
      console.warn('Could not load product locations:', err);
    }
  };

  useEffect(() => {
    if (customer.mobile.length === 10) checkCustomerExists(customer.mobile);
  }, [customer.mobile]);

  const checkCustomerExists = async (mobile) => {
    try {
      const res = await api.get(`/customers/search?mobile=${mobile}`);
      if (res.data) {
        toast.success(`Welcome back, ${res.data.name || 'Customer'}!`);
        setCustomer({ ...customer, ...res.data, state: res.data.state || ADMIN_STATE, email: res.data.email || '' });
        if(res.data.gstin) setCustomerType('B2B');
      }
    } catch (error) { }
  };

  const filteredProducts = (products || []).filter(p => {
    if (!p || !p.name) return false;
    return p.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
           (p.sku     && p.sku.toLowerCase().includes(searchTerm.toLowerCase())) ||
           (p.barcode && p.barcode.includes(searchTerm));
  });

  const addToCart = (product) => {
    if (product.stock <= 0) return toast.error('Out of stock!');
    const existing = cart.find(item => item.productId === product.id);
    
    const isWeightItem = product.unit === 'KG' || product.unit === 'GM';
    const defaultQty = (tarazuConnected && isWeightItem && liveWeight > 0) ? liveWeight : 1;

    if (existing) {
      if (existing.qty + defaultQty > product.stock) return toast.error('Max stock reached!');
      setCart(cart.map(item => item.productId === product.id ? { ...item, qty: roundQty(item.qty + defaultQty), qtyText: undefined } : item));
    } else {
      setCart([...cart, { productId: product.id, name: product.name, rate: product.basePrice, gstRate: product.gstRate, hsnCode: product.hsnCode, qty: defaultQty, stock: product.stock }]);
    }
  };

  const handleBarcodeScan = async (e) => {
    if (e.key !== 'Enter') return;
    const code = scanInput.trim();
    if (!code) return;
    setScanInput('');
    try {
      let product;
      try {
        const res = await api.get(`/products/barcode/${encodeURIComponent(code)}`);
        product = res.data;
      } catch {
        const res = await api.get(`/products/sku/${encodeURIComponent(code)}`);
        product = res.data;
      }
      addToCart(product);
      setScanPulse(true);
      setTimeout(() => setScanPulse(false), 600);
      toast.success(`✅ Added: ${product.name}`, { duration: 1500 });
    } catch {
      toast.error(`❌ No product found for: ${code}`);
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
      addToCart(product);
      setScanPulse(true);
      setTimeout(() => setScanPulse(false), 600);
      toast.success(`📷 Added: ${product.name}`, { duration: 1500 });
    } catch {
      toast.error(`❌ Not found: ${code}`, { duration: 1500 });
    }
  };

  // Weights are added up in decimals: 0.1 + 0.2 must stay 0.3
  const roundQty = (n) => Math.round(n * 1000) / 1000;

  // +/- buttons
  const changeQty = (id, delta) => {
    setCart(cart.map(item => {
      if (item.productId !== id) return item;
      const newQty = roundQty(item.qty + delta);
      if (newQty > item.stock) { toast.error('Max stock reached!'); return item; }
      if (newQty < 0.001) return item;
      return { ...item, qty: newQty, qtyText: undefined };
    }));
  };

  // Typing in the box: keep the text as typed (may be empty or "0." for a moment)
  const typeQty = (id, text) => {
    setCart(cart.map(item => {
      if (item.productId !== id) return item;
      const newQty = roundQty(Number(text) || 0);
      if (newQty > item.stock) { toast.error('Max stock reached!'); return item; }
      return { ...item, qty: Math.max(0, newQty), qtyText: text };
    }));
  };

  // Leaving the box empty or at 0 goes back to 1 (or to the stock left, if less)
  const settleQty = (id) => {
    setCart(cart.map(item => item.productId !== id ? item
      : { ...item, qty: item.qty > 0 ? item.qty : Math.min(1, item.stock), qtyText: undefined }));
  };

  const removeFromCart = (id) => setCart(cart.filter(item => item.productId !== id));

  const getSubtotals = () => {
    let subtotal = 0; 
    let totalTax = 0;
    cart.forEach(item => {
      const itemTaxable = item.rate * item.qty;
      subtotal += itemTaxable;
      totalTax += (itemTaxable * item.gstRate) / 100;
    });

    const isInterState = customer.state !== ADMIN_STATE;
    let cgst = 0, sgst = 0, igst = 0;
    if (isInterState) igst = totalTax;
    else { cgst = totalTax / 2; sgst = totalTax / 2; }

    return { subtotal, totalTax, cgst, sgst, igst, isInterState, preDiscountTotal: subtotal + totalTax };
  };
  
  const { subtotal, totalTax, cgst, sgst, igst, isInterState, preDiscountTotal } = getSubtotals();

  useEffect(() => {
    if (preDiscountTotal > 0) fetchSuggestedCoupons(preDiscountTotal);
    else { setSuggestedCoupons([]); setAppliedDiscount({ type: 'NONE', amount: 0, code: '' }); setManualDiscountInput(''); }
  }, [preDiscountTotal, customerType, customer.id]);

  // A coupon is validated for one bill total; if the cart changes it has to be applied again
  useEffect(() => {
    if (appliedDiscount.type === 'COUPON' && appliedDiscount.forTotal !== preDiscountTotal && preDiscountTotal > 0) {
      setAppliedDiscount({ type: 'NONE', amount: 0, code: '' });
      toast('Cart badal gaya, coupon dobara apply karein.', { icon: '🏷️' });
    }
  }, [preDiscountTotal, appliedDiscount]);

  useEffect(() => {
    if (appliedDiscount.type === 'MANUAL' && manualDiscountType === 'PERCENT') {
      const newAmt = (preDiscountTotal * Number(manualDiscountInput)) / 100;
      setAppliedDiscount({ type: 'MANUAL', amount: newAmt > preDiscountTotal ? preDiscountTotal : newAmt, code: '' });
    }
  }, [preDiscountTotal, manualDiscountInput, manualDiscountType]);

  const fetchSuggestedCoupons = async (amount) => {
    try {
     const res = await api.get(`/coupons/suggest?amount=${amount}&customerType=${customerType}&customerState=${customer.state}&customerId=${customer.id || ''}`);
      setSuggestedCoupons(toList(res.data, 'coupons'));
    } catch (error) { }
  };

  const handleApplyCoupon = async (codeToApply) => {
    try {
      const res = await api.post('/coupons/validate', { code: codeToApply, orderAmount: preDiscountTotal, customerType: customerType, customerState: customer.state, customerId: customer.id });
      setAppliedDiscount({ type: 'COUPON', amount: Number(res.data.discountAmount) || 0, code: codeToApply, forTotal: preDiscountTotal });
      setManualDiscountInput('');
      toast.success(res.data.message);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Invalid Coupon');
      setAppliedDiscount({ type: 'NONE', amount: 0, code: '' });
    }
  };

  const handleManualDiscountChange = (val, type) => {
    setManualDiscountInput(val);
    setManualDiscountType(type);
    let amt = 0;
    if (val) amt = type === 'PERCENT' ? (preDiscountTotal * Number(val)) / 100 : Number(val);
    if (amt > preDiscountTotal) {
      toast.error("Discount can't be greater than total bill!");
      setAppliedDiscount({ type: 'MANUAL', amount: preDiscountTotal, code: '' });
    } else {
      setAppliedDiscount({ type: 'MANUAL', amount: amt, code: '' });
    }
    setCouponCode('');
  };

  // Items removed after a flat discount must not push the bill below zero
  const discountAmount = Math.min(Number(appliedDiscount.amount) || 0, preDiscountTotal);
  const grandTotal = preDiscountTotal - discountAmount;
  const actualPaid = isFullPayment ? grandTotal : (paidAmount === '' ? 0 : Number(paidAmount));
  const dueAmount = grandTotal - actualPaid;

  const handleHoldBill = () => {
    if (cart.length === 0) return toast.error("Cart is empty! Nothing to hold.");
    if (!customer.name) return toast.error("Please enter Customer Name to identify this bill.");
    
    const newHold = {
      id: Date.now(),
      cart, customer, customerType, appliedDiscount, manualDiscountInput, manualDiscountType,
      time: new Date().toLocaleTimeString()
    };
    
    setHeldBills([...heldBills, newHold]);
    toast.success(`${customer.name}'s bill put on hold!`);
    
    setCart([]); setCustomer({ mobile: '', name: '', email: '', firmName: '', gstin: '', state: ADMIN_STATE, id: null });
    setAppliedDiscount({ type: 'NONE', amount: 0, code: '' }); setManualDiscountInput(''); 
  };

  const handleResumeBill = (holdId) => {
    if (cart.length > 0) return toast.error("Please clear or hold the current cart first!");
    const held = heldBills.find(b => b.id === holdId);
    if(held) {
      setCart(held.cart); setCustomer(held.customer); setCustomerType(held.customerType);
      setAppliedDiscount(held.appliedDiscount); setManualDiscountInput(held.manualDiscountInput); setManualDiscountType(held.manualDiscountType);
      setHeldBills(heldBills.filter(b => b.id !== holdId));
      toast.success("Bill Resumed!");
    }
  };

  const generateDayBook = () => {
    const today = new Date().toDateString();
    const todaysBills = allInvoices.filter(inv => new Date(inv.date).toDateString() === today);
    
    let totalSales = 0; let cash = 0; let totalDue = 0;
    
    todaysBills.forEach(inv => {
      totalSales += inv.grandTotal;
      totalDue += inv.dueAmount;
      if (inv.paymentStatus === 'PAID' || inv.paymentStatus === 'PARTIAL') {
         cash += inv.paidAmount; 
      }
    });

    setDayBookData({ count: todaysBills.length, totalSales, totalDue, totalCollected: totalSales - totalDue });
    setShowDayBook(true);
  };

  const handleGenerateBill = async () => {
    if (cart.length === 0) return toast.error('Cart is empty!');
    if (customer.mobile.length !== 10) return toast.error('Enter 10-digit mobile number!');
    if (cart.some(item => !(item.qty > 0))) return toast.error('Har item ki quantity 0 se zyada honi chahiye!');
    if (!customer.name) return toast.error('Customer name is required!');
    if (customerType === 'B2B' && !customer.gstin) return toast.error('GSTIN is required for B2B!');

    setIsSubmitting(true);
    
    const payload = {
      customerMobile: customer.mobile, customerName: customer.name, customerEmail: customer.email, 
      customerFirmName: customerType === 'B2B' ? customer.firmName : undefined,
      customerGstin: customerType === 'B2B' ? customer.gstin : undefined,
      customerState: customer.state, 
      items: cart.map(item => ({ productId: item.productId, quantity: item.qty, rate: item.rate })),
      discount: discountAmount, paidAmount: actualPaid, paymentMode, referenceNo
    };

    const simulatedInvoice = {
      invoiceNumber: 'SYNC-PENDING', 
      date: new Date().toISOString(),
      partyName: customer.name,
      party: { mobile: customer.mobile, gstin: customer.gstin, state: customer.state, firmName: customer.firmName },
      admin: currentUser,
      items: cart.map(item => ({
        id: item.productId,
        product: { name: item.name, hsnCode: item.hsnCode, gstRate: item.gstRate },
        quantity: item.qty,
        rate: item.rate,
        taxableAmt: item.rate * item.qty,
        cgstAmt: isInterState ? 0 : ((item.rate * item.qty) * item.gstRate / 200),
        sgstAmt: isInterState ? 0 : ((item.rate * item.qty) * item.gstRate / 200),
        igstAmt: isInterState ? ((item.rate * item.qty) * item.gstRate / 100) : 0,
        total: (item.rate * item.qty) * (1 + item.gstRate / 100)
      })),
      totalTaxable: subtotal,
      totalCgst: cgst,
      totalSgst: sgst,
      totalIgst: igst,
      discount: discountAmount,
      grandTotal: grandTotal,
      paidAmount: actualPaid,
      dueAmount: dueAmount,
      paymentStatus: isFullPayment ? 'PAID' : (actualPaid > 0 ? 'PARTIAL' : 'UNPAID')
    };

    const deductStockLocally = () => {
      const updatedProducts = products.map(p => {
        const cartItem = cart.find(c => c.productId === p.id);
        if (cartItem) {
          return { ...p, stock: p.stock - cartItem.qty }; 
        }
        return p;
      });
      setProducts(updatedProducts); 
      localStorage.setItem('munshi_products_cache', JSON.stringify(updatedProducts)); 
    };

    try {
      const response = await api.post('/invoices', payload);
      toast.success('Bill Generated successfully! 🎉');
      
      setPrintInvoice(response.data.invoice); 
      deductStockLocally(); 
      
      if (currentUser.role !== 'SUPERADMIN') {
        const updatedUser = { ...currentUser, billsGeneratedThisMonth: (currentUser.billsGeneratedThisMonth || 0) + 1 };
        setCurrentUser(updatedUser);
        localStorage.setItem('munshi_user', JSON.stringify(updatedUser));
      }

      setCart([]); setCustomer({ mobile: '', name: '', email: '', firmName: '', gstin: '', state: ADMIN_STATE, id: null });
      setAppliedDiscount({ type: 'NONE', amount: 0, code: '' }); setManualDiscountInput(''); 
      setPaidAmount(''); setIsFullPayment(true);
      fetchProducts(); fetchAllInvoices(); fetchProductLocations(); 
      
    } catch (error) {
      if (error.response?.status === 403 && error.response?.data?.message) {
        setUpgradeMessage(error.response.data.message);
        setShowUpgradeModal(true);
      } 
      else if (error.isOffline) {
        // SyncManager sends this queue as soon as the internet is back
        if (!enqueue('INVOICE', payload, '/invoices', customer.name)) {
          toast.error('Bill save nahi ho paya: browser storage full hai. Cart waisa hi rakha hai.');
          return;
        }

        toast.success('Offline Mode: Bill locally save ho gaya! 💾');
        
        deductStockLocally(); 
        setPrintInvoice(simulatedInvoice); 
        
        setCart([]); setCustomer({ mobile: '', name: '', email: '', firmName: '', gstin: '', state: ADMIN_STATE, id: null });
        setAppliedDiscount({ type: 'NONE', amount: 0, code: '' }); setManualDiscountInput(''); 
        setPaidAmount(''); setIsFullPayment(true);
      } else {
        toast.error(error.response?.data?.message || 'Failed to generate bill');
      }
    } finally { 
      setIsSubmitting(false); 
    }
  };

  const handleExportBills = () => {
    if (allInvoices.length === 0) return toast.error("No bills to export!");
    const excelData = allInvoices.map(inv => ({
      "Invoice No": inv.invoiceNumber, "Date": new Date(inv.date).toLocaleDateString('en-IN'),
      "Customer Name": inv.partyName || 'Cash Sale', "Mobile": inv.party?.mobile || '-',
      "GSTIN": inv.party?.gstin || '-', "State": inv.party?.state || ADMIN_STATE,
      "Taxable Value": inv.totalTaxable.toFixed(2), "CGST": inv.totalCgst.toFixed(2),
      "SGST": inv.totalSgst.toFixed(2), "IGST": inv.totalIgst.toFixed(2),
      "Total Tax": (inv.totalCgst + inv.totalSgst + inv.totalIgst).toFixed(2),
      "Discount": inv.discount.toFixed(2), "Grand Total": inv.grandTotal.toFixed(2),
      "Paid Amount": inv.paidAmount.toFixed(2), "Due Amount": inv.dueAmount.toFixed(2), "Status": inv.paymentStatus
    }));

    const worksheet = XLSX.utils.json_to_sheet(excelData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "All_Invoices");
    XLSX.writeFile(workbook, `Invoices_Export_${new Date().toLocaleDateString('en-IN').replace(/\//g, '-')}.xlsx`);
    toast.success("Excel Downloaded for CA! 📊");
  };

  const handlePayDue = async () => {
    if (!dueAmountInput || Number(dueAmountInput) <= 0) return toast.error('Enter a valid amount!');
    try {
      const res = await api.post(`/invoices/${selectedDueInvoice.id}/pay`, {
        amount: Number(dueAmountInput), paymentMode: duePaymentMode, referenceNo: dueRefNo
      });
      toast.success(res.data.message);
      setShowDueModal(false); fetchAllInvoices(); 
    } catch (error) { toast.error(error.response?.data?.message || 'Payment failed'); }
  };

  const handleNotifyDue = async (invoiceId) => {
    try {
      const res = await api.post(`/invoices/${invoiceId}/notify-due`);
      toast.success(res.data.message);
    } catch (err) { toast.error(err.response?.data?.message || 'Failed to send notification email'); }
  };

  const searchReturnInvoice = async () => {
    try {
      const res = await api.get(`/invoices/search/${searchInvoiceNo}`);
      setReturnInvoice(res.data); setReturnItems({}); 
    } catch(err) { toast.error("Invoice not found!"); setReturnInvoice(null); }
  };

  const processReturn = async () => {
    const itemsToReturnArray = Object.keys(returnItems).map(itemId => ({ itemId, qty: returnItems[itemId] })).filter(i => i.qty > 0);
    if(itemsToReturnArray.length === 0) return toast.error("Select items to return!");

    try {
      const res = await api.post(`/invoices/${returnInvoice.id}/return`, { items: itemsToReturnArray });
      toast.success(res.data.message);
      setShowReturnModal(false); setReturnInvoice(null);
      fetchProducts(); fetchAllInvoices();
    } catch(err) { toast.error(err.response?.data?.message || "Return failed"); }
  };

  const liveRefundAmount = returnInvoice ? returnInvoice.items.reduce((sum, item) => {
    const qtyReturning = returnItems[item.id] || 0;
    const itemUnitPriceWithGst = item.total / item.quantity;
    return sum + (itemUnitPriceWithGst * qtyReturning);
  }, 0) : 0;

  const executePrint = () => { window.print(); };

  const [subscriptionBlocked, setSubscriptionBlocked] = useState(false);
  const [subscriptionReason,  setSubscriptionReason]  = useState('');

  useEffect(() => {
    const syncSubscription = async () => {
      try {
        const res = await api.get('/auth/session');
        const sessionData = res.data || {};

        const updatedUser = { ...currentUser, ...sessionData };
        localStorage.setItem('munshi_user', JSON.stringify(updatedUser));
        setCurrentUser(updatedUser);

        if (updatedUser.role === 'ADMIN' || updatedUser.role === 'SUPERADMIN') {
          const expiryDate = sessionData.subscriptionExpiresAt ? new Date(sessionData.subscriptionExpiresAt) : null;
          const isExpired  = expiryDate ? new Date() > expiryDate : false;

          if (isExpired) {
            setSubscriptionBlocked(true);
            setSubscriptionReason('expired');
          } else if (sessionData.isSubscriptionActive === false) {
            setSubscriptionBlocked(true);
            setSubscriptionReason('stopped');
          }
        }
      } catch (err) {
        console.warn('[Billing] Could not sync full user session.');
      } finally {
        setIsSyncing(false);
      }
    };
    syncSubscription();
  }, []);

  if (isSyncing) return <div className="p-10 text-center font-bold text-slate-500 dark:text-slate-400">Loading Billing...</div>;

  if (subscriptionBlocked && currentUser.role === 'ADMIN') {
    return (
      <div className="flex flex-col items-center justify-center min-h-[70vh] text-center p-10 bg-white dark:bg-slate-900 rounded-3xl border-4 border-dashed border-red-100 dark:border-red-900/30">
        <PowerOff size={64} className="text-red-500 mb-4 animate-pulse" />
        <h1 className="text-3xl font-black text-slate-800 dark:text-slate-100">
          Service {subscriptionReason === 'expired' ? 'Expired' : 'Stopped'}!
        </h1>
        <p className="text-slate-500 dark:text-slate-400 mt-2 font-medium">
          Aapki validity khatam ho gayi hai ya account block hai.<br/>Kripya support se sampark karein.
        </p>
      </div>
    );
  }

  const getDaysLeft = () => {
    if (!currentUser.subscriptionExpiresAt) return null;
    const expiry = new Date(currentUser.subscriptionExpiresAt);
    const today = new Date();
    expiry.setHours(0, 0, 0, 0);
    today.setHours(0, 0, 0, 0);
    const diff = expiry - today;
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  };

  const daysLeft = getDaysLeft();
  const isFreePlan = !currentUser.planType || String(currentUser.planType).toUpperCase() === 'FREE';

  const getProgressColor = () => {
    if (!currentUser.maxBillsPerMonth) return 'bg-blue-500';
    const percent = currentUser.billsGeneratedThisMonth / currentUser.maxBillsPerMonth;
    if (percent > 0.9) return 'bg-red-500';
    if (percent > 0.75) return 'bg-amber-500';
    return 'bg-emerald-500';
  };

  const hasKgProducts = (products || []).some(p => p.unit === 'KG' || p.unit === 'GM');
  const isWeighingBusiness = hasKgProducts || /kirana|sweet|general|grocery|vegetable|fruit|meat|hardware|mithai/i.test(currentUser?.businessCategory || '');

  return (
    <>
    <div className="max-w-[1600px] mx-auto xl:h-[calc(100vh-5rem)] flex flex-col gap-3 relative">
      <style>
        {`
          @media print {
            body * { visibility: hidden; }
            #printable-invoice-container, #printable-invoice-container * { visibility: visible; }
            #printable-invoice-container { 
              position: absolute !important; left: 0 !important; top: 0 !important; 
              width: 100% !important; margin: 0 !important; padding: 0 !important; 
              border: none !important; box-shadow: none !important; background: white !important;
              color: black !important;
            }
            .no-print { display: none !important; }
            @page { margin: 5mm; }
            ::-webkit-scrollbar { display: none; }
          }
        `}
      </style>
      <div className="flex flex-wrap gap-2 justify-between items-center bg-white dark:bg-slate-900 p-3 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 flex-shrink-0">
        <div className="flex items-center gap-4">
          <h1 className="text-xl font-black text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Receipt className="text-blue-600 dark:text-blue-400" /> POS Billing
          </h1>
          {isWeighingBusiness && (
            <div className="flex items-center gap-2 border-l border-slate-200 dark:border-slate-700 pl-4 ml-2">
              <button onClick={tarazuConnected ? disconnectTarazu : () => setShowTarazuInstructions(true)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all shadow-sm ${tarazuConnected ? 'bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800' : 'bg-slate-800 dark:bg-slate-700 text-white'}`}>
                <Scale size={14}/> {tarazuConnected ? 'Disconnect Scale' : 'Connect Tarazu'}
              </button>
              {tarazuConnected && (
                <div className="bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 px-3 py-1.5 rounded-lg font-mono text-sm font-black flex items-center gap-2 shadow-inner">
                  {liveWeight.toFixed(3)} KG
                </div>
              )}
            </div>
          )}
          
          {heldBills.length > 0 && (
            <div className="flex gap-2 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 p-1 rounded-lg">
              {heldBills.map(b => (
                <button key={b.id} onClick={() => handleResumeBill(b.id)} className="flex items-center gap-1 bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-400 px-2 py-1 rounded text-xs font-bold hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-colors">
                  <PlayCircle size={14}/> {b.customer.name}
                </button>
              ))}
            </div>
          )}
          {currentUser.role !== 'SUPERADMIN' && (
            <>
              {isFreePlan ? (
                <div className="hidden md:flex items-center gap-3 bg-slate-50 dark:bg-slate-800/50 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 ml-2">
                  <div className="flex flex-col">
                    <span className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">Free Plan Usage</span>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">{currentUser.billsGeneratedThisMonth || 0} / {currentUser.maxBillsPerMonth || 100} Bills</span>
                  </div>
                  <div className="w-20 h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden shadow-inner">
                    <div
                      className={`h-full transition-all duration-500 ${getProgressColor()}`}
                      style={{ width: `${Math.min(((currentUser.billsGeneratedThisMonth || 0) / (currentUser.maxBillsPerMonth || 100)) * 100, 100)}%` }}
                    />
                  </div>
                  {(currentUser.billsGeneratedThisMonth || 0) >= (currentUser.maxBillsPerMonth || 100) && (
                    <span className="flex items-center text-[10px] text-red-600 dark:text-red-400 font-bold bg-red-100 dark:bg-red-900/40 px-1.5 py-0.5 rounded animate-pulse">Limit Reached</span>
                  )}
                </div>
              ) : (
                <div className={`hidden md:flex flex-col justify-center px-3 py-1 rounded-lg border shadow-sm ml-2 transition-colors ${
                  daysLeft !== null && daysLeft <= 2 ? 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800' :
                  daysLeft !== null && daysLeft <= 7 ? 'bg-orange-50 dark:bg-orange-900/20 border-orange-200 dark:border-orange-800' :
                  'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800'
                }`}>
                  <span className={`text-[9px] font-black uppercase tracking-wider ${
                    daysLeft !== null && daysLeft <= 2 ? 'text-red-500 dark:text-red-400' :
                    daysLeft !== null && daysLeft <= 7 ? 'text-orange-500 dark:text-orange-400' :
                    'text-emerald-600 dark:text-emerald-400'
                  }`}>
                    ⭐ {String(currentUser.planType || 'MONTHLY').toUpperCase()} PLAN
                  </span>
                  <span className={`text-xs font-bold flex items-center gap-1 ${
                    daysLeft !== null && daysLeft <= 2 ? 'text-red-700 dark:text-red-300 animate-pulse' :
                    daysLeft !== null && daysLeft <= 7 ? 'text-orange-700 dark:text-orange-300' :
                    'text-emerald-700 dark:text-emerald-300'
                  }`}>
                    {daysLeft !== null ? (daysLeft < 0 ? 'Expired' : `${daysLeft} Days Left`) : 'Active'}
                  </span>
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex gap-2">
          <button onClick={generateDayBook} className="flex items-center gap-2 px-3 py-1.5 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 rounded-lg font-bold border border-indigo-200 dark:border-indigo-800 transition-colors shadow-sm text-sm">
            <BookOpen size={16} /> Day Book
          </button>
          <button onClick={() => setShowReturnModal(true)} className="flex items-center gap-2 px-3 py-1.5 bg-orange-50 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 hover:bg-orange-100 dark:hover:bg-orange-900/50 rounded-lg font-bold border border-orange-200 dark:border-orange-800 transition-colors shadow-sm text-sm">
            <RefreshCcw size={16} /> Return
          </button>
          <button onClick={() => {fetchAllInvoices(); setShowBillsModal(true);}} className="flex items-center gap-2 px-3 py-1.5 bg-slate-800 dark:bg-slate-700 text-white hover:bg-slate-900 dark:hover:bg-slate-600 rounded-lg font-bold border border-slate-700 dark:border-slate-600 transition-colors shadow-sm text-sm">
            <FileText size={16} /> Bills
          </button>
        </div>
      </div>

      <div className="flex flex-col xl:flex-row gap-3 flex-1 min-h-0 xl:overflow-hidden">
        {/* COL 1 — CUSTOMER */}
        <div className="w-full xl:w-64 xl:flex-shrink-0 bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 flex flex-col overflow-hidden">
          <div className="px-3 py-2.5 bg-gradient-to-r from-blue-600 to-blue-500 flex items-center justify-between flex-shrink-0">
            <div className="flex items-center gap-2">
              <User size={14} className="text-blue-100"/>
              <span className="text-white font-black text-xs tracking-wide uppercase">Customer</span>
            </div>
            <div className="flex bg-blue-700/60 rounded-lg p-0.5">
              <button onClick={() => setCustomerType('B2C')} className={`px-2.5 py-0.5 text-[10px] font-black rounded-md transition-all ${customerType === 'B2C' ? 'bg-white text-blue-700 shadow-sm' : 'text-blue-200 hover:text-white'}`}>B2C</button>
              <button onClick={() => setCustomerType('B2B')} className={`px-2.5 py-0.5 text-[10px] font-black rounded-md transition-all ${customerType === 'B2B' ? 'bg-white text-blue-700 shadow-sm' : 'text-blue-200 hover:text-white'}`}>B2B</button>
            </div>
          </div>
          <div className="p-3 space-y-2 flex-1 overflow-y-auto custom-scrollbar">
            <div className="space-y-1.5">
              <input type="text" maxLength="10" placeholder="📱 Mobile Number *" value={customer.mobile} onChange={e => setCustomer({...customer, mobile: e.target.value})} className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-blue-400 outline-none text-xs bg-white dark:bg-slate-800 dark:text-slate-100 font-mono tracking-wider transition-colors"/>
              <input type="text" placeholder="👤 Customer Name *" value={customer.name} onChange={e => setCustomer({...customer, name: e.target.value})} className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-blue-400 outline-none text-xs bg-white dark:bg-slate-800 dark:text-slate-100 transition-colors"/>
              <input type="email" placeholder="✉ Email (optional)" value={customer.email} onChange={e => setCustomer({...customer, email: e.target.value})} className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-blue-400 outline-none text-xs bg-white dark:bg-slate-800 dark:text-slate-100 transition-colors"/>
              <select value={customer.state} onChange={e => setCustomer({...customer, state: e.target.value})} className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-blue-400 outline-none text-xs bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors">
                {INDIA_STATES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            {customerType === 'B2B' && (
              <div className="space-y-1.5 pt-1 border-t border-amber-100 dark:border-amber-900/50">
                <input type="text" placeholder="🏢 GSTIN Number *" value={customer.gstin} onChange={e => setCustomer({...customer, gstin: e.target.value})} className="w-full px-3 py-2 border border-amber-300 dark:border-amber-700 rounded-lg focus:ring-2 focus:ring-amber-400 outline-none text-xs bg-amber-50 dark:bg-amber-900/20 dark:text-amber-100 uppercase font-mono tracking-wider transition-colors"/>
                <input type="text" placeholder="🏪 Firm / Shop Name" value={customer.firmName} onChange={e => setCustomer({...customer, firmName: e.target.value})} className="w-full px-3 py-2 border border-amber-300 dark:border-amber-700 rounded-lg focus:ring-2 focus:ring-amber-400 outline-none text-xs bg-amber-50 dark:bg-amber-900/20 dark:text-amber-100 transition-colors"/>
              </div>
            )}
            <div className={`rounded-xl p-2.5 text-[10px] leading-relaxed ${customerType === 'B2B' ? 'bg-amber-50 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-800 text-amber-700 dark:text-amber-400' : 'bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800 text-blue-600 dark:text-blue-400'}`}>
              {customerType === 'B2B' ? (
                <><span className="font-black block mb-0.5">B2B (Business)</span>IGST or CGST+SGST based on state. GSTIN required for GST invoice.</>
              ) : (
                <><span className="font-black block mb-0.5">B2C (Retail)</span>Regular customer bill. GST is added on top of the item price.</>
              )}
            </div>
            <div className={`flex items-center justify-between rounded-lg px-3 py-2 text-[10px] font-bold ${isInterState ? 'bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800 text-orange-700 dark:text-orange-400' : 'bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 text-green-700 dark:text-green-400'}`}>
              <span>Tax Type</span>
              <span className="font-black">{isInterState ? 'IGST (Inter-state)' : 'CGST + SGST (Intra)'}</span>
            </div>
          </div>
        </div>

        {/* COL 2 — SEARCH + CART */}
        <div className="xl:flex-1 min-w-0 flex flex-col gap-3 xl:overflow-hidden">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 flex-shrink-0">
            <div className="p-3">
              <div className="flex gap-2 items-center">
                <button onClick={() => { setScanMode(!scanMode); setScanInput(''); setTimeout(() => scanInputRef.current?.focus(), 50); }} className={`flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-black border transition-all flex-shrink-0 ${scanMode ? 'bg-green-600 text-white border-green-600' : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'}`}><ScanLine size={13}/> USB</button>
                <button onClick={() => setCameraOpen(true)} className="flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-black bg-blue-600 text-white hover:bg-blue-700 border border-blue-600 transition-all flex-shrink-0"><Camera size={13}/> 📷</button>
                <div className={`relative flex-1 transition-all ${scanPulse ? 'ring-4 ring-green-400 rounded-lg' : ''}`}>
                  {scanMode ? (
                    <><Zap className="absolute left-3 top-1/2 -translate-y-1/2 text-green-600 animate-pulse" size={14}/><input ref={scanInputRef} type="text" value={scanInput} onChange={e => setScanInput(e.target.value)} onKeyDown={handleBarcodeScan} placeholder="Scan or type EAN-13 / SKU → Enter" className="w-full pl-8 pr-3 py-2 border-2 border-green-400 dark:border-green-600 rounded-lg focus:ring-2 focus:ring-green-500 outline-none text-sm font-mono bg-green-50 dark:bg-slate-800 dark:text-slate-100 transition-colors" autoFocus/></>
                  ) : (
                    <><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" size={14}/><input type="text" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} placeholder="Search product — type name, brand, category..." className="w-full pl-8 pr-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-white dark:bg-slate-800 dark:text-slate-100 transition-colors" autoFocus/></>
                  )}
                </div>
              </div>
              
              {/* Search dropdown */}
              {!scanMode && searchTerm.trim().length > 0 && (
                <div className="mt-2 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-lg max-h-64 overflow-y-auto bg-white dark:bg-slate-900">
                  {filteredProducts.length > 0 ? (
                    <div className="divide-y divide-slate-50 dark:divide-slate-800">
                      {filteredProducts.map(product => {
                        const locs = productLocations[product.id] || [];
                        const inCart = cart.find(c => c.productId === product.id);
                        return (
                          <div key={product.id} onClick={() => { addToCart(product); setSearchTerm(''); }} className="flex items-center gap-3 px-3 py-2.5 hover:bg-blue-50 dark:hover:bg-blue-900/20 cursor-pointer transition-colors group">
                            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 group-hover:bg-blue-100 dark:group-hover:bg-blue-900/40 flex items-center justify-center flex-shrink-0 transition-colors"><Package size={15} className="text-slate-400 dark:text-slate-500 group-hover:text-blue-500 dark:group-hover:text-blue-400"/></div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2"><span className="font-bold text-slate-800 dark:text-slate-100 text-sm truncate">{product.name}</span>{inCart && <span className="bg-blue-500 text-white text-[9px] font-black px-1.5 py-0.5 rounded-full flex-shrink-0">×{inCart.qty} in cart</span>}</div>
                              <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                                <span className="font-black text-slate-900 dark:text-slate-200 text-sm">₹{product.basePrice}</span>
                                {product.sku && <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono bg-slate-100 dark:bg-slate-800 px-1 rounded">{product.sku}</span>}
                                <span className={`text-[10px] font-bold ${product.stock > 0 ? 'text-green-600 dark:text-green-400' : 'text-red-500 dark:text-red-400'}`}>{product.stock > 0 ? `${product.stock} in stock` : '⚠ Out of stock'}</span>
                                <span className="text-[10px] text-blue-500 dark:text-blue-400 font-bold">{product.gstRate}% GST</span>
                              </div>
                              {locs.length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-1">
                                  {locs.map((loc, i) => (
                                    <span key={i} className="inline-flex items-center gap-0.5 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-300 text-[9px] font-bold px-1.5 py-0.5 rounded-full border border-indigo-100 dark:border-indigo-800">
                                      <MapPin size={7}/> {loc.name}: {loc.quantity}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                            <div className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-900/30 group-hover:bg-blue-600 flex items-center justify-center flex-shrink-0 transition-colors"><Plus size={14} className="text-blue-600 dark:text-blue-400 group-hover:text-white"/></div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-6 text-slate-400 dark:text-slate-500">
                      <Search size={24} className="mb-1.5 opacity-30"/>
                      <p className="text-xs font-semibold">No products found for "{searchTerm}"</p>
                      <p className="text-[10px] mt-0.5">Try shorter name or check spelling</p>
                    </div>
                  )}
                </div>
              )}

              {/* Empty state hint */}
              {!scanMode && searchTerm.trim().length === 0 && cart.length === 0 && (
                <div className="mt-2 flex items-center gap-2 text-[10px] text-slate-400 dark:text-slate-500 px-1">
                  <span>💡</span>
                  <span>Type any keyword — "wire", "rice", "soap" — to find products</span>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 flex flex-col flex-1 min-h-0 overflow-hidden">
            <div className="px-3 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between flex-shrink-0">
              <div className="flex items-center gap-2">
                <ShoppingCart size={14} className="text-slate-500 dark:text-slate-400"/>
                <span className="font-black text-xs text-slate-700 dark:text-slate-300 uppercase tracking-wide">Cart</span>
                {cart.length > 0 && (
                  <span className="bg-blue-500 text-white text-[9px] font-black px-1.5 py-0.5 rounded-full">{cart.length} items</span>
                )}
              </div>
              {cart.length > 0 && (
                <button onClick={() => setCart([])} className="text-[10px] text-red-400 hover:text-red-600 dark:hover:text-red-300 font-bold transition-colors">Clear all</button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-3">
              {cart.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-300 dark:text-slate-600 gap-2">
                  <ShoppingCart size={32}/>
                  <p className="text-sm font-semibold">Cart is empty</p>
                  <p className="text-xs">Search a product above to add it</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {cart.map(item => {
                    const locs = productLocations[item.productId] || [];
                    const needed = item.qty;
                    let remaining = needed;
                    const plan = [];
                    for (const loc of locs) {
                      if (remaining <= 0) break;
                      const take = Math.min(loc.quantity, remaining);
                      plan.push({ name: loc.name, take });
                      remaining -= take;
                    }
                    const canFulfill = locs.length === 0 || remaining <= 0;

                    return (
                      <div key={item.productId} className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5">
                        <div className="flex items-start gap-2">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-slate-800 dark:text-slate-100 text-sm truncate">{item.name}</span>
                            </div>
                            <span className="text-[10px] text-slate-500 dark:text-slate-400">₹{item.rate} · <span className="text-blue-600 dark:text-blue-400 font-bold">{item.gstRate}% GST</span></span>

                            {/* 🔥 Smart fulfillment guide */}
                            {locs.length > 0 && (
                              <div className={`mt-1.5 rounded-lg px-2 py-1.5 text-[10px] border ${canFulfill ? 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800' : 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800'}`}>
                                <span className={`font-black flex items-center gap-1 mb-1 ${canFulfill ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                                  <MapPin size={9}/>
                                  {canFulfill ? `Pick ${needed} unit${needed > 1 ? 's' : ''}:` : `⚠ Short! Only ${needed - remaining} available:`}
                                </span>
                                <div className="flex flex-wrap gap-1">
                                  {plan.map((p, i) => (
                                    <span key={i} className={`font-bold px-1.5 py-0.5 rounded-full ${canFulfill ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300' : 'bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300'}`}>
                                      {p.take} from <span className="underline">{p.name}</span>
                                    </span>
                                  ))}
                                  {remaining > 0 && (
                                    <span className="bg-red-200 dark:bg-red-800 text-red-800 dark:text-red-100 font-black px-1.5 py-0.5 rounded-full">{remaining} short!</span>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>

                          <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                            <button onClick={() => removeFromCart(item.productId)} className="text-red-300 hover:text-red-500 dark:text-red-400/50 dark:hover:text-red-400 transition-colors">
                              <Trash2 size={13}/>
                            </button>
                            <div className="flex items-center bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-lg shadow-sm">
                              <button onClick={() => changeQty(item.productId, -1)} className="px-1.5 py-1 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 rounded-l-lg transition-colors"><Minus size={11}/></button>
                              <input type="number" min="0" step="any" aria-label={`${item.name} quantity`} value={item.qtyText ?? item.qty} onChange={(e) => typeQty(item.productId, e.target.value)} onBlur={() => settleQty(item.productId)} className="w-12 text-center text-xs font-black text-slate-800 dark:text-slate-100 outline-none border-none hide-arrows bg-transparent" />
                              <button onClick={() => changeQty(item.productId, 1)} className="px-1.5 py-1 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 rounded-r-lg transition-colors"><Plus size={11}/></button>
                            </div>
                            <span className="font-black text-slate-800 dark:text-slate-100 text-sm">₹{(item.rate * item.qty).toFixed(0)}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* COL 3 — OFFERS + TOTALS + PAY */}
        <div className="w-full xl:w-72 xl:flex-shrink-0 flex flex-col gap-3 overflow-y-auto custom-scrollbar">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="px-3 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 flex items-center gap-2">
              <Tag size={13} className="text-indigo-100"/>
              <span className="text-white font-black text-xs uppercase tracking-wide">Offers & Discounts</span>
            </div>
            <div className="p-3 space-y-2.5">
              {suggestedCoupons.length > 0 && appliedDiscount.type !== 'COUPON' && (
                <div>
                  <p className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-1.5">Available Coupons</p>
                  <div className="flex flex-wrap gap-1">
                    {suggestedCoupons.map(c => (
                      <span key={c.id} onClick={() => { setCouponCode(c.code); handleApplyCoupon(c.code); }} className="cursor-pointer bg-indigo-100 dark:bg-indigo-900/40 hover:bg-indigo-200 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold px-2 py-1 rounded-lg border border-indigo-200 dark:border-indigo-800 transition-colors flex items-center gap-1">
                        🎟 {c.code} <span className="text-indigo-500 dark:text-indigo-400">({c.discountType === 'FLAT' ? `₹${c.discountValue}` : `${c.discountValue}%`} off)</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex gap-1.5">
                <div className="relative flex-1">
                  <Tag size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500"/>
                  <input type="text" placeholder="Coupon code" value={couponCode} onChange={e => setCouponCode(e.target.value)} disabled={appliedDiscount.type === 'COUPON'} className="w-full pl-7 pr-2 py-2 border border-slate-200 dark:border-slate-700 rounded-lg text-xs outline-none focus:border-indigo-400 dark:focus:border-indigo-500 uppercase disabled:bg-slate-100 dark:disabled:bg-slate-800 font-mono tracking-wider bg-white dark:bg-slate-900 dark:text-slate-100 transition-colors"/>
                </div>
                {appliedDiscount.type === 'COUPON' ? (
                  <button onClick={() => setAppliedDiscount({type: 'NONE', amount: 0, code: ''})} className="bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400 px-3 rounded-lg text-xs font-black border border-red-200 dark:border-red-800 hover:bg-red-200 dark:hover:bg-red-900/60 transition-colors">✕</button>
                ) : (
                  <button onClick={() => handleApplyCoupon(couponCode)} className="bg-indigo-600 text-white px-3 rounded-lg text-xs font-black hover:bg-indigo-700 transition-colors">Apply</button>
                )}
              </div>
              {appliedDiscount.type === 'COUPON' && (
                <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-900/20 px-2 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800">
                  ✅ Coupon "{appliedDiscount.code}" applied — ₹{appliedDiscount.amount.toFixed(2)} off
                </p>
              )}
              {appliedDiscount.type !== 'COUPON' && (
                <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-800 rounded-lg px-2.5 py-2 border border-slate-200 dark:border-slate-700">
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Manual Discount</span>
                  <div className="flex items-center gap-1.5">
                    <div className="flex border border-slate-300 dark:border-slate-600 rounded-lg overflow-hidden">
                      <button onClick={() => handleManualDiscountChange(manualDiscountInput, 'FLAT')} className={`px-2 py-1 text-[10px] font-black transition-colors ${manualDiscountType === 'FLAT' ? 'bg-emerald-500 text-white' : 'bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>₹</button>
                      <button onClick={() => handleManualDiscountChange(manualDiscountInput, 'PERCENT')} className={`px-2 py-1 text-[10px] font-black transition-colors ${manualDiscountType === 'PERCENT' ? 'bg-emerald-500 text-white' : 'bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>%</button>
                    </div>
                    <input type="number" min="0" value={manualDiscountInput} onChange={e => handleManualDiscountChange(e.target.value, manualDiscountType)} placeholder="0" className="w-16 text-right p-1 border-b-2 border-emerald-400 outline-none font-black text-emerald-600 dark:text-emerald-400 text-sm bg-transparent"/>
                  </div>
                </div>
              )}
            </div>
          </div>
          <div className="bg-slate-800 dark:bg-slate-950 rounded-xl overflow-hidden shadow-sm">
            <div className="px-3 py-3 space-y-1.5">
              <div className="flex justify-between text-slate-300 text-xs"><span>Subtotal (Taxable)</span><span>₹{subtotal.toFixed(2)}</span></div>
              {!isInterState ? (
                <>
                  <div className="flex justify-between text-slate-400 text-[10px] pl-2"><span>CGST</span><span>+₹{cgst.toFixed(2)}</span></div>
                  <div className="flex justify-between text-slate-400 text-[10px] pl-2"><span>SGST</span><span>+₹{sgst.toFixed(2)}</span></div>
                </>
              ) : (
                <div className="flex justify-between text-slate-400 text-[10px] pl-2"><span>IGST</span><span>+₹{igst.toFixed(2)}</span></div>
              )}
              {appliedDiscount.amount > 0 && (
                <div className="flex justify-between text-emerald-400 text-xs font-bold"><span>Discount</span><span>−₹{appliedDiscount.amount.toFixed(2)}</span></div>
              )}
              <div className="border-t border-slate-600 my-1"/>
              <div className="flex justify-between items-end">
                <span className="text-slate-300 text-sm font-semibold">Grand Total</span>
                <span className="text-white text-2xl font-black">₹{grandTotal.toFixed(2)}</span>
              </div>
              {dueAmount > 0 && (
                <div className="bg-red-500/20 border border-red-500/30 text-red-300 text-[10px] text-center px-2 py-1 rounded-lg font-bold">
                  ⚠ Udhaar: ₹{dueAmount.toFixed(2)} added to Khata
                </div>
              )}
            </div>
            <div className="px-3 pb-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-400 text-[10px] uppercase tracking-wider font-bold">Payment Mode</span>
                <select value={paymentMode} onChange={e => setPaymentMode(e.target.value)} className="bg-slate-700 dark:bg-slate-800 border border-slate-600 dark:border-slate-700 text-white text-xs rounded-lg px-2 py-1 outline-none transition-colors">
                  <option value="CASH">💵 Cash</option>
                  <option value="UPI">📱 UPI</option>
                  <option value="BANK">🏦 Bank</option>
                  <option value="RAZORPAY">💳 Razorpay</option>
                </select>
              </div>
              <div className="flex gap-2">
                <div className="flex-1">
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-[9px] text-slate-400 uppercase font-bold">Received (₹)</label>
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input type="checkbox" checked={isFullPayment} onChange={e => { setIsFullPayment(e.target.checked); if (e.target.checked) setPaidAmount(''); }} className="accent-emerald-500"/>
                      <span className="text-[9px] text-emerald-400 font-black">FULL</span>
                    </label>
                  </div>
                  <input type="number" placeholder="0" value={isFullPayment ? grandTotal.toFixed(2) : paidAmount} onChange={e => { setPaidAmount(e.target.value); setIsFullPayment(false); }} className="w-full p-2 bg-slate-700 dark:bg-slate-800 border border-slate-600 dark:border-slate-700 rounded-lg text-white outline-none focus:border-blue-400 text-sm font-bold transition-colors"/>
                </div>
                {paymentMode !== 'CASH' && paymentMode !== 'RAZORPAY' && (
                  <div className="flex-1">
                    <label className="text-[9px] text-slate-400 uppercase font-bold mb-1 block">Ref / Txn ID</label>
                    <input type="text" placeholder="Txn ID" value={referenceNo} onChange={e => setReferenceNo(e.target.value)} className="w-full p-2 bg-slate-700 dark:bg-slate-800 border border-slate-600 dark:border-slate-700 rounded-lg text-white outline-none focus:border-blue-400 text-xs transition-colors"/>
                  </div>
                )}
              </div>
              <div className="flex gap-1.5">
                <button type="button" onClick={() => openPayModal('new')} className="flex-1 bg-violet-600 hover:bg-violet-700 text-white text-[10px] font-black py-2 rounded-lg transition-colors">💳 Razorpay</button>
                <button type="button" onClick={() => openPayModal('upi')} className="flex-1 bg-orange-500 hover:bg-orange-600 text-white text-[10px] font-black py-2 rounded-lg transition-colors">📱 UPI QR</button>
              </div>
            </div>
            <div className="flex gap-2 px-3 pb-3">
              <button onClick={handleHoldBill} className="w-1/3 bg-amber-500 hover:bg-amber-600 text-white py-2.5 rounded-xl font-black text-xs flex items-center justify-center gap-1 transition-colors"><PauseCircle size={14}/> Hold</button>
              <button disabled={isSubmitting} onClick={handleGenerateBill} className="w-2/3 bg-emerald-500 hover:bg-emerald-600 disabled:bg-slate-600 dark:disabled:bg-slate-700 text-white py-2.5 rounded-xl font-black text-sm flex items-center justify-center gap-2 transition-colors shadow-md">
                <Receipt size={16}/> {isSubmitting ? 'Please wait...' : 'Generate Bill'}
              </button>
            </div>
          </div>
        </div>
      </div>
      {showTarazuInstructions && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50">
           <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden relative">
              <div className="p-5 border-b border-slate-200 dark:border-slate-700 flex justify-between items-center bg-slate-50 dark:bg-slate-800">
                 <h2 className="font-black text-slate-800 dark:text-slate-100 flex items-center gap-2"><Scale className="text-blue-600 dark:text-blue-400"/> Connect Tarazu</h2>
                 <button onClick={() => setShowTarazuInstructions(false)} className="text-slate-400 hover:text-red-500 transition-colors"><X size={20}/></button>
              </div>
              <div className="p-6 space-y-4">
                 <div className="bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 rounded-xl p-4 text-blue-800 dark:text-blue-300 text-sm">
                    <p className="font-bold mb-2">Connect karne ke steps:</p>
                    <ol className="list-decimal pl-5 space-y-1.5 font-medium">
                       <li>Apne digital tarazu ko <b>RS232 to USB</b> cable ke zariye computer se connect karein.</li>
                       <li>Niche diye button par click karein.</li>
                       <li>Browser ke popup mein apna <b>COM Port</b> (jaise USB Serial ya COM3) select karein aur Connect dabayein.</li>
                    </ol>
                 </div>
                 <button onClick={connectTarazu} className="w-full bg-blue-600 hover:bg-blue-700 text-white py-3.5 rounded-xl font-black shadow-md transition-all flex items-center justify-center gap-2">
                    <Zap size={18}/> Select Port & Connect
                 </button>
              </div>
           </div>
        </div>
      )}
      {showUpgradeModal && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4 z-[9999]">
          <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden relative">
            <button onClick={() => setShowUpgradeModal(false)} className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 z-10 transition-colors"><X size={24} /></button>
            <div className="bg-gradient-to-r from-amber-100 to-yellow-200 dark:from-amber-900/40 dark:to-yellow-900/40 p-8 text-center border-b border-amber-300 dark:border-amber-800">
              <div className="w-20 h-20 bg-white dark:bg-slate-800 rounded-full flex items-center justify-center mx-auto mb-4 shadow-xl shadow-amber-200/50 dark:shadow-none">
                <Crown size={40} className="text-yellow-500" />
              </div>
              <h2 className="text-3xl font-black text-amber-900 dark:text-amber-100 mb-2">Limit Reached!</h2>
              <p className="text-amber-800 dark:text-amber-200 font-medium">
                {upgradeMessage || "Aapki Free Plan ki limit khatam ho gayi hai."}
              </p>
            </div>
            <div className="p-8">
              <h3 className="text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest mb-4">Why Upgrade to PRO?</h3>
              <div className="space-y-3 mb-8">
                {[
                  'Unlimited Invoices & Billing',
                  'Advanced AI Predictions & Chat',
                  'Multi-Store & Franchise Setup',
                  'Priority Support'
                ].map((feature, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <CheckCircle2 size={18} className="text-emerald-500 dark:text-emerald-400 flex-shrink-0" />
                    <span className="text-slate-700 dark:text-slate-300 font-medium">{feature}</span>
                  </div>
                ))}
              </div>
              <div className="flex gap-4">
                <button onClick={() => setShowUpgradeModal(false)} className="flex-1 py-3.5 rounded-xl font-bold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
                  Maybe Later
                </button>
                <button onClick={() => window.location.hash = '/settings'} className="flex-1 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-white py-3.5 rounded-xl font-black shadow-lg shadow-amber-200 dark:shadow-none transition-all flex items-center justify-center gap-2">
                  <Crown size={18} /> Upgrade Now
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {showDayBook && dayBookData && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col">
            <div className="p-5 border-b border-slate-200 dark:border-slate-700 flex justify-between items-center bg-indigo-50 dark:bg-indigo-900/30 rounded-t-xl">
              <h2 className="text-xl font-bold text-indigo-800 dark:text-indigo-300 flex items-center gap-2"><BookOpen /> Today's Day Book</h2>
              <button onClick={() => setShowDayBook(false)} className="text-slate-400 hover:text-red-500 transition-colors"><X size={24} /></button>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-center font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{new Date().toDateString()}</p>
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-200 dark:border-slate-700 text-center">
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Total Bills</p>
                  <p className="text-2xl font-black text-slate-800 dark:text-slate-100">{dayBookData.count}</p>
                </div>
                <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-xl border border-blue-200 dark:border-blue-800 text-center">
                  <p className="text-xs font-bold text-blue-500 dark:text-blue-400 uppercase">Total Sales</p>
                  <p className="text-2xl font-black text-blue-700 dark:text-blue-300">₹{dayBookData.totalSales.toFixed(0)}</p>
                </div>
                <div className="bg-emerald-50 dark:bg-emerald-900/20 p-4 rounded-xl border border-emerald-200 dark:border-emerald-800 text-center">
                  <p className="text-xs font-bold text-emerald-500 dark:text-emerald-400 uppercase">Collection In</p>
                  <p className="text-2xl font-black text-emerald-700 dark:text-emerald-300">₹{dayBookData.totalCollected.toFixed(0)}</p>
                </div>
                <div className="bg-red-50 dark:bg-red-900/20 p-4 rounded-xl border border-red-200 dark:border-red-800 text-center">
                  <p className="text-xs font-bold text-red-500 dark:text-red-400 uppercase">Udhaar (Due)</p>
                  <p className="text-2xl font-black text-red-700 dark:text-red-300">₹{dayBookData.totalDue.toFixed(0)}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {showBillsModal && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-40">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl w-full max-w-6xl max-h-[85vh] flex flex-col">
            <div className="p-4 border-b border-slate-200 dark:border-slate-700 flex justify-between items-center bg-slate-800 text-white rounded-t-xl flex-shrink-0">
              <h2 className="text-xl font-bold flex items-center gap-2"><FileText /> All Generated Invoices</h2>
              <div className="flex items-center gap-3">
                <button onClick={handleExportBills} className="bg-emerald-600 hover:bg-emerald-500 px-4 py-1.5 rounded-lg text-sm font-bold flex items-center gap-2 transition-colors">📥 Export Excel</button>
                <button onClick={() => setShowBillsModal(false)} className="text-slate-400 hover:text-red-400 transition-colors"><X size={24} /></button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-4 custom-scrollbar bg-slate-50 dark:bg-slate-900">
              <table className="w-full text-left border-collapse bg-white dark:bg-slate-900 rounded-lg shadow-sm">
                <thead className="bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-sm sticky top-0 shadow-sm">
                  <tr>
                    <th className="p-4 font-bold">Inv Number</th>
                    <th className="p-4 font-bold">Customer Info</th>
                    <th className="p-4 font-bold">Date</th>
                    <th className="p-4 font-bold">Grand Total</th>
                    <th className="p-4 font-bold text-center">Status</th>
                    <th className="p-4 font-bold text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {allInvoices.map(inv => (
                    <React.Fragment key={inv.id}>
                      <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                        <td className="p-4 font-black text-blue-600 dark:text-blue-400">{inv.invoiceNumber}</td>
                        <td className="p-4">
                          <p className="font-bold text-slate-800 dark:text-slate-100">{inv.partyName || 'Cash Sale'}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">{inv.party?.mobile || 'N/A'}</p>
                        </td>
                        <td className="p-4 text-sm font-medium text-slate-600 dark:text-slate-300">{new Date(inv.date).toLocaleDateString('en-IN', {day:'2-digit', month:'short', year:'numeric'})}</td>
                        <td className="p-4 font-black text-slate-800 dark:text-slate-100">
                          ₹{inv.grandTotal.toFixed(2)}
                          {inv.dueAmount > 0 && <span className="block text-xs font-bold text-red-500 dark:text-red-400">Due: ₹{inv.dueAmount.toFixed(2)}</span>}
                        </td>
                        <td className="p-4 text-center">
                          <span className={`px-3 py-1 rounded-full text-xs font-black tracking-wider ${inv.paymentStatus === 'PAID' ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400' : inv.paymentStatus === 'PARTIAL' ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-400' : 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400'}`}>
                            {inv.paymentStatus}
                          </span>
                        </td>
                        <td className="p-4 text-center flex justify-center gap-2">
                          <button onClick={() => setExpandedInvoiceId(expandedInvoiceId === inv.id ? null : inv.id)} className="text-blue-600 bg-blue-50 hover:bg-blue-100 dark:text-blue-400 dark:bg-blue-900/30 dark:hover:bg-blue-900/50 p-2 rounded-lg text-sm font-bold transition-colors" title="View Items"><Eye size={16}/></button>
                          <button onClick={() => { setPrintInvoice(inv); setShowBillsModal(false); }} className="text-indigo-600 bg-indigo-50 hover:bg-indigo-100 dark:text-indigo-400 dark:bg-indigo-900/30 dark:hover:bg-indigo-900/50 p-2 rounded-lg text-sm font-bold transition-colors" title="Print Invoice"><Printer size={16}/></button>
                          {inv.paymentStatus !== 'PAID' && (
                            <>
                              <button onClick={() => { setSelectedDueInvoice(inv); setDueAmountInput(inv.dueAmount); setShowDueModal(true); }} className="text-emerald-700 bg-emerald-50 hover:bg-emerald-100 dark:text-emerald-400 dark:bg-emerald-900/30 dark:hover:bg-emerald-900/50 p-2 rounded-lg text-sm font-bold transition-colors" title="Receive Due Payment"><Wallet size={16}/></button>
                              <button onClick={() => handleNotifyDue(inv.id)} className="text-amber-700 bg-amber-50 hover:bg-amber-100 dark:text-amber-400 dark:bg-amber-900/30 dark:hover:bg-amber-900/50 p-2 rounded-lg text-sm font-bold transition-colors" title="Send Payment Reminder Email"><Bell size={16}/></button>
                            </>
                          )}
                        </td>
                      </tr>
                      {expandedInvoiceId === inv.id && (
                        <tr className="bg-slate-100/50 dark:bg-slate-800/30">
                          <td colSpan="6" className="p-4">
                            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-3 shadow-inner">
                              <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-2 tracking-wider">Purchased Items</h4>
                              <div className="space-y-1">
                                {inv.items?.map(i => (
                                  <div key={i.id} className="flex justify-between text-sm py-1 border-b border-dashed border-slate-200 dark:border-slate-700 last:border-0">
                                    <span className="font-semibold text-slate-700 dark:text-slate-300">{i.product?.name || 'Unknown Item'} <span className="text-slate-400 dark:text-slate-500 ml-2">x {i.quantity}</span></span>
                                    <span className="font-bold text-slate-800 dark:text-slate-100">₹{i.total.toFixed(2)}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      {showDueModal && selectedDueInvoice && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col">
            <div className="p-5 border-b border-slate-200 dark:border-slate-700 flex justify-between items-center bg-emerald-50 dark:bg-emerald-900/30 rounded-t-xl">
              <h2 className="text-xl font-bold text-emerald-800 dark:text-emerald-400 flex items-center gap-2"><Wallet /> Receive Due Payment</h2>
              <button onClick={() => {setShowDueModal(false); setSelectedDueInvoice(null);}} className="text-slate-400 hover:text-red-500 transition-colors"><X size={24} /></button>
            </div>
            <div className="p-6 space-y-4">
              <div className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3 rounded-lg flex justify-between">
                <span className="text-slate-600 dark:text-slate-300 font-medium">Remaining Due:</span>
                <span className="font-black text-red-500 dark:text-red-400 text-lg">₹{selectedDueInvoice.dueAmount.toFixed(2)}</span>
              </div>
              <div>
                <label className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-1 block">Paying Amount (₹)</label>
                <input type="number" max={selectedDueInvoice.dueAmount} value={dueAmountInput} onChange={e => setDueAmountInput(e.target.value)} className="w-full p-2.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:ring-2 focus:ring-emerald-500 outline-none font-bold transition-colors" />
              </div>
              <div>
                <label className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-1 block">Payment Mode</label>
                <select value={duePaymentMode} onChange={e=>setDuePaymentMode(e.target.value)} className="w-full p-2.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:ring-2 focus:ring-emerald-500 outline-none transition-colors">
                  <option value="CASH">Cash</option><option value="UPI">UPI</option><option value="BANK">Bank Transfer</option>
                </select>
              </div>
              {duePaymentMode !== 'CASH' && duePaymentMode !== 'RAZORPAY' && (
                <div>
                  <label className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-1 block">Reference No / Txn ID</label>
                  <input type="text" value={dueRefNo} onChange={e => setDueRefNo(e.target.value)} className="w-full p-2.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:ring-2 focus:ring-emerald-500 outline-none transition-colors" />
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => { setShowDueModal(false); openPayModal('due'); }} className="bg-violet-600 hover:bg-violet-700 text-white py-2.5 rounded-xl font-black text-sm flex items-center justify-center gap-2 transition-colors">💳 Razorpay</button>
                <button onClick={() => { setShowDueModal(false); openPayModal('upi-due'); }} className="bg-orange-500 hover:bg-orange-600 text-white py-2.5 rounded-xl font-black text-sm flex items-center justify-center gap-2 transition-colors">📱 UPI QR</button>
              </div>
              <button onClick={handlePayDue} className="w-full mt-2 bg-emerald-600 hover:bg-emerald-700 text-white py-3 rounded-xl font-black text-lg transition-colors shadow-md">Confirm Cash / Manual Payment</button>
            </div>
          </div>
        </div>
      )}
      {showReturnModal && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-5 border-b border-slate-200 dark:border-slate-700 flex justify-between items-center bg-orange-50 dark:bg-orange-900/30 rounded-t-xl flex-shrink-0">
              <h2 className="text-xl font-bold text-orange-800 dark:text-orange-400 flex items-center gap-2"><RefreshCcw /> Process Return / Exchange</h2>
              <button onClick={() => {setShowReturnModal(false); setReturnInvoice(null);}} className="text-slate-400 hover:text-red-500 transition-colors"><X size={24} /></button>
            </div>
            <div className="p-6 space-y-5 bg-slate-50 dark:bg-slate-900 overflow-y-auto custom-scrollbar flex-1">
              <div className="flex gap-2 bg-white dark:bg-slate-800 p-2 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700 flex-shrink-0">
                <input type="text" placeholder="Enter Invoice No (e.g. INV-170...)" value={searchInvoiceNo} onChange={e=>setSearchInvoiceNo(e.target.value)} className="flex-1 p-2.5 bg-transparent outline-none font-medium uppercase text-slate-700 dark:text-slate-100" />
                <button onClick={searchReturnInvoice} className="bg-orange-500 text-white px-6 rounded-md font-bold hover:bg-orange-600 transition-colors shadow-sm flex items-center gap-2"><Search size={18}/> Find</button>
              </div>
              {returnInvoice && (
                <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-5 shadow-sm">
                  <div className="flex justify-between border-b border-slate-200 dark:border-slate-700 pb-3 mb-4">
                    <div>
                      <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Customer Name</p>
                      <p className="font-black text-lg text-slate-800 dark:text-slate-100">{returnInvoice.partyName}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Original Bill Total</p>
                      <p className="font-black text-lg text-slate-600 dark:text-slate-300">₹{returnInvoice.grandTotal.toFixed(2)}</p>
                    </div>
                  </div>
                  <p className="text-sm font-bold mb-3 text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-700/50 p-2 rounded px-3">Select Quantity to Return:</p>
                  <div className="space-y-3">
                    {returnInvoice.items.map(item => {
                      const maxRet = item.quantity - (item.returnedQty || 0);
                      return (
                        <div key={item.id} className="flex items-center justify-between py-3 border-b last:border-0 border-slate-100 dark:border-slate-700">
                          <div className="flex-1 pr-4">
                            <p className="font-bold text-sm text-slate-800 dark:text-slate-100">{item.product.name}</p>
                            <p className="text-xs font-medium mt-1 bg-slate-100 dark:bg-slate-700 inline-block px-2 py-0.5 rounded text-slate-500 dark:text-slate-300">Bought: {item.quantity} | Returned: <span className="text-orange-600 dark:text-orange-400 font-bold">{item.returnedQty || 0}</span></p>
                          </div>
                          {maxRet > 0 ? (
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mt-1">Return:</span>
                              <input type="number" min="0" max={maxRet} value={returnItems[item.id] || ''} onChange={e => setReturnItems({...returnItems, [item.id]: Number(e.target.value)})} placeholder="0" className="w-16 p-2 font-bold bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-600 text-center text-slate-800 dark:text-slate-100 rounded-lg outline-none focus:border-orange-500 dark:focus:border-orange-500 focus:bg-orange-50 dark:focus:bg-orange-900/20 transition-all" />
                            </div>
                          ) : (
                            <span className="text-xs bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800 px-3 py-1.5 rounded-lg font-black uppercase tracking-wider">Fully Returned</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {liveRefundAmount > 0 && (
                    <div className="mt-4 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 p-3 rounded-xl text-center shadow-inner">
                      <p className="text-emerald-800 dark:text-emerald-300 text-xs font-bold uppercase tracking-wider mb-1">Total Refund Amount (Inc. GST)</p>
                      <p className="text-3xl font-black text-emerald-600 dark:text-emerald-400">₹{liveRefundAmount.toFixed(2)}</p>
                    </div>
                  )}
                  <button onClick={processReturn} disabled={liveRefundAmount <= 0} className="w-full mt-4 bg-orange-600 hover:bg-orange-700 disabled:bg-slate-400 dark:disabled:bg-slate-700 disabled:cursor-not-allowed text-white py-3.5 rounded-xl font-black text-lg transition-colors shadow-lg flex justify-center items-center gap-2">
                    <RefreshCcw size={20}/> Process Return & Refund
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {printInvoice && (
        <div className="fixed inset-0 bg-slate-900/80 flex items-center justify-center p-4 z-50 print:bg-white print:p-0">
          <div className="bg-slate-100 dark:bg-slate-800 rounded-xl shadow-2xl w-full max-w-5xl h-[95vh] flex flex-col overflow-hidden print:h-auto print:shadow-none print:w-full">
            <div className="p-4 border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 flex justify-between items-center flex-shrink-0 no-print">
              <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2"><Printer className="text-indigo-600 dark:text-indigo-400"/> Print Invoice</h2>
              <div className="flex items-center gap-4">
                <button onClick={executePrint} className="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2 rounded-lg font-bold flex items-center gap-2 shadow-sm transition-colors"><Printer size={18}/> Print Now</button>
                <button onClick={() => setPrintInvoice(null)} className="bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-300 p-2 rounded-lg transition-colors"><X size={20}/></button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 md:p-8 flex justify-center bg-slate-200 dark:bg-slate-800 custom-scrollbar print:bg-white print:p-0 print:overflow-visible">
              <div id="printable-invoice-container" className="bg-white dark:bg-white shadow-xl mx-auto p-3 text-black dark:text-black font-mono leading-tight w-[80mm] print:w-full print:shadow-none print:p-0">
                <div className="text-center mb-2">
                  <h1 className="text-lg font-bold uppercase">{printInvoice.admin?.firmName || 'MY FIRM'}</h1>
                  <p className="text-[10px]">{printInvoice.admin?.state || ADMIN_STATE}</p>
                  <p className="text-[10px]">GSTIN: {printInvoice.admin?.gstin || 'URD'}</p>
                  <p className="text-[10px]">Ph: {printInvoice.admin?.mobile}</p>
                </div>
                <div className="border-t border-dashed border-black my-1"></div>
                <div className="text-[10px] mb-1">
                  <p>Bill No: {printInvoice.invoiceNumber}</p>
                  <p>Date: {new Date(printInvoice.date).toLocaleString('en-IN')}</p>
                  <p>Customer: {printInvoice.partyName}</p>
                  {printInvoice.party?.mobile && <p>Ph: {printInvoice.party?.mobile}</p>}
                  {printInvoice.party?.gstin && <p>GSTIN: {printInvoice.party?.gstin}</p>}
                </div>
                <div className="border-t border-dashed border-black my-1"></div>
                <table className="w-full text-[10px] text-left">
                  <thead>
                    <tr className="border-b border-black">
                      <th className="py-1 w-1/2">Item</th>
                      <th className="py-1 text-center">Qty</th>
                      <th className="py-1 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {printInvoice.items?.map(item => (
                      <tr key={item.id}>
                        <td className="py-1 align-top pr-1">{item.product?.name} <br/><span className="text-[8px] text-gray-600">₹{item.rate} + GST</span></td>
                        <td className="py-1 align-top text-center">{item.quantity}</td>
                        <td className="py-1 align-top text-right">₹{item.total.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="border-t border-black my-1"></div>
                <div className="text-[10px] space-y-0.5 mt-1">
                  <div className="flex justify-between"><span>Subtotal:</span> <span>₹{printInvoice.totalTaxable.toFixed(2)}</span></div>
                  {(printInvoice.totalIgst || 0) > 0 ? (
                    <div className="flex justify-between"><span>IGST:</span> <span>₹{printInvoice.totalIgst.toFixed(2)}</span></div>
                  ) : (
                    <>
                      <div className="flex justify-between"><span>CGST:</span> <span>₹{(printInvoice.totalCgst || 0).toFixed(2)}</span></div>
                      <div className="flex justify-between"><span>SGST:</span> <span>₹{(printInvoice.totalSgst || 0).toFixed(2)}</span></div>
                    </>
                  )}
                  {printInvoice.discount > 0 && <div className="flex justify-between"><span>Discount:</span> <span>- ₹{printInvoice.discount.toFixed(2)}</span></div>}
                </div>
                <div className="border-t border-dashed border-black my-1"></div>
                <div className="flex justify-between font-black text-sm my-1">
                  <span>GRAND TOTAL</span>
                  <span>₹{printInvoice.grandTotal.toFixed(2)}</span>
                </div>
                <div className="text-[10px]">
                  <div className="flex justify-between"><span>Paid ({printInvoice.paymentStatus}):</span> <span>₹{printInvoice.paidAmount.toFixed(2)}</span></div>
                  {printInvoice.dueAmount > 0 && <div className="flex justify-between font-bold text-red-600"><span>Due:</span> <span>₹{printInvoice.dueAmount.toFixed(2)}</span></div>}
                </div>
                <div className="border-t border-dashed border-black my-2"></div>
                <div className="text-center text-[9px] mt-2 mb-4">
                  <p>Thank you for shopping with us!</p>
                  <p>Visit Again</p>
                  <p className="mt-1 text-[8px] text-gray-400">Powered by munshiPro</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {showPayModal && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-[60]">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden">
            <div className={`px-5 py-4 flex items-center justify-between ${
              payModalFor === 'upi' || payModalFor === 'upi-due'
                ? 'bg-gradient-to-r from-orange-500 to-amber-500 dark:from-orange-600 dark:to-amber-600'
                : 'bg-gradient-to-r from-violet-600 to-purple-600 dark:from-violet-700 dark:to-purple-700'
            }`}>
              <div>
                <h2 className="text-white font-black text-base">
                  {payModalFor === 'upi' || payModalFor === 'upi-due' ? '📱 UPI QR Payment' : '💳 Online Payment'}
                </h2>
                <p className="text-white/80 text-sm font-bold">
                  ₹{(payModalFor === 'due' || payModalFor === 'upi-due'
                    ? (selectedDueInvoice?.dueAmount || 0)
                    : grandTotal
                  ).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </p>
              </div>
              <button onClick={closePayModal} className="text-white/80 hover:text-white text-xl font-black transition-colors">✕</button>
            </div>

            {paySuccess ? (
              <div className="p-8 flex flex-col items-center gap-3 text-center">
                <div className="text-6xl">✅</div>
                <p className="font-black text-green-700 dark:text-green-400 text-xl">Payment Received!</p>
                <p className="text-sm text-slate-500 dark:text-slate-400">Invoice marked as paid.</p>
                <button onClick={closePayModal} className="mt-2 bg-green-600 hover:bg-green-700 text-white font-bold px-6 py-2 rounded-xl text-sm transition-colors">Done</button>
              </div>
            ) : (
              <div className="p-5 space-y-4">
                {payConfig && !payConfig.hasRzp && !payConfig.hasUpi && (
                  <div className="text-center py-6 space-y-4">
                    <div className="text-5xl">⚙️</div>
                    <p className="font-black text-slate-700 dark:text-slate-200">No payment method configured</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      To collect digital payments, add either:<br/>
                      <b>• UPI ID</b> — 100% free (PhonePe, GPay, Paytm)<br/>
                      <b>• Razorpay keys</b> — card/UPI/netbanking (~2% fee)
                    </p>
                    <button onClick={() => { closePayModal(); window.location.hash = '/settings'; }} className="w-full bg-violet-600 text-white font-bold px-5 py-2.5 rounded-xl text-sm hover:bg-violet-700 transition-colors">
                      ⚙️ Open Settings
                    </button>
                  </div>
                )}

                {(payModalFor === 'upi' || payModalFor === 'upi-due') && payConfig?.hasUpi && (
                  <div className="space-y-3">
                    {upiTxnStep === 'qr' && (
                      <>
                        <div className="bg-green-50 dark:bg-green-900/30 border border-green-200 dark:border-green-800 rounded-xl px-3 py-2 flex items-center justify-between">
                          <div>
                            <p className="text-xs font-black text-green-700 dark:text-green-400">✅ 100% FREE — Zero transaction fees</p>
                            <p className="text-[11px] text-green-600 dark:text-green-500">Amount ₹{Number(payModalFor === 'upi-due' ? selectedDueInvoice?.dueAmount : grandTotal).toFixed(2)} is pre-filled in the QR</p>
                          </div>
                          {payConfig?.hasRzp && (payModalFor === 'upi-due') && (
                            <button onClick={() => generateRazorpayQr(selectedDueInvoice.id)} disabled={payQrLoading} className="text-[10px] font-black text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800 rounded-lg px-2 py-1 hover:bg-blue-50 dark:hover:bg-blue-900/30 whitespace-nowrap ml-2 transition-colors">
                              {payQrLoading ? '⏳' : '🔲 Auto-confirm QR'}
                            </button>
                          )}
                        </div>
                        {!payQrData && (
                          <StaticUpiQr upiId={payConfig.upiId} firmName={payConfig.firmName} amount={payModalFor === 'upi-due' ? selectedDueInvoice?.dueAmount : grandTotal} note={payModalFor === 'upi-due' ? `Due ${selectedDueInvoice?.invoiceNumber}` : 'Purchase'} />
                        )}
                        {payQrData && (
                          <div className="flex flex-col items-center gap-2">
                            <div className="bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 rounded-xl px-3 py-1.5 text-center">
                              <p className="text-[11px] font-black text-blue-700 dark:text-blue-400">🔲 Tracked QR — auto-confirms on payment</p>
                              <p className="text-[10px] text-blue-500 dark:text-blue-500">Polling every 5s · ⏱ {Math.floor(payQrTimer/60).toString().padStart(2,'0')}:{(payQrTimer%60).toString().padStart(2,'0')}</p>
                            </div>
                            {payQrData.qrImageUrl
                              ? <img src={payQrData.qrImageUrl} alt="UPI QR" className="rounded-2xl border-2 border-blue-200 shadow" style={{ width: 200 }}/>
                              : <div id="billing-rzp-qr" className="rounded-2xl border border-slate-200 bg-white p-2"/>
                            }
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">Scan · Pay ₹{Number(payModalFor === 'upi-due' ? selectedDueInvoice?.dueAmount : grandTotal).toFixed(2)} · Done ✓</p>
                          </div>
                        )}
                        {!payQrData && (
                          <button onClick={() => setUpiTxnStep('confirm')} className="w-full bg-green-600 hover:bg-green-700 text-white font-black py-3 rounded-xl text-sm flex items-center justify-center gap-2 transition-colors">✅ Customer Has Paid →</button>
                        )}
                      </>
                    )}
                    {upiTxnStep === 'confirm' && (
                      <div className="space-y-4">
                        <div className="text-center">
                          <div className="text-4xl mb-2">📲</div>
                          <p className="font-black text-slate-800 dark:text-slate-100">Confirm Payment</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Ask customer to show their payment screen</p>
                        </div>
                        <div className="bg-green-50 dark:bg-green-900/30 border border-green-200 dark:border-green-800 rounded-xl p-3 flex items-center justify-between">
                          <span className="text-sm font-bold text-slate-700 dark:text-slate-300">Amount Paid</span>
                          <span className="font-black text-green-700 dark:text-green-400 text-lg">
                            ₹{Number(payModalFor === 'upi-due' ? selectedDueInvoice?.dueAmount : grandTotal).toFixed(2)}
                          </span>
                        </div>
                        <div>
                          <label className="text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5 block">
                            UPI Transaction ID / Reference No.
                            <span className="text-slate-400 dark:text-slate-500 font-normal ml-1">(Optional but recommended)</span>
                          </label>
                          <input type="text" placeholder="e.g. 426312345678  or  T2504091234" value={upiTxnId} onChange={e => setUpiTxnId(e.target.value)} className="w-full bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 focus:border-green-400 dark:focus:border-green-500 rounded-xl px-3 py-2.5 text-sm font-mono text-slate-800 dark:text-slate-100 outline-none transition-colors" autoFocus />
                        </div>

                        <div className="flex gap-2">
                          <button onClick={() => setUpiTxnStep('qr')}
                            className="flex-1 border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 font-bold py-2.5 rounded-xl text-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
                            ← Back
                          </button>
                          <button
                            onClick={() => {
                              const invoiceId = payModalFor === 'upi-due' ? selectedDueInvoice?.id : null;
                              const amount    = payModalFor === 'upi-due' ? selectedDueInvoice?.dueAmount : grandTotal;
                              if (invoiceId) {
                                confirmUpiPayment(invoiceId, amount, upiTxnId);
                              } else {
                                setPaymentMode('UPI');
                                setReferenceNo(upiTxnId);
                                closePayModal();
                                toast.success(`UPI confirmed${upiTxnId ? ` · Ref: ${upiTxnId}` : ''}. Now click Generate Bill.`, { duration: 4000 });
                              }
                            }}
                            className="flex-1 bg-green-600 hover:bg-green-700 text-white font-black py-2.5 rounded-xl text-sm flex items-center justify-center gap-2 transition-colors">
                            ✅ Confirm & Save
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {(payModalFor === 'upi' || payModalFor === 'upi-due') && !payConfig?.hasUpi && payConfig?.hasRzp && (
                  <div className="space-y-3">
                    <div className="bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800 rounded-xl p-3 text-xs text-amber-700 dark:text-amber-400">
                      <p className="font-black mb-1">💡 No UPI ID configured</p>
                      <p>You can still collect UPI payment via Razorpay (2% fee) or add your UPI ID in Settings for free QR.</p>
                    </div>
                    <button onClick={() => { closePayModal(); window.location.hash = '/settings'; }}
                      className="w-full border-2 border-orange-400 dark:border-orange-600 text-orange-700 dark:text-orange-400 font-bold py-2.5 rounded-xl text-sm hover:bg-orange-50 dark:hover:bg-orange-900/20 transition-colors">
                      ➕ Add Free UPI ID in Settings
                    </button>
                    <p className="text-center text-xs text-slate-400 font-bold">— or —</p>
                    <button onClick={async () => {
                      const invId = payModalFor === 'upi-due' ? selectedDueInvoice?.id : null;
                      if (invId) await startRazorpayCheckout(invId, selectedDueInvoice.dueAmount, `Due ${selectedDueInvoice.invoiceNumber}`);
                      else { closePayModal(); setPaymentMode('RAZORPAY'); toast('Generate bill first, then use 💳 on invoice row', { icon: 'ℹ️' }); }
                    }} disabled={payQrLoading}
                      className="w-full bg-violet-600 hover:bg-violet-700 text-white font-black py-2.5 rounded-xl text-sm disabled:opacity-60 transition-colors">
                      {payQrLoading ? '⏳...' : '💳 Use Razorpay Checkout (2% fee)'}
                    </button>
                  </div>
                )}

                {(payModalFor === 'new' || payModalFor === 'due') && payConfig?.hasRzp && (
                  <div className="space-y-3">
                    <div className="bg-violet-50 dark:bg-violet-900/30 border border-violet-200 dark:border-violet-800 rounded-xl p-4 text-center">
                      <p className="text-xs text-violet-500 dark:text-violet-400 font-bold uppercase tracking-wide mb-1">Amount to Collect</p>
                      <p className="text-3xl font-black text-violet-800 dark:text-violet-300">
                        ₹{Number(payModalFor === 'due' ? selectedDueInvoice?.dueAmount : grandTotal).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        if (payModalFor === 'new') {
                          startRazorpayForNewBill();
                        } else {
                          startRazorpayCheckout(
                            selectedDueInvoice.id,
                            selectedDueInvoice.dueAmount,
                            `Due — ${selectedDueInvoice.invoiceNumber}`
                          );
                        }
                      }}
                      disabled={payQrLoading} className="w-full bg-violet-600 hover:bg-violet-700 active:scale-95 text-white font-black py-3.5 rounded-xl text-sm disabled:opacity-60 flex items-center justify-center gap-2 shadow-md transition-all">
                      {payQrLoading
                        ? <><span className="animate-spin">⏳</span> Opening Razorpay...</>
                        : <>💳 Pay ₹{Number(payModalFor === 'due' ? selectedDueInvoice?.dueAmount : grandTotal).toFixed(2)} via Razorpay</>
                      }
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
    {cameraOpen && (
      <BarcodeScanner title="Scan to Add to Cart" onScan={handleCameraScan} onClose={() => setCameraOpen(false)} />
    )}
  </>
  );
};

export default Billing;