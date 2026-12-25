import {
  ArgumentsHost, BadRequestException, CallHandler, CanActivate, Catch, createParamDecorator, ExceptionFilter,
  ExecutionContext, ForbiddenException, HttpException, HttpStatus, Injectable, Logger, NestInterceptor, PipeTransform,
  ServiceUnavailableException, SetMetadata, UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Prisma, User } from '@prisma/client';
import type { Request, Response } from 'express';
import { map, tap } from 'rxjs';
import type { ZodType } from 'zod';
import { PrismaService } from './prisma.service.js';
import { PlanService } from './plan.service.js';

export type Role = 'SUPERADMIN' | 'ADMIN' | 'EMPLOYEE' | 'CUSTOMER';

/** Who is calling. shopId is the shop every query must be limited to. */
export interface Me {
  id: string; role: Role; name: string; mobile: string; sessionId: string;
  shopId: string; shop: User; perms: Record<string, unknown>; ip: string; user: User;
}

export const Public = () => SetMetadata('public', true);
export const Roles = (...roles: Role[]) => SetMetadata('roles', roles);
/** Owner always passes; an employee needs one of these permissions */
export const Perm = (...perms: string[]) => SetMetadata('perms', perms);
/** Needs this feature in the shop's plan */
export const Feature = (f: string) => SetMetadata('feature', f);
/** Usable before the first password change */
export const BeforeSetup = () => SetMetadata('beforeSetup', true);
/** Usable even when the shop's IP list does not contain the caller */
export const AnyIp = () => SetMetadata('anyIp', true);
export const MeParam = createParamDecorator((_: unknown, ctx: ExecutionContext): Me => ctx.switchToHttp().getRequest().me);

export const can = (me: Me, perm: string) => me.role === 'ADMIN' || me.perms[perm] === true;
export const clientIp = (req: Request) => (req.ip || '').replace(/^::ffff:/, '');

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private ref: Reflector, private jwt: JwtService, private db: PrismaService, private plans: PlanService) {}

  async canActivate(ctx: ExecutionContext) {
    const meta = <T>(k: string) => this.ref.getAllAndOverride<T>(k, [ctx.getHandler(), ctx.getClass()]);
    if (ctx.getType() !== 'http' || meta<boolean>('public')) return true;
    const req = ctx.switchToHttp().getRequest<Request & { me?: Me }>();
    const me = await this.identify(req.headers.authorization?.replace(/^Bearer /i, ''), clientIp(req));
    req.me = me;

    if (me.role !== 'SUPERADMIN' && await this.plans.inMaintenance()) throw new ServiceUnavailableException('Maintenance chal raha hai, thodi der me try karein');
    if (me.user.requiresPasswordReset && !meta<boolean>('beforeSetup')) throw new ForbiddenException('Pehle naya password set karein');
    if (me.shop?.allowedIps.length && ['ADMIN', 'EMPLOYEE'].includes(me.role) && !meta<boolean>('anyIp') && !me.shop.allowedIps.includes(me.ip)) {
      throw new ForbiddenException(`Is IP (${me.ip}) se access allowed nahi hai`);
    }
    const roles = meta<Role[]>('roles') ?? ['ADMIN', 'EMPLOYEE'];
    if (!roles.includes(me.role)) throw new ForbiddenException('Is kaam ki permission nahi hai');
    const perms = meta<string[]>('perms');
    if (me.role === 'EMPLOYEE') {
      // An employee may only use routes that name a permission (or are open to EMPLOYEE by role)
      if (perms ? !perms.some(p => me.perms[p] === true) : !meta<Role[]>('roles')) throw new ForbiddenException('Is kaam ki permission nahi hai. Owner se baat karein.');
    }
    const feature = meta<string>('feature');
    if (feature && me.shop && !(await this.plans.features(me.shop))[feature]) throw new ForbiddenException('Ye feature aapke plan me nahi hai. Plan upgrade karein.');
    return true;
  }

  async identify(token: string | undefined, ip: string): Promise<Me> {
    let claims: { sid: string };
    try { claims = await this.jwt.verifyAsync(token || ''); } catch { throw new UnauthorizedException('Login expire ho gaya'); }
    const s = await this.db.session.findUnique({ where: { id: claims.sid }, include: { user: { include: { employee: true, admin: true } } } });
    if (!s || s.revokedAt || s.expiresAt < new Date()) throw new UnauthorizedException('Login expire ho gaya');
    const { employee, admin, ...user } = s.user;
    if (!user.isActive || (user.role === 'EMPLOYEE' && (!employee?.isActive || !admin?.isActive))) throw new UnauthorizedException('Account band hai');
    const shop = (user.role === 'ADMIN' ? user : admin) as User;
    return {
      id: user.id, role: user.role as Role, name: user.name || user.mobile, mobile: user.mobile, sessionId: s.id,
      shopId: shop?.id ?? '', shop, perms: (employee?.permissions as Record<string, unknown>) ?? {}, ip, user: user as User,
    };
  }
}

/** Checks a body or query against a schema. Unknown fields are dropped, so nobody can set a column by adding it. */
export class Zod implements PipeTransform {
  constructor(private schema: ZodType) {}
  transform(value: unknown) {
    const r = this.schema.safeParse(value ?? {});
    if (r.success) return r.data;
    const i = r.error.issues[0];
    throw new BadRequestException(`${i.path.join('.') || 'data'}: ${i.message}`);
  }
}

/** For edits: only fields that were really sent. Defaults such as "GST 18%" must not creep into a change of the price. */
export class ZodPatch extends Zod {
  transform(value: unknown) {
    const out = super.transform(value) as object;
    return Object.fromEntries(Object.entries(out).filter(([k]) => k in ((value as object) ?? {})));
  }
}

export const plain = (v: any): any => {
  if (v === null || typeof v !== 'object' || v instanceof Date || Buffer.isBuffer(v)) return v;
  if (Prisma.Decimal.isDecimal(v)) return Number(v);
  if (Array.isArray(v)) return v.map(plain);
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]));
};

/** The screens do arithmetic on amounts, so Decimal goes out as a number, not as text */
@Injectable()
export class PlainNumbers implements NestInterceptor {
  intercept(_: ExecutionContext, next: CallHandler) { return next.handle().pipe(map(plain)); }
}

const HIDDEN = /password|secret|token|otp|^pin$|apikey|whatsappkey|bankaccount|pannumber|signature|^keys$/i;
const clean = (v: any, depth = 0): any => {
  if (v === null || typeof v !== 'object') return typeof v === 'string' ? v.slice(0, 300) : v;
  if (depth > 3) return '…';
  if (Array.isArray(v)) return v.slice(0, 30).map(x => clean(x, depth + 1));
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, HIDDEN.test(k) ? '***' : clean(x, depth + 1)]));
};

/** Every successful change is written to the audit log, without passwords and keys */
@Injectable()
export class Audit implements NestInterceptor {
  private log = new Logger('Audit');
  constructor(private db: PrismaService) {}
  intercept(ctx: ExecutionContext, next: CallHandler) {
    if (ctx.getType() !== 'http') return next.handle();
    const req = ctx.switchToHttp().getRequest<Request & { me?: Me }>();
    if (req.method === 'GET' || !req.me || /\/(validate|chat|verify)$/.test(req.path)) return next.handle();
    const me = req.me;
    return next.handle().pipe(tap((res: any) => {
      const [entity, ...rest] = req.path.replace(/^\//, '').split('/');
      const verb = { POST: 'CREATE', PUT: 'UPDATE', PATCH: 'UPDATE', DELETE: 'DELETE' }[req.method] ?? req.method;
      const last = rest.filter(x => !/^[0-9a-f-]{36}$/.test(x)).pop();
      this.db.auditLog.create({
        data: {
          adminId: me.shopId || null, userId: me.id, userRole: me.role, action: last ? `${verb}_${last.toUpperCase().replace(/-/g, '_')}` : verb, entity,
          entityId: rest.find(x => /^[0-9a-f-]{36}$/.test(x)) ?? res?.id ?? res?.invoice?.id ?? null,
          newValue: clean(req.body ?? {}), ipAddress: me.ip,
        },
      }).catch(e => this.log.error(e.message));
    }));
  }
}

@Catch()
export class Errors implements ExceptionFilter {
  private log = new Logger('Error');
  catch(e: any, host: ArgumentsHost) {
    if (host.getType() !== 'http') return;
    const res = host.switchToHttp().getResponse<Response>();
    const req = host.switchToHttp().getRequest<Request>();
    if (res.headersSent) return;
    if (e instanceof HttpException) {
      const body = e.getResponse();
      return res.status(e.getStatus()).json(typeof body === 'string' ? { statusCode: e.getStatus(), message: body } : body);
    }
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === 'P2002') return res.status(409).json({ statusCode: 409, message: 'Ye pehle se maujood hai (duplicate)' });
      if (e.code === 'P2025') return res.status(404).json({ statusCode: 404, message: 'Record nahi mila' });
      if (e.code === 'P2003') return res.status(409).json({ statusCode: 409, message: 'Ye kahin use ho raha hai, isliye nahi hat sakta' });
    }
    // A rule in the database stopped it (docs/DATABASE.md). Nothing was saved; the log says which rule.
    if (/Code: `23(001|503|514)`/.test(e?.message ?? '')) {
      this.log.error(`${req.method} ${req.path}: ${e.message}`);
      return res.status(409).json({ statusCode: 409, message: 'Hisaab ya record ka mel nahi baitha, isliye kuch save nahi hua. Page refresh karke dobara karein.' });
    }
    if (e?.type === 'entity.too.large') return res.status(413).json({ statusCode: 413, message: 'Data bahut bada hai' });
    if (e?.type === 'entity.parse.failed') return res.status(400).json({ statusCode: 400, message: 'Galat JSON' });
    this.log.error(`${req.method} ${req.path}: ${e?.stack || e}`);
    return res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ statusCode: 500, message: 'Server me dikkat aayi. Dobara try karein.' });
  }
}
