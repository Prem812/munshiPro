import 'dotenv/config';
import 'reflect-metadata';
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
const origins = (process.env.CORS_ORIGIN || '').split(',').map(s => s.trim()).filter(Boolean);
if (!origins.length && process.env.NODE_ENV === 'production') { console.error('CORS_ORIGIN .env me nahi hai. Live server par frontend ka address likhna zaroori hai.'); process.exit(1); }
app.enableCors({ origin: origins.length ? origins : true, exposedHeaders: ['X-Total-Count', 'X-Invoice-Count', 'Content-Disposition'] });
app.enableShutdownHooks();
const port = Number(process.env.PORT || 3000);
await app.listen(port, '0.0.0.0');
new Logger('munshiPro').log(`Port ${port} par chal raha hai`);
