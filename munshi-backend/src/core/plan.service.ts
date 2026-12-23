import { ForbiddenException, Injectable } from '@nestjs/common';
import type { User } from '@prisma/client';
import { istMonth, thisMonth } from '../common/time.js';
import { PrismaService } from './prisma.service.js';

const LIMITS = { maxBillsPerMonth: 100, maxProducts: 500, maxEmployees: 2, maxStores: 1 };
const FLAGS = ['canUseAI', 'canUseMultiStore', 'canUseEInvoice', 'canUseLoyalty', 'canUseTally', 'canUseAdvancedReports', 'canUseMarketing', 'canUseBookings',
  'canUseWhatsApp', 'canUseRazorpay', 'canUseCustomDomain', 'canUseGstReturn', 'canUseMultiPayment', 'canViewAuditLogs', 'canUsePurchases'];
const flags = (on: string[]) => Object.fromEntries(FLAGS.map(f => [f, on.includes(f)]));
const STARTER = ['canUseEInvoice', 'canUseLoyalty', 'canUseAdvancedReports', 'canUseBookings', 'canUseWhatsApp', 'canUseRazorpay', 'canUseGstReturn', 'canUseMultiPayment', 'canViewAuditLogs', 'canUsePurchases'];

export const DEFAULT_PLANS = [
  { name: 'FREE', displayName: 'Free', price: 0, yearlyPrice: 0, color: '#64748b', description: 'Chhoti dukaan ke liye', features: { ...flags(['canUseGstReturn', 'canUsePurchases', 'canUseMultiPayment']), ...LIMITS } },
  { name: 'STARTER', displayName: 'Starter', price: 299, yearlyPrice: 2999, color: '#10b981', description: 'Badhti dukaan ke liye', features: { ...flags(STARTER), maxBillsPerMonth: 1000, maxProducts: 3000, maxEmployees: 5, maxStores: 1 } },
  { name: 'PRO', displayName: 'Pro', price: 799, yearlyPrice: 7999, color: '#3b82f6', badge: 'Popular', description: 'Sab features, kai dukaan', features: { ...flags(FLAGS.filter(f => f !== 'canUseCustomDomain')), maxBillsPerMonth: 10000, maxProducts: 20000, maxEmployees: 25, maxStores: 5 } },
  { name: 'ENTERPRISE', displayName: 'Enterprise', price: 1999, yearlyPrice: 19999, color: '#8b5cf6', description: 'Bade business ke liye', features: { ...flags(FLAGS), maxBillsPerMonth: 999999, maxProducts: 999999, maxEmployees: 999, maxStores: 99 } },
];

@Injectable()
export class PlanService {
  private cache = new Map<string, { at: number; value: any }>();
  constructor(private db: PrismaService) {}

  private async cached<T>(key: string, ms: number, load: () => Promise<T>): Promise<T> {
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < ms) return hit.value;
    const value = await load();
    this.cache.set(key, { at: Date.now(), value });
    return value;
  }
  clear() { this.cache.clear(); }

  async features(shop: User): Promise<Record<string, any>> {
    const name = this.expired(shop) ? 'FREE' : shop.planType;
    return this.cached(`plan:${name}`, 30000, async () => {
      const p = await this.db.plan.findUnique({ where: { name } });
      const base = DEFAULT_PLANS.find(x => x.name === name) ?? DEFAULT_PLANS[0];
      return { ...base.features, ...((p?.features as object) ?? {}) };
    });
  }
  expired(shop: User) { return !!shop.subscriptionExpiresAt && shop.subscriptionExpiresAt < new Date(); }

  inMaintenance() {
    return this.cached('maintenance', 10000, async () => (await this.db.platformSetting.findUnique({ where: { key: 'maintenance' } }))?.value === true);
  }

  billsThisMonth(shopId: string) {
    const [gte, lt] = istMonth(thisMonth());
    return this.db.invoice.count({ where: { adminId: shopId, createdAt: { gte, lt } } });
  }

  async assertCanBill(shop: User) {
    if (!shop.isSubscriptionActive) throw new ForbiddenException('Aapki dukaan ki service band hai. Support se baat karein.');
    if (this.expired(shop)) throw new ForbiddenException('Subscription expire ho gaya hai. Recharge karein.');
    const { maxBillsPerMonth } = await this.features(shop);
    if (await this.billsThisMonth(shop.id) >= maxBillsPerMonth) throw new ForbiddenException(`Is mahine ke ${maxBillsPerMonth} bill poore ho gaye. Plan upgrade karein.`);
  }
  async assertRoom(shop: User, limit: 'maxProducts' | 'maxEmployees' | 'maxStores', used: number, adding = 1) {
    const max = (await this.features(shop))[limit];
    if (used + adding > max) throw new ForbiddenException(`Aapke plan me ${max} ki limit hai. Plan upgrade karein.`);
  }
}
