import { BadRequestException, Body, Controller, Delete, Get, HttpCode, HttpException, Injectable, Param, Patch, Post, Put, Req, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Throttle } from '@nestjs/throttler';
import type { User } from '@prisma/client';
import bcrypt from 'bcryptjs';
import type { Request } from 'express';
import { z } from 'zod';
import { gstMode, isValidGstin, stateOfGstin } from '../common/gst.js';
import { hmac, newOtp, safeEqual } from '../common/secrets.js';
import { addDays } from '../common/time.js';
import { AnyIp, BeforeSetup, clientIp, Me, MeParam, Public, Roles, Zod } from '../core/http.js';
import { NotifyService } from '../core/notify.service.js';
import { PlanService } from '../core/plan.service.js';
import { PrismaService } from '../core/prisma.service.js';

const SESSION_DAYS = 30, MAX_TRIES = 5, LOCK_MIN = 15;
export const newPass = z.string().min(8, 'Password kam se kam 8 akshar ka rakhein').max(72);
const text = (max = 200) => z.preprocess(v => (v === null || v === undefined ? undefined : String(v).trim()), z.string().max(max).optional());
const NO_USER_HASH = bcrypt.hashSync('no such user', 10);

@Injectable()
export class AuthService {
  constructor(private db: PrismaService, private jwt: JwtService, private plans: PlanService, private notify: NotifyService) {}

  hash(p: string) { return bcrypt.hash(p, 10); }

  async sendOtp(user: User, purpose: string, why: string) {
    const code = newOtp();
    await this.db.user.update({ where: { id: user.id }, data: { otpHash: hmac(process.env.APP_SECRET!, `${user.id}:${purpose}:${code}`), otpPurpose: purpose, otpExpiresAt: new Date(Date.now() + 5 * 60000), otpAttempts: 0 } });
    return this.notify.otp(user, code, why);
  }
  /** Right once, within 5 minutes, at most 5 guesses */
  async checkOtp(user: User, purpose: string, code: string) {
    const { count } = await this.db.user.updateMany({ where: { id: user.id, otpPurpose: purpose, otpExpiresAt: { gt: new Date() }, otpAttempts: { lt: MAX_TRIES } }, data: { otpAttempts: { increment: 1 } } });
    const ok = count && user.otpHash && safeEqual(user.otpHash, hmac(process.env.APP_SECRET!, `${user.id}:${purpose}:${code}`));
    if (!ok) throw new BadRequestException('OTP galat hai ya expire ho gaya');
    await this.db.user.update({ where: { id: user.id }, data: { otpHash: null, otpPurpose: null, otpExpiresAt: null } });
  }

  async login(mobile: string, password: string) {
    const user = await this.db.user.findUnique({ where: { mobile }, include: { employee: true, admin: true } });
    const right = await bcrypt.compare(password, user?.passwordHash ?? NO_USER_HASH);   // same time taken whether or not the number exists
    if (user?.lockedUntil && user.lockedUntil > new Date()) throw new HttpException(`Bahut baar galat password. ${LOCK_MIN} minute baad try karein.`, 429);
    if (!user || !right) {
      if (user) {
        const { failedLogins } = await this.db.user.update({ where: { id: user.id }, data: { failedLogins: { increment: 1 } } });   // counted in the database, so guesses sent together all count
        if (failedLogins >= MAX_TRIES) await this.db.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MIN * 60000) } });
      }
      throw new UnauthorizedException('Mobile ya password galat hai');
    }
    if (!this.active(user)) throw new UnauthorizedException('Account band hai. Owner se baat karein.');
    await this.db.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
    return user;
  }
  /** A customer's first login proves the number is theirs; super admin always confirms. Only where OTP can really be sent. */
  needsOtp(u: User) { return this.notify.hasOtpChannel && (u.role === 'SUPERADMIN' || (u.role === 'CUSTOMER' && u.requiresPasswordReset)); }

  async open(user: User, req: Request) {
    const ip = clientIp(req);
    const s = await this.db.session.create({ data: { userId: user.id, ip, device: String(req.headers['user-agent'] || '').slice(0, 200), expiresAt: addDays(new Date(), SESSION_DAYS) } });
    await this.db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date(), lastLoginIp: ip } });
    return { access_token: await this.jwt.signAsync({ sid: s.id }, { expiresIn: `${SESSION_DAYS}d` }), user: await this.profile(user.id) };
  }

  active(user: { isActive: boolean; role: string; employee?: { isActive: boolean } | null; admin?: { isActive: boolean } | null }) { return user.isActive && (user.role !== 'EMPLOYEE' || (!!user.employee?.isActive && !!user.admin?.isActive)); }

  /** The logged-in user as the screens keep it. Nothing secret in here. */
  async profile(id: string) {
    const u = await this.db.user.findUniqueOrThrow({ where: { id }, include: { employee: true, admin: true } });
    const shop = u.role === 'ADMIN' ? u : u.admin;
    const base = { id: u.id, role: u.role, name: u.name, mobile: u.mobile, email: u.email, requiresPasswordReset: u.requiresPasswordReset, state: shop?.state ?? u.state, pinSet: !!u.pinHash };
    if (u.role === 'CUSTOMER') {
      const p = await this.db.party.findFirst({ where: { userId: id }, orderBy: { createdAt: 'asc' } });
      const s = p && await this.db.user.findUnique({ where: { id: p.adminId } });
      return { ...base, parentId: p?.adminId ?? null, linkedAdminId: p?.adminId ?? null, adminState: s?.state ?? null, firmName: p?.firmName, gstin: p?.gstin };
    }
    if (!shop) return { ...base, saRole: u.saRole };
    return {
      ...base, firmName: shop.firmName, firmPrefix: shop.firmPrefix, gstin: shop.gstin, gstMode: gstMode(shop), address: shop.address, planType: shop.planType, isSubscriptionActive: shop.isSubscriptionActive, subscriptionExpiresAt: shop.subscriptionExpiresAt,
      planFeatures: await this.plans.features(shop), billsGeneratedThisMonth: await this.plans.billsThisMonth(shop.id),
      ...(u.role === 'EMPLOYEE' && { adminId: shop.id, permissions: u.employee?.permissions ?? {} }),
    };
  }
}

@Controller('auth')
export class AuthController {
  constructor(private db: PrismaService, private auth: AuthService) {}

  @Post('login') @Public() @HttpCode(200) @Throttle({ default: { limit: 20, ttl: 60000 } })
  async login(@Req() req: Request, @Body(new Zod(z.object({ mobile: z.string().trim().max(15), password: z.string().max(100) }))) b: { mobile: string; password: string }) {
    const user = await this.auth.login(b.mobile, b.password);
    if (this.auth.needsOtp(user) && await this.auth.sendOtp(user, 'LOGIN', 'login')) return { requiresOtp: true };
    return this.auth.open(user, req);
  }
  @Post('verify-otp') @Public() @HttpCode(200) @Throttle({ default: { limit: 10, ttl: 60000 } })
  async verify(@Req() req: Request, @Body(new Zod(z.object({ mobile: z.string().trim().max(15), otp: z.string().regex(/^\d{6}$/, 'OTP 6 digit ka hota hai') }))) b: { mobile: string; otp: string }) {
    const user = await this.db.user.findUnique({ where: { mobile: b.mobile } });
    if (!user) throw new BadRequestException('OTP galat hai ya expire ho gaya');
    await this.auth.checkOtp(user, 'LOGIN', b.otp);
    return this.auth.open(user, req);
  }

  @Post('logout') @HttpCode(200) @Roles('SUPERADMIN', 'ADMIN', 'EMPLOYEE', 'CUSTOMER') @BeforeSetup() @AnyIp()
  async logout(@MeParam() me: Me) { await this.db.session.updateMany({ where: { id: me.sessionId }, data: { revokedAt: new Date() } }); return { message: 'Logout ho gaya' }; }

  @Get('profile') @Roles('SUPERADMIN', 'ADMIN', 'EMPLOYEE', 'CUSTOMER') @BeforeSetup()
  profile(@MeParam() me: Me) { return this.auth.profile(me.id); }

  @Get('session') @Roles('SUPERADMIN', 'ADMIN', 'EMPLOYEE', 'CUSTOMER') @BeforeSetup() @AnyIp()
  async session(@MeParam() me: Me) {
    const s = await this.db.session.findUniqueOrThrow({ where: { id: me.sessionId } });
    const others = await this.db.session.count({ where: { userId: me.id, revokedAt: null, expiresAt: { gt: new Date() }, id: { not: me.sessionId } } });
    return { ...await this.auth.profile(me.id), ip: s.ip, device: s.device, lastLoginIp: me.user.lastLoginIp, otherSessions: others };
  }
  @Delete('session/:id') @Roles('SUPERADMIN', 'ADMIN', 'EMPLOYEE', 'CUSTOMER')
  async endOthers(@MeParam() me: Me, @Param('id') _id: string) {
    const { count } = await this.db.session.updateMany({ where: { userId: me.id, revokedAt: null, id: { not: me.sessionId } }, data: { revokedAt: new Date() } });
    return { message: `${count} login band kiye` };
  }

  @Post('pin/set') @HttpCode(200) @Roles('ADMIN')
  async setPin(@MeParam() me: Me, @Body(new Zod(z.object({ pin: z.string().regex(/^\d{4,6}$/, 'PIN 4 se 6 digit ka hona chahiye') }))) b: { pin: string }) {
    await this.db.user.update({ where: { id: me.id }, data: { pinHash: await this.auth.hash(b.pin), pinFailed: 0, pinLockedUntil: null } });
    return { message: 'PIN set ho gaya' };
  }
  @Post('pin/verify') @HttpCode(200) @Roles('ADMIN')
  async checkPin(@MeParam() me: Me, @Body(new Zod(z.object({ pin: z.string().max(10) }))) b: { pin: string }) {
    const u = me.user;
    if (u.pinLockedUntil && u.pinLockedUntil > new Date()) throw new HttpException('Bahut baar galat PIN. 5 minute baad try karein.', 429);
    if (!u.pinHash) return { success: true };
    if (!await bcrypt.compare(b.pin, u.pinHash)) {
      const { pinFailed: failed } = await this.db.user.update({ where: { id: u.id }, data: { pinFailed: { increment: 1 } } });
      if (failed >= MAX_TRIES) await this.db.user.update({ where: { id: u.id }, data: { pinFailed: 0, pinLockedUntil: new Date(Date.now() + 5 * 60000) } });
      throw new BadRequestException(failed >= MAX_TRIES ? 'PIN 5 minute ke liye lock ho gaya' : `Galat PIN. ${MAX_TRIES - failed} mauke baaki.`);
    }
    await this.db.user.update({ where: { id: u.id }, data: { pinFailed: 0 } });
    return { success: true };
  }
}

/** First-login setup and the user's own details */
@Controller()
export class AccountController {
  constructor(private db: PrismaService, private auth: AuthService) {}

  @Put('users/admin/onboarding') @Roles('ADMIN') @BeforeSetup()
  async shopSetup(@MeParam() me: Me, @Body(new Zod(z.object({ newPassword: newPass, name: z.string().trim().min(1).max(100), email: text(), firmName: z.string().trim().min(1).max(100), gstin: text(15) }))) b: any) {
    if (!me.user.requiresPasswordReset) throw new BadRequestException('Setup pehle hi ho chuka hai. Settings me badlein.');
    const gstin = b.gstin?.toUpperCase() || null;
    if (gstin && !isValidGstin(gstin)) throw new BadRequestException('GSTIN galat hai');
    await this.db.user.update({ where: { id: me.id }, data: { passwordHash: await this.auth.hash(b.newPassword), requiresPasswordReset: false, name: b.name, email: b.email || null, firmName: b.firmName, gstin, ...(gstin && { state: stateOfGstin(gstin) }) } });
    return { message: 'Setup ho gaya', user: await this.auth.profile(me.id) };
  }
  @Put('users/customer/onboarding') @Roles('CUSTOMER') @BeforeSetup()
  async customerSetup(@MeParam() me: Me, @Body(new Zod(z.object({ newPassword: newPass, name: z.string().trim().min(1).max(100), email: text(), state: text(60), firmName: text(), gstin: text(15) }))) b: any) {
    if (!me.user.requiresPasswordReset) throw new BadRequestException('Setup pehle hi ho chuka hai');
    const gstin = b.gstin?.toUpperCase() || null;
    if (gstin && !isValidGstin(gstin)) throw new BadRequestException('GSTIN galat hai');
    await this.db.user.update({ where: { id: me.id }, data: { passwordHash: await this.auth.hash(b.newPassword), requiresPasswordReset: false, name: b.name, email: b.email || null, state: b.state } });
    await this.db.party.updateMany({ where: { userId: me.id }, data: { name: b.name, ...(b.email && { email: b.email }), ...(b.state && { state: b.state }), ...(b.firmName && { firmName: b.firmName }), ...(gstin && { gstin, state: stateOfGstin(gstin) }) } });
    return { message: 'Account taiyaar hai!', user: await this.auth.profile(me.id) };
  }

  @Put('settings/password') @Roles('SUPERADMIN', 'ADMIN', 'EMPLOYEE', 'CUSTOMER')
  async password(@MeParam() me: Me, @Body(new Zod(z.object({ oldPassword: z.string().max(100), newPassword: newPass }))) b: { oldPassword: string; newPassword: string }) {
    if (!await bcrypt.compare(b.oldPassword, me.user.passwordHash)) throw new BadRequestException('Purana password galat hai');
    await this.db.user.update({ where: { id: me.id }, data: { passwordHash: await this.auth.hash(b.newPassword) } });
    await this.db.session.updateMany({ where: { userId: me.id, id: { not: me.sessionId }, revokedAt: null }, data: { revokedAt: new Date() } });
    await this.db.passkey.deleteMany({ where: { userId: me.id } });
    return { message: 'Password badal gaya. Baaki sab login band, face/fingerprint dobara jodein.' };
  }
  @Patch('users/profile/update') @Roles('SUPERADMIN', 'CUSTOMER')
  async me(@MeParam() me: Me, @Body(new Zod(z.object({ name: text(100), email: text(), state: text(60), firmName: text(), gstin: text(15) }))) b: any) {
    const gstin = b.gstin?.toUpperCase();
    if (gstin && !isValidGstin(gstin)) throw new BadRequestException('GSTIN galat hai');
    await this.db.user.update({ where: { id: me.id }, data: { ...(b.name && { name: b.name }), ...(b.email !== undefined && { email: b.email || null }), ...(b.state && { state: b.state }) } });
    if (me.role === 'CUSTOMER') {
      const state = (gstin && stateOfGstin(gstin)) || b.state;
      await this.db.party.updateMany({ where: { userId: me.id }, data: { ...(b.name && { name: b.name }), ...(b.email !== undefined && { email: b.email || null }), ...(state && { state }), ...(b.firmName !== undefined && { firmName: b.firmName || null }), ...(gstin !== undefined && { gstin: gstin || null }) } });
    }
    return this.auth.profile(me.id);
  }
}
