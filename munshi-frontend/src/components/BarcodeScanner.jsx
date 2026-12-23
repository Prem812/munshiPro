import { useEffect, useRef, useState } from 'react';
import { X, Camera, CameraOff, RefreshCw, Usb, Zap, Terminal } from 'lucide-react';

const getZXing = () => import(/* @vite-ignore */ '@zxing/browser');

export default function BarcodeScanner({ onScan, onClose, title = 'Scan Barcode' }) {
  const videoRef    = useRef(null);
  const controlsRef = useRef(null);

  const [status,       setStatus]       = useState('init');   // init|ready|scanning|error|no-camera|not-installed
  const [errorMsg,     setErrorMsg]     = useState('');
  const [cameras,      setCameras]      = useState([]);
  const [selectedCam,  setSelectedCam]  = useState('');
  const [lastScanned,  setLastScanned]  = useState('');
  const [scanCount,    setScanCount]    = useState(0);
  const [showUsbGuide, setShowUsbGuide] = useState(false);
  const [torchOn,      setTorchOn]      = useState(false);
  const [flashGreen,   setFlashGreen]   = useState(false);
  const [ReaderRef,    setReaderRef]    = useState(null);

  // ── Step 1: Load package + request camera permission ──────────────────────
  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      // 1. Load @zxing/browser from node_modules
      let ZXingMod;
      try {
        ZXingMod = await getZXing();
      } catch (err) {
        if (cancelled) return;
        setStatus('not-installed');
        return;
      }

      const BrowserMultiFormatReader = ZXingMod?.BrowserMultiFormatReader;
      if (!BrowserMultiFormatReader) {
        if (!cancelled) setStatus('not-installed');
        return;
      }

      // 2. Request camera permission
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: true });
        s.getTracks().forEach(t => t.stop());
      } catch (err) {
        if (cancelled) return;
        if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
          setErrorMsg(
            'Camera permission blocked.\n\n' +
            '1. Click the 🔒 lock icon in your browser address bar\n' +
            '2. Set "Camera" to Allow\n' +
            '3. Refresh the page\n\n' +
            'Or use a USB barcode scanner instead.'
          );
          setStatus('error');
          return;
        }
        if (err.name === 'NotFoundError') { setStatus('no-camera'); return; }
        // Other errors — still try to list cameras
      }

      // 3. List cameras
      try {
        const devices = await BrowserMultiFormatReader.listVideoInputDevices();
        if (cancelled) return;
        if (!devices?.length) { setStatus('no-camera'); return; }

        setCameras(devices);
        const back = devices.find(d => /back|rear|environment/i.test(d.label));
        setSelectedCam((back || devices[0]).deviceId);
        setReaderRef(() => BrowserMultiFormatReader);
        setStatus('ready');
      } catch (err) {
        if (!cancelled) { setErrorMsg(err.message); setStatus('error'); }
      }
    };

    init();
    return () => { cancelled = true; };
  }, []);

  // ── Step 2: Start scanning once camera is picked ───────────────────────────
  useEffect(() => {
    if (status !== 'ready' || !selectedCam || !videoRef.current || !ReaderRef) return;
    let cancelled = false;

    const scan = async () => {
      // Stop previous session
      try { await controlsRef.current?.stop(); } catch {}
      controlsRef.current = null;

      try {
        const reader = new ReaderRef(new Map(), {
          delayBetweenScanAttempts: 200,
          delayBetweenScanSuccess: 1000,
        });

        setStatus('scanning');

        const controls = await reader.decodeFromVideoDevice(
          selectedCam,
          videoRef.current,
          (result) => {
            if (cancelled || !result) return;
            const code = result.getText();
            setLastScanned(code);
            setScanCount(c => c + 1);
            setFlashGreen(true);
            setTimeout(() => setFlashGreen(false), 600);
            onScan(code);
          }
        );

        if (!cancelled) controlsRef.current = controls;
      } catch (err) {
        if (!cancelled) { setErrorMsg(`Camera failed: ${err.message}`); setStatus('error'); }
      }
    };

    scan();
    return () => {
      cancelled = true;
      try { controlsRef.current?.stop(); } catch {}
      controlsRef.current = null;
    };
  }, [selectedCam, status === 'ready' ? 'go' : 'wait']);

  const switchCamera = () => {
    if (cameras.length < 2) return;
    try { controlsRef.current?.stop(); } catch {}
    controlsRef.current = null;
    const idx = cameras.findIndex(c => c.deviceId === selectedCam);
    setSelectedCam(cameras[(idx + 1) % cameras.length].deviceId);
    setStatus('ready');
  };

  const toggleTorch = async () => {
    try {
      const track = videoRef.current?.srcObject?.getVideoTracks?.()[0];
      if (track) {
        await track.applyConstraints({ advanced: [{ torch: !torchOn }] });
        setTorchOn(v => !v);
      }
    } catch { /* torch unsupported */ }
  };

  const retry = () => {
    setStatus('init');
    setErrorMsg('');
    setCameras([]);
    setSelectedCam('');
    setReaderRef(null);
    // small delay then re-init
    setTimeout(() => setStatus('init'), 100);
  };

  // Re-trigger init when status goes back to init
  useEffect(() => {
    if (status !== 'init') return;
    setStatus('init');
    // The main init useEffect watches for mount only, so we manually re-run
    const run = async () => {
      let ZXingMod;
      try { ZXingMod = await getZXing(); } catch { setStatus('not-installed'); return; }
      const R = ZXingMod?.BrowserMultiFormatReader;
      if (!R) { setStatus('not-installed'); return; }
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: true });
        s.getTracks().forEach(t => t.stop());
      } catch (err) {
        if (err.name === 'NotAllowedError') {
          setErrorMsg('Camera permission blocked. Allow it in browser settings.');
          setStatus('error'); return;
        }
      }
      try {
        const devices = await R.listVideoInputDevices();
        if (!devices?.length) { setStatus('no-camera'); return; }
        setCameras(devices);
        const back = devices.find(d => /back|rear|environment/i.test(d.label));
        setSelectedCam((back || devices[0]).deviceId);
        setReaderRef(() => R);
        setStatus('ready');
      } catch (err) { setErrorMsg(err.message); setStatus('error'); }
    };
    if (status === 'init') run();
  }, [status]);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden">

        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-slate-900 text-white">
          <div className="flex items-center gap-2">
            <Camera size={15} className="text-green-400"/>
            <span className="font-bold text-sm">{title}</span>
            {scanCount > 0 && (
              <span className="bg-green-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full">{scanCount} scanned</span>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button onClick={() => setShowUsbGuide(v => !v)}
              className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs transition-colors ${showUsbGuide ? 'bg-blue-500' : 'hover:bg-slate-700 text-slate-300'}`}>
              <Usb size={12}/> USB
            </button>
            <button onClick={onClose} className="p-1.5 hover:bg-slate-700 rounded-lg ml-1"><X size={14}/></button>
          </div>
        </div>

        {/* USB Guide */}
        {showUsbGuide && (
          <div className="bg-blue-50 border-b border-blue-200 px-4 py-3 text-xs">
            <p className="font-black text-blue-900 mb-2">🔌 USB / Bluetooth Barcode Scanner</p>
            <ol className="space-y-1 list-decimal list-inside text-blue-700 leading-relaxed">
              <li>Close this camera popup</li>
              <li>Plug USB scanner into PC (or pair Bluetooth)</li>
              <li>Click <strong>"USB Scanner"</strong> green button in Billing</li>
              <li>Click inside green input to focus it</li>
              <li>Scan any barcode → auto-adds to cart ✅</li>
            </ol>
            <p className="mt-2 text-blue-500">💡 Any USB scanner from Amazon works (₹500–1500). No drivers needed.</p>
          </div>
        )}

        {/* Camera viewport */}
        <div className="relative bg-slate-900" style={{
          aspectRatio: '4/3',
          outline: flashGreen ? '5px solid #22c55e' : '5px solid transparent',
          transition: 'outline 0.15s'
        }}>
          <video ref={videoRef} className="w-full h-full object-cover"
            style={{ display: status === 'scanning' ? 'block' : 'none' }}
            playsInline muted autoPlay/>

          {/* Scan overlay */}
          {status === 'scanning' && (
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
              <div className="absolute inset-0" style={{background:'linear-gradient(to right, rgba(0,0,0,0.35) 0%, transparent 30%, transparent 70%, rgba(0,0,0,0.35) 100%)'}}/>
              <div className="absolute inset-0" style={{background:'linear-gradient(to bottom, rgba(0,0,0,0.35) 0%, transparent 25%, transparent 75%, rgba(0,0,0,0.35) 100%)'}}/>
              <div className="relative w-56 h-40">
                {/* Corners */}
                <div className="absolute top-0 left-0 w-8 h-8 border-t-[3px] border-l-[3px] border-green-400 rounded-tl-xl"/>
                <div className="absolute top-0 right-0 w-8 h-8 border-t-[3px] border-r-[3px] border-green-400 rounded-tr-xl"/>
                <div className="absolute bottom-0 left-0 w-8 h-8 border-b-[3px] border-l-[3px] border-green-400 rounded-bl-xl"/>
                <div className="absolute bottom-0 right-0 w-8 h-8 border-b-[3px] border-r-[3px] border-green-400 rounded-br-xl"/>
                {/* Laser */}
                <div className="absolute left-2 right-2 h-px rounded-full bg-red-500"
                  style={{boxShadow:'0 0 8px 3px rgba(239,68,68,0.9)', animation:'zxLaser 1.8s ease-in-out infinite'}}/>
              </div>
            </div>
          )}
          <style>{`@keyframes zxLaser{0%{top:12%;opacity:.5}50%{top:85%;opacity:1}100%{top:12%;opacity:.5}}`}</style>

          {/* Status overlays */}
          {(status === 'init' || status === 'loading') && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-white gap-3">
              <div className="w-10 h-10 border-4 border-white/20 border-t-white rounded-full animate-spin"/>
              <span className="text-sm text-slate-300">Starting camera...</span>
            </div>
          )}

          {status === 'not-installed' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-5 bg-slate-900">
              <Terminal size={32} className="text-yellow-400"/>
              <p className="font-black text-white text-sm text-center">Run this command first</p>
              <div className="bg-black rounded-xl px-4 py-3 w-full">
                <p className="text-[9px] text-slate-500 uppercase tracking-wider mb-1">in munshi-frontend terminal:</p>
                <code className="text-green-400 text-xs font-mono block">npm install @zxing/browser @zxing/library</code>
                <code className="text-slate-500 text-xs font-mono block mt-1">npm run dev</code>
              </div>
              <p className="text-[10px] text-slate-400 text-center">Then refresh the page and open camera again</p>
            </div>
          )}

          {status === 'no-camera' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-white gap-2 p-5 text-center">
              <CameraOff size={40} className="text-slate-500"/>
              <p className="font-bold">No camera detected</p>
              <p className="text-xs text-slate-400">Connect a webcam, or use USB scanner</p>
              <button onClick={() => setShowUsbGuide(true)} className="mt-1 flex items-center gap-1 px-3 py-1.5 bg-blue-600 rounded-lg text-xs font-bold">
                <Usb size={12}/> USB Scanner Guide
              </button>
            </div>
          )}

          {status === 'error' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-white gap-2 p-5 text-center">
              <CameraOff size={34} className="text-red-400"/>
              <p className="font-bold text-red-300">Camera Error</p>
              <p className="text-xs text-slate-400 whitespace-pre-line leading-relaxed">{errorMsg}</p>
              <div className="flex gap-2 mt-1">
                <button onClick={retry} className="flex items-center gap-1 px-3 py-1.5 bg-white/20 hover:bg-white/30 rounded-lg text-xs">
                  <RefreshCw size={11}/> Retry
                </button>
                <button onClick={() => setShowUsbGuide(true)} className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 rounded-lg text-xs font-bold">
                  <Usb size={11}/> USB Guide
                </button>
              </div>
            </div>
          )}

          {/* Camera flip + torch */}
          {status === 'scanning' && (
            <div className="absolute bottom-3 left-0 right-0 flex justify-center gap-2">
              {cameras.length > 1 && (
                <button onClick={switchCamera} className="p-2 bg-black/60 hover:bg-black/80 rounded-full text-white" title="Flip camera">
                  <RefreshCw size={14}/>
                </button>
              )}
              <button onClick={toggleTorch} title="Flashlight"
                className={`p-2 rounded-full text-sm ${torchOn ? 'bg-yellow-400 text-black' : 'bg-black/60 text-white hover:bg-black/80'}`}>
                💡
              </button>
            </div>
          )}
        </div>

        {/* Camera dropdown (if multiple) */}
        {cameras.length > 1 && (
          <div className="px-4 pt-3">
            <select value={selectedCam}
              onChange={e => { try{controlsRef.current?.stop();}catch{} controlsRef.current=null; setSelectedCam(e.target.value); setStatus('ready'); }}
              className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-400">
              {cameras.map(c => <option key={c.deviceId} value={c.deviceId}>{c.label || `Camera ${c.deviceId.slice(0,12)}`}</option>)}
            </select>
          </div>
        )}

        {/* Last scan result */}
        <div className="px-4 py-3 space-y-1.5">
          {lastScanned ? (
            <div className="flex items-center gap-2 bg-green-50 border border-green-200 rounded-xl px-3 py-2">
              <Zap size={13} className="text-green-500 flex-shrink-0"/>
              <div className="min-w-0 flex-1">
                <p className="text-[9px] text-green-600 font-black uppercase tracking-wide">Last scanned</p>
                <code className="text-green-800 font-mono font-black text-xs block truncate">{lastScanned}</code>
              </div>
              <span className="text-[9px] text-green-400 font-bold whitespace-nowrap">{scanCount}× total</span>
            </div>
          ) : (
            <p className="text-[10px] text-slate-400 text-center py-1">
              {status === 'scanning' ? '👆 Point camera at any barcode or QR code' : ''}
            </p>
          )}
          <p className="text-[9px] text-slate-300 text-center">EAN-13 · EAN-8 · QR Code · Code128 · UPC-A · UPC-E</p>
        </div>
      </div>
    </div>
  );
}