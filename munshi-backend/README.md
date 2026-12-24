# munshi-backend

NestJS 12, Prisma 7, PostgreSQL. Node 22 ya naya.

## Pehli baar

```bash
createdb munshipro
npm install
cp .env.example .env     # DATABASE_URL, JWT_SECRET, APP_SECRET, SUPERADMIN_* bharein
npm run build
npm run db:migrate
npm run db:seed          # super admin aur plans. "npm run db:seed -- --demo" ek demo dukaan bhi banata hai
npm start                # http://localhost:3000/health
```

Demo dukaan: `9999999999` / `demo1234`, demo hardware dukaan: `9999999998` / `demo1234`. Asli server par `--demo` na chalayein.

Code badalte waqt do terminal: `npm run dev` (compile karta rehta hai) aur `node --watch dist/main.js`.

## Test

`TEST_DATABASE_URL` khaali test database ho. Uske naam me "test" hona chahiye, kyunki har baar saaf hota hai.

```bash
TEST_DATABASE_URL=postgresql://postgres@localhost:5432/munshi_test npm test
```

## Server par

- Aasaan tareeka, app aur API ek hi address par: [docs/LIVE.md](../docs/LIVE.md).
- Build `npm install && npm run build`, start `npm run db:migrate && npm start`.
- `CORS_ORIGIN` me frontend ka address (zaroori), `TRUST_PROXY=1` agar aage nginx hai, Render par `2`.
- Face/fingerprint login ke liye app **https** par honi chahiye (localhost chhod kar). Domain badla to sabko device dobara jodna padega.
- Naya version aane par: `npm install && npm run build && npm run db:migrate`.
- **Ek hi instance** chalayein: chat aur login ki rate limit memory me rehti hai.
- `APP_SECRET` kho gaya to dukaanon ki Razorpay/WhatsApp key dobara daalni padegi. Ise database se alag sambhalein.

## Backup

`BACKUP_DIR` bharne par raat 2:30 baje `pg_dump` se poora database save hota hai (`BACKUP_KEEP` purani copy). Folder kisi doosri disk ya cloud par copy hona chahiye. Wapas laana:

```bash
createdb munshipro_new
pg_restore -d munshipro_new --no-owner munshipro-YYYY-....dump
```

Dukaandaar Settings > Security se apni dukaan ka JSON bhi utaar sakta hai. Wo record ke liye hai, app me wapas load nahi hota.

## Database badalna

`prisma/schema.prisma` badlein, phir `npm run db:diff -- naam` migration SQL banata hai. SQL padh kar `npm run db:migrate`.
