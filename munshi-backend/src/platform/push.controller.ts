import { BadRequestException, Body, Controller, Get, HttpCode, Injectable, Post } from '@nestjs/common';
import * as webpush from 'web-push';
import { z } from 'zod';
import { Me, MeParam, Roles, Zod } from '../core/http.js';
import { PrismaService } from '../core/prisma.service.js';

@Injectable()
export class PushService {
  constructor(private db: PrismaService) {
    if (this.ready) webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@example.com', process.env.VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
  }
  get ready() { return !!process.env.VAPID_PUBLIC_KEY && !!process.env.VAPID_PRIVATE_KEY; }
  async send(userId: string, title: string, body: string) {
    if (!this.ready) return 0;
    let sent = 0;
    for (const s of await this.db.pushSubscription.findMany({ where: { userId } })) {
      try { await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys as any }, JSON.stringify({ title, body })); sent++; }
      catch (e: any) { if ([404, 410].includes(e.statusCode)) await this.db.pushSubscription.delete({ where: { id: s.id } }); }   // browser no longer wants it
    }
    return sent;
  }
}
@Controller('push')
export class PushController {
  constructor(private db: PrismaService, private push: PushService) {}
  @Get('vapid-key') @Roles('SUPERADMIN', 'ADMIN', 'EMPLOYEE', 'CUSTOMER') key() { return { publicKey: process.env.VAPID_PUBLIC_KEY || null }; }
  @Post('subscribe') @HttpCode(200) @Roles('ADMIN', 'EMPLOYEE', 'CUSTOMER')
  async subscribe(@MeParam() me: Me, @Body(new Zod(z.object({ subscription: z.object({ endpoint: z.url({ protocol: /^https$/ }).max(1000), keys: z.object({ p256dh: z.string(), auth: z.string() }) }) }))) b: any) {
    const { endpoint, keys } = b.subscription;
    await this.db.pushSubscription.upsert({ where: { endpoint }, create: { userId: me.id, endpoint, keys }, update: { userId: me.id, keys } }); return { message: 'Notification chalu' };
  }
  @Post('test') @HttpCode(200) @Roles('ADMIN', 'EMPLOYEE', 'CUSTOMER')
  async test(@MeParam() me: Me) { const k = await this.push.send(me.id, 'munshiPro', 'Notification chal raha hai ✅'); if (!k) throw new BadRequestException('Koi device juda nahi hai'); return { success: true, message: `${k} device par bheja` }; }
}
