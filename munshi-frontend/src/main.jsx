import React                                from 'react'
import ReactDOM                             from 'react-dom/client'
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import toast, { Toaster }                   from 'react-hot-toast'
import App                                  from './App.jsx'
import './index.css'

const queryClient = new QueryClient({
  // Several forms (stores, transfers, CRM) had no onError: a failed save looked like nothing happened
  mutationCache: new MutationCache({
    onError: (err, _vars, _ctx, mutation) => {
      if (mutation.options.onError) return
      const m = err?.response?.data?.message
      toast.error((Array.isArray(m) ? m.join(', ') : m) || (err?.isOffline ? 'Internet ya server connection nahi hai' : 'Save nahi ho paya'))
    },
  }),
  defaultOptions: {
    queries: {
      staleTime:            1000 * 60 * 5,
      gcTime:               1000 * 60 * 10,
      retry:                2,
      refetchOnWindowFocus: false,
    },
  },
})
if ('serviceWorker' in navigator && import.meta.env.PROD && window.location.protocol.startsWith('http')) {
  import('workbox-window').then(({ Workbox }) => {
    const wb = new Workbox('./sw.js')
    wb.addEventListener('waiting', () => {
      wb.addEventListener('controlling', () => window.location.reload())
      wb.messageSkipWaiting()
    })

    wb.register().then(() => {
      console.log('[PWA] Service Worker registered ✅')
    }).catch(err => {
      console.warn('[PWA] Service Worker registration failed:', err)
    })
  })
}
window.pwaInstallPrompt = null
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  window.pwaInstallPrompt = e
  window.dispatchEvent(new CustomEvent('pwa-installable'))
})

window.addEventListener('appinstalled', () => {
  window.pwaInstallPrompt = null
  window.dispatchEvent(new CustomEvent('pwa-installed'))
})

ReactDOM.createRoot(document.getElementById('root')).render(
  <QueryClientProvider client={queryClient}>
    <App />
    <Toaster
      position="top-right"
      toastOptions={{
        duration: 3000,
        style: { fontFamily: 'inherit', fontSize: '14px', fontWeight: '500' },
        success: { iconTheme: { primary: '#22c55e', secondary: '#fff' } },
        error:   { iconTheme: { primary: '#ef4444', secondary: '#fff' } },
      }}
    />
  </QueryClientProvider>
)