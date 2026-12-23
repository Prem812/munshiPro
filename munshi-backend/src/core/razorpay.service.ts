import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { PaymentOrder } from '@prisma/client';
import { decrypt, hmac, safeEqual } from '../common/secrets.js';
import { n } from '../common/num.js';
import { PrismaService, Tx } from './prisma.service.js';

interface Keys { id: string; secret: string }

@Injectable()
export class RazorpayService {
  constructor(private db: PrismaService) {}

  async shopKeys(shopId: string): Promise<Keys> {
    const c = await this.db.shopConfig.findUnique({ where: { adminId: shopId } });
    const secret = decrypt(c?.razorpayKeySecret);
    if (!c?.razorpayKeyId || !secret) throw new BadRequestException('Razorpay set nahi hai. Settings me key daalein.');
    return { id: c.razorpayKeyId, secret };
  }
  platformKeys(): Keys {
    const { RAZORPAY_KEY_ID: id, RAZORPAY_KEY_SECRET: secret } = process.env;
    if (!id || !secret) throw new ServiceUnavailableException('Online recharge abhi band hai. Support se baat karein.');
    return { id, secret };
  }

  private async call(k: Keys, path: string, body?: object) {
    const r = await fetch(`${process.env.RAZORPAY_API || 'https://api.razorpay.com/v1'}/${path}`, {
      method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(20000), ...(body && { body: JSON.stringify(body) }),
      headers: { 'content-type': 'application/json', authorization: `Basic ${Buffer.from(`${k.id}:${k.secret}`).toString('base64')}` },
    }).catch(() => { throw new ServiceUnavailableException('Razorpay se connect nahi ho paya'); });
    const data: any = await r.json().catch(() => ({}));
    if (!r.ok) throw new BadRequestException(data?.error?.description || 'Razorpay ne mana kar diya');
    return data;
  }

  async createOrder(shopId: string, k: Keys, amount: number, kind: string, refId: string | null, meta: object = {}) {
    if (!(amount >= 1)) throw new BadRequestException('Amount kam se kam ₹1 hona chahiye');
    const o = await this.call(k, 'orders', { amount: Math.round(amount * 100), currency: 'INR', notes: { kind, ref: refId ?? '' } });
    await this.db.paymentOrder.create({ data: { adminId: shopId, gatewayOrderId: o.id, kind, refId, amount, meta } });
    return { keyId: k.id, razorpayOrderId: o.id, orderId: o.id, amount };
  }

  async qr(shopId: string, amount: number, name: string, ref: string, invoiceId: string | null = null) {
    const q = await this.call(await this.shopKeys(shopId), 'payments/qr_codes', { type: 'upi_qr', name: name.slice(0, 40), usage: 'single_use', fixed_amount: true, payment_amount: Math.round(amount * 100), close_by: Math.floor(Date.now() / 1000) + 900, notes: { ref } });
    if (invoiceId) await this.db.paymentOrder.create({ data: { adminId: shopId, gatewayOrderId: q.id, kind: 'QR', refId: invoiceId, amount } });
    return { qrId: q.id, qrImageUrl: q.image_url, amount };
  }

  /** Payments that Razorpay itself reports for QR codes shown for this invoice, and that are not recorded yet */
  async paidQrs(shopId: string, invoiceId: string) {
    const open = await this.db.paymentOrder.findMany({ where: { adminId: shopId, refId: invoiceId, kind: 'QR', status: 'CREATED', createdAt: { gt: new Date(Date.now() - 3600000) } } });
    const paid: { id: string; paymentId: string; amount: number }[] = [];
    for (const o of open) {
      const r = await this.call(await this.shopKeys(shopId), `payments/qr_codes/${o.gatewayOrderId}/payments`);
      const p = (r.items ?? []).find((x: any) => x.status === 'captured');
      if (p) paid.push({ id: o.id, paymentId: p.id, amount: p.amount / 100 });
    }
    return paid;
  }

  /**
   * Proves that Razorpay really took this payment, and marks the order as used.
   * The amount comes from our own order row, never from the browser.
   */
  async confirm(tx: Tx, k: Keys, shopId: string, kinds: string[], p: { orderId: string; paymentId: string; signature: string }): Promise<PaymentOrder & { paid: number }> {
    if (!safeEqual(hmac(k.secret, `${p.orderId}|${p.paymentId}`), p.signature || '')) throw new BadRequestException('Payment verify nahi hua');
    const { count } = await tx.paymentOrder.updateMany({ where: { gatewayOrderId: p.orderId, adminId: shopId, kind: { in: kinds }, status: 'CREATED' }, data: { status: 'PAID', gatewayPaymentId: p.paymentId } });
    if (!count) throw new BadRequestException('Ye payment pehle hi darj ho chuka hai ya is order ka nahi hai');
    const row = await tx.paymentOrder.findUniqueOrThrow({ where: { gatewayOrderId: p.orderId } });
    return { ...row, paid: n(row.amount) };
  }
}
