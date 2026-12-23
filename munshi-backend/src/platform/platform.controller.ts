import { BadRequestException, Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Patch, Post, Put, Query } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { n, r2, sum } from '../common/num.js';
import { newPassword } from '../common/secrets.js';
import { addDays, daysBetween, istDate, istMonth, istStart, thisMonth } from '../common/time.js';
import { Me, MeParam, Public, Roles, Zod, ZodPatch } from '../core/http.js';
import { NotifyService } from '../core/notify.service.js';
import { DEFAULT_PLANS, PlanService } from '../core/plan.service.js';
import { PrismaService } from '../core/prisma.service.js';
import { AuthService, newPass } from '../shop/auth.controller.js';

const opt = (max = 300) => z.preprocess(v => (v === null || v === undefined || v === '' ? undefined : String(v).trim()), z.string().max(max).optional());
const mobile = z.string().trim().regex(/^[5-9]\d{9}$/, '10 digit mobile daalein');
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Rang #RRGGBB me daalein');
const planIn = z.object({
  name: z.string().trim().min(2).max(30).transform(s => s.toUpperCase()), displayName: z.string().trim().min(1).max(60), description: opt(), price: z.coerce.number().min(0), yearlyPrice: z.coerce.number().min(0).default(0), color: color.default('#3b82f6'), badge: opt(30), isActive: z.boolean().default(true),
  features: z.record(z.string(), z.any()).default({}), maxBillsPerMonth: z.coerce.number().optional(), maxProducts: z.coerce.number().optional(), maxEmployees: z.coerce.number().optional(), maxStores: z.coerce.number().optional(),
});
const themeIn = z.object({ name: z.string().trim().min(1).max(60), description: opt(), layout: z.string().max(20).default('MODERN'), primaryColor: color.default('#1d4ed8'), accentColor: color.default('#3b82f6'), fontFamily: z.string().max(40).default('Inter'), footerText: opt(), showLogo: z.boolean().default(true), showQr: z.boolean().default(true), isActive: z.boolean().default(true) });
const leadIn = z.object({ name: z.string().trim().min(1).max(100), mobile, email: opt(), firmName: opt(), city: opt(60), state: opt(60), source: opt(60), notes: opt(1000) });

/** What platform staff may do. The owner (no saRole) may do everything. */
const SA_ROLES: Record<string, { label: string } & Record<string, any>> = {
  MANAGER: { label: 'Manager', shops: true, tickets: true, crm: true, revenue: true, demos: true },
  SUPPORT: { label: 'Support', tickets: true, shops: true },
  SALES: { label: 'Sales', crm: true, demos: true },
  ACCOUNTS: { label: 'Accounts', revenue: true },
};
const allow = (me: Me, what?: string) => {
  const r = me.user.saRole;
  if (r && (!what || !SA_ROLES[r]?.[what])) throw new BadRequestException('Aapke role me iski permission nahi hai');
};

@Controller()
export class PlatformController {
  constructor(private db: PrismaService, private plans: PlanService, private auth: AuthService, private notify: NotifyService) {}

  // ── Maintenance ──
  @Get('users/maintenance') @Public() async maintenance() { return { enabled: await this.plans.inMaintenance() }; }
  /** The code is made and checked here; the browser never sees it */
  @Post('users/superadmin/send-otp') @HttpCode(200) @Roles('SUPERADMIN')
  async maintenanceOtp(@MeParam() me: Me) {
    allow(me);
    const via = this.notify.hasOtpChannel ? await this.auth.sendOtp(me.user, 'MAINTENANCE', 'app band/chalu karna') : null;
    return via ? { via, message: `OTP ${via === 'SMS' ? 'SMS' : 'email'} par bheja` } : { via: 'PASSWORD', message: 'SMS/email set nahi hai. Apna password daal kar confirm karein.' };
  }
  @Patch('users/superadmin/maintenance') @Roles('SUPERADMIN')
  async setMaintenance(@MeParam() me: Me, @Body(new Zod(z.object({ enabled: z.boolean(), otp: opt(6), password: opt(100) }))) b: { enabled: boolean; otp?: string; password?: string }) {
    allow(me);
    if (b.otp) await this.auth.checkOtp(me.user, 'MAINTENANCE', b.otp);
    else if (this.notify.hasOtpChannel || !b.password || !await bcrypt.compare(b.password, me.user.passwordHash)) throw new BadRequestException('Confirm nahi hua: OTP ya password galat hai');
    await this.db.platformSetting.upsert({ where: { key: 'maintenance' }, create: { key: 'maintenance', value: b.enabled }, update: { value: b.enabled } });
    this.plans.clear();
    return { enabled: b.enabled };
  }

  // ── Shops ──
  private shopView = (s: any) => ({ id: s.id, name: s.name, mobile: s.mobile, email: s.email, firmName: s.firmName, firmPrefix: s.firmPrefix, gstin: s.gstin, state: s.state, planType: s.planType, isSubscriptionActive: s.isSubscriptionActive, subscriptionExpiresAt: s.subscriptionExpiresAt, isDemo: s.isDemo, createdAt: s.createdAt, lastLoginAt: s.lastLoginAt });
  @Get('users/admins') @Roles('SUPERADMIN')
  async shops(@MeParam() me: Me) { allow(me, 'shops'); return (await this.db.user.findMany({ where: { role: 'ADMIN' }, orderBy: { createdAt: 'desc' } })).map(this.shopView); }
  @Get('users/stats') @Roles('SUPERADMIN')
  async stats() {
    const now = new Date(), w = { role: 'ADMIN' };
    const [totalShops, activeShops, expiredShops, newShopsToday] = await Promise.all([this.db.user.count({ where: w }), this.db.user.count({ where: { ...w, isSubscriptionActive: true, OR: [{ subscriptionExpiresAt: null }, { subscriptionExpiresAt: { gt: now } }] } }), this.db.user.count({ where: { ...w, subscriptionExpiresAt: { lte: now } } }), this.db.user.count({ where: { ...w, createdAt: { gte: istStart(istDate()) } } })]);
    return { totalShops, activeShops, expiredShops, newShopsToday };
  }
  private async newShop(d: { mobile: string; password: string; firmPrefix?: string; email?: string; name?: string; firmName?: string; notes?: string; days: number; planType: string; isDemo?: boolean; state?: string }) {
    if (await this.db.user.findUnique({ where: { mobile: d.mobile } })) throw new BadRequestException('Is mobile ka account pehle se hai');
    const { password, days, ...rest } = d;
    return this.db.user.create({ data: { ...rest, role: 'ADMIN', state: d.state ?? 'Madhya Pradesh', passwordHash: await this.auth.hash(password), requiresPasswordReset: true, subscriptionExpiresAt: addDays(new Date(), days), config: { create: {} } } });
  }
  @Post('users/admin') @Roles('SUPERADMIN')
  async addShop(@MeParam() me: Me, @Body(new Zod(z.object({ mobile, password: newPass, firmPrefix: z.string().trim().min(2).max(5).transform(s => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4)), email: opt(), name: opt(100) }))) b: any) {
    allow(me, 'shops'); return this.shopView(await this.newShop({ ...b, days: 14, planType: 'PRO' }));
  }
  private async shop(id: string) { const s = await this.db.user.findFirst({ where: { id, role: 'ADMIN' } }); if (!s) throw new NotFoundException('Dukaan nahi mili'); return s; }
  private async status(me: Me, id: string, status: boolean) { allow(me, 'shops'); await this.shop(id); return this.shopView(await this.db.user.update({ where: { id }, data: { isSubscriptionActive: status } })); }
  private async renew(me: Me, id: string, planType: string, expiry: string) {
    allow(me, 'shops'); await this.shop(id);
    const end = new Date(expiry);
    if (Number.isNaN(end.getTime())) throw new BadRequestException('Date galat hai');
    if (!await this.db.plan.findUnique({ where: { name: planType } }) && !DEFAULT_PLANS.some(p => p.name === planType)) throw new BadRequestException('Plan nahi mila');
    return this.shopView(await this.db.user.update({ where: { id }, data: { planType, subscriptionExpiresAt: end, isSubscriptionActive: true, isDemo: false } }));
  }
  @Patch('users/admin/:id/status') @Roles('SUPERADMIN') s1(@MeParam() me: Me, @Param('id') id: string, @Body(new Zod(z.object({ status: z.boolean() }))) b: { status: boolean }) { return this.status(me, id, b.status); }
  @Post('users/admin/toggle-status') @HttpCode(200) @Roles('SUPERADMIN') s2(@MeParam() me: Me, @Body(new Zod(z.object({ adminId: z.string(), status: z.boolean() }))) b: { adminId: string; status: boolean }) { return this.status(me, b.adminId, b.status); }
  @Put('users/admin/:id/subscription') @Roles('SUPERADMIN') s3(@MeParam() me: Me, @Param('id') id: string, @Body(new Zod(z.object({ expiryDate: z.string(), planType: z.string() }))) b: any) { return this.renew(me, id, b.planType, b.expiryDate); }
  @Post('users/admin/update-subscription') @HttpCode(200) @Roles('SUPERADMIN') s4(@MeParam() me: Me, @Body(new Zod(z.object({ adminId: z.string(), expiryDate: z.string(), planType: z.string() }))) b: any) { return this.renew(me, b.adminId, b.planType, b.expiryDate); }

  @Get('users/demo-accounts') @Roles('SUPERADMIN')
  async demos(@MeParam() me: Me) { allow(me, 'demos'); return (await this.db.user.findMany({ where: { role: 'ADMIN', isDemo: true }, orderBy: { createdAt: 'desc' } })).map(d => ({ ...this.shopView(d), notes: d.notes, expiresAt: d.subscriptionExpiresAt, isExpired: !d.subscriptionExpiresAt || d.subscriptionExpiresAt < new Date() })); }
  @Post('users/demo') @Roles('SUPERADMIN')
  async demo(@MeParam() me: Me, @Body(new Zod(z.object({ mobile, firmName: z.string().trim().min(1).max(100), name: opt(100), email: opt(), notes: opt(1000) }))) b: any) {
    allow(me, 'demos');
    const password = newPassword(), u = await this.newShop({ ...b, password, firmPrefix: 'DEMO', days: 7, planType: 'PRO', isDemo: true });
    return { ...this.shopView(u), password, expiresAt: u.subscriptionExpiresAt };
  }
  @Delete('users/demo/:id') @Roles('SUPERADMIN')
  async endDemo(@MeParam() me: Me, @Param('id') id: string) {
    allow(me, 'demos');
    const { count } = await this.db.user.updateMany({ where: { id, isDemo: true }, data: { subscriptionExpiresAt: new Date() } });
    if (!count) throw new NotFoundException('Demo account nahi mila');
    return { message: 'Demo band kiya' };
  }

  // ── Plans ──
  private planData(b: any) { const { maxBillsPerMonth, maxProducts, maxEmployees, maxStores, features, ...r } = b; const limits = Object.fromEntries(Object.entries({ maxBillsPerMonth, maxProducts, maxEmployees, maxStores }).filter(([, v]) => v !== undefined)); return { ...r, ...((features || Object.keys(limits).length) && { features: { ...features, ...limits } }) }; }
  @Get('plans/public') @Public() async publicPlans() { return (await this.db.plan.findMany({ where: { isActive: true }, orderBy: { price: 'asc' } })).map(p => ({ ...p, ...(p.features as object) })); }
  @Get('plans') @Roles('SUPERADMIN')
  async planList() {
    const [plans, used] = await Promise.all([this.db.plan.findMany({ orderBy: { price: 'asc' } }), this.db.user.groupBy({ by: ['planType'], where: { role: 'ADMIN' }, _count: true })]);
    return plans.map(p => ({ ...p, ...(p.features as object), _count: { users: used.find(u => u.planType === p.name)?._count ?? 0 } }));
  }
  @Post('plans') @Roles('SUPERADMIN') async addPlan(@MeParam() me: Me, @Body(new Zod(planIn)) b: any) { allow(me); const p = await this.db.plan.create({ data: this.planData(b) }); this.plans.clear(); return p; }
  @Put('plans/:id') @Roles('SUPERADMIN')
  async editPlan(@MeParam() me: Me, @Param('id') id: string, @Body() raw: any) {
    allow(me);
    const b: any = new ZodPatch(planIn.partial()).transform(raw), old = await this.db.plan.findUniqueOrThrow({ where: { id } });
    if (b.name && b.name !== old.name && await this.db.user.count({ where: { planType: old.name } })) throw new BadRequestException('Is plan par dukaanein hain, naam nahi badal sakta');
    const data = this.planData(b);
    if (data.features) data.features = { ...(old.features as object), ...data.features };
    const p = await this.db.plan.update({ where: { id }, data }); this.plans.clear(); return p;
  }
  @Post('plans/seed') @HttpCode(200) @Roles('SUPERADMIN')
  async seedPlans(@MeParam() me: Me) { allow(me); const { count } = await this.db.plan.createMany({ data: DEFAULT_PLANS as any, skipDuplicates: true }); this.plans.clear(); return { message: count ? `${count} plan ban gaye` : 'Sab plan pehle se hain' }; }

  @Get('plans/revenue-stats') @Roles('SUPERADMIN')
  async revenue(@MeParam() me: Me) {
    allow(me, 'revenue');
    const now = new Date(), [shops, plans] = await Promise.all([this.db.user.findMany({ where: { role: 'ADMIN', isDemo: false }, orderBy: { createdAt: 'desc' } }), this.db.plan.findMany()]);
    const live = shops.filter(s => s.isSubscriptionActive && s.subscriptionExpiresAt && s.subscriptionExpiresAt > now), price = (t: string) => n(plans.find(p => p.name === t)?.price);
    const paid = live.filter(s => price(s.planType) > 0), mrr = r2(sum(paid, s => price(s.planType)));
    const expired = shops.filter(s => s.subscriptionExpiresAt && s.subscriptionExpiresAt <= now && s.subscriptionExpiresAt > addDays(now, -30));
    const soon = live.filter(s => s.subscriptionExpiresAt! < addDays(now, 7));
    return {
      totalAdmins: shops.length, paidAdmins: paid.length, freeAdmins: shops.length - paid.length, newThisMonth: shops.filter(s => s.createdAt >= istMonth(thisMonth())[0]).length, estimatedMRR: mrr, estimatedARR: r2(mrr * 12), expiringIn7Days: soon.length, recentlyExpired: expired.length,
      churnRate: paid.length + expired.length ? r2(expired.length / (paid.length + expired.length) * 100) : 0, planDistribution: Object.fromEntries([...new Set(shops.map(s => s.planType))].map(t => [t, shops.filter(s => s.planType === t).length])), expiringAdmins: soon.map(this.shopView), recentAdmins: shops.slice(0, 10).map(this.shopView),
    };
  }
  @Get('plans/coupon-analytics') @Roles('SUPERADMIN')
  async couponStats(@MeParam() me: Me) {
    allow(me, 'revenue');
    const g = await this.db.invoice.groupBy({ by: ['couponCode'], where: { couponCode: { not: null } }, _count: true, _sum: { discount: true, grandTotal: true }, _max: { date: true } });
    const topCoupons = g.map(x => ({ code: x.couponCode, usageCount: x._count, totalDiscount: n(x._sum.discount), totalRevenue: n(x._sum.grandTotal), lastUsed: x._max.date })).sort((a, b) => b.usageCount - a.usageCount);
    return { topCoupons: topCoupons.slice(0, 50), summary: { uniqueCouponsUsed: g.length, totalCouponInvoices: sum(topCoupons, c => c.usageCount), totalDiscountGiven: r2(sum(topCoupons, c => c.totalDiscount)), totalRevenueFromCouponInvoices: r2(sum(topCoupons, c => c.totalRevenue)) } };
  }
  /** Points for: plan ending, no bills lately, bills falling. No machine learning, and every reason can be read off the row. */
  @Get('plans/churn') @Roles('SUPERADMIN')
  async churn(@MeParam() me: Me) {
    allow(me, 'revenue');
    const now = new Date(), cfg: any = await this.saConfig(), d30 = addDays(now, -30), d60 = addDays(now, -60);
    const [shops, cur, prev, all] = await Promise.all([this.db.user.findMany({ where: { role: 'ADMIN', isDemo: false } }), this.db.invoice.groupBy({ by: ['adminId'], where: { createdAt: { gte: d30 } }, _count: true }), this.db.invoice.groupBy({ by: ['adminId'], where: { createdAt: { gte: d60, lt: d30 } }, _count: true }), this.db.invoice.groupBy({ by: ['adminId'], _count: true, _max: { createdAt: true } })]);
    const admins = shops.map(s => {
      const c = cur.find(x => x.adminId === s.id)?._count ?? 0, p = prev.find(x => x.adminId === s.id)?._count ?? 0, a = all.find(x => x.adminId === s.id);
      const last = [a?._max.createdAt, s.lastLoginAt, s.createdAt].filter((x): x is Date => !!x).sort((x, y) => y.getTime() - x.getTime())[0];
      const idle = daysBetween(last, now), left = s.subscriptionExpiresAt ? daysBetween(now, s.subscriptionExpiresAt) : 999;
      const score = Math.min(100, (left < 0 ? 40 : left <= n(cfg.CHURN_RISK_DAYS || 7) ? 25 : 0) + (idle > 30 ? 40 : idle > 14 ? 25 : idle > 7 ? 10 : 0) + (p > 0 && (p - c) / p * 100 >= n(cfg.CHURN_BILL_DROP_THRESHOLD || 50) ? 25 : 0) + (a ? 0 : 10));
      return { ...this.shopView(s), daysToExpiry: left, daysSinceActivity: idle, lastActivityDate: last, billsThisMonth: c, billsPrevMonth: p, totalBills: a?._count ?? 0, score, risk: score >= 65 ? 'CRITICAL' : score >= 40 ? 'HIGH' : score >= 20 ? 'MEDIUM' : 'LOW' };
    }).sort((a, b) => b.score - a.score);
    const count = (r: string) => admins.filter(a => a.risk === r).length;
    return { admins, summary: { total: admins.length, critical: count('CRITICAL'), high: count('HIGH'), medium: count('MEDIUM'), low: count('LOW') } };
  }

  // ── Bill themes ──
  @Get('bill-themes') @Roles('SUPERADMIN') themes() { return this.db.billTheme.findMany({ include: { _count: { select: { admins: true } } }, orderBy: { name: 'asc' } }); }
  @Get('bill-themes/public') @Roles('ADMIN') publicThemes() { return this.db.billTheme.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }); }
  @Get('bill-themes/my-theme') @Roles('ADMIN', 'EMPLOYEE') async myTheme(@MeParam() me: Me) { return me.shop.billThemeId ? await this.db.billTheme.findUnique({ where: { id: me.shop.billThemeId } }) : null; }
  @Put('bill-themes/select') @Roles('ADMIN')
  async pickTheme(@MeParam() me: Me, @Body(new Zod(z.object({ themeId: z.string().nullable() }))) b: { themeId: string | null }) {
    if (b.themeId && !await this.db.billTheme.findFirst({ where: { id: b.themeId, isActive: true } })) throw new NotFoundException('Theme nahi mili');
    await this.db.user.update({ where: { id: me.id }, data: { billThemeId: b.themeId } }); return { message: 'Theme lag gayi' };
  }
  @Post('bill-themes') @Roles('SUPERADMIN') addTheme(@MeParam() me: Me, @Body(new Zod(themeIn)) b: any) { allow(me); return this.db.billTheme.create({ data: b }); }
  @Post('bill-themes/seed') @HttpCode(200) @Roles('SUPERADMIN')
  async seedThemes(@MeParam() me: Me) {
    allow(me);
    const { count } = await this.db.billTheme.createMany({ skipDuplicates: true, data: [{ name: 'Blue Modern', layout: 'MODERN', primaryColor: '#1d4ed8', accentColor: '#3b82f6' }, { name: 'Black Classic', layout: 'CLASSIC', primaryColor: '#000000', accentColor: '#475569' }, { name: 'Green Fresh', layout: 'LATEST', primaryColor: '#047857', accentColor: '#10b981' }] });
    return { message: count ? `${count} theme ban gayi` : 'Sab theme pehle se hain' };
  }
  @Put('bill-themes/:id') @Roles('SUPERADMIN') editTheme(@MeParam() me: Me, @Param('id') id: string, @Body() raw: any) { allow(me); return this.db.billTheme.update({ where: { id }, data: new ZodPatch(themeIn.partial()).transform(raw) }); }
  @Delete('bill-themes/:id') @Roles('SUPERADMIN') async dropTheme(@MeParam() me: Me, @Param('id') id: string) { allow(me); await this.db.billTheme.delete({ where: { id } }); return { message: 'Theme hata di' }; }

  // ── AI settings, platform staff ──
  private async saConfig() { return ((await this.db.platformSetting.findUnique({ where: { key: 'ai' } }))?.value ?? {}) as Record<string, string>; }
  @Get('sa-config') @Roles('SUPERADMIN') getConfig(@MeParam() me: Me) { allow(me); return this.saConfig(); }
  @Put('sa-config') @Roles('SUPERADMIN')
  async setConfig(@MeParam() me: Me, @Body(new Zod(z.record(z.string().regex(/^[A-Z_]{3,40}$/), z.coerce.string().max(20000)))) b: Record<string, string>) { allow(me); const value = { ...await this.saConfig(), ...b }; await this.db.platformSetting.upsert({ where: { key: 'ai' }, create: { key: 'ai', value }, update: { value } }); return value; }

  private staffView = (u: any) => ({ id: u.id, name: u.name, mobile: u.mobile, email: u.email, designation: u.notes, saRole: u.saRole, roleLabel: SA_ROLES[u.saRole]?.label ?? u.saRole, permissions: SA_ROLES[u.saRole] ?? {}, isActive: u.isActive, createdAt: u.createdAt });
  @Get('sa-employees/roles') @Roles('SUPERADMIN') roles() { return Object.entries(SA_ROLES).map(([value, permissions]) => ({ value, label: permissions.label, permissions })); }
  @Get('sa-employees') @Roles('SUPERADMIN') async staff(@MeParam() me: Me) { allow(me); return (await this.db.user.findMany({ where: { role: 'SUPERADMIN', saRole: { not: null }, isActive: true }, orderBy: { createdAt: 'desc' } })).map(this.staffView); }
  @Post('sa-employees') @Roles('SUPERADMIN')
  async addStaff(@MeParam() me: Me, @Body(new Zod(z.object({ name: z.string().trim().min(1).max(100), mobile, email: opt(), password: newPass, saRole: z.enum(Object.keys(SA_ROLES) as [string, ...string[]]), designation: opt(60) }))) b: any) {
    allow(me);
    if (await this.db.user.findUnique({ where: { mobile: b.mobile } })) throw new BadRequestException('Is mobile ka account pehle se hai');
    return this.staffView(await this.db.user.create({ data: { role: 'SUPERADMIN', name: b.name, mobile: b.mobile, email: b.email, notes: b.designation, saRole: b.saRole, passwordHash: await this.auth.hash(b.password) } }));
  }
  @Put('sa-employees/:id') @Roles('SUPERADMIN')
  async editStaff(@MeParam() me: Me, @Param('id') id: string, @Body(new Zod(z.object({ name: opt(100), email: opt(), password: z.preprocess(v => v || undefined, newPass.optional()), saRole: z.enum(Object.keys(SA_ROLES) as [string, ...string[]]).optional(), designation: opt(60) }))) b: any) {
    allow(me);
    const { count } = await this.db.user.updateMany({ where: { id, role: 'SUPERADMIN', saRole: { not: null } }, data: { name: b.name, email: b.email, notes: b.designation, saRole: b.saRole, ...(b.password && { passwordHash: await this.auth.hash(b.password) }) } });
    if (!count) throw new NotFoundException('Employee nahi mila');
    if (b.password) await this.db.$transaction([this.db.session.deleteMany({ where: { userId: id } }), this.db.passkey.deleteMany({ where: { userId: id } })]);
    return { message: 'Update ho gaya' };
  }
  @Delete('sa-employees/:id') @Roles('SUPERADMIN')
  async dropStaff(@MeParam() me: Me, @Param('id') id: string) {
    allow(me);
    const u = await this.db.user.findFirst({ where: { id, role: 'SUPERADMIN', saRole: { not: null } } });
    if (!u) throw new NotFoundException('Employee nahi mila');
    await this.db.user.update({ where: { id }, data: { isActive: false, mobile: `${u.mobile}#${id.slice(0, 8)}`, sessions: { deleteMany: {} }, passkeys: { deleteMany: {} } } }); return { message: 'Hata diya' };
  }

  // ── CRM ──
  @Get('crm/leads') @Roles('SUPERADMIN') leads(@MeParam() me: Me, @Query('status') status?: string) { allow(me, 'crm'); return this.db.lead.findMany({ where: status ? { status } : {}, orderBy: { createdAt: 'desc' }, take: 1000 }); }
  @Get('crm/dashboard') @Roles('SUPERADMIN')
  async crm(@MeParam() me: Me) { allow(me, 'crm'); const g = await this.db.lead.groupBy({ by: ['status'], _count: true }), total = sum(g, x => x._count), won = g.find(x => x.status === 'CONVERTED')?._count ?? 0; return { totalLeads: total, byStatus: Object.fromEntries(g.map(x => [x.status, x._count])), conversionRate: total ? r2(won / total * 100) : 0 }; }
  @Post('crm/leads') @Roles('SUPERADMIN') addLead(@MeParam() me: Me, @Body(new Zod(leadIn)) b: any) { allow(me, 'crm'); return this.db.lead.create({ data: b }); }
  @Put('crm/leads/:id') @Roles('SUPERADMIN') editLead(@MeParam() me: Me, @Param('id') id: string, @Body() raw: any) { allow(me, 'crm'); return this.db.lead.update({ where: { id }, data: new ZodPatch(leadIn.partial().extend({ status: z.string().max(30).optional() })).transform(raw) }); }
  private async log(id: string, field: 'calls' | 'meetings', entry: object, status: string) { const l = await this.db.lead.findUniqueOrThrow({ where: { id } }); return this.db.lead.update({ where: { id }, data: { [field]: [...(l[field] as any[]), { ...entry, at: new Date().toISOString() }], ...(l.status === 'NEW' || field === 'meetings' ? { status } : {}) } }); }
  @Post('crm/leads/:id/calls') @Roles('SUPERADMIN') call(@MeParam() me: Me, @Param('id') id: string, @Body(new Zod(z.object({ duration: z.coerce.number().min(0).default(0), notes: opt(1000), nextCallAt: opt(40) }))) b: any) { allow(me, 'crm'); return this.log(id, 'calls', b, 'CONTACTED'); }
  @Post('crm/leads/:id/meetings') @Roles('SUPERADMIN') meet(@MeParam() me: Me, @Param('id') id: string, @Body(new Zod(z.object({ scheduledAt: z.string().min(8).max(40), location: opt(), notes: opt(1000) }))) b: any) { allow(me, 'crm'); return this.log(id, 'meetings', b, 'DEMO_SCHEDULED'); }
  @Post('crm/leads/:id/convert') @HttpCode(200) @Roles('SUPERADMIN')
  async convert(@MeParam() me: Me, @Param('id') id: string) {
    allow(me, 'crm');
    const l = await this.db.lead.findUniqueOrThrow({ where: { id } });
    if (l.status === 'CONVERTED') throw new BadRequestException('Pehle hi convert ho chuka hai');
    const password = newPassword(), u = await this.newShop({ mobile: l.mobile, password, name: l.name, email: l.email ?? undefined, firmName: l.firmName ?? undefined, state: l.state ?? undefined, firmPrefix: 'DEMO', days: 7, planType: 'PRO', isDemo: true });
    await this.db.lead.update({ where: { id }, data: { status: 'CONVERTED' } });
    return { mobile: u.mobile, password, expiresAt: u.subscriptionExpiresAt, message: `Demo ban gaya. Mobile ${u.mobile}, password ${password}` };
  }
}
