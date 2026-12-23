import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { spawn } from 'node:child_process';
import { mkdir, readdir, rename, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { addDays, istDate } from '../common/time.js';
import type { Me } from '../core/http.js';
import { PrismaService } from '../core/prisma.service.js';
import { expired } from '../stock/stock.service.js';
import { DueService } from '../sales/due.service.js';
import { PushService } from './push.controller.js';

const TZ = { timeZone: 'Asia/Kolkata' };

/** Night and morning work. Runs in one server process; with several, set JOBS=off on all but one. */
@Injectable()
export class JobsService {
  private log = new Logger('Jobs');
  constructor(private db: PrismaService, private dues: DueService, private push: PushService) {}
  private get on() { return process.env.JOBS !== 'off'; }

  @Cron('0 30 2 * * *', TZ) async nightly() { if (this.on && process.env.BACKUP_DIR) await this.backup().catch(e => this.log.error(`Backup FAILED: ${e.message}`)); }

  /** Full database copy with pg_dump; the newest BACKUP_KEEP files stay */
  async backup(dir = process.env.BACKUP_DIR!) {
    await mkdir(dir, { recursive: true });
    const file = path.join(dir, `munshipro-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.dump`), part = `${file}.part`;
    await new Promise<void>((ok, fail) => {
      const u = new URL(process.env.DATABASE_URL!);
      // The password goes through the environment, so it does not show in the process list
      const p = spawn(process.env.PG_DUMP || 'pg_dump', ['-Fc', '-f', part, '-h', u.hostname, '-p', u.port || '5432', '-U', decodeURIComponent(u.username), u.pathname.slice(1)], { env: { ...process.env, PGPASSWORD: decodeURIComponent(u.password), ...(u.searchParams.get('sslmode') && { PGSSLMODE: u.searchParams.get('sslmode')! }) } });
      let err = ''; p.stderr.on('data', d => { err += d; }); p.on('error', fail); p.on('close', c => (c === 0 ? ok() : fail(new Error(err.slice(0, 500) || `pg_dump exit ${c}`))));
    });
    if ((await stat(part)).size === 0) throw new Error('empty dump');
    await rename(part, file);
    const old = (await readdir(dir)).filter(f => /^munshipro-.*\.dump$/.test(f)).sort().slice(0, -Math.max(1, Number(process.env.BACKUP_KEEP || 14)));
    for (const f of old) await unlink(path.join(dir, f));
    this.log.log(`Backup ${file}`);
    return file;
  }

  /** Udhaar reminders at 11 in the morning: only shops that switched it on, bills older than 7 days, at most once a week per customer */
  @Cron('0 0 11 * * *', TZ) async dueReminders() {
    if (!this.on) return;
    for (const c of await this.db.shopConfig.findMany({ where: { autoDueReminder: true }, include: { admin: true } })) {
      const s = c.admin;
      if (!s.isActive || !s.isSubscriptionActive || (s.subscriptionExpiresAt && s.subscriptionExpiresAt < new Date())) continue;
      const me = { id: s.id, role: 'ADMIN', shopId: s.id, shop: s, perms: {}, name: s.name || '' } as unknown as Me, week = addDays(new Date(), -7);
      const rows = await this.db.invoice.groupBy({ by: ['partyId'], where: { adminId: s.id, dueAmount: { gt: 0 } }, _min: { date: true }, _max: { lastReminderAt: true } });
      for (const r of rows) if (r._min.date! < week && !(r._max.lastReminderAt && r._max.lastReminderAt > week)) await this.dues.remind(me, r.partyId).catch(e => this.log.warn(e.message));
    }
  }

  /** What needs attention this morning */
  @Cron('0 0 9 * * *', TZ) async morning() {
    if (!this.on) return;
    const today = istDate(), soon = addDays(new Date(), 7);
    const batches = await this.db.stockBatch.findMany({ where: { quantity: { gt: 0 }, expiryDate: { lte: soon }, product: { isActive: true } }, include: { product: { select: { name: true } } } });
    for (const adminId of new Set(batches.map(b => b.adminId))) {
      const mine = batches.filter(b => b.adminId === adminId), gone = mine.filter(b => expired(b, today)).length, text = `${gone ? `${gone} batch expire ho chuke, ` : ''}${mine.length - gone} batch 7 din me expire honge: ${[...new Set(mine.map(b => b.product.name))].slice(0, 5).join(', ')}`;
      if (await this.db.notification.findFirst({ where: { adminId, type: 'EXPIRY', isRead: false } })) continue;   // the last one is still unread
      await this.db.notification.create({ data: { adminId, type: 'EXPIRY', title: 'Expiry dhyan dein', message: text } });
      await this.push.send(adminId, 'Expiry dhyan dein', text);
    }
  }

  @Cron('0 15 3 * * *', TZ) async tidy() {
    if (!this.on) return;
    await this.db.session.deleteMany({ where: { OR: [{ expiresAt: { lt: new Date() } }, { revokedAt: { lt: addDays(new Date(), -30) } }] } });
    await this.db.notification.deleteMany({ where: { isRead: true, createdAt: { lt: addDays(new Date(), -60) } } });
    await this.db.paymentOrder.deleteMany({ where: { status: 'CREATED', createdAt: { lt: addDays(new Date(), -30) } } });
    await this.db.ticket.updateMany({ where: { status: 'OBSERVATION', observationEndsAt: { lt: new Date() } }, data: { status: 'RESOLVED', observationEndsAt: null } });
  }
}
