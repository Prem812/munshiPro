/* global process */
import { defineConfig, loadEnv } from 'vite'
import react            from '@vitejs/plugin-react'
import tailwindcss      from '@tailwindcss/vite'
import { VitePWA }      from 'vite-plugin-pwa'

/**
 * Written into the built page: only our own scripts and Razorpay may run, and data may go only to
 * our own server. If someone ever smuggles a script into a name or note, it can neither run nor send the login token away.
 */
const contentPolicy = (mode) => {
  const url = loadEnv(mode, process.cwd(), 'VITE_').VITE_API_URL || 'http://localhost:3000'
  const api = url === '/' ? '' : new URL(url).origin   // "/" = same address as the page, which 'self' already covers
  const rules = {
    'default-src': "'self' file:", 'script-src': "'self' file: https://checkout.razorpay.com", 'style-src': "'self' file: 'unsafe-inline' https://fonts.googleapis.com", 'font-src': "'self' file: data: https://fonts.gstatic.com",
    'img-src': "'self' file: data: blob: https:", 'media-src': "'self' blob:", 'worker-src': "'self' blob:", 'connect-src': `'self' ${api && `${api} ${api.replace(/^http/, 'ws')} `}https://*.razorpay.com`,
    'frame-src': 'https://*.razorpay.com', 'object-src': "'none'", 'base-uri': "'self'", 'form-action': "'self' https://*.razorpay.com",
  }
  return { name: 'content-policy', apply: 'build', transformIndexHtml: () => [{ tag: 'meta', injectTo: 'head-prepend', attrs: { 'http-equiv': 'Content-Security-Policy', content: Object.entries(rules).map(([k, v]) => `${k} ${v}`).join('; ') } }] }
}

export default defineConfig(({ mode }) => ({
  plugins: [
    contentPolicy(mode),
    react(),
    tailwindcss(),
    VitePWA({
      registerType:   'autoUpdate',
      injectRegister: null, // registered in src/main.jsx
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
        runtimeCaching: [
          {
            urlPattern: /\/api\//,
            handler:    'NetworkFirst',
            options: {
              cacheName:             'api-cache',
              networkTimeoutSeconds: 5,
              expiration: {
                maxAgeSeconds: 3600,
                maxEntries:    200,
              },
            },
          },
          {
            urlPattern: /\.(?:png|jpg|jpeg|svg|ico|webp)$/,
            handler:    'CacheFirst',
            options: {
              cacheName: 'images-cache',
              expiration: {
                maxAgeSeconds: 86400,
                maxEntries:    100,
              },
            },
          },
        ],
      },

      manifest: {
        name:             'munshiPro Billing',
        short_name:       'munshiPro',
        description:      'Smart GST Billing & Business Management',
        theme_color:      '#1D3461',
        background_color: '#ffffff',
        display:          'standalone',
        orientation:      'portrait',
        icons: [
          {
            src:     'icon-192.png',
            sizes:   '192x192',
            type:    'image/png',
            purpose: 'any',
          },
          {
            src:     'icon-512.png',
            sizes:   '512x512',
            type:    'image/png',
            purpose: 'any maskable',
          },
        ],
      },
    }),
  ],

  base: './',

  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          vendor:  ['react', 'react-dom', 'react-router-dom'],
          ui:      ['lucide-react'],
          charts:  ['recharts'],
          query:   ['@tanstack/react-query'],
          pdf:     ['jspdf', 'jspdf-autotable'],
          socket:  ['socket.io-client'],
          excel:   ['xlsx'],
        },
      },
    },
  },
}))
