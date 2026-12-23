import { ExecutionContext, Injectable, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { Audit, AuthGuard, Errors, PlainNumbers } from './core/http.js';
import { HealthController } from './core/health.controller.js';
import { NotifyService } from './core/notify.service.js';
import { PlanService } from './core/plan.service.js';
import { PrismaService } from './core/prisma.service.js';
import { RazorpayService } from './core/razorpay.service.js';
import { GstController, TallyController } from './office/gst.controller.js';
import { BooksController } from './office/books.controller.js';
import { OfficeController } from './office/office.controller.js';
import { AiController } from './platform/ai.controller.js';
import { JobsService } from './platform/jobs.service.js';
import { PlatformController } from './platform/platform.controller.js';
import { PushController, PushService } from './platform/push.controller.js';
import { SupportGateway, SupportService, TicketsController } from './platform/support.js';
import { BillingService } from './sales/billing.service.js';
import { CouponService } from './sales/coupon.service.js';
import { CustomersController } from './sales/customers.controller.js';
import { DocsController } from './sales/docs.controller.js';
import { DueService } from './sales/due.service.js';
import { InvoicesController } from './sales/invoices.controller.js';
import { LoyaltyService } from './sales/loyalty.service.js';
import { PaymentsController } from './sales/payments.controller.js';
import { AccountController, AuthController, AuthService } from './shop/auth.controller.js';
import { PasskeyController } from './shop/passkey.controller.js';
import { SettingsController } from './shop/settings.controller.js';
import { LocationsController, ProductsController } from './stock/products.controller.js';
import { PurchasesController } from './stock/purchases.controller.js';
import { StockService } from './stock/stock.service.js';
import { StoresController } from './stock/stores.controller.js';

/** Counts web requests; support chat messages have no HTTP response to put its headers on */
@Injectable()
class HttpThrottler extends ThrottlerGuard {
  protected async shouldSkip(ctx: ExecutionContext) { return ctx.getType() !== 'http'; }
}

@Module({
  imports: [
    JwtModule.registerAsync({ useFactory: () => ({ secret: process.env.JWT_SECRET }) }),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: Number(process.env.RATE_LIMIT || 600) }]),
    ScheduleModule.forRoot(),
  ],
  controllers: [
    HealthController, AuthController, PasskeyController, AccountController, SettingsController, ProductsController, LocationsController, PurchasesController, StoresController, InvoicesController, DocsController,
    CustomersController, PaymentsController, OfficeController, BooksController, GstController, TallyController, PlatformController, TicketsController, AiController, PushController,
  ],
  providers: [
    PrismaService, PlanService, NotifyService, RazorpayService, StockService, CouponService, LoyaltyService, BillingService, DueService, AuthService, SupportService, SupportGateway, PushService, JobsService, AuthGuard,
    { provide: APP_GUARD, useClass: HttpThrottler }, { provide: APP_GUARD, useExisting: AuthGuard },
    { provide: APP_INTERCEPTOR, useClass: PlainNumbers }, { provide: APP_INTERCEPTOR, useClass: Audit }, { provide: APP_FILTER, useClass: Errors },
  ],
})
export class AppModule {}
