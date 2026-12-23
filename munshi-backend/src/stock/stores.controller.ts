import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Patch, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import { n, r2, sum } from '../common/num.js';
import { Feature, Me, MeParam, Perm, Roles, Zod } from '../core/http.js';
import { PlanService } from '../core/plan.service.js';
import { PrismaService } from '../core/prisma.service.js';
import { Alloc, StockService } from './stock.service.js';

const opt = z.preprocess(v => (v ? String(v).trim() : undefined), z.string().max(200).optional());
const storeIn = z.object({ name: z.string().trim().min(1).max(60), address: opt, city: opt, state: opt, mobile: opt });

/** Shops/godowns of one owner. Goods on the way belong to neither side until they are received. */
@Controller('multistore')
export class StoresController {
  constructor(private db: PrismaService, private stock: StockService, private plans: PlanService) {}

  @Get('stores') @Perm('canBill', 'canViewInventory')
  async stores(@MeParam() me: Me) {
    await this.db.atomic(tx => this.stock.defaultLocation(tx, me.shopId));
    return this.db.store.findMany({ where: { adminId: me.shopId }, include: { locations: { where: { isActive: true }, select: { id: true, name: true } } }, orderBy: [{ isMain: 'desc' }, { createdAt: 'asc' }] });
  }
  @Post('stores') @Roles('ADMIN') @Feature('canUseMultiStore')
  async add(@MeParam() me: Me, @Body(new Zod(storeIn)) b: z.infer<typeof storeIn>) {
    await this.plans.assertRoom(me.shop, 'maxStores', await this.db.store.count({ where: { adminId: me.shopId } }));
    return this.db.store.create({ data: { ...b, adminId: me.shopId, locations: { create: { adminId: me.shopId, name: 'Main' } } } });
  }
  @Put('stores/:id') @Roles('ADMIN')
  async edit(@MeParam() me: Me, @Param('id') id: string, @Body(new Zod(storeIn)) b: z.infer<typeof storeIn>) {
    const { count } = await this.db.store.updateMany({ where: { id, adminId: me.shopId }, data: b });
    if (!count) throw new NotFoundException('Store nahi mila');
    return { message: 'Store update ho gaya' };
  }

  @Get('inventory-summary') @Roles('ADMIN') @Feature('canUseMultiStore')
  async summary(@MeParam() me: Me) {
    const [stores, batches] = await Promise.all([
      this.db.store.findMany({ where: { adminId: me.shopId } }),
      this.db.stockBatch.findMany({ where: { adminId: me.shopId, quantity: { gt: 0 }, product: { isActive: true } }, include: { location: true } }),
    ]);
    const rows = stores.map(s => { const b = batches.filter(x => x.location.storeId === s.id); return { id: s.id, name: s.name, productCount: new Set(b.map(x => x.productId)).size, stockValue: r2(sum(b, x => n(x.quantity) * n(x.cost))) }; });
    return { storeCount: stores.length, totalStores: stores.length, productCount: new Set(batches.map(b => b.productId)).size, totalStockValue: r2(sum(rows, r => r.stockValue)), stores: rows };
  }

  @Get('transfers') @Roles('ADMIN') @Feature('canUseMultiStore')
  async transfers(@MeParam() me: Me) {
    const [rows, stores] = await Promise.all([
      this.db.storeTransfer.findMany({ where: { adminId: me.shopId }, include: { product: { select: { id: true, name: true, unit: true } } }, orderBy: { createdAt: 'desc' }, take: 500 }),
      this.db.store.findMany({ where: { adminId: me.shopId }, select: { id: true, name: true } }),
    ]);
    return rows.map(({ allocations: _, ...t }) => ({ ...t, fromStore: stores.find(s => s.id === t.fromStoreId), toStore: stores.find(s => s.id === t.toStoreId) }));
  }
  @Post('transfers') @Roles('ADMIN') @Feature('canUseMultiStore')
  async send(@MeParam() me: Me, @Body(new Zod(z.object({ fromStoreId: z.string(), toStoreId: z.string(), productId: z.string(), quantity: z.coerce.number().positive(), note: opt }))) b: { fromStoreId: string; toStoreId: string; productId: string; quantity: number; note?: string }) {
    if (b.fromStoreId === b.toStoreId) throw new BadRequestException('Dono store alag hone chahiye');
    const stores = await this.db.store.findMany({ where: { id: { in: [b.fromStoreId, b.toStoreId] }, adminId: me.shopId } });
    if (stores.length !== 2) throw new NotFoundException('Store nahi mila');
    const name = (id: string) => stores.find(s => s.id === id)!.name;
    await this.db.atomic(async tx => {
      const p = (await this.stock.lock(tx, me.shopId, [b.productId])).get(b.productId)!;
      const allocations = await this.stock.take(tx, p, b.quantity, { type: 'TRANSFER_OUT', userId: me.id, storeId: b.fromStoreId, reason: `${name(b.fromStoreId)} → ${name(b.toStoreId)}`, allowExpired: true });
      await tx.storeTransfer.create({ data: { ...b, adminId: me.shopId, allocations: allocations as any } });
    });
    return { message: 'Maal nikal gaya. Pahunchne par "Complete" karein.' };
  }
  private finish(me: Me, id: string, status: 'COMPLETED' | 'CANCELLED') {
    return this.db.atomic(async tx => {
      const { count } = await tx.storeTransfer.updateMany({ where: { id, adminId: me.shopId, status: 'PENDING' }, data: { status } });
      if (!count) throw new NotFoundException('Transfer nahi mila ya pehle hi poora ho chuka hai');
      const t = await tx.storeTransfer.findUniqueOrThrow({ where: { id } });
      const p = (await this.stock.lock(tx, me.shopId, [t.productId])).get(t.productId)!;
      const goods = t.allocations as unknown as Alloc[];
      if (status === 'CANCELLED') await this.stock.putBack(tx, p, goods, { type: 'TRANSFER_IN', userId: me.id, reason: 'Transfer cancel' });
      else {
        const to = await this.stock.defaultLocation(tx, me.shopId, t.toStoreId);
        for (const a of goods) await this.stock.put(tx, p, a.qty, { type: 'TRANSFER_IN', userId: me.id, locationId: to.id, batchNo: a.batchNo, expiryDate: a.expiryDate, cost: a.cost, mrp: a.mrp });
      }
      return { message: status === 'COMPLETED' ? 'Maal pahunch gaya' : 'Transfer cancel, maal wapas' };
    });
  }
  @Patch('transfers/:id/complete') @Roles('ADMIN') complete(@MeParam() me: Me, @Param('id') id: string) { return this.finish(me, id, 'COMPLETED'); }
  @Patch('transfers/:id/cancel') @Roles('ADMIN') cancel(@MeParam() me: Me, @Param('id') id: string) { return this.finish(me, id, 'CANCELLED'); }
}
