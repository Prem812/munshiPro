import { BadRequestException, Body, Controller, Get, Header, Put, Res } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { gstMode, isValidGstin, stateCode, stateOfGstin } from '../common/gst.js';
import { encrypt, MASK } from '../common/secrets.js';
import { istDate } from '../common/time.js';
import { AnyIp, Me, MeParam, Roles, Zod } from '../core/http.js';
import { PrismaService } from '../core/prisma.service.js';

const SECRET = ['smtpPassword', 'geminiApiKey', 'whatsappKey', 'razorpayKeySecret', 'gstApiKey'] as const;
const opt = (max = 300) => z.preprocess(v => (v === null || v === undefined ? undefined : String(v).trim()), z.string().max(max).optional());
const configIn = z.object({
  invoiceLayout: z.enum(['THERMAL', 'MODERN', 'CLASSIC', 'VINTAGE', 'LATEST']).optional(), upiId: opt(100), roundOff: z.boolean().optional(), autoDueReminder: z.boolean().optional(),
  smtpEmail: opt(), smtpPassword: opt(), geminiApiKey: opt(), whatsappKey: opt(1000), whatsappPhoneId: opt(60), whatsappTemplate: opt(100), razorpayKeyId: opt(100), razorpayKeySecret: opt(), gstApiKey: opt(1000), gstApiProvider: opt(60),
});
const profileIn = z.object({ name: opt(100), email: opt(), firmName: opt(100), gstin: opt(15), state: opt(60), address: opt(300), firmPrefix: opt(4), gstScheme: z.enum(['REGULAR', 'COMPOSITION']).optional() });

@Controller()
export class SettingsController {
  constructor(private db: PrismaService) {}

  @Get('settings') @Roles('ADMIN')
  async get(@MeParam() me: Me) {
    const u = me.user, c = await this.db.shopConfig.findUnique({ where: { adminId: me.id } });
    const { adminId: _, ...config } = c ?? { adminId: '', roundOff: true, invoiceLayout: 'THERMAL' } as any;
    // Saved keys are never sent back, only the fact that they exist
    for (const k of SECRET) config[k] = config[k] ? MASK : '';
    return { profile: { name: u.name, mobile: u.mobile, email: u.email, firmName: u.firmName, gstin: u.gstin, state: u.state, address: u.address, firmPrefix: u.firmPrefix, gstScheme: u.gstScheme }, config };
  }
  /** What every biller needs for printing, without keys */
  @Get('settings/bill') @Roles('ADMIN', 'EMPLOYEE')
  async bill(@MeParam() me: Me) {
    const s = me.shop;
    const [c, theme] = await Promise.all([this.db.shopConfig.findUnique({ where: { adminId: s.id } }), s.billThemeId ? this.db.billTheme.findUnique({ where: { id: s.billThemeId } }) : null]);
    return { profile: { firmName: s.firmName, gstin: s.gstin, state: s.state, mobile: s.mobile, address: s.address, gstMode: gstMode(s) }, config: { invoiceLayout: c?.invoiceLayout ?? 'THERMAL', upiId: c?.upiId ?? '', roundOff: c?.roundOff ?? true }, theme: theme?.isActive ? { layout: theme.layout, primaryColor: theme.primaryColor, fontFamily: theme.fontFamily, footerText: theme.footerText } : null };
  }

  @Put('settings/profile') @Roles('ADMIN')
  async profile(@MeParam() me: Me, @Body(new Zod(profileIn)) b: z.infer<typeof profileIn>) {
    const gstin = b.gstin?.toUpperCase();
    if (gstin && !isValidGstin(gstin)) throw new BadRequestException('GSTIN galat hai, ek baar dobara dekhein');
    const state = (gstin && stateOfGstin(gstin)) || b.state;
    if (state && !stateCode(state)) throw new BadRequestException('State galat hai');
    const firmPrefix = b.firmPrefix?.toUpperCase().replace(/[^A-Z0-9]/g, '');
    await this.db.user.update({ where: { id: me.id }, data: { ...b, state, email: b.email || null, address: b.address, ...(gstin !== undefined && { gstin: gstin || null }), ...(firmPrefix && { firmPrefix }) } });
    return { message: 'Profile save ho gaya' };
  }

  @Put('settings/config') @Roles('ADMIN')
  async config(@MeParam() me: Me, @Body(new Zod(configIn)) b: z.infer<typeof configIn>) {
    const data: Record<string, any> = { ...b };
    for (const k of SECRET) {
      if (b[k] === undefined || b[k] === MASK) delete data[k];       // not touched
      else data[k] = b[k] ? encrypt(b[k]!) : null;
    }
    if (b.upiId && !/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(b.upiId)) throw new BadRequestException('UPI ID galat hai (jaise dukaan@upi)');
    await this.db.shopConfig.upsert({ where: { adminId: me.id }, create: { adminId: me.id, ...data }, update: data });
    return { message: 'Settings save ho gayi' };
  }

  @Get('settings/allowed-ips') @Roles('ADMIN') @AnyIp()
  ips(@MeParam() me: Me) { return { allowedIps: me.shop.allowedIps, myCurrentIp: me.ip }; }
  @Put('settings/allowed-ips') @Roles('ADMIN')
  async setIps(@MeParam() me: Me, @Body(new Zod(z.object({ ips: z.array(z.union([z.ipv4(), z.ipv6()])).max(50) }))) b: { ips: string[] }) {
    if (b.ips.length && !b.ips.includes(me.ip)) throw new BadRequestException(`Apna abhi ka IP (${me.ip}) bhi list me rakhein, warna aap khud bahar ho jayenge`);
    await this.db.user.update({ where: { id: me.id }, data: { allowedIps: [...new Set(b.ips)] } });
    return { message: b.ips.length ? 'IP list save ho gayi' : 'IP ki rok hata di' };
  }
  @Get('settings/check-ip') @Roles('ADMIN', 'EMPLOYEE') @AnyIp()
  check(@MeParam() me: Me) { return { ip: me.ip, blocked: me.shop.allowedIps.length > 0 && !me.shop.allowedIps.includes(me.ip) }; }

  /** Everything this shop has entered, in one file it can keep. Keys and passwords are left out. */
  @Get('backup/export') @Roles('ADMIN') @Header('content-type', 'application/json')
  async backup(@MeParam() me: Me, @Res({ passthrough: true }) res: Response) {
    const w = { where: { adminId: me.id } }, d = this.db;
    const [customers, rates, brandDiscounts, stores, locations, products, batches, serials, movements, invoices, creditNotes, documents, suppliers, purchases, supplierPayments, debitNotes, expenses, coupons, orders, bookings, employees, orderList, transfers] = await Promise.all([
      d.party.findMany(w), d.partyRate.findMany(w), d.partyBrandDiscount.findMany(w), d.store.findMany(w), d.location.findMany(w), d.product.findMany(w), d.stockBatch.findMany(w), d.serialNumber.findMany(w), d.stockMovement.findMany(w),
      d.invoice.findMany({ ...w, include: { items: true, payments: true } }), d.creditNote.findMany(w), d.salesDoc.findMany(w), d.supplier.findMany(w), d.purchase.findMany({ ...w, include: { items: true } }), d.supplierPayment.findMany(w), d.debitNote.findMany(w),
      d.expense.findMany(w), d.coupon.findMany(w), d.customerOrder.findMany(w), d.booking.findMany(w), d.employee.findMany({ ...w, include: { attendance: true, salaries: true, user: { select: { name: true, mobile: true } } } }), d.orderListItem.findMany(w), d.storeTransfer.findMany(w),
    ]);
    res.setHeader('content-disposition', `attachment; filename="munshipro-backup-${istDate()}.json"`);
    return { app: 'munshiPro', version: 1, exportedAt: new Date(), shop: { firmName: me.shop.firmName, gstin: me.shop.gstin, state: me.shop.state, mobile: me.shop.mobile }, customers, rates, brandDiscounts, stores, locations, products, batches, serials, movements, invoices, creditNotes, documents, suppliers, purchases, supplierPayments, debitNotes, expenses, coupons, orders, bookings, employees, orderList, transfers };
  }
}
