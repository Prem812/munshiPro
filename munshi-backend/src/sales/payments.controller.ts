import { BadRequestException, Body, Controller, Get, HttpCode, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { n, r2 } from '../common/num.js';
import { addDays } from '../common/time.js';
import { Me, MeParam, Perm, Roles, Zod } from '../core/http.js';
import { PlanService } from '../core/plan.service.js';
import { PrismaService, Tx } from '../core/prisma.service.js';
import { RazorpayService } from '../core/razorpay.service.js';
import { BillingService } from './billing.service.js';

const proof = z.object({ razorpayOrderId: z.string(), razorpayPaymentId: z.string(), razorpaySignature: z.string() });
const everyone = ['ADMIN', 'EMPLOYEE', 'CUSTOMER'] as const;

@Controller()
export class PaymentsController {
  constructor(private db: PrismaService, private rzp: RazorpayService, private billing: BillingService, private plans: PlanService) {}

  /** The shop whose account the money goes to. A customer may name only a shop they belong to. */
  private async shopOf(me: Me, adminId?: string) {
    if (me.role !== 'CUSTOMER') return me.shopId;
    const p = await this.db.party.findFirst({ where: { userId: me.id, ...(adminId && { adminId }) }, orderBy: { createdAt: 'asc' } });
    if (!p) throw new NotFoundException('Dukaan nahi mili');
    return p.adminId;
  }
  @Get('payments/razorpay-key') @Roles(...everyone) @Perm('canBill')
  async key(@MeParam() me: Me, @Query('adminId') adminId?: string) { return { keyId: (await this.rzp.shopKeys(await this.shopOf(me, adminId))).id }; }
  @Get('payments/upi-qr') @Roles(...everyone) @Perm('canBill')
  async upi(@MeParam() me: Me, @Query('adminId') adminId?: string) {
    const shopId = await this.shopOf(me, adminId);
    const [c, s] = await Promise.all([this.db.shopConfig.findUnique({ where: { adminId: shopId } }), this.db.user.findUniqueOrThrow({ where: { id: shopId } })]);
    if (!c?.upiId) throw new NotFoundException('UPI ID set nahi hai');
    return { upiId: c.upiId, firmName: s.firmName, upiLink: upiLink(c.upiId, s.firmName) };
  }

  @Post('payments/create-temp-order') @HttpCode(200) @Perm('canBill')
  async forNewBill(@MeParam() me: Me, @Body(new Zod(z.object({ amount: z.coerce.number().min(1) }))) b: { amount: number }) {
    await this.plans.assertCanBill(me.shop);
    return this.rzp.createOrder(me.shopId, await this.rzp.shopKeys(me.shopId), r2(b.amount), 'BILL', null);
  }

  private async invoice(me: Me, id: string) {
    const i = await this.db.invoice.findFirst({ where: { id, ...(me.role === 'CUSTOMER' ? { party: { userId: me.id } } : { adminId: me.shopId }) } });
    if (!i) throw new NotFoundException('Bill nahi mila');
    return i;
  }
  @Post('payments/invoice/:id/create-order') @HttpCode(200) @Roles(...everyone) @Perm('canBill')
  async forInvoice(@MeParam() me: Me, @Param('id') id: string) {
    const i = await this.invoice(me, id);
    if (n(i.dueAmount) <= 0) throw new BadRequestException('Is bill par kuch baaki nahi hai');
    return this.rzp.createOrder(i.adminId, await this.rzp.shopKeys(i.adminId), n(i.dueAmount), 'INVOICE', i.id);
  }
  @Post('payments/invoice/:id/upi-qr') @HttpCode(200) @Roles(...everyone) @Perm('canBill')
  async qr(@MeParam() me: Me, @Param('id') id: string) {
    const i = await this.invoice(me, id);
    if (n(i.dueAmount) <= 0) throw new BadRequestException('Is bill par kuch baaki nahi hai');
    return this.rzp.qr(i.adminId, n(i.dueAmount), i.partyName, i.invoiceNumber, i.id);
  }
  /** Gateway money onto a bill. More than is due (paid in cash meanwhile) is reported to the owner. */
  private async receive(tx: Tx, me: Me, invoiceId: string, paid: number, paymentId: string) {
    const inv = await tx.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
    const use = Math.min(n(inv.dueAmount), paid);
    if (use > 0) await this.billing.pay(me, invoiceId, { amount: use, mode: 'RAZORPAY', referenceNo: paymentId, gatewayId: paymentId }, tx);
    if (paid > use) await tx.notification.create({ data: { adminId: me.shopId, type: 'BILL_CHECK', title: 'Zyada payment mila', message: `${inv.invoiceNumber}: ₹${r2(paid - use)} zyada online aaya, lautana hai` } });
  }

  @Get('payments/invoice/:id/status') @Roles(...everyone) @Perm('canBill')
  async status(@MeParam() me: Me, @Param('id') id: string) { let i = await this.invoice(me, id);
    for (const p of await this.rzp.paidQrs(i.adminId, i.id)) {
      const shop = await this.db.user.findUniqueOrThrow({ where: { id: i.adminId } });
      await this.db.atomic(async tx => {
        // Two screens may ask at the same moment: only one of them claims the payment
        const { count } = await tx.paymentOrder.updateMany({ where: { id: p.id, status: 'CREATED' }, data: { status: 'PAID', gatewayPaymentId: p.paymentId } });
        if (count) await this.receive(tx, { ...me, shopId: i.adminId, shop }, i.id, p.amount, p.paymentId);
      });
      i = await this.invoice(me, id);
    }
    return { paymentStatus: i.paymentStatus, dueAmount: i.dueAmount }; }

  @Post('payments/invoice/verify') @HttpCode(200) @Roles(...everyone) @Perm('canBill')
  async verifyInvoice(@MeParam() me: Me, @Body(new Zod(proof)) b: z.infer<typeof proof>) {
    const order = await this.db.paymentOrder.findUnique({ where: { gatewayOrderId: b.razorpayOrderId } });
    if (!order?.refId) throw new NotFoundException('Payment order nahi mila');
    const inv = await this.invoice(me, order.refId);
    const keys = await this.rzp.shopKeys(inv.adminId), shop = await this.db.user.findUniqueOrThrow({ where: { id: inv.adminId } });
    return this.db.atomic(async tx => {
      const got = await this.rzp.confirm(tx, keys, inv.adminId, ['INVOICE'], { orderId: b.razorpayOrderId, paymentId: b.razorpayPaymentId, signature: b.razorpaySignature });
      await this.receive(tx, { ...me, shopId: inv.adminId, shop }, inv.id, got.paid, b.razorpayPaymentId);
      return { success: true, message: 'Payment mil gaya' };
    });
  }

  // ── A customer paying for an online order ──
  private async order(me: Me, id: string) {
    const o = await this.db.customerOrder.findFirst({ where: { id, status: 'PENDING', party: { userId: me.id } } });
    if (!o) throw new NotFoundException('Order nahi mila');
    if (o.gatewayPaid) throw new BadRequestException('Payment ho chuka hai');
    return o;
  }
  @Post('payments/order/:id/create-order') @HttpCode(200) @Roles('CUSTOMER')
  async forOrder(@MeParam() me: Me, @Param('id') id: string) { const o = await this.order(me, id); return this.rzp.createOrder(o.adminId, await this.rzp.shopKeys(o.adminId), n(o.totalAmount), 'ORDER', o.id); }
  @Post('payments/order/:id/upi-qr') @HttpCode(200) @Roles('CUSTOMER')
  async orderQr(@MeParam() me: Me, @Param('id') id: string) { const o = await this.order(me, id); return this.rzp.qr(o.adminId, n(o.totalAmount), me.name, o.id); }
  @Post('payments/order/verify') @HttpCode(200) @Roles('CUSTOMER')
  async verifyOrder(@MeParam() me: Me, @Body(new Zod(proof)) b: z.infer<typeof proof>) {
    const p = await this.db.paymentOrder.findUnique({ where: { gatewayOrderId: b.razorpayOrderId } });
    const o = await this.order(me, p?.refId ?? '');
    const keys = await this.rzp.shopKeys(o.adminId);
    await this.db.atomic(async tx => {
      const got = await this.rzp.confirm(tx, keys, o.adminId, ['ORDER'], { orderId: b.razorpayOrderId, paymentId: b.razorpayPaymentId, signature: b.razorpaySignature });
      await tx.customerOrder.update({ where: { id: o.id }, data: { gatewayPaid: true, paidAmount: got.paid, transactionId: b.razorpayPaymentId, paymentMode: 'RAZORPAY' } });
    });
    return { success: true, message: 'Payment mil gaya' };
  }

  // ── The shop paying for its munshiPro plan ──
  private async planCoupon(code?: string) {
    if (!code) return 0;
    const c = await this.db.coupon.findFirst({ where: { adminId: null, code: code.trim().toUpperCase(), isActive: true, validFrom: { lte: new Date() }, validUntil: { gt: new Date() }, discountType: 'PERCENTAGE' } });
    if (!c || (c.usageLimit !== null && c.usageCount >= c.usageLimit)) throw new BadRequestException('Coupon nahi mila ya expire ho gaya');
    return Math.min(100, n(c.discountValue));
  }
  @Post('coupons/validate-subscription') @HttpCode(200) @Roles('ADMIN')
  async checkPlanCoupon(@Body(new Zod(z.object({ code: z.string().min(1) }))) b: { code: string }) { const discount = await this.planCoupon(b.code); return { valid: true, discount, message: `${discount}% ki chhoot lagegi` }; }

  @Post('payments/razorpay/order') @HttpCode(200) @Roles('ADMIN')
  async planOrder(@MeParam() me: Me, @Body(new Zod(z.object({ planType: z.string(), billingMode: z.enum(['monthly', 'yearly']).default('monthly'), couponCode: z.string().optional() }))) b: { planType: string; billingMode: string; couponCode?: string }) {
    const plan = await this.db.plan.findFirst({ where: { name: b.planType, isActive: true } });
    const price = n(b.billingMode === 'yearly' ? plan?.yearlyPrice : plan?.price);
    if (!plan || price <= 0) throw new NotFoundException('Plan nahi mila');
    const off = await this.planCoupon(b.couponCode);
    return this.rzp.createOrder(me.shopId, this.rzp.platformKeys(), r2(price * (1 - off / 100)), 'PLAN', plan.id, { plan: plan.name, billingMode: b.billingMode, coupon: b.couponCode?.toUpperCase() ?? null });
  }
  @Post('payments/razorpay/verify') @HttpCode(200) @Roles('ADMIN')
  async planPaid(@MeParam() me: Me, @Body(new Zod(z.object({ razorpay_order_id: z.string(), razorpay_payment_id: z.string(), razorpay_signature: z.string() }))) b: any) {
    const keys = this.rzp.platformKeys();
    const until = await this.db.atomic(async tx => {
      const got = await this.rzp.confirm(tx, keys, me.shopId, ['PLAN'], { orderId: b.razorpay_order_id, paymentId: b.razorpay_payment_id, signature: b.razorpay_signature });
      const { plan, billingMode, coupon } = got.meta as any;
      const u = await tx.user.findUniqueOrThrow({ where: { id: me.shopId } }), now = new Date();
      // Renewing the same plan early keeps the days that are left
      const from = u.planType === plan && u.subscriptionExpiresAt && u.subscriptionExpiresAt > now ? u.subscriptionExpiresAt : now;
      const end = addDays(from, billingMode === 'yearly' ? 365 : 30);
      await tx.user.update({ where: { id: u.id }, data: { planType: plan, isSubscriptionActive: true, subscriptionExpiresAt: end } });
      if (coupon) await tx.coupon.updateMany({ where: { adminId: null, code: coupon }, data: { usageCount: { increment: 1 } } });
      return end;
    });
    return { success: true, message: 'Plan chalu ho gaya! 🎉', subscriptionExpiresAt: until };
  }
}
export const upiLink = (pa: string, pn?: string | null) => `upi://pay?${new URLSearchParams({ pa, pn: pn || 'Store', cu: 'INR' })}`;
