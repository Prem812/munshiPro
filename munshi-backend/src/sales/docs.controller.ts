import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, Query } from '@nestjs/common';
import type { SalesDoc } from '@prisma/client';
import { z } from 'zod';
import { sameState, taxRate } from '../common/gst.js';
import { n, r2 } from '../common/num.js';
import { priceBill } from '../common/pricing.js';
import { dealInclude, fairRate, unitOf } from '../common/units.js';
import { addDays } from '../common/time.js';
import { can, Me, MeParam, Perm, Zod } from '../core/http.js';
import { PrismaService, Tx } from '../core/prisma.service.js';
import { nextNumber } from '../core/series.js';
import { Alloc, StockService } from '../stock/stock.service.js';
import { BillingService, billItem, buyer, chargeList, optText, shopView } from './billing.service.js';

const docInput = buyer.extend({
  charges: chargeList, site: optText(120),
  clientId: optText(80), items: z.array(billItem).min(1).max(500), discount: z.coerce.number().min(0).default(0), validDays: z.coerce.number().int().min(1).max(365).default(15),
  storeId: optText(), vehicleNo: optText(20), notes: optText(500),
});
type DocInput = z.infer<typeof docInput>;

/** Quotations and delivery challans. Neither is a sale: no GST return entry, no invoice number used. */
@Controller()
export class DocsController {
  constructor(private db: PrismaService, private billing: BillingService, private stock: StockService) {}

  private view = (me: Me, d: SalesDoc) => {
    const c = d.customer as any, t = d.totals as any;
    const status = d.kind === 'QT' && d.status === 'OPEN' && d.validUntil && d.validUntil < new Date() ? 'EXPIRED' : d.status;
    return {
      ...d, clientId: undefined, allocations: undefined, status, invoiceNumber: d.number, partyName: c.customerName, admin: shopView(me.shop), ...t,
      party: { name: c.customerName, mobile: c.customerMobile, email: c.customerEmail, firmName: c.customerFirmName, gstin: c.customerGstin, state: c.customerState, address: c.customerAddress },
      items: (d.items as any[]).map((i, k) => ({ ...i, id: `${d.id}-${k}`, product: { id: i.productId, name: i.name, hsnCode: i.hsnCode, unit: i.unit, gstRate: i.gstRate } })),
    };
  };

  private async create(me: Me, b: DocInput, kind: 'QT' | 'DC') {
    if (b.clientId) {
      const old = await this.db.salesDoc.findUnique({ where: { adminId_clientId: { adminId: me.shopId, clientId: b.clientId } } });
      if (old) return this.view(me, old);
    }
    const { gstin, state } = this.billing.checkBuyer(b, me.shop);
    const row = await this.db.atomic(async (tx: Tx) => {
      const number = await nextNumber(tx, me.shop, kind);
      await this.billing.saveParty(tx, me.shopId, b, state, gstin);
      const products = await this.stock.lock(tx, me.shopId, b.items.map(i => i.productId));
      const party = await tx.party.findUniqueOrThrow({ where: { adminId_mobile: { adminId: me.shopId, mobile: b.customerMobile } }, include: dealInclude });
      const lines = b.items.map(i => {
        const p = products.get(i.productId)!, { unit, factor } = unitOf(p, i.unit), fair = fairRate(p, factor, party), rate = r2(i.rate ?? fair);
        if (Math.abs(rate - fair) > 0.004 && !can(me, 'canEditRate')) throw new BadRequestException(`${p.name}: rate badalne ki permission nahi hai`);
        return { productId: p.id, name: p.name, hsnCode: p.hsnCode, unit, factor, quantity: i.quantity, rate, gstRate: taxRate(me.shop, n(p.gstRate)) };
      });
      if (b.discount > 0 && !can(me, 'canGiveDiscount')) throw new BadRequestException('Discount dene ki permission nahi hai');
      const config = await tx.shopConfig.findUnique({ where: { adminId: me.shopId } });
      const { items, ...totals } = priceBill(lines, { interState: !sameState(me.shop.state, state), discount: b.discount, charges: b.charges.reduce((s, c) => s + c.amount, 0), roundOff: config?.roundOff ?? true });
      const allocations: { productId: string; allocs: Alloc[] }[] = [];
      if (kind === 'DC') {
        for (const [k, i] of b.items.entries()) allocations.push({ productId: i.productId, allocs: await this.stock.take(tx, products.get(i.productId)!, i.quantity * lines[k].factor, { type: 'CHALLAN_OUT', userId: me.id, referenceNo: number, storeId: b.storeId, batchId: i.batchId }) });
      }
      return tx.salesDoc.create({
        data: {
          adminId: me.shopId, kind, number, clientId: b.clientId, validUntil: kind === 'QT' ? addDays(new Date(), b.validDays) : null, items: items as any, totals: { ...totals, charges: b.charges.filter(c => c.amount > 0), site: b.site }, allocations: allocations as any,
          customer: { customerMobile: b.customerMobile, customerName: b.customerName, customerEmail: b.customerEmail, customerFirmName: b.customerFirmName, customerGstin: gstin, customerState: state, customerAddress: b.customerAddress },
          storeId: b.storeId, vehicleNo: b.vehicleNo?.toUpperCase(), notes: b.notes, createdById: me.id,
        },
      });
    });
    return this.view(me, row);
  }

  private async list(me: Me, kind: string, status?: string) {
    const rows = await this.db.salesDoc.findMany({ where: { adminId: me.shopId, kind, ...(status && { status }) }, orderBy: { createdAt: 'desc' }, take: 500 });
    return rows.map(r => this.view(me, r));
  }
  private async open(tx: Tx, me: Me, id: string, kind: string) {
    const { count } = await tx.salesDoc.updateMany({ where: { id, adminId: me.shopId, kind, status: 'OPEN' }, data: { status: 'CANCELLED' } });
    if (!count) throw new NotFoundException('Ye pehle hi band ho chuka hai');
    return tx.salesDoc.findUniqueOrThrow({ where: { id } });
  }

  @Get('quotations') @Perm('canBill') quotations(@MeParam() me: Me, @Query('status') s?: string) { return this.list(me, 'QT', s); }
  @Post('quotations') @Perm('canBill') quote(@MeParam() me: Me, @Body(new Zod(docInput)) b: DocInput) { return this.create(me, b, 'QT'); }
  @Post('quotations/:id/cancel') @Perm('canBill')
  async cancelQuote(@MeParam() me: Me, @Param('id') id: string) { await this.open(this.db, me, id, 'QT'); return { message: 'Quotation cancel ho gaya' }; }

  @Get('challans') @Perm('canBill') challans(@MeParam() me: Me, @Query('status') s?: string) { return this.list(me, 'DC', s); }
  @Post('challans') @Perm('canBill') challan(@MeParam() me: Me, @Body(new Zod(docInput)) b: DocInput) { return this.create(me, b, 'DC'); }
  /** Goods came back unsold */
  @Post('challans/:id/cancel') @Perm('canBill')
  async cancelChallan(@MeParam() me: Me, @Param('id') id: string) {
    await this.db.atomic(async tx => {
      const d = await this.open(tx, me, id, 'DC');
      const goods = d.allocations as unknown as { productId: string; allocs: Alloc[] }[];
      const products = await this.stock.lock(tx, me.shopId, goods.map(g => g.productId));
      for (const g of goods) await this.stock.putBack(tx, products.get(g.productId)!, g.allocs, { type: 'CHALLAN_IN', userId: me.id, referenceNo: d.number });
    });
    return { message: 'Challan cancel, maal stock me wapas' };
  }
}
