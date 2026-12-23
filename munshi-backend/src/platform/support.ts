import { BadRequestException, Body, Controller, Get, Injectable, NotFoundException, Param, Post, Put } from '@nestjs/common';
import { ConnectedSocket, MessageBody, OnGatewayConnection, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { z } from 'zod';
import { AuthGuard, Me, MeParam, Roles, Zod } from '../core/http.js';
import { PrismaService } from '../core/prisma.service.js';

const people = ['SUPERADMIN', 'ADMIN', 'EMPLOYEE', 'CUSTOMER'] as const;
const STATUS = ['OPEN', 'SEEN', 'IN_PROGRESS', 'OBSERVATION', 'RESOLVED', 'CLOSED'] as const;
const who = { select: { id: true, name: true, role: true, firmName: true } };

@Injectable()
export class SupportService {
  constructor(private db: PrismaService) {}

  scope(me: Me) {
    if (me.role === 'SUPERADMIN') return { OR: [{ forwardedToSuperAdmin: true }, { raisedById: { in: [] as string[] } }] };
    return me.role === 'ADMIN' ? { adminId: me.shopId } : { raisedById: me.id };
  }
  async ticket(me: Me, id: string) {
    const t = await this.db.ticket.findFirst({ where: { id, ...this.scope(me) } });
    if (!t) throw new NotFoundException('Ticket nahi mila');
    return t;
  }
  async list(me: Me) {
    const rows = await this.db.ticket.findMany({ where: this.scope(me), orderBy: { updatedAt: 'desc' }, include: { messages: { orderBy: { createdAt: 'desc' }, take: 1 } }, take: 500 });
    const users = await this.db.user.findMany({ where: { id: { in: [...new Set(rows.flatMap(r => [r.raisedById, r.adminId]))] } }, ...who });
    const by = (id: string) => users.find(u => u.id === id);
    return rows.map(r => ({ ...r, raisedBy: by(r.raisedById), admin: by(r.adminId) }));
  }
  /** Owner and their own staff may write to each other, nobody else */
  async partner(me: Me, otherId: string) {
    const o = await this.db.user.findUnique({ where: { id: otherId } });
    const ok = o && ((me.role === 'ADMIN' && o.adminId === me.id) || (me.role === 'EMPLOYEE' && o.id === me.shopId));
    if (!ok) throw new NotFoundException('User nahi mila');
    return o;
  }
  async say(me: Me, ticketId: string, message: string) {
    const t = await this.ticket(me, ticketId);
    if (t.status === 'CLOSED') throw new BadRequestException('Ticket band ho chuka hai');
    const m = await this.db.ticketMessage.create({ data: { ticketId, senderId: me.id, senderRole: me.role, message } });
    await this.db.ticket.update({ where: { id: ticketId }, data: { updatedAt: new Date(), ...(me.role === 'EMPLOYEE' && { seenByAdmin: false }) } });
    return { ...m, sender: { id: me.id, name: me.name, role: me.role } };
  }
  async setStatus(me: Me, id: string, status: string) {
    const t = await this.ticket(me, id);
    await this.db.ticket.update({ where: { id: t.id }, data: { status, observationEndsAt: status === 'OBSERVATION' ? new Date(Date.now() + 24 * 3600000) : null } });
  }
}

@WebSocketGateway({ cors: { origin: true }, maxHttpBufferSize: 100000 })
export class SupportGateway implements OnGatewayConnection {
  @WebSocketServer() io: Server;
  constructor(private support: SupportService, private guard: AuthGuard, private db: PrismaService) {}

  /** The login token decides who this is; ids sent by the page are ignored */
  async handleConnection(s: Socket) {
    s.data.ready = this.guard.identify(s.handshake.auth?.token, s.handshake.address).then(me => { s.data.me = me; return s.join(`user:${me.id}`); }).catch(() => s.disconnect(true));
    await s.data.ready;
  }
  private async me(s: Socket): Promise<Me | null> { await s.data.ready; return s.data.me ?? null; }

  @SubscribeMessage('joinTicket')
  async join(@ConnectedSocket() s: Socket, @MessageBody() id: string) {
    const me = await this.me(s);
    if (me && await this.support.ticket(me, String(id)).catch(() => null)) await s.join(`ticket:${id}`);
  }
  @SubscribeMessage('ticketMessage')
  async message(@ConnectedSocket() s: Socket, @MessageBody() b: { ticketId?: string; message?: string }) {
    const me = await this.me(s), text = String(b?.message ?? '').trim().slice(0, 4000);
    if (!me || !text) return;
    const m = await this.support.say(me, String(b.ticketId), text).catch(() => null);
    if (m) { await s.join(`ticket:${m.ticketId}`); this.io.to(`ticket:${m.ticketId}`).emit('newTicketMessage', m); }
  }
  @SubscribeMessage('sendDM')
  async dm(@ConnectedSocket() s: Socket, @MessageBody() b: { toId?: string; message?: string }) {
    const me = await this.me(s), text = String(b?.message ?? '').trim().slice(0, 4000);
    if (!me || !text || !await this.support.partner(me, String(b.toId)).catch(() => null)) return;
    const m = await this.db.directMessage.create({ data: { fromId: me.id, toId: String(b.toId), message: text } });
    this.io.to([`user:${m.fromId}`, `user:${m.toId}`]).emit('newDM', { ...m, fromName: me.name, fromRole: me.role });
  }
  statusChanged(ticketId: string, newStatus: string) { this.io.to(`ticket:${ticketId}`).emit('ticketStatusChanged', { ticketId, newStatus }); }
}

@Controller('tickets')
export class TicketsController {
  constructor(private db: PrismaService, private support: SupportService, private ws: SupportGateway) {}

  @Get() @Roles(...people) list(@MeParam() me: Me) { return this.support.list(me); }
  @Get('my') @Roles(...people) mine(@MeParam() me: Me) { return this.support.list(me); }
  @Get('all') @Roles('SUPERADMIN') all(@MeParam() me: Me) { return this.support.list(me); }
  @Post() @Roles('ADMIN', 'EMPLOYEE')
  async raise(@MeParam() me: Me, @Body(new Zod(z.object({ title: z.string().trim().min(1).max(200), description: z.string().trim().min(1).max(5000), priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT', 'CRITICAL']).default('MEDIUM') }))) b: any) {
    // The owner's own ticket is for munshiPro support, a worker's goes to the owner first
    const t = await this.db.ticket.create({ data: { ...b, adminId: me.shopId, raisedById: me.id, forwardedToSuperAdmin: me.role === 'ADMIN', seenByAdmin: me.role === 'ADMIN' } });
    return { ...t, raisedBy: { id: me.id, name: me.name, role: me.role }, messages: [] };
  }

  @Get('dm/my-admin/id') @Roles('EMPLOYEE') admin(@MeParam() me: Me) { return { adminId: me.shopId }; }
  @Get('dm/my-employees/list') @Roles('ADMIN') staff(@MeParam() me: Me) { return this.db.user.findMany({ where: { adminId: me.id, role: 'EMPLOYEE', isActive: true }, select: { id: true, name: true, mobile: true, role: true }, orderBy: { name: 'asc' } }); }
  @Get('dm/unread/count') @Roles(...people) async unread(@MeParam() me: Me) { return { count: await this.db.directMessage.count({ where: { toId: me.id, isRead: false } }) }; }
  @Get('dm/:id') @Roles('ADMIN', 'EMPLOYEE')
  async dms(@MeParam() me: Me, @Param('id') other: string) {
    await this.support.partner(me, other);
    await this.db.directMessage.updateMany({ where: { fromId: other, toId: me.id, isRead: false }, data: { isRead: true } });
    return (await this.db.directMessage.findMany({ where: { OR: [{ fromId: me.id, toId: other }, { fromId: other, toId: me.id }] }, orderBy: { createdAt: 'desc' }, take: 300 })).reverse();
  }

  @Get(':id/messages') @Roles(...people)
  async messages(@MeParam() me: Me, @Param('id') id: string) {
    const t = await this.support.ticket(me, id);
    if (me.role === 'ADMIN' && !t.seenByAdmin) await this.db.ticket.update({ where: { id }, data: { seenByAdmin: true, ...(t.status === 'OPEN' && { status: 'SEEN' }) } });
    const rows = await this.db.ticketMessage.findMany({ where: { ticketId: id }, orderBy: { createdAt: 'asc' }, take: 1000 });
    const users = await this.db.user.findMany({ where: { id: { in: rows.map(r => r.senderId) } }, ...who });
    return rows.map(r => ({ ...r, sender: users.find(u => u.id === r.senderId) }));
  }
  @Put(':id/status') @Roles(...people)
  async status(@MeParam() me: Me, @Param('id') id: string, @Body(new Zod(z.object({ status: z.enum(STATUS) }))) b: { status: string }) {
    if (me.role === 'EMPLOYEE' && !['RESOLVED', 'OPEN', 'CLOSED'].includes(b.status)) throw new BadRequestException('Ye status owner lagata hai');
    await this.support.setStatus(me, id, b.status); this.ws.statusChanged(id, b.status); return { message: 'Status badal gaya' };
  }
  @Put(':id/forward') @Roles('ADMIN')
  async forward(@MeParam() me: Me, @Param('id') id: string) { await this.support.ticket(me, id); await this.db.ticket.update({ where: { id }, data: { forwardedToSuperAdmin: true } }); return { message: 'munshiPro support ko bhej diya' }; }
}
