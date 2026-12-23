import { BadRequestException, Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Post, Req, UnauthorizedException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from '@simplewebauthn/server';
import bcrypt from 'bcryptjs';
import type { Request } from 'express';
import { z } from 'zod';
import { Me, MeParam, Public, Roles, Zod } from '../core/http.js';
import { PrismaService } from '../core/prisma.service.js';
import { AuthService } from './auth.controller.js';

const answer = z.looseObject({ id: z.string().max(1000), rawId: z.string().max(1000), type: z.literal('public-key'), response: z.looseObject({ clientDataJSON: z.string().max(5000) }) });
const everyone = ['SUPERADMIN', 'ADMIN', 'EMPLOYEE', 'CUSTOMER'] as const;

/**
 * Face or fingerprint login. The phone or computer checks the face itself and only sends a signature,
 * so a photo, a copied request or our whole database is of no use to a thief.
 */
@Controller('auth')
export class PasskeyController {
  constructor(private db: PrismaService, private auth: AuthService) {}

  /** Address of the app. In development CORS_ORIGIN may be empty; then only localhost is accepted. */
  private site(req: Request) {
    const origin = String(req.headers.origin || ''), allowed = (process.env.CORS_ORIGIN || '').split(',').map(s => s.trim()).filter(Boolean);
    let host = ''; try { host = new URL(origin).hostname; } catch { /* no page: refused below */ }
    if (!host || !(allowed.length ? allowed.includes(origin) : host === 'localhost')) throw new BadRequestException('Face/fingerprint login is address se nahi chalta. Server par CORS_ORIGIN set karein.');
    return { origin, rpID: process.env.PASSKEY_DOMAIN || host };
  }
  private async ask(purpose: string, challenge: string, userId?: string) {
    await this.db.authChallenge.deleteMany({ where: { expiresAt: { lt: new Date() } } });
    return (await this.db.authChallenge.create({ data: { purpose, challenge, userId, expiresAt: new Date(Date.now() + 5 * 60000) } })).id;
  }
  /** Read and deleted in one step: the same answer cannot be used twice */
  private async take(id: string, purpose: string, userId?: string) {
    const c = await this.db.authChallenge.delete({ where: { id } }).catch(() => null);
    if (!c || c.purpose !== purpose || c.expiresAt < new Date() || (c.userId ?? undefined) !== userId) throw new BadRequestException('Samay khatam ho gaya. Dobara try karein.');
    return c.challenge;
  }

  @Get('passkeys') @Roles(...everyone)
  list(@MeParam() me: Me) { return this.db.passkey.findMany({ where: { userId: me.id }, select: { id: true, name: true, createdAt: true, lastUsedAt: true }, orderBy: { createdAt: 'asc' } }); }
  @Delete('passkeys/:id') @Roles(...everyone)
  async drop(@MeParam() me: Me, @Param('id') id: string) {
    const { count } = await this.db.passkey.deleteMany({ where: { id, userId: me.id } });
    if (!count) throw new NotFoundException('Device nahi mila');
    return { message: 'Is device ka face/fingerprint login band' };
  }

  /** Asks the password again, so an unlocked counter PC is not enough to add someone else's face */
  @Post('passkeys/register/options') @HttpCode(200) @Roles(...everyone) @Throttle({ default: { limit: 10, ttl: 60000 } })
  async registerOptions(@MeParam() me: Me, @Req() req: Request, @Body(new Zod(z.object({ password: z.string().max(100) }))) b: { password: string }) {
    const { rpID } = this.site(req);
    if (!await bcrypt.compare(b.password, me.user.passwordHash)) throw new BadRequestException('Password galat hai');
    const have = await this.db.passkey.findMany({ where: { userId: me.id } });
    if (have.length >= 10) throw new BadRequestException('10 device ho chuke hain. Pehle koi purana hatayein.');
    const options = await generateRegistrationOptions({
      rpName: 'munshiPro', rpID, userName: me.mobile, userDisplayName: me.name, userID: new TextEncoder().encode(me.id), attestationType: 'none',
      excludeCredentials: have.map(k => ({ id: k.credentialId, transports: k.transports as any })), authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    });
    return { options, requestId: await this.ask('REGISTER', options.challenge, me.id) };
  }
  @Post('passkeys/register/verify') @HttpCode(200) @Roles(...everyone)
  async register(@MeParam() me: Me, @Req() req: Request, @Body(new Zod(z.object({ requestId: z.string().max(60), name: z.string().trim().max(60).optional(), response: answer }))) b: any) {
    const { origin, rpID } = this.site(req), expectedChallenge = await this.take(b.requestId, 'REGISTER', me.id);
    const r = await verifyRegistrationResponse({ response: b.response, expectedChallenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true }).catch(() => null);
    if (!r?.verified) throw new BadRequestException('Device ne pehchaan pakki nahi ki');
    const { credential: c } = r.registrationInfo;
    await this.db.passkey.create({ data: { userId: me.id, credentialId: c.id, publicKey: Buffer.from(c.publicKey), counter: c.counter, transports: c.transports ?? [], name: b.name || 'Mera device' } });
    return { message: 'Ho gaya. Agli baar face/fingerprint se login karein.' };
  }

  @Post('passkeys/login/options') @Public() @HttpCode(200) @Throttle({ default: { limit: 30, ttl: 60000 } })
  async loginOptions(@Req() req: Request) {
    const options = await generateAuthenticationOptions({ rpID: this.site(req).rpID, userVerification: 'required' });   // the device itself knows whose key it holds: no account names given away
    return { options, requestId: await this.ask('LOGIN', options.challenge) };
  }
  @Post('passkeys/login/verify') @Public() @HttpCode(200) @Throttle({ default: { limit: 20, ttl: 60000 } })
  async login(@Req() req: Request, @Body(new Zod(z.object({ requestId: z.string().max(60), response: answer }))) b: any) {
    const { origin, rpID } = this.site(req), expectedChallenge = await this.take(b.requestId, 'LOGIN');
    const k = await this.db.passkey.findUnique({ where: { credentialId: b.response.id }, include: { user: { include: { employee: true, admin: true } } } });
    if (!k) throw new UnauthorizedException('Ye device juda nahi hai. Password se login karein.');
    const r = await verifyAuthenticationResponse({ response: b.response, expectedChallenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true, credential: { id: k.credentialId, publicKey: new Uint8Array(k.publicKey), counter: Number(k.counter), transports: k.transports as any } }).catch(() => null);
    if (!r?.verified) throw new UnauthorizedException('Pehchaan nahi hui. Password se login karein.');
    if (!this.auth.active(k.user)) throw new UnauthorizedException('Account band hai. Owner se baat karein.');
    await this.db.passkey.update({ where: { id: k.id }, data: { counter: r.authenticationInfo.newCounter, lastUsedAt: new Date() } });
    return this.auth.open(k.user, req);
  }
}
