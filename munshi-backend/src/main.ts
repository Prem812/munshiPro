import 'dotenv/config';
import 'reflect-metadata';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import compression from 'compression';
import helmet from 'helmet';
import { AppModule } from './app.module.js';

const need = (name: string, min = 1) => {
  if ((process.env[name] || '').length < min) { console.error(`${name} .env me nahi hai${min > 1 ? ` (kam se kam ${min} akshar)` : ''}. .env.example dekhein.`); process.exit(1); }
};
need('DATABASE_URL'); need('JWT_SECRET', 32); need('APP_SECRET', 32);

const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
// Number of proxies in front (nginx, Render …). Wrong value = everyone seems to have the proxy's IP, or can fake one.
app.set('trust proxy', Number(process.env.TRUST_PROXY || 0));
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(compression());
app.useBodyParser('json', { limit: '5mb' });
// Render tells its own address; written into CORS_ORIGIN because face login checks the same value
process.env.CORS_ORIGIN ||= process.env.RENDER_EXTERNAL_URL || '';
const origins = (process.env.CORS_ORIGIN || '').split(',').map(s => s.trim()).filter(Boolean);
if (!origins.length && process.env.NODE_ENV === 'production') { console.error('CORS_ORIGIN .env me nahi hai. Live server par frontend ka address likhna zaroori hai.'); process.exit(1); }
app.enableCors({ origin: origins.length ? origins : true, exposedHeaders: ['X-Total-Count', 'X-Invoice-Count', 'Content-Disposition'] });
// The app and the server on one address: WEB_DIR is the built frontend. Pages live behind "#", so only real files are needed.
const web = process.env.WEB_DIR && path.resolve(process.env.WEB_DIR);
if (web) {
  if (!existsSync(path.join(web, 'index.html'))) { console.error(`WEB_DIR me index.html nahi hai: ${web}. Pehle "npm run build:live" chalayein.`); process.exit(1); }
  app.useStaticAssets(web, {
    setHeaders: (res, file) => {
      // The page carries its own content policy (vite.config.js); Razorpay's bank window must be able to answer the page
      res.removeHeader('Content-Security-Policy');
      res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
      res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
      // Files in assets/ get a new name when they change; the rest must be asked for again, or shops stay on an old version
      res.setHeader('Cache-Control', file.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache');
    },
  });
}
app.enableShutdownHooks();
const port = Number(process.env.PORT || 3000);
await app.listen(port, '0.0.0.0');
new Logger('munshiPro').log(`Port ${port} par chal raha hai`);
