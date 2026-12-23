// First run: plans, themes and the super admin login from .env. Safe to run again.
//   npm run db:seed            only that
//   npm run db:seed -- --demo  also a demo shop with products and bills (never on a live server)
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { addDays } from '../common/time.js';
import { DEFAULT_PLANS } from '../core/plan.service.js';
import { PrismaService } from '../core/prisma.service.js';

const db = new PrismaService();
try {
  await db.plan.createMany({ data: DEFAULT_PLANS as any, skipDuplicates: true });
  await db.billTheme.createMany({ skipDuplicates: true, data: [{ name: 'Blue Modern', layout: 'MODERN' }, { name: 'Black Classic', layout: 'CLASSIC', primaryColor: '#000000', accentColor: '#475569' }, { name: 'Green Fresh', layout: 'LATEST', primaryColor: '#047857', accentColor: '#10b981' }] });
  const { SUPERADMIN_MOBILE: mobile, SUPERADMIN_PASSWORD: password } = process.env;
  if (!await db.user.findFirst({ where: { role: 'SUPERADMIN', saRole: null } })) {
    if (!mobile || !password || password.length < 8) throw new Error('.env me SUPERADMIN_MOBILE aur SUPERADMIN_PASSWORD (8+ akshar) daalein');
    await db.user.create({ data: { role: 'SUPERADMIN', mobile, name: process.env.SUPERADMIN_NAME || 'Super Admin', email: process.env.SUPERADMIN_EMAIL || null, passwordHash: await bcrypt.hash(password, 10) } });
    console.log(`Super admin bana: ${mobile}`);
  }
  if (process.argv.includes('--demo')) {
    if (process.env.NODE_ENV === 'production') throw new Error('Demo data live server par nahi');
    if (!await db.user.findUnique({ where: { mobile: '9999999999' } })) {
      await db.user.create({ data: { role: 'ADMIN', mobile: '9999999999', name: 'Demo Owner', firmName: 'Demo Kirana', firmPrefix: 'DEMO', state: 'Madhya Pradesh', address: '12 MG Road, Bhopal 462001', gstin: '23AAPFU0939F1Z3', planType: 'PRO', subscriptionExpiresAt: addDays(new Date(), 30), passwordHash: await bcrypt.hash('demo1234', 10), config: { create: { upiId: 'demo@upi' } } } });
      console.log('Demo dukaan: mobile 9999999999, password demo1234');
    }
  }
  console.log('Seed ho gaya');
} catch (e: any) { console.error(e.message); process.exitCode = 1; } finally { await db.$disconnect(); }
