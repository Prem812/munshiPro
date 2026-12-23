import { useState, useEffect, useRef } from 'react';
import api from '../api/axiosConfig';
import toast from 'react-hot-toast';
import { QrCode, CreditCard, Smartphone, CheckCircle, Loader, X, RefreshCw, Copy } from 'lucide-react';

function QRCodeImage({ value, size = 220 }) {
  const ref = useRef(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    if (!value || !ref.current) return;
    // Try using qrcode library if available
    if (window.QRCode) {
      ref.current.innerHTML = '';
      try {
        new window.QRCode(ref.current, {
          text:   value,
          width:  size,
          height: size,
          colorDark:  '#1e293b',
          colorLight: '#ffffff',
          correctLevel: window.QRCode.CorrectLevel?.M || 1,
        });
      } catch { setFallback(true); }
    } else {
      // Load qrcode.js from CDN dynamically
      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
      script.onload = () => {
        if (ref.current && window.QRCode) {
          ref.current.innerHTML = '';
          try {
            new window.QRCode(ref.current, {
              text: value, width: size, height: size,
              colorDark: '#1e293b', colorLight: '#ffffff',
            });
          } catch { setFallback(true); }
        }
      };
      script.onerror = () => setFallback(true);
      document.head.appendChild(script);
    }
  }, [value, size]);

  if (fallback) {
    return (
      <div className="bg-slate-100 dark:bg-slate-800 rounded-xl flex flex-col items-center justify-center p-4 text-center transition-colors" style={{ width: size, height: size }}>
        <QrCode size={32} className="text-slate-400 dark:text-slate-500 mb-2 transition-colors"/>
        <p className="text-xs text-slate-500 dark:text-slate-400 transition-colors">Open your UPI app and scan, or use the link below.</p>
      </div>
    );
  }
  return <div ref={ref} className="rounded-xl overflow-hidden shadow-inner border border-slate-200 dark:border-slate-700 bg-white transition-colors"/>;
}

// ── Main PaymentQR component ──────────────────────────────────────────────
export default function PaymentQR({
  invoiceId,          // string — pass this to pay an invoice
  customerOrderId,    // string — pass this to pay a customer order
  amount,             // number
  description,        // string
  onSuccess,          // () => void — called after payment confirmed
  onClose,            // () => void
}) {
  const [mode,       setMode]    = useState(null);      // 'checkout' | 'upi-qr' | 'static-upi'
  const [loading,    setLoading] = useState(true);
  const [paying,     setPaying]  = useState(false);
  const [paid,       setPaid]    = useState(false);
  const [qrData,     setQrData]  = useState(null);      // Razorpay QR response
  const [staticUpi,  setStaticUpi] = useState(null);    // static UPI response
  const [rzpOrder,   setRzpOrder]  = useState(null);    // Razorpay order data
  const [config,     setConfig]    = useState(null);    // { keyId, upiId, hasRzp }
  const pollRef  = useRef(null);
  const timeRef  = useRef(null);
  const [timeLeft, setTimeLeft] = useState(900); // 15 min

  // Detect capabilities
  useEffect(() => {
    detectCapabilities();
    return () => { clearInterval(pollRef.current); clearInterval(timeRef.current); };
  }, []);

  async function detectCapabilities() {
    setLoading(true);
    try {
      // Try getting Razorpay key
      let rzpKey = null;
      let hasUpi  = false;
      try {
        const { data } = await api.get('/payments/razorpay-key');
        rzpKey = data.keyId;
      } catch {}

      try {
        const { data } = await api.get('/payments/upi-qr');
        hasUpi = !!data.upiId;
        setStaticUpi(data);
      } catch {}

      setConfig({ hasRzp: !!rzpKey, keyId: rzpKey, hasUpi });
      // Default to best available mode
      if (rzpKey) setMode('checkout');
      else if (hasUpi) setMode('static-upi');
      else setMode(null);
    } catch { setMode(null); }
    finally { setLoading(false); }
  }

  // Load Razorpay checkout SDK
  function loadRazorpayScript() {
    return new Promise(resolve => {
      if (window.Razorpay) return resolve(true);
      const s = document.createElement('script');
      s.src   = 'https://checkout.razorpay.com/v1/checkout.js';
      s.onload = () => resolve(true);
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
  }

  async function startRazorpayCheckout() {
    setPaying(true);
    try {
      const loaded = await loadRazorpayScript();
      if (!loaded) throw new Error('Razorpay SDK failed to load');

      // Create order on backend
      let orderData;
      if (invoiceId) {
        const { data } = await api.post(`/payments/invoice/${invoiceId}/create-order`);
        orderData = data;
      } else if (customerOrderId) {
        const { data } = await api.post(`/payments/order/${customerOrderId}/create-order`);
        orderData = data;
      }
      if (!orderData) throw new Error('Could not create payment order');
      setRzpOrder(orderData);

      const options = {
        key:         orderData.keyId,
        amount:      Math.round(Number(orderData.amount) * 100),
        currency:    'INR',
        name:        'munshiPro',
        description: description || `Payment of ₹${orderData.amount}`,
        order_id:    orderData.razorpayOrderId,
        prefill:     {},
        config: {
          display: {
            blocks: {
              banks: { name: 'Pay via UPI', instruments: [{ method: 'upi' }] },
            },
            sequence: ['block.banks'],
            preferences: { show_default_blocks: true },
          },
        },
        handler: async function(response) {
          await verifyPayment(response);
        },
        modal: {
          ondismiss: () => { setPaying(false); },
        },
        theme: { color: '#16a34a' },
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (e) {
      toast.error(e.message || 'Payment failed');
      setPaying(false);
    }
  }

  async function startUpiQr() {
    setPaying(true);
    setMode('upi-qr');
    try {
      let qr;
      if (invoiceId) {
        const { data } = await api.post(`/payments/invoice/${invoiceId}/upi-qr`);
        qr = data;
      } else if (customerOrderId) {
        const { data } = await api.post(`/payments/order/${customerOrderId}/upi-qr`);
        qr = data;
      }
      setQrData(qr);
      startPolling(qr.qrId);
      startTimer(900);
    } catch (e) {
      toast.error('Could not generate QR code. Please use checkout instead.');
      setMode('checkout');
    } finally { setPaying(false); }
  }

  function startTimer(secs) {
    setTimeLeft(secs);
    clearInterval(timeRef.current);
    timeRef.current = setInterval(() => {
      setTimeLeft(t => {
        if (t <= 1) { clearInterval(timeRef.current); return 0; }
        return t - 1;
      });
    }, 1000);
  }

  function startPolling(qrId) {
    // Poll every 5 seconds to check if QR payment was captured
    clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      try {
        if (invoiceId) {
          const { data } = await api.get(`/payments/invoice/${invoiceId}/status`).catch(() => ({ data: null }));
          if (data?.paymentStatus === 'PAID') { onPaymentSuccess(); return; }
        }
      } catch {}
    }, 5000);
  }

  async function verifyPayment(response) {
    try {
      if (invoiceId) {
        await api.post('/payments/invoice/verify', {
          razorpayOrderId:   response.razorpay_order_id,
          razorpayPaymentId: response.razorpay_payment_id,
          razorpaySignature: response.razorpay_signature,
        });
      } else if (customerOrderId) {
        await api.post('/payments/order/verify', {
          razorpayOrderId:   response.razorpay_order_id,
          razorpayPaymentId: response.razorpay_payment_id,
          razorpaySignature: response.razorpay_signature,
          customerOrderId,
        });
      }
      onPaymentSuccess();
    } catch {
      toast.error('Payment verification failed. Please contact support.');
    }
  }

  function onPaymentSuccess() {
    clearInterval(pollRef.current);
    clearInterval(timeRef.current);
    setPaid(true);
    toast.success('Payment successful! 🎉');
    setTimeout(() => { onSuccess?.(); }, 1500);
  }

  function copyUpiLink() {
    const link = staticUpi?.upiLink || qrData?.upiLink;
    if (link) {
      navigator.clipboard.writeText(link).then(() => toast.success('UPI link copied!'));
    }
  }

  const fmtTime = s => `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;

  if (loading) return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 transition-colors backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 flex flex-col items-center gap-3 transition-colors shadow-2xl">
        <Loader className="animate-spin text-green-600 dark:text-green-500" size={30}/>
        <p className="text-sm text-slate-600 dark:text-slate-300 font-bold transition-colors">Loading payment options...</p>
      </div>
    </div>
  );

  if (paid) return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 transition-colors backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 flex flex-col items-center gap-3 text-center transition-colors shadow-2xl">
        <CheckCircle className="text-green-500 dark:text-green-400" size={52}/>
        <h2 className="text-xl font-black text-slate-800 dark:text-slate-100 transition-colors">Payment Successful!</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 transition-colors">₹{Number(amount || 0).toFixed(2)} received</p>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4 transition-colors backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden transition-colors">
        {/* Header */}
        <div className="bg-gradient-to-r from-green-600 to-emerald-600 dark:from-green-700 dark:to-emerald-700 px-5 py-4 flex items-center justify-between transition-colors">
          <div>
            <h2 className="text-white font-black text-lg">Collect Payment</h2>
            <p className="text-green-100 text-sm">₹{Number(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
          </div>
          <button onClick={onClose} className="text-white/80 hover:text-white transition-colors"><X size={20}/></button>
        </div>

        {/* Mode selector */}
        {config && (
          <div className="flex border-b dark:border-slate-800 transition-colors">
            {config.hasRzp && (
              <button onClick={() => setMode('checkout')}
                className={`flex-1 py-2.5 text-xs font-black flex flex-col items-center gap-1 transition-all
                  ${mode === 'checkout' ? 'border-b-2 border-green-600 dark:border-green-500 text-green-700 dark:text-green-400 bg-green-50 dark:bg-green-900/30' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}>
                <CreditCard size={16}/> Card / UPI / NB
              </button>
            )}
            {config.hasRzp && invoiceId && (
              <button onClick={() => setMode('upi-qr')}
                className={`flex-1 py-2.5 text-xs font-black flex flex-col items-center gap-1 transition-all
                  ${mode === 'upi-qr' ? 'border-b-2 border-blue-600 dark:border-blue-500 text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}>
                <QrCode size={16}/> UPI QR (Tracked)
              </button>
            )}
            {config.hasUpi && (
              <button onClick={() => setMode('static-upi')}
                className={`flex-1 py-2.5 text-xs font-black flex flex-col items-center gap-1 transition-all
                  ${mode === 'static-upi' ? 'border-b-2 border-orange-500 dark:border-orange-500 text-orange-700 dark:text-orange-400 bg-orange-50 dark:bg-orange-900/30' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}>
                <Smartphone size={16}/> Static UPI QR
              </button>
            )}
          </div>
        )}

        <div className="p-5">
          {/* ── Razorpay Checkout ── */}
          {mode === 'checkout' && !qrData && (
            <div className="text-center space-y-4">
              <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4 transition-colors">
                <p className="text-sm text-slate-600 dark:text-slate-300 mb-1 transition-colors">The customer will be redirected to Razorpay secure checkout.</p>
                <p className="text-xs text-slate-400 dark:text-slate-500 transition-colors">Supports: UPI · Card · Net Banking · Wallets</p>
              </div>
              <button onClick={startRazorpayCheckout} disabled={paying}
                className="w-full bg-green-600 text-white font-black py-3 rounded-xl text-sm hover:bg-green-700 disabled:opacity-60 flex items-center justify-center gap-2 transition-colors">
                {paying ? <><Loader className="animate-spin" size={16}/> Opening checkout...</> : <><CreditCard size={16}/> Open Razorpay Checkout</>}
              </button>
            </div>
          )}

          {/* ── Razorpay UPI QR ── */}
          {mode === 'upi-qr' && (
            <div className="text-center space-y-3">
              {!qrData && (
                <button onClick={startUpiQr} disabled={paying}
                  className="w-full bg-blue-600 text-white font-black py-3 rounded-xl text-sm hover:bg-blue-700 disabled:opacity-60 flex items-center justify-center gap-2 transition-colors">
                  {paying ? <><Loader className="animate-spin" size={16}/> Generating QR...</> : <><QrCode size={16}/> Generate UPI QR Code</>}
                </button>
              )}
              {qrData && (
                <>
                  <div className="flex flex-col items-center gap-2">
                    {qrData.qrImageUrl ? (
                      <img src={qrData.qrImageUrl} alt="UPI QR Code" className="rounded-xl border border-slate-200 dark:border-slate-700 transition-colors"
                        style={{ width: 220, height: 220 }} onError={() => {}}/>
                    ) : (
                      <QRCodeImage value={qrData.upiLink || ''} size={220}/>
                    )}
                    <p className="text-xs text-slate-500 dark:text-slate-400 transition-colors">Scan with any UPI app</p>
                    {timeLeft > 0 ? (
                      <div className="bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 rounded-lg px-3 py-1 text-xs font-bold transition-colors">
                        ⏱ Expires in {fmtTime(timeLeft)}
                      </div>
                    ) : (
                      <div className="bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 rounded-lg px-3 py-1 text-xs font-bold transition-colors">QR expired</div>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => startUpiQr()}
                      className="flex-1 border border-blue-200 dark:border-blue-800/50 text-blue-700 dark:text-blue-400 text-xs font-bold py-2 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-900/30 flex items-center justify-center gap-1 transition-colors">
                      <RefreshCw size={12}/> Refresh QR
                    </button>
                    {qrData.upiLink && (
                      <button onClick={copyUpiLink}
                        className="flex-1 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50 flex items-center justify-center gap-1 transition-colors">
                        <Copy size={12}/> Copy UPI Link
                      </button>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-400 dark:text-slate-500 transition-colors">Payment auto-confirmed when customer pays. Polling every 5s.</p>
                  <button onClick={onPaymentSuccess}
                    className="w-full border border-green-500 dark:border-green-600 text-green-700 dark:text-green-400 text-xs font-bold py-2 rounded-lg hover:bg-green-50 dark:hover:bg-green-900/20 transition-colors">
                    ✓ Mark as Paid Manually
                  </button>
                </>
              )}
            </div>
          )}

          {/* ── Static UPI QR ── */}
          {mode === 'static-upi' && staticUpi && (
            <div className="text-center space-y-3">
              <div className="flex flex-col items-center gap-2">
                <QRCodeImage value={staticUpi.upiLink} size={220}/>
                <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl px-4 py-2 text-sm transition-colors border border-transparent dark:border-slate-800">
                  <p className="text-slate-500 dark:text-slate-400 text-xs transition-colors">UPI ID</p>
                  <p className="font-black text-slate-800 dark:text-slate-100 transition-colors">{staticUpi.upiId}</p>
                  {amount && <p className="text-green-700 dark:text-green-400 text-xs font-bold mt-1 transition-colors">Amount: ₹{Number(amount).toFixed(2)}</p>}
                </div>
                <p className="text-xs text-slate-400 dark:text-slate-500 transition-colors">Scan with PhonePe · GPay · Paytm · Any UPI app</p>
              </div>
              <div className="flex gap-2">
                <button onClick={copyUpiLink}
                  className="flex-1 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50 flex items-center justify-center gap-1 transition-colors">
                  <Copy size={12}/> Copy Link
                </button>
                {typeof navigator?.share === 'function' && (
                  <button onClick={() => navigator.share({ title: 'Pay UPI', url: staticUpi.upiLink })}
                    className="flex-1 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50 flex items-center justify-center gap-1 transition-colors">
                    <Smartphone size={12}/> Share
                  </button>
                )}
              </div>
              <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 rounded-lg px-3 py-2 text-xs text-amber-700 dark:text-amber-400 transition-colors">
                ⚠️ Static QR does not auto-confirm. Click below once customer pays.
              </div>
              <button onClick={onPaymentSuccess}
                className="w-full bg-green-600 hover:bg-green-700 text-white font-black py-2.5 rounded-xl text-sm flex items-center justify-center gap-2 transition-colors">
                <CheckCircle size={15}/> Confirm Payment Received
              </button>
            </div>
          )}

          {/* No payment method configured */}
          {!mode && !loading && (
            <div className="text-center py-6">
              <QrCode size={36} className="text-slate-300 dark:text-slate-600 mx-auto mb-3 transition-colors"/>
              <p className="font-bold text-slate-600 dark:text-slate-300 text-sm transition-colors">No payment method configured</p>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 transition-colors">Add your Razorpay keys or UPI ID in Settings → Payment Gateway</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}