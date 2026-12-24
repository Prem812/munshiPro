# munshiPro ko live karna

Ek hi server sab dukaanein sambhalta hai: har dukaan ka apna login aur apna alag data. App aur API dono ek hi address par chalte hain, isliye frontend alag se host karne ki zaroorat nahi.

## Render par (`render.yaml`)

1. Render Dashboard > **New > Blueprint** > ye repo chunein.
2. Do cheezein poochhega: `SUPERADMIN_MOBILE` (10 digit) aur `SUPERADMIN_PASSWORD` (8+ akshar). Baaki secret Render khud banata hai.
3. **Apply**. Banega: `munshipro` (web service) aur `munshipro-db` (PostgreSQL, bahar se band).
4. Service ka address kholein, super admin se login karein, **Manage Shops > Create Admin** se pehli dukaan banayein (14 din ka trial apne aap milta hai).
5. Service > Environment se `APP_SECRET` ki copy kahin alag surakshit rakhein. Kho gaya to dukaanon ki Razorpay/WhatsApp key dobara daalni padegi.

Plan jaanboojh kar paid hain. Free service 15 minute khaali rehne par so jati hai, aur free database 30 din me khatam ho jata hai, yaani dukaan ka poora hisaab chala jayega.

GitHub `main` par naya code aate hi server khud update hota hai aur database bhi khud badalta hai.

### Apna domain

Service > Settings > Custom Domains me domain jodein, phir Environment me `CORS_ORIGIN=https://app.aapkadomain.in`. Ye **pehli dukaan dene se pehle** kar lein: face/fingerprint login address se bandha hota hai, baad me badla to sabko device dobara jodna padega.

### Live hone ke baad jaanch

- `/health` par `{"ok":true}`
- Ek bill, ek return, ek backup (Settings > Security)
- Security me login ka IP aapke asli internet ka IP hona chahiye (whatismyip se milayein). Na ho to `TRUST_PROXY` badlein (abhi 2: Cloudflare + Render).

## Apne server (VPS) ya dukaan ke computer par

Node 22 aur PostgreSQL chahiye.

```bash
createdb munshipro
cd munshi-backend
cp .env.example .env        # DATABASE_URL, JWT_SECRET, APP_SECRET, SUPERADMIN_*, CORS_ORIGIN, WEB_DIR=../munshi-frontend/dist
npm run build:live          # backend aur app dono banata hai
npm run db:migrate && npm run db:seed
npm start                   # app aur API: http://localhost:3000
```

Internet par ho to aage nginx/Caddy se https lagayein aur `TRUST_PROXY=1`. Raat ke backup ke liye `BACKUP_DIR` bharein.

## Optional

SMS (Twilio), email (SMTP), Razorpay aur browser notification ki key `.env.example` me likhi hain. Inke bina app chalta hai; sirf OTP, email aur online payment band rehte hain.
