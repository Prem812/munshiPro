import { BadRequestException, Injectable } from '@nestjs/common';
import type { Coupon, Party } from '@prisma/client';
import { n, r2 } from '../common/num.js';
import { sameState } from '../common/gst.js';
import type { Tx } from '../core/prisma.service.js';

export interface CouponBuyer { party?: Party | null; mobile?: string; gstin?: string | null; type?: string; state?: string | null; channel: 'POS' | 'ONLINE' }

@Injectable()
export class CouponService {
  amount(c: Coupon, total: number) {
    const raw = c.discountType === 'FLAT' ? n(c.discountValue) : total * n(c.discountValue) / 100;
    return r2(Math.min(raw, c.maxDiscountAmount ? n(c.maxDiscountAmount) : Infinity, total));
  }

  async reason(tx: Tx, c: Coupon, total: number, b: CouponBuyer): Promise<string | null> {
    const now = new Date();
    if (!c.isActive || c.validUntil < now) return 'Coupon expire ho gaya hai';
    if (c.validFrom > now) return 'Coupon abhi shuru nahi hua';
    if (total < n(c.minOrderValue)) return `Kam se kam ₹${n(c.minOrderValue)} ka order chahiye`;
    if (c.usageLimit !== null && c.usageCount >= c.usageLimit) return 'Coupon ki limit poori ho gayi';
    if (c.channel && !sameChannel(c.channel, b.channel)) return `Ye coupon sirf ${c.channel} ke liye hai`;
    if (c.applicableFor && c.applicableFor !== (b.type || (b.gstin ? 'B2B' : 'B2C'))) return `Ye coupon sirf ${c.applicableFor} ke liye hai`;
    if (c.applicableState && !(b.state && sameState(c.applicableState, b.state))) return `Ye coupon sirf ${c.applicableState} ke liye hai`;
    const mobile = b.party?.mobile ?? b.mobile;
    if (c.specificUserMobile && c.specificUserMobile !== mobile) return 'Ye coupon kisi aur customer ke liye hai';
    if (!b.party) return c.minLifetimeSpend || c.customerStatus === 'RETURNING' ? 'Ye coupon purane customer ke liye hai' : null;
    const past = await tx.invoice.aggregate({ where: { partyId: b.party.id }, _count: true, _sum: { grandTotal: true, returnedAmount: true } });
    if (c.customerStatus === 'NEW' && past._count > 0) return 'Ye coupon naye customer ke liye hai';
    if (c.customerStatus === 'RETURNING' && past._count === 0) return 'Ye coupon purane customer ke liye hai';
    if (c.minLifetimeSpend && n(past._sum.grandTotal) - n(past._sum.returnedAmount) < n(c.minLifetimeSpend)) return `Ab tak ₹${n(c.minLifetimeSpend)} ki khareed chahiye`;
    if (c.usageLimitPerUser > 0) {
      const [bills, orders] = await Promise.all([
        tx.invoice.count({ where: { partyId: b.party.id, couponCode: c.code } }),
        tx.customerOrder.count({ where: { partyId: b.party.id, couponCode: c.code, status: { not: 'CANCELLED' } } }),
      ]);
      if (bills + orders >= c.usageLimitPerUser) return 'Aap ye coupon use kar chuke hain';
    }
    return null;
  }

  async check(tx: Tx, shopId: string, code: string, total: number, b: CouponBuyer) {
    const coupon = await tx.coupon.findFirst({ where: { adminId: shopId, code: code.trim().toUpperCase() } });
    if (!coupon) throw new BadRequestException('Coupon nahi mila');
    const why = await this.reason(tx, coupon, total, b);
    if (why) throw new BadRequestException(why);
    return { coupon, discountAmount: this.amount(coupon, total) };
  }

  /** Counts one use; refuses when two bills reach for the last one together */
  async use(tx: Tx, c: Coupon) {
    const { count } = await tx.coupon.updateMany({ where: { id: c.id, ...(c.usageLimit !== null && { usageCount: { lt: c.usageLimit } }) }, data: { usageCount: { increment: 1 } } });
    if (!count) throw new BadRequestException('Coupon ki limit poori ho gayi');
  }
}
const sameChannel = (a: string, b: string) => a.toUpperCase() === b || (b === 'POS' && ['OFFLINE', 'STORE', 'POS'].includes(a.toUpperCase()));
