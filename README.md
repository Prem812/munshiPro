# munshiPro

GST billing aur smart inventory, Indian retail aur wholesale dukaanon ke liye.

| Folder | Kya hai |
|---|---|
| [`munshi-frontend/`](munshi-frontend) | React + Vite app (web, PWA, Electron) |
| [`munshi-backend/`](munshi-backend) | NestJS + Prisma + PostgreSQL API |

**Chalana:** pehle [backend](munshi-backend/README.md), phir:

```bash
cd munshi-frontend
npm install
echo "VITE_API_URL=http://localhost:3000" > .env
npm run dev          # http://localhost:5173
```

- [Features, seemayein, aage kya](docs/FEATURES-AND-ROADMAP.md)
- [Database ka design](docs/DATABASE.md)
- [Live karna: Render ya apna server](docs/LIVE.md)
- [Hardware dukaan me lagana](docs/HARDWARE.md)
- [Jaanch: GST, ITR, security](docs/AUDIT-2026-12-23.md)
- [API endpoints](docs/API-ENDPOINTS.md)
- [Pehle kya repair hua](docs/FIXES-2026-12-23.md)
