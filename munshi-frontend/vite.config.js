import { defineConfig } from 'vite'
import react            from '@vitejs/plugin-react'
import tailwindcss      from '@tailwindcss/vite'
import { VitePWA }      from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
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
})