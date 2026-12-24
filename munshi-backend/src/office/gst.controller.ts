import { BadRequestException, Body, Controller, Get, NotFoundException, Param, PreconditionFailedException, Post, Put, Query, Res } from '@nestjs/common';
import { Prisma, User } from '@prisma/client';
import type { Response } from 'express';
import { z } from 'zod';
import { ewayLimit, gstMode, IN_RETURN, setOff, stateCode, taxedOnMrp } from '../common/gst.js';
import { n, r2, r3, sum } from '../common/num.js';
import { fyRange, fyStart, indianDate, istEnd, istMonth, istStart, istDate, thisMonth } from '../common/time.js';
import { Feature, Me, MeParam, Roles, Zod } from '../core/http.js';
import { PrismaService } from '../core/prisma.service.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const period = (m: string) => `${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
/** B2C invoices to other states above this are listed one by one (B2CL) since August 2024 */
const B2CL_LIMIT = 100000;
type Inv = Prisma.InvoiceGetPayload<{ include: { items: true; party: true } }>;
type Note = Prisma.CreditNoteGetPayload<{ include: { invoice: true } }>;

const UQC: Record<string, string> = { PCS: 'PCS', KG: 'KGS', G: 'GMS', GM: 'GMS', LTR: 'LTR', L: 'LTR', ML: 'MLT', MTR: 'MTR', M: 'MTR', BOX: 'BOX', PKT: 'PAC', PACK: 'PAC', DOZEN: 'DOZ', DOZ: 'DOZ', SET: 'SET', PAIR: 'PRS', BAG: 'BAG', BTL: 'BTL', BOTTLE: 'BTL', TON: 'TON', QTL: 'QTL', ROLL: 'ROL', UNIT: 'UNT', NOS: 'NOS', SQFT: 'SQF', SQM: 'SQM', BUNDLE: 'BDL', CARTON: 'CTN', CAN: 'CAN', DRUM: 'DRM', TUBE: 'TUB', GROSS: 'GRS', CBM: 'CBM', CM: 'CMS' };
export const uqc = (u: string) => UQC[u.toUpperCase()] ?? 'OTH';

@Controller('gst-return')
export class GstController {
  constructor(private db: PrismaService) {}

  private month(q?: string) {
    if (q && !/^\d{4}-(0[1-9]|1[0-2])$/.test(q)) throw new BadRequestException('Mahina galat hai');
    return q || thisMonth();
  }
  private async load(shopId: string, m: string): Promise<[Inv[], Note[]]> {
    const [gte, lt] = istMonth(m), date = { gte, lt };
    return Promise.all([
      this.db.invoice.findMany({ where: { adminId: shopId, date, docType: { in: IN_RETURN } }, include: { items: true, party: true }, orderBy: [{ date: 'asc' }, { invoiceNumber: 'asc' }] }),
      this.db.creditNote.findMany({ where: { adminId: shopId, date, gstAdjust: true, invoice: { docType: { in: IN_RETURN } } }, include: { invoice: true }, orderBy: { date: 'asc' } }),
    ]);
  }
  private hsn(invoices: Inv[], notes: Note[] = []) {
    const by = new Map<string, any>();
    const add = (i: any, sign: number) => {
      const key = `${i.hsnCode || ''}|${n(i.gstRate)}|${uqc(i.unit)}`;
      const h = by.get(key) ?? { hsn: i.hsnCode || 'NA', description: i.name, gstRate: n(i.gstRate), uqc: uqc(i.unit), quantity: 0, taxable: 0, cgst: 0, sgst: 0, igst: 0 };
      h.quantity += sign * n(i.quantity); h.taxable += sign * n(i.taxableAmt); h.cgst += sign * n(i.cgstAmt); h.sgst += sign * n(i.sgstAmt); h.igst += sign * n(i.igstAmt);
      by.set(key, h);
    };
    invoices.forEach(v => v.items.forEach(i => add(i, 1)));
    notes.forEach(c => (c.items as any[]).forEach(i => add(i, -1)));
    return [...by.values()].map(h => ({ ...h, quantity: r2(h.quantity), taxable: r2(h.taxable), cgst: r2(h.cgst), sgst: r2(h.sgst), igst: r2(h.igst) })).sort((a, b) => a.hsn.localeCompare(b.hsn));
  }
  private row(i: Inv, invoiceType: string) {
    return {
      invoiceNumber: i.invoiceNumber, invoiceDate: indianDate(i.date), invoiceType, partyName: i.partyFirmName || i.partyName, gstin: i.partyGstin, placeOfSupply: i.partyState, isInterState: i.isInterState,
      taxableValue: i.totalTaxable, cgst: i.totalCgst, sgst: i.totalSgst, igst: i.totalIgst, grandTotal: i.grandTotal, hsnSummary: this.hsn([i]),
    };
  }
  /** Sales minus credit notes */
  private totals(inv: Inv[], cn: Note[]) {
    const t = (f: 'totalTaxable' | 'totalCgst' | 'totalSgst' | 'totalIgst' | 'grandTotal', g: 'taxable' | 'cgst' | 'sgst' | 'igst' | 'total') => r2(sum(inv, i => i[f]) - sum(cn, c => c[g]));
    return { taxable: t('totalTaxable', 'taxable'), cgst: t('totalCgst', 'cgst'), sgst: t('totalSgst', 'sgst'), igst: t('totalIgst', 'igst'), total: t('grandTotal', 'total') };
  }
  private needGstin(s: User) {
    if (!s.gstin) throw new PreconditionFailedException('Pehle Settings me apna GSTIN daalein');
    if (gstMode(s) === 'COMPOSITION') throw new PreconditionFailedException('Composition dukaan GSTR-1/3B nahi bharti. CMP-08 dekhein.');
  }
  /** What the portal or an officer would object to, before the return is uploaded */
  private async problems(me: Me, m: string, inv: Inv[], cn: Note[]) {
    const [y0] = fyRange(fyStart(istMonth(m)[0]) - 1), lines = inv.flatMap(v => v.items.map(i => ({ ...i, no: v.invoiceNumber, b2b: !!v.partyGstin })));
    const sales = await this.db.invoice.groupBy({ by: ['isInterState'], where: { adminId: me.shopId, date: { gte: y0, lt: istMonth(m)[1] } }, _sum: { totalTaxable: true } });
    const big = sum(sales, s => s._sum.totalTaxable) > 5e7, digits = big ? 6 : 4, names = (a: { name: string }[]) => [...new Set(a.map(i => i.name))];
    const out: { level: 'ERROR' | 'WARN'; text: string; items: string[] }[] = [];
    const say = (level: 'ERROR' | 'WARN', text: string, items: string[]) => { if (items.length) out.push({ level, text, items: items.slice(0, 50) }); };
    const badHsn = lines.filter(i => !/^\d{4,8}$/.test(i.hsnCode || '') || i.hsnCode!.length % 2 || i.hsnCode!.length < digits);
    say('ERROR', `GSTIN wale bill me HSN code nahi hai ya ${digits} digit se kam hai. Portal file wapas kar dega.`, names(badHsn.filter(i => i.b2b)));
    say('WARN', `HSN code nahi hai ya ${digits} digit se kam hai (bina GSTIN wale bill).`, names(badHsn.filter(i => !i.b2b)));
    say('WARN', 'Is GST rate ka slab ab aam taur par nahi hai (0, 5, 18, 40 aur 0.25, 3). CA se rate pakka karein.', names(lines.filter(i => ![0, 0.25, 1.5, 3, 5, 18, 40].includes(n(i.gstRate)) && !(n(i.gstRate) === 12 && /^(690[14]|6815)/.test(i.hsnCode || '')))));   // bricks kept their 12%
    say('ERROR', 'Pan masala, cigarette, tambaku par 1 Feb 2026 se GST chhapi MRP par lagta hai (rule 31D). Ye app bikri ke daam par lagata hai, isliye in bill ka tax CA se theek karwayein.', names(lines.filter(i => taxedOnMrp(i.hsnCode))));
    if (big) say('WARN', '₹5 crore se zyada turnover par GSTIN wale bill ka e-invoice (IRN) zaroori hai.', inv.filter(i => i.partyGstin && !i.irn && i.docType !== 'BILL_OF_SUPPLY').map(i => i.invoiceNumber));
    const late = await this.db.creditNote.findMany({ where: { adminId: me.shopId, gstAdjust: false, date: { gte: istMonth(m)[0], lt: istMonth(m)[1] } }, select: { number: true } });
    say('WARN', 'Ye credit note 30 November ki seema ke baad ke hain. Return me shamil nahi, inka GST kam nahi hoga.', late.map(c => c.number));
    return out;
  }
  @Get('cmp08') @Roles('ADMIN')
  async cmp08(@MeParam() me: Me, @Query('year') y: string, @Query('quarter') quarter: string) {
    const year = Number(y) || fyStart(), k = Math.min(Math.max(Number(String(quarter).replace(/\D/g, '')) || 1, 1), 4), month = (d: number) => new Date(Date.UTC(year, 3 + (k - 1) * 3 + d, 1)).toISOString().slice(0, 7);
    const date = { gte: istMonth(month(0))[0], lt: istMonth(month(2))[1] };
    // Traders pay on taxable goods only (0% goods are left out), and the rate is the shop's own cost: half CGST, half SGST
    const [rows, cn] = await Promise.all([this.db.invoiceItem.findMany({ where: { invoice: { adminId: me.shopId, docType: 'COMPOSITION', date } }, include: { product: { select: { gstRate: true } } } }), this.db.creditNote.findMany({ where: { adminId: me.shopId, date, gstAdjust: true, invoice: { docType: 'COMPOSITION' } } })]);
    const rate = new Map((await this.db.product.findMany({ where: { adminId: me.shopId }, select: { id: true, gstRate: true } })).map(p => [p.id, n(p.gstRate)])), back = cn.flatMap(c => c.items as any[]);
    const taxable = r2(sum(rows.filter(i => n(i.product.gstRate) > 0), i => i.total) - sum(back.filter(i => (rate.get(i.productId) ?? 0) > 0), i => i.total)), exempt = r2(sum(rows, i => i.total) - sum(back, i => i.total) - taxable), half = r2(taxable * 0.005);
    const due = new Date(Date.UTC(year, 3 + k * 3, 18));
    return { period: `Q${k} FY ${year}-${String(year + 1).slice(2)} (${period(month(0))} - ${period(month(2))})`, taxable, exempt, cgst: half, sgst: half, total: r2(half * 2), dueDate: due.toISOString().slice(0, 10) };
  }

  @Get('filing-config') @Roles('ADMIN')
  config(@MeParam() me: Me) { return { gstin: me.shop.gstin, hasApiKey: false }; }   // direct filing needs a GSP contract; the JSON below is uploaded on the GST portal
  @Post('file-gstr1') @Roles('ADMIN')
  file() { throw new BadRequestException('Seedha filing ke liye GSP ka account chahiye. GSTR-1 JSON download karke gst.gov.in par upload karein.'); }

  @Get('gstr1') @Roles('ADMIN')
  async gstr1(@MeParam() me: Me, @Query('month') q?: string) {
    this.needGstin(me.shop);
    const m = this.month(q), [inv, cn] = await this.load(me.shopId, m);
    const b2b = inv.filter(i => i.partyGstin);
    const b2cl = inv.filter(i => !i.partyGstin && i.isInterState && n(i.grandTotal) > B2CL_LIMIT);
    const b2cs = inv.filter(i => !i.partyGstin && !b2cl.includes(i));
    return {
      firmName: me.shop.firmName, gstin: me.shop.gstin, month: m, period: period(m), generatedAt: new Date(), invoiceCount: inv.length, totals: this.totals(inv, cn),
      b2b: b2b.map(i => this.row(i, 'B2B')), b2cl: b2cl.map(i => this.row(i, 'B2C')), b2cs: b2cs.map(i => this.row(i, 'B2CS')),
      creditNotes: cn.map(c => ({ number: c.number, date: indianDate(c.date), invoiceNumber: c.invoice.invoiceNumber, partyName: c.invoice.partyFirmName || c.invoice.partyName, gstin: c.invoice.partyGstin, taxable: c.taxable, cgst: c.cgst, sgst: c.sgst, igst: c.igst, total: c.total })),
      hsnSummary: this.hsn(inv, cn), issues: await this.problems(me, m, inv, cn),
    };
  }

  @Get('gstr3b') @Roles('ADMIN')
  async gstr3b(@MeParam() me: Me, @Query('month') q?: string) {
    this.needGstin(me.shop);
    const m = this.month(q), [inv, cn] = await this.load(me.shopId, m), t = this.totals(inv, cn), [gte, lt] = istMonth(m);
    const [buy, dn] = await Promise.all([
      this.db.purchase.aggregate({ where: { adminId: me.shopId, date: { gte, lt }, supplier: { gstin: { not: null } } }, _sum: { taxableAmount: true, cgst: true, sgst: true, igst: true } }),
      this.db.debitNote.aggregate({ where: { adminId: me.shopId, date: { gte, lt }, supplier: { gstin: { not: null } } }, _sum: { taxable: true, cgst: true, sgst: true, igst: true } }),
    ]);
    const zero = (items: unknown) => sum((items as any[]).filter(i => !n(i.gstRate)), i => i.taxableAmt);
    const nil = (inter: boolean) => r2(sum(inv.filter(i => i.isInterState === inter), i => zero(i.items)) - sum(cn.filter(c => c.invoice.isInterState === inter), c => zero(c.items)));
    const part = (f: (i: { partyGstin: string | null; isInterState: boolean }) => boolean) => r2(sum(inv.filter(f), i => i.totalTaxable) - sum(cn.filter(c => f(c.invoice)), c => c.taxable));
    const itc = { taxable: r2(n(buy._sum.taxableAmount) - n(dn._sum.taxable)), cgst: r2(n(buy._sum.cgst) - n(dn._sum.cgst)), sgst: r2(n(buy._sum.sgst) - n(dn._sum.sgst)), igst: r2(n(buy._sum.igst) - n(dn._sum.igst)) };
    // Table 3.2: sales to other states without GSTIN, state by state
    const far = new Map<string, { state: string; code: string; taxable: number; igst: number }>();
    const addFar = (v: { partyGstin: string | null; isInterState: boolean; partyState: string | null }, items: unknown, sign: number) => {
      if (v.partyGstin || !v.isInterState) return;
      const code = stateCode(v.partyState), x = far.get(code) ?? { state: v.partyState || '-', code, taxable: 0, igst: 0 };
      for (const i of (items as any[]).filter(i => n(i.gstRate) > 0)) { x.taxable += sign * n(i.taxableAmt); x.igst += sign * n(i.igstAmt); }
      if (x.taxable || far.has(code)) far.set(code, x);
    };
    inv.forEach(i => addFar(i, i.items, 1)); cn.forEach(c => addFar(c.invoice, c.items, -1));
    return {
      payable: setOff({ i: t.igst, c: t.cgst, s: t.sgst }, { i: itc.igst, c: itc.cgst, s: itc.sgst }), interStateUnregistered: [...far.values()].map(x => ({ ...x, taxable: r2(x.taxable), igst: r2(x.igst) })).sort((a, b) => a.code.localeCompare(b.code)),
      firmName: me.shop.firmName, gstin: me.shop.gstin, period: period(m), invoiceCount: inv.length, totalSales: t.total, totalTaxable: t.taxable, totalCgst: t.cgst, totalSgst: t.sgst, totalIgst: t.igst, totalTax: r2(t.cgst + t.sgst + t.igst),
      b2bTaxable: part(i => !!i.partyGstin), b2cTaxable: part(i => !i.partyGstin), nilTaxable: r2(nil(false) + nil(true)), intraStateTaxable: r2(part(i => !i.isInterState) - nil(false)), interStateTaxable: r2(part(i => i.isInterState) - nil(true)), itc: { ...itc, total: r2(itc.cgst + itc.sgst + itc.igst) },
    };
  }

  @Get('quarterly') @Roles('ADMIN')
  async quarterly(@MeParam() me: Me, @Query('year') y: string, @Query('quarter') quarter: string) {
    const year = Number(y) || Number(istDate().slice(0, 4)), k = Math.min(Math.max(Number(String(quarter).replace(/\D/g, '')) || 1, 1), 4);
    const first = 3 + (k - 1) * 3;   // Q1 = April
    const months = await Promise.all([0, 1, 2].map(async d => {
      const x = new Date(Date.UTC(year, first + d, 1)), m = x.toISOString().slice(0, 7), [inv, cn] = await this.load(me.shopId, m), t = this.totals(inv, cn);
      return { month: m, period: period(m), invoiceCount: inv.length, totalSales: t.total, totalTaxable: t.taxable, totalCgst: t.cgst, totalSgst: t.sgst, totalIgst: t.igst, totalTax: r2(t.cgst + t.sgst + t.igst) };
    }));
    return { quarterLabel: `Q${k} FY ${year}-${String(year + 1).slice(2)} (${months[0].period} - ${months[2].period})`, months, totals: { sales: r2(sum(months, m => m.totalSales)), taxable: r2(sum(months, m => m.totalTaxable)), tax: r2(sum(months, m => m.totalTax)), invoices: sum(months, m => m.invoiceCount) } };
  }

  @Get('superadmin/all') @Roles('SUPERADMIN')
  async platform(@Query('month') q?: string) {
    const m = this.month(q), [gte, lt] = istMonth(m);
    const [shops, inv, cn] = await Promise.all([
      this.db.user.findMany({ where: { role: 'ADMIN' }, select: { id: true, firmName: true, gstin: true, mobile: true } }),
      this.db.invoice.groupBy({ by: ['adminId'], where: { date: { gte, lt }, docType: { in: IN_RETURN } }, _count: true, _sum: { totalTaxable: true, totalCgst: true, totalSgst: true, totalIgst: true, grandTotal: true } }),
      this.db.creditNote.groupBy({ by: ['adminId'], where: { date: { gte, lt }, gstAdjust: true, invoice: { docType: { in: IN_RETURN } } }, _sum: { taxable: true, cgst: true, sgst: true, igst: true, total: true } }),
    ]);
    const adminSummaries = shops.map(s => {
      const i = inv.find(x => x.adminId === s.id), c = cn.find(x => x.adminId === s.id)?._sum;
      const v = (a: any, b: any) => r2(n(a) - n(b)), cgst = v(i?._sum.totalCgst, c?.cgst), sgst = v(i?._sum.totalSgst, c?.sgst), igst = v(i?._sum.totalIgst, c?.igst);
      return { adminId: s.id, firmName: s.firmName, gstin: s.gstin || 'Unregistered', mobile: s.mobile, invoiceCount: i?._count ?? 0, totalSales: v(i?._sum.grandTotal, c?.total), totalTaxable: v(i?._sum.totalTaxable, c?.taxable), totalCgst: cgst, totalSgst: sgst, totalIgst: igst, totalTax: r2(cgst + sgst + igst) };
    });
    const t = (k: keyof (typeof adminSummaries)[0]) => r2(sum(adminSummaries, a => a[k]));
    return { month: m, period: period(m), adminCount: shops.length, adminsWithData: adminSummaries.filter(a => a.invoiceCount).length, adminSummaries, platformTotals: { sales: t('totalSales'), taxable: t('totalTaxable'), tax: t('totalTax'), cgst: t('totalCgst'), sgst: t('totalSgst'), igst: t('totalIgst'), invoices: t('invoiceCount') } };
  }

  @Get('download-csv') @Roles('ADMIN')
  async csv(@MeParam() me: Me, @Query('month') q: string, @Res() res: Response) {
    const m = this.month(q), [inv, cn] = await this.load(me.shopId, m);
    const head = ['Type', 'Number', 'Date', 'Against', 'Party', 'GSTIN', 'Place of Supply', 'HSN', 'GST %', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total'];
    const line = (type: string, no: string, d: Date, against: string, v: any, i: any) => [type, no, indianDate(d), against, v.partyFirmName || v.partyName, v.partyGstin || '', v.partyState || '', i.hsnCode || '', n(i.gstRate), n(i.taxableAmt), n(i.cgstAmt), n(i.sgstAmt), n(i.igstAmt), n(i.total)];
    const rows = [head, ...inv.flatMap(v => v.items.map(i => line(v.partyGstin ? 'B2B' : 'B2C', v.invoiceNumber, v.date, '', v, i))), ...cn.flatMap(c => (c.items as any[]).map(i => line('Credit Note', c.number, c.date, c.invoice.invoiceNumber, c.invoice, i)))];
    // A name starting with = + - @ would run as a formula in Excel
    const cell = (v: unknown) => { const s = String(v ?? ''); return `"${(typeof v === 'string' && /^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
    res.type('text/csv').attachment(`GSTR1_${m}.csv`).send('\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n'));
  }

  /** GSTR-1 in the layout of the GST offline tool, to upload at gst.gov.in > Returns > GSTR-1 > Prepare offline */
  @Get('gstr1-json') @Roles('ADMIN')
  async portalJson(@MeParam() me: Me, @Query('month') q: string, @Res() res: Response) {
    this.needGstin(me.shop);
    const m = this.month(q), [inv, cn] = await this.load(me.shopId, m), dt = (d: Date) => indianDate(d).replace(/\//g, '-');
    const byRate = (items: any[], inter: boolean) => {
      const g = new Map<number, any>();
      for (const i of items) { const x = g.get(n(i.gstRate)) ?? { txval: 0, iamt: 0, camt: 0, samt: 0 }; x.txval += n(i.taxableAmt); x.iamt += n(i.igstAmt); x.camt += n(i.cgstAmt); x.samt += n(i.sgstAmt); g.set(n(i.gstRate), x); }
      return [...g].map(([rt, x], k) => ({ num: k + 1, itm_det: { rt, txval: r2(x.txval), ...(inter ? { iamt: r2(x.iamt) } : { camt: r2(x.camt), samt: r2(x.samt) }), csamt: 0 } }));
    };
    const pos = (s: string | null) => stateCode(s) || stateCode(me.shop.state);
    const group = <T,>(rows: T[], key: (r: T) => string) => { const g = new Map<string, T[]>(); rows.forEach(r => g.set(key(r), [...(g.get(key(r)) ?? []), r])); return [...g]; };
    const big = (i: { partyGstin: string | null; isInterState: boolean; grandTotal: unknown }) => !i.partyGstin && i.isInterState && n(i.grandTotal) > B2CL_LIMIT;
    const small = new Map<string, any>();
    // 0% goods go to Table 8, not to the rate-wise tables
    const taxed = (items: any[]) => items.filter(i => n(i.gstRate) > 0), nil = new Map<string, number>();
    const addNil = (v: any, items: any[], sign: number) => items.filter(i => !n(i.gstRate)).forEach(i => {
      const k = `${v.isInterState ? 'INTR' : 'INTRA'}${v.partyGstin ? 'B2B' : 'B2C'}`; nil.set(k, (nil.get(k) ?? 0) + sign * n(i.taxableAmt));
    });
    inv.forEach(i => addNil(i, i.items, 1)); cn.forEach(c => addNil(c.invoice, c.items as any[], -1));
    const itms = (items: any[], inter: boolean) => byRate(taxed(items), inter), hasTax = (x: { items: unknown }) => taxed(x.items as any[]).length > 0;
    const addSmall = (v: any, items: any[], sign: number) => taxed(items).forEach(i => {
      const k = `${pos(v.partyState)}|${n(i.gstRate)}`, x = small.get(k) ?? { sply_ty: v.isInterState ? 'INTER' : 'INTRA', pos: pos(v.partyState), typ: 'OE', rt: n(i.gstRate), txval: 0, iamt: 0, camt: 0, samt: 0, csamt: 0 };
      x.txval += sign * n(i.taxableAmt); x.iamt += sign * n(i.igstAmt); x.camt += sign * n(i.cgstAmt); x.samt += sign * n(i.sgstAmt); small.set(k, x);
    });
    inv.filter(i => !i.partyGstin && !big(i)).forEach(i => addSmall(i, i.items, 1));
    cn.filter(c => !c.invoice.partyGstin && !big(c.invoice)).forEach(c => addSmall(c.invoice, c.items as any[], -1));
    const hsnRow = (h: any, k: number) => ({ hsn_sc: h.hsn, num: k + 1, desc: String(h.description).slice(0, 30), ...(String(h.hsn).startsWith('99') ? { uqc: 'NA', qty: 0 } : { uqc: h.uqc, qty: h.quantity }), rt: h.gstRate, txval: h.taxable, iamt: h.igst, camt: h.cgst, samt: h.sgst, csamt: 0 });
    // One row per number series: a changed prefix starts a new one, and 10000 comes after 9999
    const docs = (all: string[], num: number) => all.length ? [{ doc_num: num, docs: group(all, no => no.slice(0, no.lastIndexOf('-'))).map(([, a], k) => {
      const s = a.sort((x, y) => Number(x.slice(x.lastIndexOf('-') + 1)) - Number(y.slice(y.lastIndexOf('-') + 1)));
      return { num: k + 1, from: s[0], to: s[s.length - 1], totnum: s.length, cancel: 0, net_issue: s.length };
    }) }] : [];
    const out = {
      gstin: me.shop.gstin, fp: `${m.slice(5)}${m.slice(0, 4)}`, version: 'GST3.2.2', hash: 'hash',
      b2b: group(inv.filter(i => i.partyGstin && hasTax(i)), i => i.partyGstin!).map(([ctin, rows]) => ({ ctin, inv: rows.map(i => ({ inum: i.invoiceNumber, idt: dt(i.date), val: n(i.grandTotal), pos: pos(i.partyState), rchrg: 'N', inv_typ: 'R', itms: itms(i.items, i.isInterState) })) })),
      b2cl: group(inv.filter(i => big(i) && hasTax(i)), i => pos(i.partyState)).map(([p, rows]) => ({ pos: p, inv: rows.map(i => ({ inum: i.invoiceNumber, idt: dt(i.date), val: n(i.grandTotal), itms: itms(i.items, true) })) })),
      b2cs: [...small.values()].map(x => ({ ...x, txval: r2(x.txval), iamt: r2(x.iamt), camt: r2(x.camt), samt: r2(x.samt) })),
      cdnr: group(cn.filter(c => c.invoice.partyGstin && hasTax(c)), c => c.invoice.partyGstin!).map(([ctin, rows]) => ({ ctin, nt: rows.map(c => ({ ntty: 'C', nt_num: c.number, nt_dt: dt(c.date), val: n(c.total), pos: pos(c.invoice.partyState), rchrg: 'N', inv_typ: 'R', itms: itms(c.items as any[], c.invoice.isInterState) })) })),
      cdnur: cn.filter(c => big(c.invoice) && hasTax(c)).map(c => ({ typ: 'B2CL', ntty: 'C', nt_num: c.number, nt_dt: dt(c.date), val: n(c.total), pos: pos(c.invoice.partyState), itms: itms(c.items as any[], true) })),
      nil: { inv: [...nil].map(([sply_ty, v]) => ({ sply_ty, expt_amt: 0, nil_amt: r2(v), ngsup_amt: 0 })) },
      hsn: { hsn_b2b: this.hsn(inv.filter(i => i.partyGstin), cn.filter(c => c.invoice.partyGstin)).map(hsnRow), hsn_b2c: this.hsn(inv.filter(i => !i.partyGstin), cn.filter(c => !c.invoice.partyGstin)).map(hsnRow) },
      doc_issue: { doc_det: [...docs(inv.map(i => i.invoiceNumber), 1), ...docs(cn.map(c => c.number), 5)] },
    };
    res.type('application/json').attachment(`GSTR1_${me.shop.gstin}_${m}.json`).send(JSON.stringify(Object.fromEntries(Object.entries(out).filter(([, v]) => !(Array.isArray(v) && !v.length) && !(typeof v === 'object' && v !== null && 'inv' in v && !v.inv.length))), null, 1));
  }

  // ── E-invoice and e-way bill ──
  private async invoice(me: Me, id: string) {
    const i = await this.db.invoice.findFirst({ where: { id, adminId: me.shopId }, include: { items: true, party: true } });
    if (!i) throw new NotFoundException('Bill nahi mila');
    return i;
  }
  @Get('invoice-status/:id') @Roles('ADMIN') @Feature('canUseEInvoice')
  async status(@MeParam() me: Me, @Param('id') id: string) {
    const i = await this.invoice(me, id);
    return {
      isEligible: { eInvoice: !!i.partyGstin && gstMode(me.shop) === 'REGULAR' && i.docType !== 'BILL_OF_SUPPLY', eWayBill: n(i.grandTotal) > ewayLimit(me.shop.state, i.isInterState), eWayLimit: ewayLimit(me.shop.state, i.isInterState) }, invoice: { id: i.id, invoiceNumber: i.invoiceNumber, date: i.date, grandTotal: i.grandTotal }, missing: this.missing(me.shop, i),
      eInvoice: i.irn ? { irn: i.irn, ackNo: i.ackNo, ackDate: i.ackDate } : null, eWayBill: i.eWayBillNo ? { no: i.eWayBillNo, expiry: i.eWayBillExpiry } : null,
    };
  }
  private pin = (a?: string | null) => Number(a?.match(/\b[1-9]\d{5}\b/)?.[0] ?? 0);
  /** What the portal would reject, said before the upload */
  /** Part of the full value left after the bill's discount */
  private keep(i: { grossTaxable: unknown; chargeTotal: unknown; totalTaxable: unknown }) { const full = n(i.grossTaxable) + n(i.chargeTotal); return full > 0 ? n(i.totalTaxable) / full || 1 : 1; }
  private missing(s: User, i: Inv) {
    const out: string[] = [];
    if (!s.gstin) out.push('Dukaan ka GSTIN');
    if (!s.address || !this.pin(s.address)) out.push('Dukaan ka pata, 6 digit PIN ke saath (Settings)');
    if (!i.partyAddress || !this.pin(i.partyAddress)) out.push('Customer ka pata, 6 digit PIN ke saath');
    i.items.filter(x => !/^\d{4,8}$/.test(x.hsnCode || '')).forEach(x => out.push(`${x.name}: HSN code`));
    return out;
  }
  private party(gstin: string | null, name: string, address: string | null, state: string | null, extra: object = {}) {
    const pin = this.pin(address), code = gstin?.slice(0, 2) || stateCode(state);
    const line = (address || '').replace(String(pin || ''), '').replace(/[\s,-]+$/, '').trim();
    return { Gstin: gstin || 'URP', LglNm: name.slice(0, 100), Addr1: (line || state || '').slice(0, 100).padEnd(1), Loc: (line.split(',').pop()?.trim() || state || '').slice(0, 50), Pin: pin, Stcd: code, ...extra };
  }

  /** NIC schema 1.1: uploaded on the e-invoice portal, which answers with the IRN */
  @Post('e-invoice/:id') @Roles('ADMIN') @Feature('canUseEInvoice')
  async eInvoice(@MeParam() me: Me, @Param('id') id: string) {
    const i = await this.invoice(me, id), s = me.shop;
    if (!s.gstin) throw new PreconditionFailedException('Pehle Settings me apna GSTIN daalein');
    if (!IN_RETURN.includes(i.docType) || i.docType === 'BILL_OF_SUPPLY') throw new BadRequestException('E-invoice sirf tax invoice ka hota hai, bill of supply ka nahi');
    if (!i.partyGstin) throw new BadRequestException('E-invoice sirf GSTIN wale customer (B2B) ke liye hota hai');
    const missing = this.missing(s, i);
    const json = [{
      Version: '1.1', TranDtls: { TaxSch: 'GST', SupTyp: 'B2B', RegRev: 'N', IgstOnIntra: 'N' }, DocDtls: { Typ: 'INV', No: i.invoiceNumber, Dt: indianDate(i.date) },
      SellerDtls: this.party(s.gstin, s.firmName || s.name || '', s.address, s.state, { Ph: s.mobile }),
      BuyerDtls: this.party(i.partyGstin, i.partyFirmName || i.partyName, i.partyAddress, i.partyState, { Pos: stateCode(i.partyState) || i.partyGstin.slice(0, 2) }),
      ItemList: i.items.map((x, k) => {
        const gross = r2(n(x.rate) * n(x.quantity) + n(x.chargeAmt) / this.keep(i));   // freight is part of the price, so the unit price carries it
        return {
          SlNo: String(k + 1), PrdDesc: x.name.slice(0, 300), IsServc: x.hsnCode?.startsWith('99') ? 'Y' : 'N', HsnCd: x.hsnCode, Qty: n(x.quantity), Unit: uqc(x.unit), UnitPrice: n(x.chargeAmt) > 0 ? r3(gross / n(x.quantity)) : n(x.rate), TotAmt: gross, Discount: r2(gross - n(x.taxableAmt)), AssAmt: n(x.taxableAmt),
          GstRt: n(x.gstRate), IgstAmt: n(x.igstAmt), CgstAmt: n(x.cgstAmt), SgstAmt: n(x.sgstAmt), TotItemVal: n(x.total),
        };
      }),
      ValDtls: { AssVal: n(i.totalTaxable), CgstVal: n(i.totalCgst), SgstVal: n(i.totalSgst), IgstVal: n(i.totalIgst), RndOffAmt: n(i.roundOff), TotInvVal: n(i.grandTotal) },
    }];
    return { success: false, missing, json, fileName: `einvoice-${i.invoiceNumber}.json`, message: missing.length ? `Ye jaankari baaki hai: ${missing.join(', ')}` : 'JSON taiyaar hai. einvoice1.gst.gov.in par upload karke IRN yahan daalein.' };
  }
  @Put('e-invoice/:id') @Roles('ADMIN') @Feature('canUseEInvoice')
  async saveIrn(@MeParam() me: Me, @Param('id') id: string, @Body(new Zod(z.object({ irn: z.string().trim().regex(/^[0-9a-fA-F]{64}$/, 'IRN 64 akshar ka hota hai'), ackNo: z.string().trim().min(5).max(30), ackDate: z.string().trim().max(30), signedQr: z.string().max(5000).optional() }))) b: any) {
    await this.invoice(me, id); await this.db.invoice.update({ where: { id }, data: b }); return { success: true, message: 'IRN save ho gaya' };
  }

  @Post('e-way-bill/:id') @Roles('ADMIN') @Feature('canUseEInvoice')
  async eWay(@MeParam() me: Me, @Param('id') id: string, @Body(new Zod(z.object({ transMode: z.coerce.string().default('1'), transDistance: z.coerce.number().int().min(0).max(4000).default(0), transporterName: z.string().max(100).optional(), transporterId: z.string().max(15).optional(), vehicleNo: z.string().max(20).optional(), vehicleType: z.string().max(1).default('R'), transDocNo: z.string().max(15).optional(), transDocDate: z.string().max(12).optional() }))) t: any) {
    const i = await this.invoice(me, id), s = me.shop, from = stateCode(s.state), to = stateCode(i.partyState) || from;
    const vehicleNo = (t.vehicleNo || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (t.transMode === '1' && !vehicleNo && !t.transporterId) throw new BadRequestException('Gaadi number ya transporter ID daalein');
    const missing = this.missing(s, i).filter(x => !x.startsWith('Dukaan ka GSTIN'));
    const json = {
      version: '1.0.0621',
      billLists: [{
        userGstin: s.gstin || 'URP', supplyType: 'O', subSupplyType: 1, docType: ['TAX_INVOICE', 'INVOICE_CUM_BILL'].includes(i.docType) ? 'INV' : 'BIL', docNo: i.invoiceNumber, docDate: indianDate(i.date), transType: 1,
        fromGstin: s.gstin || 'URP', fromTrdName: s.firmName || '', fromAddr1: s.address || '', fromAddr2: '', fromPlace: s.state || '', fromPincode: this.pin(s.address), fromStateCode: Number(from), actualFromStateCode: Number(from),
        toGstin: i.partyGstin || 'URP', toTrdName: i.partyFirmName || i.partyName, toAddr1: i.partyAddress || '', toAddr2: '', toPlace: i.partyState || '', toPincode: this.pin(i.partyAddress), toStateCode: Number(to), actualToStateCode: Number(to),
        totalValue: n(i.totalTaxable), cgstValue: n(i.totalCgst), sgstValue: n(i.totalSgst), igstValue: n(i.totalIgst), cessValue: 0, TotNonAdvolVal: 0, OthValue: n(i.roundOff), totInvValue: n(i.grandTotal),
        transMode: Number(t.transMode), transDistance: t.transDistance, transporterName: t.transporterName || '', transporterId: t.transporterId || '', transDocNo: t.transDocNo || '', transDocDate: t.transDocDate ? t.transDocDate.split('-').reverse().join('/') : '', vehicleNo, vehicleType: t.vehicleType,
        mainHsnCode: Number(i.items[0]?.hsnCode) || 0,
        itemList: i.items.map((x, k) => ({ itemNo: k + 1, productName: x.name, productDesc: x.name, hsnCode: Number(x.hsnCode) || 0, quantity: n(x.quantity), qtyUnit: uqc(x.unit), taxableAmount: n(x.taxableAmt), sgstRate: i.isInterState ? 0 : n(x.gstRate) / 2, cgstRate: i.isInterState ? 0 : n(x.gstRate) / 2, igstRate: i.isInterState ? n(x.gstRate) : 0, cessRate: 0, cessNonAdvol: 0 })),
      }],
    };
    return { success: false, missing, json, fileName: `ewaybill-${i.invoiceNumber}.json`, message: missing.length ? `Ye jaankari baaki hai: ${missing.join(', ')}` : 'JSON taiyaar hai. ewaybillgst.gov.in > Bulk Generate me upload karke number yahan daalein.' };
  }
  @Put('e-way-bill/:id') @Roles('ADMIN') @Feature('canUseEInvoice')
  async saveEway(@MeParam() me: Me, @Param('id') id: string, @Body(new Zod(z.object({ no: z.string().trim().regex(/^\d{12}$/, 'E-way bill number 12 digit ka hota hai'), expiry: z.string().max(30).optional() }))) b: { no: string; expiry?: string }) {
    await this.invoice(me, id); await this.db.invoice.update({ where: { id }, data: { eWayBillNo: b.no, eWayBillExpiry: b.expiry } }); return { success: true, message: 'E-way bill number save ho gaya' };
  }
}

const xml = (s: unknown) => String(s ?? '').replace(/[<>&'"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');

@Controller('tally')
export class TallyController {
  constructor(private db: PrismaService) {}
  /** Vouchers for Tally: Gateway of Tally > Import > Vouchers */
  @Get(':type') @Roles('ADMIN') @Feature('canUseTally')
  async export(@MeParam() me: Me, @Param('type') type: string, @Query('from') from: string, @Query('to') to: string, @Res() res: Response) {
    if (!['sales', 'purchases'].includes(type)) throw new NotFoundException('Export type galat hai');
    const date = { gte: istStart(from || `${thisMonth()}-01`), lt: istEnd(to || istDate()) };
    if (Number.isNaN(date.gte.getTime()) || Number.isNaN(date.lt.getTime())) throw new BadRequestException('Date galat hai');
    const day = (d: Date) => istDate(d).replace(/-/g, '');
    // In Tally a debit is negative with ISDEEMEDPOSITIVE = Yes
    const entry = (ledger: string, debit: number) => Math.abs(debit) < 0.005 ? '' : `<ALLLEDGERENTRIES.LIST><LEDGERNAME>${xml(ledger)}</LEDGERNAME><ISDEEMEDPOSITIVE>${debit > 0 ? 'Yes' : 'No'}</ISDEEMEDPOSITIVE><AMOUNT>${(-debit).toFixed(2)}</AMOUNT></ALLLEDGERENTRIES.LIST>`;
    const voucher = (kind: string, id: string, d: Date, no: string, party: string, entries: string) => `<TALLYMESSAGE xmlns:UDF="TallyUDF"><VOUCHER REMOTEID="${xml(id)}" VCHTYPE="${kind}" ACTION="Create"><DATE>${day(d)}</DATE><VOUCHERTYPENAME>${kind}</VOUCHERTYPENAME><VOUCHERNUMBER>${xml(no)}</VOUCHERNUMBER><REFERENCE>${xml(no)}</REFERENCE><PARTYLEDGERNAME>${xml(party)}</PARTYLEDGERNAME>${entries}</VOUCHER></TALLYMESSAGE>`;
    let body: string[];
    if (type === 'sales') {
      const [inv, cn] = await Promise.all([this.db.invoice.findMany({ where: { adminId: me.shopId, date }, orderBy: { date: 'asc' } }), this.db.creditNote.findMany({ where: { adminId: me.shopId, date }, include: { invoice: true }, orderBy: { date: 'asc' } })]);
      const name = (i: { partyFirmName: string | null; partyName: string }) => i.partyFirmName || i.partyName;
      body = [
        ...inv.map(i => voucher('Sales', i.id, i.date, i.invoiceNumber, name(i), entry(name(i), n(i.grandTotal)) + entry('Sales', -n(i.totalTaxable)) + entry('Output CGST', -n(i.totalCgst)) + entry('Output SGST', -n(i.totalSgst)) + entry('Output IGST', -n(i.totalIgst)) + entry('Round Off', -n(i.roundOff)))),
        ...cn.map(c => voucher('Credit Note', c.id, c.date, c.number, name(c.invoice), entry(name(c.invoice), -n(c.total)) + entry('Sales', n(c.taxable)) + entry('Output CGST', n(c.cgst)) + entry('Output SGST', n(c.sgst)) + entry('Output IGST', n(c.igst)) + entry('Round Off', n(c.roundOff)))),
      ];
    } else {
      const [buy, dn] = await Promise.all([this.db.purchase.findMany({ where: { adminId: me.shopId, date }, include: { supplier: true }, orderBy: { date: 'asc' } }), this.db.debitNote.findMany({ where: { adminId: me.shopId, date }, include: { supplier: true }, orderBy: { date: 'asc' } })]);
      body = [
        ...buy.map(p => voucher('Purchase', p.id, p.date, p.invoiceNumber, p.supplier.name, entry(p.supplier.name, -n(p.totalAmount)) + entry('Purchase', n(p.taxableAmount)) + entry('Input CGST', n(p.cgst)) + entry('Input SGST', n(p.sgst)) + entry('Input IGST', n(p.igst)))),
        ...dn.map(d => voucher('Debit Note', d.id, d.date, d.number, d.supplier.name, entry(d.supplier.name, n(d.total)) + entry('Purchase', -n(d.taxable)) + entry('Input CGST', -n(d.cgst)) + entry('Input SGST', -n(d.sgst)) + entry('Input IGST', -n(d.igst)))),
      ];
    }
    res.setHeader('X-Invoice-Count', body.length);
    res.type('application/xml').attachment(`tally-${type}-${istDate(date.gte)}.xml`).send(`<?xml version="1.0" encoding="UTF-8"?>\n<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME></REQUESTDESC><REQUESTDATA>${body.join('\n')}</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`);
  }
}
