# munshiPro: frontend

GST billing, inventory and customer portal for Indian shops.
React 19 · Vite 7 · Tailwind CSS v4 · PWA · Electron (Windows)

## Run

```bash
npm install
cp .env.example .env      # set VITE_API_URL to your NestJS server
npm run dev               # http://localhost:5173
npm run build             # production files in dist/
npm run electron:build    # Windows installer in dist_electron/
```

`VITE_API_URL` is read at build time, so build again after changing it.

## Where things are

| Path | What |
|---|---|
| `src/config.js` | API and socket address (only place it is read) |
| `src/utils/session.js` | login, logout, landing page per role |
| `src/utils/date.js` | local (IST) dates, previous month, financial year |
| `src/api/offlineStore.js` + `src/components/SyncManager.jsx` | offline bills: queue, sync, retry |
| `src/api/dataEvents.js` | refresh events between pages |

Roles: SuperAdmin → Admin → Employee → Customer.
