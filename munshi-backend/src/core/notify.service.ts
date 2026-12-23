import { Injectable, Logger } from '@nestjs/common';
import type { ShopConfig, User } from '@prisma/client';
import { createTransport } from 'nodemailer';
import { decrypt } from '../common/secrets.js';
import { PrismaService } from './prisma.service.js';

export type Sent = 'WHATSAPP' | 'SMS' | 'EMAIL' | null;

/** Everything that leaves the server as a message. Each send answers which channel really worked, null if none is set up. */
@Injectable()
export class NotifyService {
  private log = new Logger('Notify');
  constructor(private db: PrismaService) {}

  config(shopId: string) { return this.db.shopConfig.findUnique({ where: { adminId: shopId } }); }

  waLink(mobile: string, text: string) { return `https://wa.me/91${mobile.slice(-10)}?text=${encodeURIComponent(text)}`; }

  /**
   * WhatsApp Cloud API of Meta, with the shop's own token, phone number id and template.
   * A shop may start a chat only with a template that Meta has approved; `params` fill its {{1}}, {{2}} …
   */
  async whatsapp(c: ShopConfig | null, mobile: string, params: string[]): Promise<boolean> {
    const token = decrypt(c?.whatsappKey);
    if (!token || !c?.whatsappPhoneId || !c.whatsappTemplate) return false;
    try {
      const r = await fetch(`https://graph.facebook.com/${process.env.WHATSAPP_API_VERSION || 'v23.0'}/${encodeURIComponent(c.whatsappPhoneId)}/messages`, {
        method: 'POST', signal: AbortSignal.timeout(15000),
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          messaging_product: 'whatsapp', to: `91${mobile.slice(-10)}`, type: 'template',
          template: { name: c.whatsappTemplate, language: { code: process.env.WHATSAPP_TEMPLATE_LANG || 'en' }, components: [{ type: 'body', parameters: params.map(text => ({ type: 'text', text })) }] },
        }),
      });
      if (!r.ok) this.log.warn(`WhatsApp ${r.status}: ${(await r.text()).slice(0, 300)}`);
      return r.ok;
    } catch (e: any) { this.log.warn(`WhatsApp: ${e.message}`); return false; }
  }

  /** From the shop's own mailbox if it has one, otherwise from the platform's */
  async email(c: ShopConfig | null, to: string | null | undefined, subject: string, text: string, fromName = 'munshiPro'): Promise<boolean> {
    if (!to) return false;
    const pass = decrypt(c?.smtpPassword);
    const own = c?.smtpEmail && pass ? { user: c.smtpEmail, pass } : null;
    const user = own?.user ?? process.env.SMTP_USER;
    if (!user) return false;
    try {
      const host = own ? smtpHost(own.user) : process.env.SMTP_HOST || smtpHost(user);
      const port = own ? 465 : Number(process.env.SMTP_PORT || 465);
      const t = createTransport({ host, port, secure: port === 465, auth: own ?? { user, pass: process.env.SMTP_PASS }, connectionTimeout: 10000, socketTimeout: 15000 });
      await t.sendMail({ from: { name: fromName, address: user }, to, subject, text });
      return true;
    } catch (e: any) { this.log.warn(`Email: ${e.message}`); return false; }
  }

  private async sms(mobile: string, body: string) {
    const { TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: token, TWILIO_FROM: from } = process.env;
    if (!sid || !token || !from) return false;
    try {
      const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: 'POST', signal: AbortSignal.timeout(15000), headers: { authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}` },
        body: new URLSearchParams({ To: `+91${mobile.slice(-10)}`, From: from, Body: body }),
      });
      if (!r.ok) this.log.warn(`SMS ${r.status}`);
      return r.ok;
    } catch (e: any) { this.log.warn(`SMS: ${e.message}`); return false; }
  }
  get hasOtpChannel() { return !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM) || !!process.env.SMTP_USER; }

  async otp(user: Pick<User, 'mobile' | 'email'>, code: string, why: string): Promise<Sent> {
    const text = `${code} aapka munshiPro OTP hai (${why}). 5 minute tak chalega. Kisi ko na batayein.`;
    if (await this.sms(user.mobile, text)) return 'SMS';
    if (await this.email(null, user.email, 'munshiPro OTP', text)) return 'EMAIL';
    if (process.env.NODE_ENV !== 'production') this.log.warn(`DEV: OTP for ${user.mobile} is ${code}`);
    return null;
  }

  note(adminId: string, type: string, title: string, message: string) {
    return this.db.notification.create({ data: { adminId, type, title, message } });
  }
}

const smtpHost = (email: string) => {
  const d = email.split('@')[1]?.toLowerCase() ?? '';
  if (d === 'gmail.com') return 'smtp.gmail.com';
  if (/^(outlook|hotmail|live)\./.test(d)) return 'smtp-mail.outlook.com';
  if (/^yahoo\./.test(d)) return 'smtp.mail.yahoo.com';
  if (/^zoho/.test(d)) return 'smtp.zoho.in';
  return `smtp.${d}`;
};
