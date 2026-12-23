import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { n, r2 } from '../common/num.js';
import { newPassword } from '../common/secrets.js';
import { dateOnly, istDate, istEnd, istStart, thisMonth } from '../common/time.js';
import { Feature, Me, MeParam, Perm, Roles, Zod, ZodPatch } from '../core/http.js';
import { PlanService } from '../core/plan.service.js';
import { PrismaService } from '../core/prisma.service.js';
import { AuthService, newPass } from '../shop/auth.controller.js';

const opt = (max = 200) => z.preprocess(v => (v === null || v === undefined || v === '' ? undefined : String(v).trim()), z.string().max(max).optional());
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'Date galat hai');

/** Everything an employee can be allowed to do. Shown as tick boxes in the Employees page. */
export const PERMISSIONS = ['canViewDashboard', 'canBill', 'canGiveDiscount', 'canEditRate', 'canViewInventory', 'canManageInventory', 'canViewCustomers', 'canViewOrders', 'canManageCoupons', 'canManagePurchases', 'canManageExpenses', 'canViewReports'];
const DEFAULT = ['canViewDashboard', 'canBill', 'canViewInventory', 'canViewCustomers'];
const perms = z.record(z.string(), z.boolean()).transform(p => Object.fromEntries(PERMISSIONS.map(k => [k, p[k] === true])));
const employeeIn = z.object({
  name: z.string().trim().min(1, 'Naam zaroori hai').max(100), mobile: z.string().trim().regex(/^[5-9]\d{9}$/, '10 digit mobile daalein'), designation: opt(), department: opt(), monthlySalary: z.coerce.number().min(0).max(1e8).default(0),
  joiningDate: opt(), address: opt(300), bankAccount: opt(60), panNumber: opt(10), password: z.preprocess(v => v || undefined, newPass.optional()), permissions: perms.optional(),
});

@Controller()
export class OfficeController {
  constructor(private db: PrismaService, private plans: PlanService, private auth: AuthService) {}

  // ── Expenses ──
  @Get('expenses') @Perm('canManageExpenses')
  expenses(@MeParam() me: Me, @Query('month') month?: string) {
    const m = /^\d{4}-\d{2}$/.test(month || '') ? month! : null;
    const next = m && (() => { const [y, k] = m.split('-').map(Number); return new Date(Date.UTC(y, k, 1)); })();
    return this.db.expense.findMany({ where: { adminId: me.shopId, ...(m && { date: { gte: dateOnly(`${m}-01`), lt: next! } }) }, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }], take: 2000 });
  }
  @Post('expenses') @Perm('canManageExpenses')
  async addExpense(@MeParam() me: Me, @Body(new Zod(z.object({ clientId: opt(80), title: z.string().trim().min(1).max(200), amount: z.coerce.number().positive().max(1e10), category: opt(60), date: opt() }))) b: any) {
    if (b.clientId) { const old = await this.db.expense.findUnique({ where: { adminId_clientId: { adminId: me.shopId, clientId: b.clientId } } }); if (old) return old; }
    return this.db.expense.create({ data: { adminId: me.shopId, clientId: b.clientId, title: b.title, amount: r2(b.amount), category: b.category, date: dateOnly(b.date ? ymd.parse(b.date) : istDate()) } });
  }
  @Delete('expenses/:id') @Perm('canManageExpenses')
  async dropExpense(@MeParam() me: Me, @Param('id') id: string) {
    const { count } = await this.db.expense.deleteMany({ where: { id, adminId: me.shopId } });
    if (!count) throw new NotFoundException('Kharcha nahi mila');
    return { message: 'Hata diya' };
  }

  // ── Employees ──
  @Get('employees/my-permissions') @Roles('ADMIN', 'EMPLOYEE')
  mine(@MeParam() me: Me) { return me.role === 'ADMIN' ? Object.fromEntries(PERMISSIONS.map(p => [p, true])) : me.perms; }
  @Get('employees/permission-list') @Roles('ADMIN') list() { return PERMISSIONS; }

  private view = (e: any) => { const { user, ...r } = e; return { ...r, user: { id: user.id, name: user.name, mobile: user.mobile } }; };
  @Get('employees') @Roles('ADMIN')
  async employees(@MeParam() me: Me) { return (await this.db.employee.findMany({ where: { adminId: me.shopId, isActive: true }, include: { user: true }, orderBy: { createdAt: 'asc' } })).map(this.view); }

  private data(b: Partial<z.infer<typeof employeeIn>>) {
    const { name: _n, mobile: _m, password: _p, joiningDate, ...rest } = b;
    return { ...rest, ...(joiningDate && { joiningDate: dateOnly(ymd.parse(joiningDate)) }) };
  }
  @Post('employees') @Roles('ADMIN')
  async hire(@MeParam() me: Me, @Body(new Zod(employeeIn)) b: z.infer<typeof employeeIn>) {
    await this.plans.assertRoom(me.shop, 'maxEmployees', await this.db.employee.count({ where: { adminId: me.shopId, isActive: true } }));
    if (await this.db.user.findUnique({ where: { mobile: b.mobile } })) throw new BadRequestException('Is mobile number ka login pehle se hai');
    const password = b.password ?? newPassword();
    const user = await this.db.user.create({
      data: { role: 'EMPLOYEE', mobile: b.mobile, name: b.name, adminId: me.shopId, passwordHash: await this.auth.hash(password), employee: { create: { ...this.data(b), adminId: me.shopId, permissions: b.permissions ?? Object.fromEntries(PERMISSIONS.map(p => [p, DEFAULT.includes(p)])) } } },
      include: { employee: true },
    });
    return { ...this.view({ ...user.employee!, user }), tempPassword: password };
  }
  private async employee(me: Me, id: string) {
    const e = await this.db.employee.findFirst({ where: { id, adminId: me.shopId } });
    if (!e) throw new NotFoundException('Employee nahi mila');
    return e;
  }
  @Put('employees/:id') @Roles('ADMIN')
  async edit(@MeParam() me: Me, @Param('id') id: string, @Body() raw: Record<string, unknown>) {
    const b = new ZodPatch(employeeIn.partial()).transform(raw) as Partial<z.infer<typeof employeeIn>>;
    const e = await this.employee(me, id);
    const passwordHash = b.password && await this.auth.hash(b.password);
    await this.db.$transaction([this.db.employee.update({ where: { id }, data: this.data(b) }), this.db.user.update({ where: { id: e.userId }, data: { ...(b.name && { name: b.name }), ...(b.mobile && { mobile: b.mobile }), ...(passwordHash && { passwordHash, sessions: { deleteMany: {} }, passkeys: { deleteMany: {} } }) } })]);
    return this.view(await this.db.employee.findUniqueOrThrow({ where: { id }, include: { user: true } }));
  }
  @Delete('employees/:id') @Roles('ADMIN')
  async leave(@MeParam() me: Me, @Param('id') id: string) {
    const e = await this.employee(me, id);
    await this.db.employee.update({ where: { id }, data: { isActive: false } });
    // Login ends now; the number becomes free for a new account
    const u = await this.db.user.findUniqueOrThrow({ where: { id: e.userId } });
    await this.db.user.update({ where: { id: e.userId }, data: { isActive: false, mobile: `${u.mobile}#${u.id.slice(0, 8)}`, sessions: { deleteMany: {} }, passkeys: { deleteMany: {} } } });
    return { message: 'Employee hata diya, login band' };
  }

  @Get('employees/attendance/daily') @Roles('ADMIN')
  async daily(@MeParam() me: Me, @Query('date') date?: string) {
    const d = dateOnly(date && ymd.safeParse(date).success ? date : istDate());
    const rows = await this.db.employee.findMany({ where: { adminId: me.shopId, isActive: true }, include: { user: true, attendance: { where: { date: d } } }, orderBy: { createdAt: 'asc' } });
    return rows.map(e => ({ employeeId: e.id, name: e.user.name, designation: e.designation, mobile: e.user.mobile, attendance: e.attendance[0] ?? null }));
  }
  @Post('employees/attendance/bulk') @Roles('ADMIN')
  async mark(@MeParam() me: Me, @Body(new Zod(z.object({ entries: z.array(z.object({ employeeId: z.string(), date: ymd, status: z.enum(['PRESENT', 'ABSENT', 'HALF_DAY', 'LEAVE', 'HOLIDAY']) })).min(1).max(1000) }))) b: any) {
    const mine = new Set((await this.db.employee.findMany({ where: { adminId: me.shopId }, select: { id: true } })).map(e => e.id));
    if (b.entries.some((e: any) => !mine.has(e.employeeId))) throw new NotFoundException('Employee nahi mila');
    if (b.entries.some((e: any) => e.date.slice(0, 10) > istDate())) throw new BadRequestException('Aage ki date ki attendance nahi lag sakti');
    await this.db.$transaction(b.entries.map((e: any) => this.db.attendance.upsert({ where: { employeeId_date: { employeeId: e.employeeId, date: dateOnly(e.date) } }, create: { employeeId: e.employeeId, date: dateOnly(e.date), status: e.status }, update: { status: e.status } })));
    return { message: `${b.entries.length} attendance save hui` };
  }

  @Get('employees/salary/monthly') @Roles('ADMIN')
  async salaries(@MeParam() me: Me, @Query('month') month: string, @Query('year') year: string) {
    const rows = await this.db.salarySlip.findMany({ where: { month: Number(month) || 0, year: Number(year) || 0, employee: { adminId: me.shopId } }, include: { employee: { include: { user: true } } } });
    return rows.map(s => ({ ...s, employee: this.view(s.employee) }));
  }
  @Post('employees/salary/generate') @Roles('ADMIN')
  async generate(@MeParam() me: Me, @Body(new Zod(z.object({ employeeId: z.string(), month: z.coerce.number().int().min(1).max(12), year: z.coerce.number().int().min(2020).max(2100), overtimeHrs: z.coerce.number().min(0).max(400).default(0), overtimeRate: z.coerce.number().min(1).max(3).default(2), bonus: z.coerce.number().min(0).default(0), deductions: z.coerce.number().min(0).default(0), advanceDeducted: z.coerce.number().min(0).default(0), remarks: opt() }))) b: any) {
    const e = await this.db.employee.findFirst({ where: { id: b.employeeId, adminId: me.shopId }, include: { user: true } });
    if (!e) throw new NotFoundException('Employee nahi mila');
    if (`${b.year}-${String(b.month).padStart(2, '0')}` > thisMonth()) throw new BadRequestException('Aage ke mahine ki salary nahi ban sakti');
    const old = await this.db.salarySlip.findUnique({ where: { employeeId_month_year: { employeeId: e.id, month: b.month, year: b.year } } });
    if (old?.isPaid) throw new BadRequestException('Is mahine ki salary de di gayi hai');
    const from = new Date(Date.UTC(b.year, b.month - 1, 1)), to = new Date(Date.UTC(b.year, b.month, 1));
    const daysInMonth = Math.round((to.getTime() - from.getTime()) / 86400000);
    // Someone who joined on the 20th is paid from the 20th
    const daysNotJoined = e.joiningDate && e.joiningDate > from ? Math.round((e.joiningDate.getTime() - from.getTime()) / 86400000) : 0;
    if (daysNotJoined >= daysInMonth) throw new BadRequestException('Is mahine tak employee ne join nahi kiya tha');
    const att = await this.db.attendance.findMany({ where: { employeeId: e.id, date: { gte: e.joiningDate && e.joiningDate > from ? e.joiningDate : from, lt: to } } });
    if (!att.length) throw new BadRequestException('Pehle is mahine ki attendance lagayein');
    const count = (s: string) => att.filter(a => a.status === s).length;
    // Paid: present, leave and holiday in full, half days half. A day nobody marked is not cut; the owner sees the counts on the slip.
    const daysAbsent = count('ABSENT'), halfDays = count('HALF_DAY'), daysPresent = count('PRESENT');
    const salary = n(e.monthlySalary), perDay = salary / daysInMonth;
    const basicPay = r2(Math.max(0, salary - perDay * (daysNotJoined + daysAbsent + halfDays / 2)));
    // Code on Wages s.14: overtime at not less than twice the normal rate
    const overtimePay = r2(perDay / 8 * b.overtimeHrs * b.overtimeRate), grossSalary = r2(basicPay + overtimePay + b.bonus), netPayable = r2(grossSalary - b.deductions - b.advanceDeducted);
    if (netPayable < 0) throw new BadRequestException('Katauti salary se zyada hai');
    const data = { daysInMonth, daysNotJoined, daysPresent, halfDays, daysAbsent, overtimeHrs: b.overtimeHrs, basicPay, overtimePay, bonus: b.bonus, grossSalary, deductions: b.deductions, advanceDeducted: b.advanceDeducted, netPayable, remarks: b.remarks ?? null };
    const slip = await this.db.salarySlip.upsert({ where: { employeeId_month_year: { employeeId: e.id, month: b.month, year: b.year } }, create: { employeeId: e.id, month: b.month, year: b.year, ...data }, update: data });
    return { ...slip, employeeName: e.user.name };
  }
  @Put('employees/salary/:id/pay') @Roles('ADMIN')
  async paySalary(@MeParam() me: Me, @Param('id') id: string, @Body(new Zod(z.object({ paymentMode: opt(20) }))) b: { paymentMode?: string }) {
    const { count } = await this.db.salarySlip.updateMany({ where: { id, isPaid: false, employee: { adminId: me.shopId } }, data: { isPaid: true, paidAt: new Date(), paymentMode: b.paymentMode || 'CASH' } });
    if (!count) throw new NotFoundException('Slip nahi mili ya pehle hi paid hai');
    return { message: 'Salary paid' };
  }

  // ── Audit log, notifications ──
  @Get('audit/logs') @Roles('ADMIN', 'SUPERADMIN') @Feature('canViewAuditLogs')
  async audit(@MeParam() me: Me, @Query() q: Record<string, string>) {
    if (me.user.saRole) throw new ForbiddenException('Aapke role me iski permission nahi hai');
    const limit = Math.min(Number(q.limit) || 50, 200), page = Math.max(Number(q.page) || 1, 1), from = q.fromDate, to = q.toDate;
    const where = { ...(me.role === 'ADMIN' && { adminId: me.shopId }), ...(q.entity && { entity: { contains: q.entity, mode: 'insensitive' as const } }), ...(q.action && { action: { contains: q.action, mode: 'insensitive' as const } }), ...((from || to) && { createdAt: { ...(from && { gte: istStart(from) }), ...(to && { lt: istEnd(to) }) } }) };
    const [total, logs] = await Promise.all([this.db.auditLog.count({ where }), this.db.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, take: limit, skip: (page - 1) * limit })]);
    return { logs, total, pages: Math.max(1, Math.ceil(total / limit)) };
  }
  @Get('notifications/unread') @Roles('ADMIN', 'EMPLOYEE')
  async unread(@MeParam() me: Me) {
    if (me.role === 'EMPLOYEE') return { notifications: [], count: 0 };
    const [count, notifications] = await Promise.all([this.db.notification.count({ where: { adminId: me.shopId, isRead: false } }), this.db.notification.findMany({ where: { adminId: me.shopId, isRead: false }, orderBy: { createdAt: 'desc' }, take: 20 })]);
    return { notifications, count };
  }
  @Put('notifications/read-all') @Roles('ADMIN')
  async readAll(@MeParam() me: Me) { await this.db.notification.updateMany({ where: { adminId: me.shopId, isRead: false }, data: { isRead: true } }); return { message: 'ok' }; }
  @Put('notifications/:id/read') @Roles('ADMIN')
  async read(@MeParam() me: Me, @Param('id') id: string) { const { count } = await this.db.notification.updateMany({ where: { id, adminId: me.shopId }, data: { isRead: true } }); if (!count) throw new NotFoundException('Notification nahi mila'); return { message: 'ok' }; }
}
