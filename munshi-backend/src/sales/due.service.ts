import { BadRequestException, Injectable } from '@nestjs/common';
import { n, r2, sum } from '../common/num.js';
import type { Me } from '../core/http.js';
import { NotifyService } from '../core/notify.service.js';
import { PrismaService } from '../core/prisma.service.js';

/** Payment reminders: from the screen, and by themselves every morning */
@Injectable()
export class DueService {
  constructor(private db: PrismaService, private notify: NotifyService) {}

  text(me: Me, d: { name: string; totalDue: number; invoices: { invoiceNumber: string }[] }) {
    return `Namaste ${d.name} ji, ${me.shop.firmName || 'hamari dukaan'} ka ₹${d.totalDue.toLocaleString('en-IN')} baaki hai (Bill: ${d.invoices.slice(-3).map(i => i.invoiceNumber).join(', ')}). Kripya payment kar dein. Dhanyavaad!`;
  }

  async remind(me: Me, partyId: string) {
    const bills = await this.db.invoice.findMany({ where: { adminId: me.shopId, partyId, dueAmount: { gt: 0 } }, include: { party: true }, orderBy: { date: 'asc' } });
    if (!bills.length) throw new BadRequestException('Is customer par kuch baaki nahi hai');
    const p = bills[0].party, totalDue = r2(sum(bills, i => i.dueAmount));
    const text = this.text(me, { name: p.name, totalDue, invoices: bills });
    const c = await this.notify.config(me.shopId);
    const via = await this.notify.whatsapp(c, p.mobile, [p.name, me.shop.firmName || 'munshiPro', String(totalDue), bills.map(i => i.invoiceNumber).slice(-3).join(', ')]) ? 'WHATSAPP'
      : await this.notify.email(c, p.email, `Payment reminder: ₹${totalDue}`, text, me.shop.firmName || undefined) ? 'EMAIL' : null;
    if (via) await this.db.invoice.updateMany({ where: { id: { in: bills.map(i => i.id) } }, data: { lastReminderAt: new Date() } });
    return { sent: !!via, via, link: this.notify.waLink(p.mobile, text), message: via ? `Reminder ${via === 'EMAIL' ? 'email' : 'WhatsApp'} se bhej diya` : 'WhatsApp API ya email set nahi hai. WhatsApp link se bhejein.' };
  }
}
