import React, { useState, useEffect, useCallback, useRef } from 'react';
import { CloudOff, RefreshCw, CheckCircle, Download, X } from 'lucide-react';
import toast from 'react-hot-toast';
import api  from '../api/axiosConfig';
import {
  getMyQueue,
  removeFromQueue,
  updateQueueItem,
  importLegacyPendingBills,
  QUEUE_EVENT,
  syncProductCache,   // IDB me products save karo (naya)
} from '../api/offlineStore';

// ── Queue item type se URL resolve karo ──────────────────────────────────────
const resolveRequest = (item) => {
  switch (item.type) {
    case 'INVOICE':      return { method: 'post', url: '/invoices',   data: item.payload };
    case 'PRODUCT_ADD':  return { method: 'post', url: '/products',   data: item.payload };
    case 'PRODUCT_EDIT': return { method: 'put',  url: item.endpoint, data: item.payload };
    case 'STOCK_ADJUST': return { method: 'put',  url: item.endpoint, data: item.payload };
    case 'EXPENSE_ADD':  return { method: 'post', url: '/expenses',   data: item.payload };
    default:             return null;
  }
};

// The server answered and said no: sending the same thing again will not help
const isRejected = (err) => {
  const s = err?.response?.status;
  return s >= 400 && s < 500 && ![401, 408, 425, 429].includes(s);
};
const errorText = (err) => {
  const m = err?.response?.data?.message;
  return (Array.isArray(m) ? m.join(', ') : m) || 'Server ne accept nahi kiya';
};
const PRODUCT_CACHE_EVERY = 5 * 60 * 1000;

const TYPE_LABELS = {
  INVOICE:      '🧾 Bill',
  PRODUCT_ADD:  '📦 New Product',
  PRODUCT_EDIT: '✏️ Product Edit',
  STOCK_ADJUST: '🔢 Stock Adjust',
  EXPENSE_ADD:  '💸 Expense',
};

// ─────────────────────────────────────────────────────────────────────────────
const SyncManager = () => {
  const [pendingCount, setPendingCount] = useState(0);
  const [isSyncing,    setIsSyncing]    = useState(false);
  const [syncResult,   setSyncResult]   = useState(null);
  const [pendingItems, setPendingItems] = useState([]);
  const syncingRef   = useRef(false);
  const lastCacheRef = useRef(0);

  // ── PWA Install state ────────────────────────────────────────────────────
  const [showInstall,  setShowInstall]  = useState(false);
  const [isInstalled,  setIsInstalled]  = useState(false);

  // ── Refresh pending queue ─────────────────────────────────────────────────
  const refreshPending = useCallback(() => {
    const queue = getMyQueue();
    setPendingItems(queue);
    setPendingCount(queue.filter(i => i.status !== 'failed').length);
    return queue;
  }, []);

  // ── Product cache sync — har baar online hone par ─────────────────────────
  const syncProducts = useCallback(async (force = false) => {
    if (!force && Date.now() - lastCacheRef.current < PRODUCT_CACHE_EVERY) return;
    lastCacheRef.current = Date.now();
    try {
      const res = await api.get('/products', { params: { limit: 500 } });
      const products = Array.isArray(res.data)
        ? res.data
        : Array.isArray(res.data?.products)
          ? res.data.products
          : [];
      if (products.length > 0) {
        await syncProductCache(products);
      }
    } catch {
      // Silently fail — sync hoga agle baar
    }
  }, []);

  // ── Main sync: queue items server pe bhejo ────────────────────────────────
  const performSync = useCallback(async () => {
    if (!navigator.onLine || syncingRef.current) return;

    const queue = refreshPending().filter(i => i.status !== 'failed');
    if (queue.length === 0) {
      // Queue empty hai par products cache karo
      syncProducts();
      return;
    }

    syncingRef.current = true;
    setIsSyncing(true);
    let successCount = 0, failCount = 0;

    for (const item of queue) {
      const req = resolveRequest(item);
      if (!req) { removeFromQueue(item.id); continue; }

      try {
        await api[req.method](req.url, req.data);
        removeFromQueue(item.id);
        successCount++;
      } catch (err) {
        console.error(`[SyncManager] Failed: ${item.type}`, item.id, err?.message);
        if (isRejected(err)) {
          failCount++;
          updateQueueItem(item.id, { status: 'failed', lastError: errorText(err), retries: (item.retries || 0) + 1 });
        } else if (err?.response?.status >= 500) {
          // Server error: try a few more times, then ask the user, so one bad entry can't block the rest
          const retries = (item.retries || 0) + 1;
          updateQueueItem(item.id, retries >= 5 ? { retries, status: 'failed', lastError: 'Server error. Dobara bhej kar dekhein.' } : { retries });
        } else {
          break;   // no network or login expired: keep everything and try again later
        }
      }
    }

    refreshPending();
    syncingRef.current = false;
    setIsSyncing(false);

    if (successCount > 0 || failCount > 0) {
      setSyncResult({ success: successCount, failed: failCount });
      if (successCount > 0) {
        toast.success(`⚡ ${successCount} offline item${successCount > 1 ? 's' : ''} synced!`);
      }
      if (failCount > 0) {
        toast.error(`${failCount} item${failCount > 1 ? 's' : ''} sync nahi hua — neeche check karein.`);
      }
      setTimeout(() => setSyncResult(null), 5000);
    }

    // Sync ke baad products bhi cache karo (stock badla hai)
    if (successCount > 0) syncProducts(true);
  }, [refreshPending, syncProducts]);

  const retryItem = (id) => { updateQueueItem(id, { status: 'pending', lastError: null }); refreshPending(); performSync(); };
  const discardItem = (item) => {
    if (!window.confirm(`${TYPE_LABELS[item.type] || item.type} ${item.label || ''} hamesha ke liye hata dein? Ye server par save nahi hua hai.`)) return;
    removeFromQueue(item.id);
    refreshPending();
  };

  // ── Effects ───────────────────────────────────────────────────────────────
  useEffect(() => {
    importLegacyPendingBills();
    refreshPending();

    const handleOnline = () => {
      toast('📶 Back online! Syncing...', { icon: '🔄' });
      setTimeout(performSync, 1500);
    };

    window.addEventListener('online',  handleOnline);
    window.addEventListener('offline', refreshPending);
    window.addEventListener(QUEUE_EVENT, refreshPending);

    // Har 15 sec me check karo
    const interval = setInterval(() => {
      refreshPending();
      if (navigator.onLine) performSync();
    }, 15000);

    // Pehli baar load pe sync karo
    const first = navigator.onLine ? setTimeout(performSync, 3000) : null;

    return () => {
      window.removeEventListener('online',  handleOnline);
      window.removeEventListener('offline', refreshPending);
      window.removeEventListener(QUEUE_EVENT, refreshPending);
      clearInterval(interval);
      clearTimeout(first);
    };
  }, [performSync, refreshPending]);

  // ── PWA install event listeners ───────────────────────────────────────────
  useEffect(() => {
    // Agar already installable hai (event pehle fire ho chuka tha)
    if (window.pwaInstallPrompt) setShowInstall(true);

    const onInstallable = () => setShowInstall(true);
    const onInstalled   = () => { setShowInstall(false); setIsInstalled(true); };

    window.addEventListener('pwa-installable', onInstallable);
    window.addEventListener('pwa-installed',   onInstalled);

    return () => {
      window.removeEventListener('pwa-installable', onInstallable);
      window.removeEventListener('pwa-installed',   onInstalled);
    };
  }, []);

  const handleInstall = async () => {
    if (!window.pwaInstallPrompt) return;
    window.pwaInstallPrompt.prompt();
    const { outcome } = await window.pwaInstallPrompt.userChoice;
    if (outcome === 'accepted') {
      window.pwaInstallPrompt = null;
      setShowInstall(false);
      toast.success('munshiPro app install ho gaya! 🎉');
    }
  };

  const failedItems = pendingItems.filter(i => i.status === 'failed');

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <>
      {/* ── PWA Install Banner ── */}
      {showInstall && !isInstalled && (
        <div className="fixed bottom-6 left-6 z-50 bg-blue-600 text-white rounded-2xl shadow-2xl
                        px-4 py-3 flex items-center gap-3 max-w-xs animate-bounce-once">
          <Download size={20} className="shrink-0"/>
          <div className="flex-1 min-w-0">
            <p className="font-black text-sm">App install karo</p>
            <p className="text-xs text-blue-200">Offline bhi kaam karega</p>
          </div>
          <button
            onClick={handleInstall}
            className="bg-white text-blue-600 text-xs font-black px-3 py-1.5 rounded-lg hover:bg-blue-50 transition-colors shrink-0"
          >
            Install
          </button>
          <button
            onClick={() => setShowInstall(false)}
            className="text-blue-200 hover:text-white shrink-0"
          >
            <X size={16}/>
          </button>
        </div>
      )}

      {/* ── Bills/items the server refused: the user decides ── */}
      {failedItems.length > 0 && (
        <div className="fixed top-16 right-4 z-40 w-80 max-w-[calc(100vw-2rem)] rounded-2xl shadow-xl bg-white dark:bg-slate-900 border-2 border-red-300 dark:border-red-800 p-3 max-h-72 overflow-y-auto">
          <p className="font-black text-sm text-red-700 dark:text-red-400 mb-2">⚠ {failedItems.length} offline entry server par save nahi hui</p>
          <div className="space-y-2">
            {failedItems.map(item => (
              <div key={item.id} className="rounded-xl bg-red-50 dark:bg-red-900/20 p-2 text-xs text-slate-700 dark:text-slate-300">
                <p className="font-bold">{TYPE_LABELS[item.type] || item.type}{item.label ? ` · ${item.label}` : ''}</p>
                {item.createdAt && <p className="text-[10px] text-slate-500 dark:text-slate-400">{new Date(item.createdAt).toLocaleString('en-IN')}</p>}
                <p className="text-red-600 dark:text-red-400 mt-0.5">{item.lastError}</p>
                <div className="flex gap-3 mt-1.5">
                  <button onClick={() => retryItem(item.id)} className="font-black text-blue-600 dark:text-blue-400 underline">Dobara bhejo</button>
                  <button onClick={() => discardItem(item)} className="font-bold text-slate-500 dark:text-slate-400 underline">Hatao</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Sync Status Banner ── */}
      {(pendingCount > 0 || syncResult) && (
        <div className={`fixed bottom-24 right-6 z-50 rounded-2xl shadow-xl px-4 py-3
                        flex items-start gap-3 transition-all max-w-xs
                        ${syncResult?.failed > 0
                          ? 'bg-red-50 border-2 border-red-300 text-red-800'
                          : 'bg-amber-50 border-2 border-amber-300 text-amber-800 animate-pulse'
                        }`}>

          {isSyncing ? (
            <RefreshCw size={22} className="animate-spin text-amber-600 shrink-0 mt-0.5"/>
          ) : syncResult ? (
            <CheckCircle size={22} className="text-emerald-500 shrink-0 mt-0.5"/>
          ) : (
            <CloudOff size={22} className="text-amber-600 shrink-0 mt-0.5"/>
          )}

          <div className="flex-1 min-w-0">
            <p className="font-black text-sm">
              {isSyncing ? 'Syncing...' : syncResult ? 'Sync Complete' : navigator.onLine ? 'Sync baaki hai' : 'Offline Mode'}
            </p>

            {!syncResult && pendingCount > 0 && (
              <>
                <p className="text-xs font-bold text-amber-700 mb-1">
                  {pendingCount} item{pendingCount > 1 ? 's' : ''} pending
                </p>
                <div className="flex flex-wrap gap-1">
                  {Object.entries(
                    pendingItems.filter(i => i.status !== 'failed').reduce((acc, item) => {
                      acc[item.type] = (acc[item.type] || 0) + 1;
                      return acc;
                    }, {})
                  ).map(([type, count]) => (
                    <span key={type} className="text-[10px] font-bold bg-amber-200 text-amber-900 px-1.5 py-0.5 rounded-full">
                      {TYPE_LABELS[type] || type} ×{count}
                    </span>
                  ))}
                </div>
              </>
            )}

            {syncResult && (
              <p className="text-xs font-bold">
                ✅ {syncResult.success} synced
                {syncResult.failed > 0 && (
                  <span className="text-red-600"> · ❌ {syncResult.failed} failed</span>
                )}
              </p>
            )}

            {!isSyncing && !syncResult && pendingCount > 0 && navigator.onLine && (
              <button
                onClick={performSync}
                className="text-[10px] font-black text-amber-900 underline mt-1"
              >
                Sync Now
              </button>
            )}

            {!isSyncing && !syncResult && pendingCount > 0 && !navigator.onLine && (
              <p className="text-[10px] text-amber-600 mt-1">
                Internet aane par automatically sync hoga
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export default SyncManager;