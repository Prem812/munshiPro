import { BadRequestException, Injectable } from '@nestjs/common';
import type { Loyalty, Party } from '@prisma/client';
import { randomInt } from 'node:crypto';
import { n, r2 } from '../common/num.js';
import { addDays } from '../common/time.js';
import type { Tx } from '../core/prisma.service.js';

export const TIERS = [{ name: 'SILVER', from: 0, cashback: 0 }, { name: 'GOLD', from: 500, cashback: 1 }, { name: 'PLATINUM', from: 2000, cashback: 2 }];
const POINT_VALUE = 0.5, RUPEES_PER_POINT = 100;

export const tierOf = (lifetime: number) => [...TIERS].reverse().find(t => lifetime >= t.from)!;
export const loyaltyView = (l: Pick<Loyalty, 'points' | 'lifetimePoints' | 'cashbackBalance'>) => {
  const tier = tierOf(l.lifetimePoints), next = TIERS[TIERS.indexOf(tier) + 1];
  return {
    points: l.points, lifetimePoints: l.lifetimePoints, cashbackBalance: l.cashbackBalance, pointsValue: r2(l.points * POINT_VALUE), tier: tier.name,
    tierInfo: next ? { nextTier: next.name, pointsToNextTier: next.from - l.lifetimePoints, progressPercent: Math.round((l.lifetimePoints - tier.from) / (next.from - tier.from) * 100) } : { nextTier: null, pointsToNextTier: null, progressPercent: 100 },
  };
};

@Injectable()
export class LoyaltyService {
  private account(tx: Tx, party: Pick<Party, 'id' | 'adminId'>) {
    return tx.loyalty.upsert({ where: { partyId: party.id }, create: { adminId: party.adminId, partyId: party.id }, update: {} });
  }

  async earn(tx: Tx, party: Party, total: number, ref: string) {
    const acc = await this.account(tx, party);
    const points = Math.floor(total / RUPEES_PER_POINT), cashback = r2(total * tierOf(acc.lifetimePoints).cashback / 100);
    if (!points && !cashback) return;
    await tx.loyalty.update({ where: { id: acc.id }, data: { points: { increment: points }, lifetimePoints: { increment: points }, cashbackBalance: { increment: cashback } } });
    await tx.loyaltyTxn.create({ data: { loyaltyId: acc.id, type: 'EARN', points, cashback, description: `Bill ${ref}` } });
  }

  async takeBack(tx: Tx, partyId: string, total: number, ref: string) {
    const acc = await tx.loyalty.findUnique({ where: { partyId } });
    const points = Math.min(acc?.points ?? 0, Math.floor(total / RUPEES_PER_POINT));
    if (!acc || points <= 0) return;
    await tx.loyalty.update({ where: { id: acc.id }, data: { points: { decrement: points }, lifetimePoints: { decrement: Math.min(points, acc.lifetimePoints) } } });
    await tx.loyaltyTxn.create({ data: { loyaltyId: acc.id, type: 'RETURN', points: -points, description: `Return ${ref}` } });
  }

  async bonus(tx: Tx, party: Party, points: number, reason: string) {
    const acc = await this.account(tx, party);
    await tx.loyalty.update({ where: { id: acc.id }, data: { points: { increment: points }, lifetimePoints: { increment: points } } });
    await tx.loyaltyTxn.create({ data: { loyaltyId: acc.id, type: 'BONUS', points, description: reason } });
  }

  /** Points or cashback become a coupon that only this customer can use, once, at this shop */
  async redeem(tx: Tx, party: Party, what: 'points' | 'cashback', qty: number) {
    const points = what === 'points' ? Math.floor(qty) : 0, cashback = what === 'cashback' ? r2(qty) : 0;
    const value = what === 'points' ? r2(points * POINT_VALUE) : cashback;
    if (!(value > 0)) throw new BadRequestException('Sahi amount daalein');
    const { count } = await tx.loyalty.updateMany({ where: { partyId: party.id, points: { gte: points }, cashbackBalance: { gte: cashback } }, data: { points: { decrement: points }, cashbackBalance: { decrement: cashback } } });
    if (!count) throw new BadRequestException(what === 'points' ? 'Itne points nahi hain' : 'Itna cashback nahi hai');
    const acc = await tx.loyalty.findUniqueOrThrow({ where: { partyId: party.id } });
    const code = `LP${Array.from({ length: 7 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join('')}`;
    const validUntil = addDays(new Date(), 30);
    await tx.coupon.create({ data: { adminId: party.adminId, code, description: `Loyalty: ${party.name}`, discountType: 'FLAT', discountValue: value, usageLimit: 1, specificUserMobile: party.mobile, validUntil } });
    await tx.loyaltyTxn.create({ data: { loyaltyId: acc.id, type: 'REDEEM', points: -points, cashback: -cashback, description: `Coupon ${code} (₹${value})` } });
    return { success: true, couponCode: code, value, validUntil, message: `Coupon ${code} ban gaya: ₹${value}, 30 din tak` };
  }
}
