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
    // A hardware shop to show around: boxes and pieces, pipe by the foot, a contractor with a brand discount
    if (!await db.user.findUnique({ where: { mobile: '9999999998' } })) {
      const shop = await db.user.create({ data: { role: 'ADMIN', mobile: '9999999998', name: 'Demo Hardware', firmName: 'Demo Hardware Store', firmPrefix: 'DHW', state: 'Madhya Pradesh', address: '5 Loha Mandi, Indore 452001', gstin: '23AAPFU0939F1Z3', planType: 'PRO', subscriptionExpiresAt: addDays(new Date(), 30), passwordHash: await bcrypt.hash('demo1234', 10), config: { create: { upiId: 'demo@upi' } } } });
      const adminId = shop.id, store = await db.store.create({ data: { adminId, name: 'Main', isMain: true } });
      const rack = new Map<string, string>();
      for (const name of ['Rack A', 'Rack B', 'Godown']) rack.set(name, (await db.location.create({ data: { adminId, storeId: store.id, name } })).id);
      const goods: [string, string, string, string, number, string, number, number, number, string, number?, number?][] = [
        ['Drywall screw 1 inch', 'Demo Fast', 'Fasteners', '7318', 18, 'PCS', 0.4, 0.6, 2880, 'Rack A', 144, 72], ['Keel 2 inch', 'Demo Steel', 'Fasteners', '7317', 18, 'KG', 62, 78, 75, 'Rack A'],
        ['Kabza 4 inch SS', 'Demo Fit', 'Door fitting', '8302', 18, 'PCS', 38, 55, 120, 'Rack A', 12, 610], ['Taala 50mm', 'Demo Lock', 'Door fitting', '8301', 18, 'PCS', 160, 220, 24, 'Rack A'],
        ['CPVC pipe 3/4 inch', 'Demo Pipes', 'Plumbing', '3917', 18, 'FT', 22, 31, 400, 'Godown', 10, 290], ['CPVC elbow 3/4 inch', 'Demo Pipes', 'Plumbing', '3917', 18, 'PCS', 9, 14, 300, 'Rack B', 50, 620],
        ['Bib cock', 'Demo Taps', 'Plumbing', '8481', 18, 'PCS', 280, 390, 30, 'Rack B'], ['Emulsion white 20L', 'Demo Paints', 'Paint', '3209', 18, 'CAN', 2900, 3450, 14, 'Godown'], ['Enamel 1L', 'Demo Paints', 'Paint', '3208', 18, 'CAN', 210, 270, 40, 'Rack B'],
        ['Wall putty 40kg', 'Demo Paints', 'Paint', '3214', 18, 'BAG', 640, 760, 35, 'Godown'], ['Cement OPC 50kg', 'Demo Cement', 'Cement', '2523', 18, 'BAG', 295, 325, 150, 'Godown'], ['Sariya 10mm', 'Demo Steel', 'Steel', '7214', 18, 'KG', 52, 57, 2220, 'Godown', 7.4],
        ['Wire 1.5 sqmm', 'Demo Cables', 'Electrical', '8544', 18, 'MTR', 14, 19, 900, 'Rack B', 90, 1590], ['Hathoda 500g', 'Demo Tools', 'Tools', '8205', 18, 'PCS', 190, 260, 12, 'Rack A'],
      ];
      const big: Record<string, string> = { FT: 'LENGTH', KG: 'BUNDLE', MTR: 'ROLL' };
      for (const [name, brand, category, hsnCode, gstRate, unit, purchasePrice, basePrice, qty, place, altFactor, altPrice] of goods) {
        const p = await db.product.create({ data: { adminId, name, brand, category, hsnCode, gstRate, unit, purchasePrice, basePrice, minQuantity: Math.round(qty / 6), stock: qty, ...(altFactor && { altUnit: big[unit] ?? 'BOX', altFactor, altPrice }) } });
        await db.stockBatch.create({ data: { adminId, productId: p.id, locationId: rack.get(place)!, cost: purchasePrice, quantity: qty } });
        await db.stockMovement.create({ data: { adminId, productId: p.id, locationId: rack.get(place)!, type: 'INITIAL', direction: 'IN', qty, newStock: qty, unitCost: purchasePrice, userId: adminId } });
      }
      await db.party.create({ data: { adminId, mobile: '9876500001', name: 'Suresh Thekedar', state: 'Madhya Pradesh', creditLimit: 50000, creditDays: 30, brandDiscounts: { create: { adminId, brand: 'Demo Paints', percent: 12 } } } });
      console.log('Demo hardware: mobile 9999999998, password demo1234');
    }
  }
  console.log('Seed ho gaya');
} catch (e: any) { console.error(e.message); process.exitCode = 1; } finally { await db.$disconnect(); }
