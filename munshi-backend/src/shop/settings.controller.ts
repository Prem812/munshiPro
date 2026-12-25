import { BadRequestException, Body, Controller, Get, Logger, Put, Res } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { gstMode, isValidGstin, stateCode, stateOfGstin } from '../common/gst.js';
import { encrypt, MASK } from '../common/secrets.js';
import { istDate } from '../common/time.js';
import { AnyIp, Me, MeParam, plain, Roles, Zod } from '../core/http.js';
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

  /** Everything this shop has entered, in one file it can keep. Keys and passwords are left out. Written out piece by piece: a big shop's file must not fill the server's memory. */
  @Get('backup/export') @Roles('ADMIN')
  async backup(@MeParam() me: Me, @Res() res: Response) {
    const d = this.db, lines = { items: true };
    const tables: [string, any, object?][] = [
      ['customers', d.party], ['rates', d.partyRate], ['brandDiscounts', d.partyBrandDiscount], ['stores', d.store], ['locations', d.location], ['products', d.product], ['batches', d.stockBatch], ['serials', d.serialNumber], ['movements', d.stockMovement],
      ['invoices', d.invoice, { ...lines, payments: true }], ['creditNotes', d.creditNote], ['documents', d.salesDoc], ['suppliers', d.supplier], ['purchases', d.purchase, lines], ['supplierPayments', d.supplierPayment], ['debitNotes', d.debitNote],
      ['expenses', d.expense], ['coupons', d.coupon], ['orders', d.customerOrder], ['bookings', d.booking], ['employees', d.employee, { attendance: true, salaries: true, user: { select: { name: true, mobile: true } } }], ['orderList', d.orderListItem], ['transfers', d.storeTransfer],
    ];
    const write = async (text: string) => { if (res.destroyed) throw new Error('download band ho gaya'); if (!res.write(text)) await new Promise<void>(ok => { const go = () => { res.off('drain', go); res.off('close', go); ok(); }; res.on('drain', go); res.on('close', go); }); };
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('content-disposition', `attachment; filename="munshipro-backup-${istDate()}.json"`);
    try {
      const head = { app: 'munshiPro', version: 1, exportedAt: new Date(), shop: { firmName: me.shop.firmName, gstin: me.shop.gstin, state: me.shop.state, mobile: me.shop.mobile } };
      await write(JSON.stringify(head).slice(0, -1));
      for (const [name, table, include] of tables) {
        await write(`,"${name}":[`);
        for (let after = '', first = true; ;) {
          const rows: { id: string }[] = await table.findMany({ where: { adminId: me.id, id: { gt: after } }, orderBy: { id: 'asc' }, take: 500, ...(include && { include }) });
          if (rows.length) await write((first ? '' : ',') + JSON.stringify(plain(rows)).slice(1, -1));
          if (rows.length < 500) break;
          after = rows.at(-1)!.id; first = false;
        }
        await write(']');
      }
      res.end('}');
    } catch (e) { new Logger('Backup').warn(`Export adhoora: ${(e as Error).message}`); if (res.headersSent) res.destroy(); else throw e; }   // a cut-off download, never a file that only looks complete
  }
}
