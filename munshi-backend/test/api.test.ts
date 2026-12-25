// Runs the built server against a real, empty PostgreSQL database:
//   TEST_DATABASE_URL=postgresql://user:pass@localhost:5432/munshi_test npm test
// The database is WIPED. Without TEST_DATABASE_URL this file is skipped.
import { CHECKS } from '../dist/common/checks.js';
import { ChildProcess, execFileSync, spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import pg from 'pg';
import { io } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const DB = process.env.TEST_DATABASE_URL, PORT = 3999, URL_ = `http://127.0.0.1:${PORT}`, root = path.resolve(import.meta.dirname, '..');
const env = { ...process.env, DATABASE_URL: DB, PORT: String(PORT), JWT_SECRET: 'test'.repeat(10), APP_SECRET: 'secret'.repeat(8), SUPERADMIN_MOBILE: '9000000001', SUPERADMIN_PASSWORD: 'super1234', RATE_LIMIT: '100000', JOBS: 'off', NODE_ENV: 'test', TWILIO_ACCOUNT_SID: '', SMTP_USER: '', RAZORPAY_KEY_ID: 'rzp_test', RAZORPAY_KEY_SECRET: 'plat-secret', RAZORPAY_API: 'http://127.0.0.1:3998', TRUST_PROXY: '1' };
let server: ChildProcess, sql: pg.Client, qrPaid = false;
/** Answers like Razorpay for the few calls we make */
const gateway = http.createServer((q, r) => {
  const say = (d: object) => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(d)); };
  if (q.url === '/orders') return say({ id: `order_${Date.now()}` });
  if (q.url === '/payments/qr_codes') return say({ id: 'qr_1', image_url: 'https://x/qr.png' });
  return say({ items: qrPaid ? [{ id: 'pay_qr', status: 'captured', amount: 10000 }] : [] });
});

const call = async (token: string, method: string, url: string, body?: unknown, headers = {}) => {
  const r = await fetch(URL_ + url, { method, headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); let d: any = t; try { d = JSON.parse(t); } catch { /* not JSON */ }
  return { s: r.status, d, h: r.headers };
};
const ok = async (token: string, method: string, url: string, body?: unknown) => { const r = await call(token, method, url, body); if (r.s >= 300) throw new Error(`${method} ${url} ${r.s} ${JSON.stringify(r.d)}`); return r.d; };
const no = async (status: number, ...a: Parameters<typeof call>) => { const r = await call(...a); expect([r.s, r.d.message]).toEqual([status, expect.any(String)]); return r.d.message as string; };
const login = async (mobile: string, password: string) => (await ok('', 'POST', '/auth/login', { mobile, password })).access_token as string;
const day = (n: number) => new Date(Date.now() + n * 86400000 + 330 * 60000).toISOString().slice(0, 10);
let sa: string, A: string, B: string, E: string;
const buyer = { customerMobile: '9876543210', customerName: 'Ramesh', customerState: 'Madhya Pradesh' };
const product = (o: object) => ok(A, 'POST', '/products', { unit: 'PCS', purchasePrice: 80, basePrice: 100, gstRate: 18, ...o });
const bill = (items: object[], o: object = {}) => ({ ...buyer, items, fullPayment: true, paymentMode: 'CASH', ...o });
const stockOf = async (id: string) => (await ok(A, 'GET', '/products')).find((p: any) => p.id === id).stock;

describe.skipIf(!DB)('server', () => {
  beforeAll(async () => {
    sql = new pg.Client({ connectionString: DB }); await sql.connect();
    if (!/test/.test(new URL(DB!).pathname)) throw new Error('Database name must contain "test": it gets wiped');
    await sql.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
    execFileSync('node', ['dist/scripts/migrate.js'], { cwd: root, env }); execFileSync('node', ['dist/scripts/seed.js'], { cwd: root, env });
    gateway.listen(3998);
    server = spawn('node', ['dist/main.js'], { cwd: root, env, stdio: ['ignore', 'inherit', 'inherit'] });
    for (let i = 0; i < 60; i++) { try { if ((await fetch(`${URL_}/health`)).ok) break; } catch { /* starting */ } await new Promise(r => setTimeout(r, 250)); }
    sa = await login('9000000001', 'super1234');
    for (const [m, f] of [['9111111111', 'AAA'], ['9222222222', 'BBB']]) await ok(sa, 'POST', '/users/admin', { mobile: m, password: 'first1234', firmPrefix: f, name: f });
    A = await login('9111111111', 'first1234'); B = await login('9222222222', 'first1234');
    await no(403, A, 'GET', '/products');    // nothing before the first password change
    for (const [t, f] of [[A, 'Shop A'], [B, 'Shop B']]) await ok(t, 'PUT', '/users/admin/onboarding', { newPassword: 'owner1234', name: 'Owner', firmName: f, gstin: '23AAPFU0939F1Z3' });
    E = '';
  });
  afterAll(async () => { server?.kill(); gateway.close(); await sql?.end(); });

  it('login: wrong password, lock after 5, logout ends the token', async () => {
    await no(401, '', 'GET', '/products'); await no(401, 'rubbish', 'GET', '/products');
    const t = await login('9222222222', 'owner1234');
    await ok(t, 'POST', '/auth/logout'); await no(401, t, 'GET', '/auth/session');
    for (let i = 0; i < 5; i++) await no(401, '', 'POST', '/auth/login', { mobile: '9222222222', password: 'x' });
    await no(429, '', 'POST', '/auth/login', { mobile: '9222222222', password: 'owner1234' });
    await sql.query(`UPDATE "User" SET "lockedUntil" = NULL WHERE mobile = '9222222222'`);
  });

  it('bill: total, number, stock, and the same bill sent twice', async () => {
    const p = await product({ name: 'Sugar', stock: 10, sku: 'SUG', hsnCode: '1701' });
    const body = bill([{ productId: p.id, quantity: 2 }], { clientId: 'c-1', discount: 36 });
    const [x, y] = await Promise.all([ok(A, 'POST', '/invoices', body), ok(A, 'POST', '/invoices', body)]);
    expect(x.invoice.id).toBe(y.invoice.id);
    expect([x.duplicate, y.duplicate].sort()).toEqual([false, true]);
    expect(x.invoice).toMatchObject({ grandTotal: 200, discount: 36, totalTaxable: 169.49, dueAmount: 0, paymentStatus: 'PAID', partyName: 'Ramesh' });
    expect(x.invoice.invoiceNumber).toMatch(/^AAA\d{4}-0001$/);
    expect(await stockOf(p.id)).toBe(8);
  });

  it('two counters cannot sell the same last pieces, numbers have no gap', async () => {
    const p = await product({ name: 'Last', stock: 5 });
    const r = await Promise.all(Array.from({ length: 12 }, () => call(A, 'POST', '/invoices', bill([{ productId: p.id, quantity: 1 }]))));
    expect(r.filter(x => x.s === 201).length).toBe(5); expect(r.filter(x => x.s === 400).length).toBe(7);
    expect(await stockOf(p.id)).toBe(0);
    const nums = (await ok(A, 'GET', '/invoices')).map((i: any) => Number(i.invoiceNumber.split('-')[1])).sort((a: number, b: number) => a - b);
    expect(nums).toEqual(nums.map((_: number, i: number) => i + 1));
  });

  it('split payment, udhaar, paying later', async () => {
    const p = await product({ name: 'Rice', stock: 50, gstRate: 0 });
    const { invoice } = await ok(A, 'POST', '/invoices', bill([{ productId: p.id, quantity: 10 }], { fullPayment: false, payments: [{ mode: 'CASH', amount: 300 }, { mode: 'UPI', amount: 200, referenceNo: 'U1' }] }));
    expect(invoice).toMatchObject({ grandTotal: 1000, paidAmount: 500, dueAmount: 500, paymentStatus: 'PARTIAL' });
    expect(invoice.payments.map((x: any) => [x.mode, x.amount])).toEqual([['CASH', 300], ['UPI', 200]]);
    await no(400, A, 'POST', `/invoices/${invoice.id}/pay`, { amount: 501 });
    const two = await Promise.all([1, 2].map(() => call(A, 'POST', `/invoices/${invoice.id}/pay`, { amount: 300, paymentMode: 'UPI' })));
    expect(two.map(r => r.s).sort()).toEqual([201, 400]);
    const dues = await ok(A, 'GET', '/dues'); expect(dues.total).toBe(200); expect(dues.customers[0].link).toContain('wa.me/919876543210');
    await ok(A, 'POST', `/dues/${dues.customers[0].customerId}/pay`, { amount: 200 });
    expect((await ok(A, 'GET', '/dues')).total).toBe(0);
    await no(400, A, 'POST', '/invoices', bill([{ productId: p.id, quantity: 1 }], { fullPayment: false, payments: [{ mode: 'CASH', amount: 300 }] }));
  });

  it('batches: first expiry sells first, expired never, a return goes back to its batch', async () => {
    const p = await product({ name: 'Curd', gstRate: 5 });
    const put = (batchNo: string, d: number, qty: number) => ok(A, 'POST', `/products/${p.id}/stock-in`, { type: 'PURCHASE_INWARD', qty, batchNo, expiryDate: day(d), unitCost: 80 });
    await put('LATE', 60, 5); await put('SOON', 5, 3); await put('OLD', -1, 4);
    const v = (await ok(A, 'GET', '/products')).find((x: any) => x.id === p.id);
    expect(v).toMatchObject({ stock: 12, sellableStock: 8 }); expect(v.additionalInfo['Batch No']).toBe('SOON');
    expect(await no(400, A, 'POST', '/invoices', bill([{ productId: p.id, quantity: 9 }]))).toContain('expire');
    const { invoice } = await ok(A, 'POST', '/invoices', bill([{ productId: p.id, quantity: 5 }]));
    expect(invoice.items[0].batches.map((b: any) => [b.batchNo, b.qty])).toEqual([['SOON', 3], ['LATE', 2]]);
    await ok(A, 'POST', `/invoices/${invoice.id}/return`, { items: [{ itemId: invoice.items[0].id, qty: 3 }] });
    const b = (await ok(A, 'GET', '/products')).find((x: any) => x.id === p.id).batches;
    expect(Object.fromEntries(b.map((x: any) => [x.batchNo, x.quantity]))).toEqual({ OLD: 4, SOON: 1, LATE: 5 });
  });

  it('credit note: udhaar first, then refund; full return closes to zero', async () => {
    const p = await product({ name: 'Soap', stock: 20, basePrice: 33.33 });
    const { invoice: i } = await ok(A, 'POST', '/invoices', bill([{ productId: p.id, quantity: 3 }], { fullPayment: false, payments: [{ mode: 'CASH', amount: 100 }] }));
    expect(i).toMatchObject({ grandTotal: 118, roundOff: 0.01, dueAmount: 18 });
    const it0 = i.items[0].id, r1 = await ok(A, 'POST', `/invoices/${i.id}/return`, { clientId: 'r1', items: [{ itemId: it0, qty: 1 }] });
    expect(r1.creditNote).toMatchObject({ total: 39.33, dueReduced: 18, refunded: 21.33 });
    expect((await ok(A, 'POST', `/invoices/${i.id}/return`, { clientId: 'r1', items: [{ itemId: it0, qty: 1 }] })).creditNote.number).toBe(r1.creditNote.number);
    await no(400, A, 'POST', `/invoices/${i.id}/return`, { items: [{ itemId: it0, qty: 3 }] });
    await ok(A, 'POST', `/invoices/${i.id}/return`, { items: [{ itemId: it0, qty: 2 }] });
    expect(await ok(A, 'GET', `/invoices/${i.id}`)).toMatchObject({ returnedAmount: 118, refundedAmount: 100, dueAmount: 0 });
    expect(await stockOf(p.id)).toBe(20);
  });

  it('employee: only what is allowed, on the server', async () => {
    const p = await product({ name: 'Oil', stock: 30 });
    const e = await ok(A, 'POST', '/employees', { name: 'Suresh', mobile: '9333333333', monthlySalary: 31000, password: 'worker1234' });
    E = await login('9333333333', 'worker1234');
    expect(JSON.stringify(await ok(E, 'GET', '/products'))).not.toContain('purchasePrice');
    await ok(E, 'POST', '/invoices', bill([{ productId: p.id, quantity: 1 }]));
    await no(403, E, 'POST', '/invoices', bill([{ productId: p.id, quantity: 1, rate: 1 }]));
    await no(403, E, 'POST', '/invoices', bill([{ productId: p.id, quantity: 1 }], { discount: 10 }));
    for (const [m, u] of [['GET', '/settings'], ['GET', '/employees'], ['GET', '/purchases'], ['GET', '/products/valuation'], ['GET', '/backup/export'], ['DELETE', `/products/${p.id}`], ['GET', '/users/admins'], ['GET', '/expenses']]) await no(403, E, m, u);
    // A bill made offline is kept, and the owner is told about the rate
    const late = await ok(E, 'POST', '/invoices', bill([{ productId: p.id, quantity: 1, rate: 90 }], { clientId: 'off1', billDate: new Date(Date.now() - 3600000).toISOString() }));
    expect(new Date(late.invoice.date).getTime()).toBeLessThan(Date.now() - 3500000);
    expect((await ok(A, 'GET', '/notifications/unread')).notifications.some((x: any) => x.message.includes('Oil'))).toBe(true);
    await ok(A, 'PUT', `/employees/${e.id}`, { permissions: { canBill: true, canEditRate: true } });
    await ok(E, 'POST', '/invoices', bill([{ productId: p.id, quantity: 1, rate: 95 }]));
    const [y, m] = day(0).split('-').map(Number);
    await ok(A, 'POST', '/employees/attendance/bulk', { entries: [{ employeeId: e.id, date: `${y}-${String(m).padStart(2, '0')}-01`, status: 'ABSENT' }] });
    const slip = await ok(A, 'POST', '/employees/salary/generate', { employeeId: e.id, month: m, year: y, bonus: 100 });
    const dim = new Date(Date.UTC(y, m, 0)).getUTCDate(); expect(slip.netPayable).toBeCloseTo(31000 - 31000 / dim + 100, 1);
    await ok(A, 'DELETE', `/employees/${e.id}`); await no(401, E, 'GET', '/products');
  });

  it('shops never reach each other', async () => {
    const p = await product({ name: 'Secret', stock: 5 }); const { invoice: i } = await ok(A, 'POST', '/invoices', bill([{ productId: p.id, quantity: 1 }]));
    expect(await ok(B, 'GET', '/products')).toEqual([]);
    await no(404, B, 'GET', `/invoices/${i.id}`); await no(404, B, 'POST', '/invoices', bill([{ productId: p.id, quantity: 1 }])); await no(404, B, 'PUT', `/products/${p.id}`, { name: 'Hacked' }); await no(404, B, 'POST', `/invoices/${i.id}/pay`, { amount: 1 }); await no(404, B, 'GET', `/customers/${i.partyId}/invoices`);
    await no(404, B, 'POST', `/products/${p.id}/stock-out`, { type: 'THEFT_LOSS', qty: 1 });
    expect(await ok(B, 'GET', '/customers/search?mobile=9876543210')).toBe('');
    // Extra fields cannot move a row to another shop
    const mine = await ok(A, 'PUT', `/products/${p.id}`, { name: 'Secret', adminId: 'x', stock: 999 }); expect(mine.stock).toBe(4);
    // Changing one field leaves the others alone
    await ok(A, 'PUT', `/products/${p.id}`, { gstRate: 5, unit: 'KG', minQuantity: 2 }); expect(await ok(A, 'PUT', `/products/${p.id}`, { basePrice: 120 })).toMatchObject({ gstRate: 5, unit: 'KG', minQuantity: 2, basePrice: 120, purchasePrice: 80, stock: 4 });
  });

  it('serial numbers and party rates', async () => {
    const p = await product({ name: 'Phone', stock: 2, trackSerial: true, serials: ['IMEI1', 'IMEI2'] });
    await no(400, A, 'POST', '/invoices', bill([{ productId: p.id, quantity: 1 }]));
    const { invoice: i } = await ok(A, 'POST', '/invoices', bill([{ productId: p.id, quantity: 1, serials: ['IMEI1'] }]));
    expect(await no(400, A, 'POST', '/invoices', bill([{ productId: p.id, quantity: 1, serials: ['IMEI1'] }]))).toContain('bik chuka');
    await ok(A, 'POST', `/invoices/${i.id}/return`, { items: [{ itemId: i.items[0].id, qty: 1 }] });
    await ok(A, 'POST', '/invoices', bill([{ productId: p.id, quantity: 1, serials: ['IMEI1'] }]));
    await ok(A, 'PUT', `/rates/${i.partyId}`, { productId: p.id, rate: 88 });
    expect((await ok(A, 'GET', '/customers/search?mobile=9876543210')).rates[p.id]).toBe(88);
    expect((await ok(A, 'POST', '/invoices', bill([{ productId: p.id, quantity: 1, serials: ['IMEI2'] }]))).invoice.items[0].rate).toBe(88);
  });

  it('quotation and challan become bills without moving stock twice', async () => {
    const p = await product({ name: 'Pipe', stock: 10 });
    const q = await ok(A, 'POST', '/quotations', { ...buyer, items: [{ productId: p.id, quantity: 2, rate: 90 }], discount: 5 });
    expect(q.number).toMatch(/^AAAQ/); expect(await stockOf(p.id)).toBe(10);
    await ok(A, 'POST', '/invoices', bill([{ productId: p.id, quantity: 2, rate: 90 }], { quotationId: q.id, discount: 5 }));
    await no(400, A, 'POST', '/invoices', bill([{ productId: p.id, quantity: 2 }], { quotationId: q.id }));
    const c = await ok(A, 'POST', '/challans', { ...buyer, items: [{ productId: p.id, quantity: 4 }], vehicleNo: 'mp04ab1234' }); expect(await stockOf(p.id)).toBe(4);
    await ok(A, 'POST', '/invoices', bill([{ productId: p.id, quantity: 3 }], { challanId: c.id })); expect(await stockOf(p.id)).toBe(5);
    await no(404, A, 'POST', `/challans/${c.id}/cancel`);
    const d = await ok(A, 'POST', '/challans', { ...buyer, items: [{ productId: p.id, quantity: 5 }] }); await ok(A, 'POST', `/challans/${d.id}/cancel`); expect(await stockOf(p.id)).toBe(5);
  });

  it('purchase: stock, cost, ITC, debit note, undo', async () => {
    const p = await product({ name: 'Tea', gstRate: 5 }), s = await ok(A, 'POST', '/purchases/suppliers', { name: 'Sharma', mobile: '9444444444', gstin: '27AAPFU0939F1ZV' });
    const b = await ok(A, 'POST', '/purchases', { invoiceNumber: 'P-1', supplierId: s.id, paidAmount: 100, items: [{ productId: p.id, quantity: 10, rate: 50, gstRate: 5, batchNo: 'T1', expiryDate: day(90) }] });
    expect((await ok(A, 'GET', '/purchases/suppliers')).find((x: any) => x.id === s.id)).toMatchObject({ balance: 425 });
    const v = (await ok(A, 'GET', '/products')).find((x: any) => x.id === p.id); expect(v).toMatchObject({ stock: 10, purchasePrice: 50 });
    await no(409, A, 'POST', '/purchases', { invoiceNumber: 'P-1', supplierId: s.id, items: [{ productId: p.id, quantity: 1, rate: 1 }] });
    await ok(A, 'PUT', `/purchases/${b.id}`, { invoiceNumber: 'P-1', supplierId: s.id, paidAmount: 100, items: [{ productId: p.id, quantity: 12, rate: 50, gstRate: 5, batchNo: 'T1', expiryDate: day(90) }] }); expect(await stockOf(p.id)).toBe(12);
    const item = (await ok(A, 'GET', '/purchases')).find((x: any) => x.id === b.id).items[0];
    const dn = await ok(A, 'POST', `/purchases/${b.id}/return`, { items: [{ itemId: item.id, qty: 2 }] }); expect(dn.debitNote).toMatchObject({ total: 105, igst: 5 }); expect(await stockOf(p.id)).toBe(10);
    await no(409, A, 'DELETE', `/purchases/${b.id}`);
    expect((await ok(A, 'GET', `/purchases/suppliers/${s.id}/ledger`)).balance).toBe(425);
    expect((await ok(A, 'GET', '/gst-return/gstr3b')).itc).toMatchObject({ igst: 25, taxable: 500 });
  });

  it('stores: goods on the way are in neither place', async () => {
    const p = await product({ name: 'Fan', stock: 10 }), main = (await ok(A, 'GET', '/multistore/stores'))[0], g = await ok(A, 'POST', '/multistore/stores', { name: 'Godown' });
    await ok(A, 'POST', '/multistore/transfers', { fromStoreId: main.id, toStoreId: g.id, productId: p.id, quantity: 4 }); expect(await stockOf(p.id)).toBe(6);
    const t = (await ok(A, 'GET', '/multistore/transfers'))[0]; await ok(A, 'PATCH', `/multistore/transfers/${t.id}/complete`); await no(404, A, 'PATCH', `/multistore/transfers/${t.id}/cancel`); expect(await stockOf(p.id)).toBe(10);
    await no(400, A, 'POST', '/invoices', bill([{ productId: p.id, quantity: 7 }], { storeId: main.id })); await ok(A, 'POST', '/invoices', bill([{ productId: p.id, quantity: 6 }], { storeId: main.id }));
  });

  it('variants, coupon limit, expenses', async () => {
    const r = await ok(A, 'POST', '/products/variants', { base: { name: 'T-shirt', basePrice: 200 }, variants: [{ attrs: { Size: 'M', Colour: 'Red' }, stock: 3 }, { attrs: { Size: 'L', Colour: 'Red' }, stock: 1 }] }); expect(r.ids.length).toBe(2);
    expect((await ok(A, 'GET', '/products?search=shirt red')).map((x: any) => x.name)).toEqual(['T-shirt (L / Red)', 'T-shirt (M / Red)']);
    await ok(A, 'POST', '/coupons', { code: 'one', discountType: 'FLAT', discountValue: 50, validUntil: day(5), usageLimit: 1, usageLimitPerUser: 0 });
    const p = await product({ name: 'Cap', stock: 10, gstRate: 0 }), rs = await Promise.all([1, 2, 3].map(k => call(A, 'POST', '/invoices', bill([{ productId: p.id, quantity: 1 }], { couponCode: 'ONE', customerMobile: `987654321${k}` }))));
    expect(rs.map(x => x.s).sort()).toEqual([201, 400, 400]); expect(rs.find(x => x.s === 201)!.d.invoice.grandTotal).toBe(50);
    await ok(A, 'POST', '/expenses', { title: 'Chai', amount: '50', date: day(0) }); expect((await ok(A, 'GET', `/expenses?month=${day(0).slice(0, 7)}`))[0]).toMatchObject({ amount: 50 });
  });

  it('customer: login, own data only, shop prices, order becomes a bill once', async () => {
    const p = await product({ name: 'Ghee', stock: 10, gstRate: 5 }), c = (await ok(A, 'GET', '/customers/admin/all')).find((x: any) => x.mobile === '9876543210');
    const l = await ok(A, 'POST', `/customers/admin/${c.id}/login`); const C = await login('9876543210', l.password);
    await ok(C, 'PUT', '/users/customer/onboarding', { newPassword: 'buyer1234', name: 'Ramesh' });
    const [shop] = await ok(C, 'GET', '/customers/my-stores'), list = await ok(C, 'GET', `/products/public?adminId=${shop.adminId}`); expect(Object.keys(list[0])).not.toContain('purchasePrice');
    const o = await ok(C, 'POST', '/customer-orders', { adminId: shop.adminId, items: [{ productId: p.id, qty: 2, rate: 1 }], totalAmount: 1 }); expect(o.totalAmount).toBe(210);
    await no(403, C, 'GET', '/customers/admin/all'); await no(403, C, 'GET', '/invoices'); expect((await ok(C, 'GET', '/invoices/my-bills')).every((i: any) => i.party.mobile === '9876543210')).toBe(true);
    const rs = await Promise.all([1, 2].map(() => call(A, 'PATCH', `/customer-orders/${o.id}/approve`))); expect(rs.some(r => r.s === 200)).toBe(true); expect(await stockOf(p.id)).toBe(8);
    const bk = await ok(C, 'POST', '/bookings', { productId: p.id, quantity: 1, advanceAmount: 50 }); await ok(A, 'PUT', `/products/${p.id}`, { basePrice: 500 });
    const r = await ok(A, 'POST', '/invoices', bill([{ productId: p.id, quantity: 1 }], { bookingId: bk.id })); expect(r.invoice).toMatchObject({ grandTotal: 105, paymentStatus: 'PAID' });
    const pts = (await ok(C, 'GET', '/loyalty/my')).points; expect(pts).toBeGreaterThan(1); const rd = await ok(C, 'POST', '/loyalty/redeem-points', { points: 2 }); expect(rd.value).toBe(1); await no(400, C, 'POST', '/loyalty/redeem-points', { points: 99999 });
    // The other shop gives access too: same login, no new password
    await ok(B, 'POST', '/customers/admin/add', { mobile: '9876543210', name: 'R' }); const c2 = (await ok(B, 'GET', '/customers/admin/all'))[0]; expect((await ok(B, 'POST', `/customers/admin/${c2.id}/login`)).password).toBeUndefined();
  });

  it('online payment: signature, amount and reuse are checked', async () => {
    await ok(A, 'PUT', '/settings/config', { razorpayKeyId: 'rzp_x', razorpayKeySecret: 'shh', upiId: 'shop@upi' });
    const s = await ok(A, 'GET', '/settings'); expect(s.config.razorpayKeySecret).not.toContain('shh'); expect((await sql.query('SELECT "razorpayKeySecret" k FROM "ShopConfig" WHERE "razorpayKeyId" = $1', ['rzp_x'])).rows[0].k).toMatch(/^v1:/);
    await ok(A, 'PUT', '/settings/config', s.config);   // saving the masked form keeps the key
    const p = await product({ name: 'Ink', stock: 5, gstRate: 0 }), shop = (await sql.query(`SELECT id FROM "User" WHERE mobile = '9111111111'`)).rows[0].id;
    await sql.query(`INSERT INTO "PaymentOrder" (id, "adminId", "gatewayOrderId", kind, amount) VALUES ('po1', $1, 'order_1', 'BILL', 60)`, [shop]);
    const sig = createHmac('sha256', 'shh').update('order_1|pay_1').digest('hex'), pay = { razorpayOrderId: 'order_1', razorpayPaymentId: 'pay_1', paidAmount: 100, paymentMode: 'RAZORPAY' };
    await no(400, A, 'POST', '/invoices', bill([{ productId: p.id, quantity: 1 }], { ...pay, razorpaySignature: 'bad' }));
    const { invoice } = await ok(A, 'POST', '/invoices', bill([{ productId: p.id, quantity: 1 }], { ...pay, razorpaySignature: sig })); expect(invoice).toMatchObject({ paidAmount: 60, dueAmount: 40 });   // what Razorpay took, not what the page said
    await no(400, A, 'POST', '/invoices', bill([{ productId: p.id, quantity: 1 }], { ...pay, razorpaySignature: sig })); expect(await stockOf(p.id)).toBe(4);
    // QR: the server asks the gateway, and records the money once
    const { invoice: u } = await ok(A, 'POST', '/invoices', bill([{ productId: p.id, quantity: 1 }], { fullPayment: false, paidAmount: 0 })); await ok(A, 'POST', `/payments/invoice/${u.id}/upi-qr`);
    expect((await ok(A, 'GET', `/payments/invoice/${u.id}/status`)).paymentStatus).toBe('UNPAID'); qrPaid = true;
    await Promise.all([1, 2, 3].map(() => ok(A, 'GET', `/payments/invoice/${u.id}/status`))); expect(await ok(A, 'GET', `/invoices/${u.id}`)).toMatchObject({ paymentStatus: 'PAID', paidAmount: 100 });
    const o = await ok(sa, 'GET', '/plans'), before = await ok(A, 'GET', '/auth/session'), po = await ok(A, 'POST', '/payments/razorpay/order', { planType: 'STARTER', billingMode: 'monthly' }); expect(po.amount).toBe(o.find((x: any) => x.name === 'STARTER').price);
    await no(400, A, 'POST', '/payments/razorpay/verify', { razorpay_order_id: po.orderId, razorpay_payment_id: 'p9', razorpay_signature: 'x' }); expect((await ok(A, 'GET', '/auth/session')).planType).toBe(before.planType);
  });

  it('GST return, e-invoice JSON, Tally', async () => {
    const p = await product({ name: 'Cable', stock: 10, hsnCode: '8544' });
    const { invoice: i } = await ok(A, 'POST', '/invoices', bill([{ productId: p.id, quantity: 1 }], { customerMobile: '9555555555', customerName: '=Evil & Co', customerFirmName: '=Evil & Co', customerGstin: '27AAPFU0939F1ZV', customerAddress: 'Shop 4, Pune 411001', discount: 11.8 }));
    expect(i).toMatchObject({ isInterState: true, totalIgst: 16.2, partyState: 'Maharashtra' });
    const g = await ok(A, 'GET', '/gst-return/gstr1'), all = await ok(A, 'GET', '/invoices'), sum = (a: any[], f: (x: any) => number) => Math.round(a.reduce((s, x) => s + f(x), 0) * 100) / 100, cn = await ok(A, 'GET', '/credit-notes');
    expect(g.totals.taxable).toBe(Math.round((sum(all, x => x.totalTaxable) - sum(cn, c => c.taxable)) * 100) / 100); expect(sum(g.hsnSummary, h => h.taxable)).toBe(g.totals.taxable);
    const b3 = await ok(A, 'GET', '/gst-return/gstr3b'); expect(Math.round((b3.b2bTaxable + b3.b2cTaxable) * 100) / 100).toBe(b3.totalTaxable);
    const j = await ok(A, 'GET', '/gst-return/gstr1-json'); expect(j.b2b[0].inv[0]).toMatchObject({ inum: i.invoiceNumber, pos: '27' }); expect(j.doc_issue.doc_det[0].docs[0].totnum).toBe(all.length);
    const milk = await product({ name: 'Loose milk', stock: 5, gstRate: 0, hsnCode: '0401' }); await ok(A, 'POST', '/invoices', bill([{ productId: milk.id, quantity: 1 }, { productId: p.id, quantity: 1 }], { customerMobile: '9555555555', customerGstin: '27AAPFU0939F1ZV' })); await ok(A, 'POST', '/invoices', bill([{ productId: milk.id, quantity: 2 }]));
    const k = await ok(A, 'GET', '/gst-return/gstr1-json'), t = (await ok(A, 'GET', '/gst-return/gstr1')).totals.taxable, lines = (a: any[] = [], f: string) => sum(a.flatMap(x => x[f]).flatMap((x: any) => x.itms), x => x.itm_det.txval);
    expect(k.nil.inv.find((x: any) => x.sply_ty === 'INTRB2B').nil_amt).toBe(milk.basePrice); expect((k.b2cs ?? []).some((x: any) => x.rt === 0)).toBe(false);
    expect(Math.round((lines(k.b2b, 'inv') + lines(k.b2cl, 'inv') + sum(k.b2cs ?? [], x => x.txval) + sum(k.nil.inv, x => x.nil_amt) - lines(k.cdnr, 'nt') - sum((k.cdnur ?? []).flatMap((x: any) => x.itms), x => x.itm_det.txval)) * 100) / 100).toBe(t);
    const csv = await ok(A, 'GET', '/gst-return/download-csv'); expect(csv).toContain(`"'=Evil & Co"`);
    let e = await ok(A, 'POST', `/gst-return/e-invoice/${i.id}`); expect(e.missing[0]).toContain('Dukaan ka pata');
    await ok(A, 'PUT', '/settings/profile', { firmName: 'Shop A', state: 'Madhya Pradesh', address: '12 MG Road, Bhopal 462001', firmPrefix: 'AAA' }); e = await ok(A, 'POST', `/gst-return/e-invoice/${i.id}`);
    expect(e.missing).toEqual([]); expect(e.json[0].ItemList[0]).toMatchObject({ TotAmt: 100, Discount: 10, AssAmt: 90, IgstAmt: 16.2 }); expect(e.json[0].BuyerDtls).toMatchObject({ Pin: 411001, Pos: '27' });
    await ok(A, 'PUT', `/gst-return/e-invoice/${i.id}`, { irn: 'a'.repeat(64), ackNo: '112010', ackDate: day(0) });
    const w = await ok(A, 'POST', `/gst-return/e-way-bill/${i.id}`, { transMode: '1', transDistance: '700', vehicleNo: 'mp 04 ab 1234' }); expect(w.json.billLists[0]).toMatchObject({ vehicleNo: 'MP04AB1234', toPincode: 411001 });
    const x = await ok(A, 'GET', `/tally/sales?from=${day(-1)}&to=${day(0)}`); expect(x).toContain('=Evil &amp; Co');
    for (const v of x.split('<VOUCHER ').slice(1)) expect(Math.abs([...v.matchAll(/<AMOUNT>(-?[\d.]+)/g)].reduce((s: number, m: any) => s + Number(m[1]), 0))).toBeLessThan(0.005);   // every voucher balances
  });

  it('support chat: identity comes from the login', async () => {
    const e = await ok(A, 'POST', '/employees', { name: 'Mohan', mobile: '9666666666', password: 'worker1234' }), W = await login('9666666666', 'worker1234');
    const t = await ok(W, 'POST', '/tickets', { title: 'Printer', description: 'Band hai' }), sock = (token?: string) => io(URL_, { transports: ['websocket'], auth: { token }, reconnection: false });
    const a = sock(A), w = sock(W), b = sock(B), got: any[] = [], leak: any[] = []; a.on('newTicketMessage', m => got.push(m)); a.on('newDM', m => got.push(m)); b.on('newTicketMessage', m => leak.push(m));
    a.emit('joinTicket', t.id); b.emit('joinTicket', t.id); await new Promise(r => setTimeout(r, 500));
    w.emit('ticketMessage', { ticketId: t.id, senderId: 'someone-else', senderRole: 'SUPERADMIN', message: 'Hello' }); w.emit('sendDM', { toId: (await ok(W, 'GET', '/tickets/dm/my-admin/id')).adminId, fromId: 'x', message: 'Hi' }); await new Promise(r => setTimeout(r, 500));
    expect(got.map(m => [m.message, m.senderRole ?? m.fromRole])).toEqual([['Hello', 'EMPLOYEE'], ['Hi', 'EMPLOYEE']]); expect(leak).toEqual([]);
    const anon = sock(); await new Promise<void>(r => anon.on('disconnect', () => r())); [a, w, b].forEach(s => s.disconnect()); void e;
  });

  it('IP list, maintenance, super admin limits', async () => {
    const at = (ip: string) => ({ 'x-forwarded-for': ip });
    expect((await call(A, 'PUT', '/settings/allowed-ips', { ips: ['9.9.9.9'] }, at('1.2.3.4'))).s).toBe(400);
    expect((await call(A, 'PUT', '/settings/allowed-ips', { ips: ['1.2.3.4'] }, at('1.2.3.4'))).s).toBe(200);
    expect((await call(A, 'GET', '/products', undefined, at('5.5.5.5'))).s).toBe(403); expect((await call(A, 'GET', '/settings/check-ip', undefined, at('5.5.5.5'))).d).toEqual({ ip: '5.5.5.5', blocked: true });
    expect((await call(A, 'PUT', '/settings/allowed-ips', { ips: [] }, at('1.2.3.4'))).s).toBe(200);
    expect((await ok(sa, 'POST', '/users/superadmin/send-otp', { action: 'STOP', otp: '123456' })).via).toBe('PASSWORD');
    await no(400, sa, 'PATCH', '/users/superadmin/maintenance', { enabled: true }); await ok(sa, 'PATCH', '/users/superadmin/maintenance', { enabled: true, password: 'super1234' }); await no(503, A, 'GET', '/products'); expect((await ok('', 'GET', '/users/maintenance')).enabled).toBe(true); await ok(sa, 'PATCH', '/users/superadmin/maintenance', { enabled: false, password: 'super1234' });
    await ok(sa, 'POST', '/sa-employees', { name: 'S', mobile: '9777777777', password: 'sales1234', saRole: 'SALES' }); const S = await login('9777777777', 'sales1234'); await ok(S, 'POST', '/crm/leads', { name: 'L', mobile: '9888888888' }); await no(400, S, 'GET', '/users/admins'); await no(400, S, 'POST', '/plans/seed');
    await ok(sa, 'PUT', `/users/admin/${(await sql.query(`SELECT id FROM "User" WHERE mobile='9222222222'`)).rows[0].id}/subscription`, { planType: 'PRO', expiryDate: '2020-01-01' }); await no(403, B, 'POST', '/invoices', bill([{ productId: 'x', quantity: 1 }]));
  });

  describe('government rules', () => {
    let C: string, D: string;
    const shop = async (mobile: string, prefix: string, gstin?: string) => { await ok(sa, 'POST', '/users/admin', { mobile, password: 'first1234', firmPrefix: prefix, name: prefix }); const t = await login(mobile, 'first1234'); await ok(t, 'PUT', '/users/admin/onboarding', { newPassword: 'owner1234', name: 'Owner', firmName: prefix, gstin }); return t; };
    const item = (t: string, o: object = {}) => ok(t, 'POST', '/products', { name: 'Item', unit: 'PCS', purchasePrice: 80, basePrice: 100, gstRate: 18, stock: 5000, hsnCode: '3401', ...o });
    beforeAll(async () => { C = await shop('9333333331', 'CCC', '23AAPFU0939F1Z3'); D = await shop('9333333332', 'DDD'); });

    it('only a regular GST shop charges GST; every bill carries its legal name', async () => {
      const make = async (t: string, items: object[], o: object = {}) => (await ok(t, 'POST', '/invoices', bill(items, o))).invoice;
      const [c, d] = [await item(C), await item(D)], free = await item(C, { name: 'Milk', gstRate: 0, hsnCode: '0401' });
      expect(await make(C, [{ productId: c.id, quantity: 1 }])).toMatchObject({ docType: 'TAX_INVOICE', grandTotal: 118 });
      expect((await make(C, [{ productId: free.id, quantity: 1 }])).docType).toBe('BILL_OF_SUPPLY'); expect((await make(C, [{ productId: free.id, quantity: 1 }, { productId: c.id, quantity: 1 }])).docType).toBe('INVOICE_CUM_BILL');
      expect(await make(D, [{ productId: d.id, quantity: 1 }])).toMatchObject({ docType: 'NON_GST', grandTotal: 100, totalCgst: 0 }); await no(412, D, 'GET', '/gst-return/gstr1');
      expect((await ok(D, 'POST', '/quotations', bill([{ productId: d.id, quantity: 1 }]))).grandTotal).toBe(100);
      await ok(C, 'PUT', '/settings/profile', { gstScheme: 'COMPOSITION' }); expect((await ok(C, 'GET', '/settings/bill')).profile.gstMode).toBe('COMPOSITION');
      const i = await make(C, [{ productId: c.id, quantity: 10 }, { productId: free.id, quantity: 1 }]); expect(i).toMatchObject({ docType: 'COMPOSITION', grandTotal: 1100, totalCgst: 0 });
      expect(await no(400, C, 'POST', '/invoices', bill([{ productId: c.id, quantity: 1 }], { customerState: 'Gujarat' }))).toContain('Composition'); await no(400, C, 'POST', `/gst-return/e-invoice/${i.id}`); await no(412, C, 'GET', '/gst-return/gstr3b');
      const m = Number(day(0).slice(5, 7)), fy = Number(day(0).slice(0, 4)) - (m < 4 ? 1 : 0), quarter = Math.floor(((m + 8) % 12) / 3) + 1;
      expect(await ok(C, 'GET', `/gst-return/cmp08?year=${fy}&quarter=${quarter}`)).toMatchObject({ taxable: 1000, exempt: 100, cgst: 5, sgst: 5, total: 10 });
      await ok(C, 'PUT', '/settings/profile', { gstScheme: 'REGULAR' }); expect((await ok(C, 'GET', '/gst-return/gstr1')).totals.taxable).toBe(400);   // the composition bill stays out
    });

    it('50,000 needs an address, 2 lakh cash is refused, supplier cash over 10,000 is flagged', async () => {
      const p = await item(C, { name: 'Fridge', basePrice: 50000 }), one = [{ productId: p.id, quantity: 1 }], who = { customerMobile: '9811111111', customerName: 'Big' };
      expect(await no(400, C, 'POST', '/invoices', bill(one, { ...who, paymentMode: 'UPI' }))).toContain('pata');
      await ok(C, 'POST', '/invoices', bill(one, { ...who, customerAddress: '1 Road, Bhopal', paymentMode: 'UPI' }));
      expect(await no(400, C, 'POST', '/invoices', bill([{ productId: p.id, quantity: 4 }], who))).toContain('2 lakh');
      const { invoice: u } = await ok(C, 'POST', '/invoices', bill([{ productId: p.id, quantity: 4 }], { ...who, fullPayment: false, paidAmount: 0 }));
      await ok(C, 'POST', `/invoices/${u.id}/pay`, { amount: 150000, paymentMode: 'CASH' }); expect(await no(400, C, 'POST', `/invoices/${u.id}/pay`, { amount: 50000, paymentMode: 'CASH' })).toContain('2 lakh'); await ok(C, 'POST', `/invoices/${u.id}/pay`, { amount: 50000, paymentMode: 'UPI' });
      const s = await ok(C, 'POST', '/purchases/suppliers', { name: 'S', mobile: '9444444444' }); expect((await ok(C, 'POST', `/purchases/suppliers/${s.id}/payment`, { amount: 10000 })).warning).toBeUndefined();
      const r = await ok(C, 'POST', `/purchases/suppliers/${s.id}/payment`, { amount: 1 }); expect(r.warning).toContain('10,000'); await ok(C, 'DELETE', `/purchases/payments/${r.id}`); expect((await ok(C, 'GET', `/purchases/suppliers/${s.id}/ledger`)).totalPaid).toBe(10000);
    });

    it('returns: state-wise 3.2, credit order, checks before upload, late credit note', async () => {
      const p = await item(C, { name: 'Cloth', hsnCode: '52', gstRate: 5 }), t = await item(C, { name: 'Cigarette', hsnCode: '24022090', gstRate: 40 });
      await ok(C, 'POST', '/invoices', bill([{ productId: p.id, quantity: 10 }], { customerMobile: '9822222222', customerState: 'Gujarat' })); const { invoice: b2b } = await ok(C, 'POST', '/invoices', bill([{ productId: p.id, quantity: 1 }, { productId: t.id, quantity: 1 }], { customerMobile: '9833333333', customerGstin: '27AAPFU0939F1ZV' }));
      const g3 = await ok(C, 'GET', '/gst-return/gstr3b'); expect(g3.interStateUnregistered).toEqual([{ state: 'Gujarat', code: '24', taxable: 1000, igst: 50 }]); expect(g3.payable.cash.total).toBeCloseTo(g3.totalTax, 2);
      const g1 = await ok(C, 'GET', '/gst-return/gstr1'); expect(g1.issues.find((x: any) => x.text.includes('HSN code nahi')).items).toEqual(['Cloth']); expect(g1.issues.find((x: any) => x.text.includes('31D')).items).toEqual(['Cigarette']);
      await sql.query(`BEGIN; SET LOCAL session_replication_role = replica; UPDATE "Invoice" SET date = now() - interval '3 years' WHERE id = '${b2b.id}'; COMMIT`);   // the database lets nobody re-date a bill
      const before = (await ok(C, 'GET', '/gst-return/gstr3b')).totalTax, r = await ok(C, 'POST', `/invoices/${b2b.id}/return`, { items: [{ itemId: b2b.items[0].id, qty: 1 }] }); expect(r.message).toContain('purana'); expect(r.creditNote.gstAdjust).toBe(false); expect((await ok(C, 'GET', '/gst-return/gstr3b')).totalTax).toBe(before);
    });

    it('salary: paid from the joining day, overtime at twice the rate', async () => {
      const e = await ok(C, 'POST', '/employees', { name: 'Naya', mobile: '9844444444', monthlySalary: 31000, joiningDate: '2026-10-21' });
      await ok(C, 'POST', '/employees/attendance/bulk', { entries: [{ employeeId: e.id, date: '2026-10-21', status: 'PRESENT' }, { employeeId: e.id, date: '2026-10-22', status: 'ABSENT' }] });
      expect(await ok(C, 'POST', '/employees/salary/generate', { employeeId: e.id, month: 10, year: 2026, overtimeHrs: 8 })).toMatchObject({ daysNotJoined: 20, basicPay: 10000, overtimePay: 2000, netPayable: 12000 });
      expect(await no(400, C, 'POST', '/employees/salary/generate', { employeeId: e.id, month: 9, year: 2026 })).toContain('join');
    });

    it('racks: per item on a purchase, kept on edit, empty ones can go; a scrapped IMEI is not for sale', async () => {
      const s = await ok(C, 'POST', '/purchases/suppliers', { name: 'R', mobile: '9444444445', gstin: '27AAPFU0939F1ZV' }), g = await ok(C, 'POST', '/multistore/stores', { name: 'Godown' });
      const [r1, r2] = [await ok(C, 'POST', '/locations', { name: 'Rack 1' }), await ok(C, 'POST', '/locations', { name: 'Rack 1', storeId: g.id })]; await no(400, C, 'POST', '/locations', { name: 'Rack 1' });
      const [x, y] = [await item(C, { name: 'X', stock: 0 }), await item(C, { name: 'Y', stock: 0 })], at = async (id: string) => (await ok(C, 'GET', '/products')).find((p: any) => p.id === id).locations.map((l: any) => [l.locationId, l.quantity]);
      const body = { invoiceNumber: 'R-1', supplierId: s.id, items: [{ productId: x.id, quantity: 4, rate: 50, gstRate: 18, locationId: r1.id }, { productId: y.id, quantity: 6, rate: 70, gstRate: 18, locationId: r2.id }] };
      const { id } = await ok(C, 'POST', '/purchases', body); expect([await at(x.id), await at(y.id)]).toEqual([[[r1.id, 4]], [[r2.id, 6]]]);
      const saved = (await ok(C, 'GET', '/purchases')).find((p: any) => p.id === id); expect(saved.items.map((i: any) => i.locationId).sort()).toEqual([r1.id, r2.id].sort());
      await ok(C, 'PUT', `/purchases/${id}`, { ...body, items: body.items.map(i => ({ ...i, quantity: 1 })) }); expect(await at(y.id)).toEqual([[r2.id, 1]]);
      await no(409, C, 'POST', '/purchases', { ...body, invoiceNumber: 'r-1' }); await no(400, C, 'POST', '/purchases', { ...body, invoiceNumber: 'R-9', date: day(3) });
      await ok(C, 'POST', '/purchases', { ...body, invoiceNumber: 'R-2', items: [{ ...body.items[0], rate: 999 }] }); const wrong = (await ok(C, 'GET', '/purchases')).find((p: any) => p.invoiceNumber === 'R-2'); await ok(C, 'DELETE', `/purchases/${wrong.id}`); expect((await ok(C, 'GET', '/products')).find((p: any) => p.id === x.id).purchasePrice).toBe(50);
      expect(await no(400, C, 'DELETE', `/locations/${r1.id}`)).toContain('maal hai'); await ok(C, 'POST', `/products/${x.id}/transfer`, { fromLocationId: r1.id, toLocationId: r2.id, qty: 1 }); await ok(C, 'DELETE', `/locations/${r1.id}`); expect((await ok(C, 'GET', '/locations')).some((l: any) => l.id === r1.id)).toBe(false); expect(await at(x.id)).toEqual([[r2.id, 1]]);
      const ph = await item(C, { name: 'Phone', stock: 2, trackSerial: true, serials: ['Z1', 'Z2'] }), loc = (await ok(C, 'GET', '/products')).find((p: any) => p.id === ph.id).locations[0].locationId;
      await no(400, C, 'POST', `/products/${ph.id}/stock-out`, { type: 'DAMAGE_WRITEOFF', qty: 1, locationId: loc }); await ok(C, 'POST', `/products/${ph.id}/stock-out`, { type: 'DAMAGE_WRITEOFF', qty: 1, locationId: loc, serials: ['Z1'] });
      expect(await no(400, C, 'POST', '/invoices', bill([{ productId: ph.id, quantity: 1, serials: ['Z1'] }]))).toContain('Z1');
    });

    it('year for the ITR adds up by hand', async () => {
      const F = await shop('9333333333', 'FFF', '23AAPFU0939F1Z3'), get = () => ok(F, 'GET', '/reports/annual'), s = await ok(F, 'POST', '/purchases/suppliers', { name: 'S', mobile: '9444444444', gstin: '23AAPFU0939F1Z3' });
      const p = await item(F, { stock: 10 });   // 800 of old goods
      await ok(F, 'POST', '/purchases', { invoiceNumber: '1', supplierId: s.id, paidAmount: 11800, items: [{ productId: p.id, quantity: 100, rate: 100, gstRate: 18 }] });
      const { invoice: i } = await ok(F, 'POST', '/invoices', bill([{ productId: p.id, quantity: 20, rate: 150 }], { payments: [{ mode: 'CASH', amount: 540 }, { mode: 'UPI', amount: 3000 }] }));   // 10 x 80 + 10 x 100 = 1800 cost, 3000 sales
      await ok(F, 'POST', `/invoices/${i.id}/return`, { items: [{ itemId: i.items[0].id, qty: 2 }] });   // -300 sales, 200 cost back
      const loc = (await ok(F, 'GET', '/products'))[0].locations[0].locationId; await ok(F, 'POST', `/products/${p.id}/stock-out`, { type: 'DAMAGE_WRITEOFF', qty: 1, locationId: loc }); await ok(F, 'POST', '/expenses', { title: 'Rent', category: 'Rent', amount: 500 });
      const a = await get(); expect(a.trading).toMatchObject({ opening: 800, purchases: 10000, purchasesWithoutBill: 0, sales: 3000, returns: 300, turnover: 2700, closing: 9100, grossProfit: 1000, stockLost: 100 }); expect(a.netProfit).toBe(500);
      expect(a.gst).toMatchObject({ output: 486, input: 1800 }); expect(a.receipts).toMatchObject({ CASH: 540 - 354, UPI: 3000 }); expect(a.bigCash).toHaveLength(1); expect(a.presumptive.section).toBe('58');
      await ok(F, 'POST', `/products/${p.id}/stock-in`, { type: 'PURCHASE_INWARD', qty: 1, unitCost: 100, locationId: loc }); const b = await get(); expect(b.trading.purchasesWithoutBill).toBe(100); expect(b.netProfit).toBe(500);
      await ok(F, 'POST', '/challans', bill([{ productId: p.id, quantity: 5 }])); expect((await get()).netProfit).toBe(500);   // goods on a challan are still ours
      await no(400, F, 'GET', '/reports/annual?fy=2090');
    });
  });

  describe('security, every route', () => {
    const routes: { method: string; path: string; tags: string; pub: boolean }[] = [];
    beforeAll(async () => {
      for (const f of readdirSync(path.join(root, 'src'), { recursive: true }).map(String).filter(f => f.endsWith('.ts'))) {
        const parts = readFileSync(path.join(root, 'src', f), 'utf8').split(/@Controller\((?:'([^']*)')?\)/);
        for (let k = 1; k < parts.length; k += 2) for (const m of parts[k + 1].matchAll(/((?:@\w+\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)\s*)*)@(Get|Post|Put|Patch|Delete)\((?:'([^']*)')?\)((?:\s*@\w+\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))*)/g))
          routes.push({ method: m[2].toUpperCase(), path: '/' + [parts[k], m[3]].filter(Boolean).join('/'), tags: m[1] + m[4], pub: /@Public/.test(m[1] + m[4]) });
      }
      await ok(sa, 'PUT', `/users/admin/${(await sql.query(`SELECT id FROM "User" WHERE mobile='9222222222'`)).rows[0].id}/subscription`, { planType: 'PRO', expiryDate: day(30) });
    });
    const url = (p: string, id: string) => p.replace(/:\w+/g, id), none = '00000000-0000-4000-8000-000000000000';

    it('no token, wrong role or missing permission is refused on all of them', async () => {
      expect(routes.length).toBeGreaterThan(230); expect(routes.filter(r => r.pub).map(r => r.path).sort()).toEqual(['/auth/login', '/auth/passkeys/login/options', '/auth/passkeys/login/verify', '/auth/verify-otp', '/health', '/plans/public', '/users/maintenance']);
      const e = await ok(A, 'POST', '/employees', { name: 'Zero', mobile: '9855555555', password: 'worker1234', permissions: {} }), Z = await login('9855555555', 'worker1234'), cust = await login('9876543210', 'buyer1234').catch(() => ''); void e; expect(cust).not.toBe('');
      const bad: string[] = [];
      for (const r of routes.filter(r => !r.pub)) {
        const roles = r.tags.match(/@Roles\(([^)]*)\)/)?.[1] ?? '', open = (role: string) => roles.includes(role) || roles.includes('...');
        const u = url(r.path, none), send = async (t: string) => (await call(t, r.method, u, r.method === 'GET' ? undefined : {})).s;
        if (await send('') !== 401) bad.push(`${r.method} ${r.path} without login`);
        if (!open('CUSTOMER') && await send(cust) !== 403) bad.push(`${r.method} ${r.path} as customer`);
        if ((!open('EMPLOYEE') || /@Perm/.test(r.tags)) && await send(Z) !== 403) bad.push(`${r.method} ${r.path} as employee without permission`);
        if (!open('ADMIN') && roles && await send(A) !== 403) bad.push(`${r.method} ${r.path} as shop owner`);
      }
      expect(bad).toEqual([]);
    }, 120000);

    it("another shop's ids lead nowhere", async () => {
      const a = (await sql.query(`SELECT id FROM "User" WHERE mobile='9111111111'`)).rows[0].id, tables = (await sql.query(`SELECT table_name t FROM information_schema.columns WHERE table_schema='public' AND column_name='adminId'`)).rows.map(r => r.t).filter(t => t !== 'AuditLog');
      const print = async () => Object.fromEntries(await Promise.all(tables.map(async t => [t, (await sql.query(`SELECT md5(COALESCE(string_agg(x::text, '' ORDER BY x::text), '')) h FROM "${t}" x WHERE "adminId" = $1`, [a])).rows[0].h])));
      const ids: string[] = []; for (const t of tables.filter(t => !['Counter', 'ShopConfig'].includes(t))) ids.push(...(await sql.query(`SELECT id FROM "${t}" WHERE "adminId" = $1 LIMIT 1`, [a])).rows.map(r => r.id));
      const body = (id: string) => ({ name: 'HACK', mobile: '9866666666', amount: 1, qty: 1, quantity: 1, status: 'CANCELLED', type: 'DAMAGE_WRITEOFF', password: 'hacked1234', monthlySalary: 1, finalQty: 1, basePrice: 1, rate: 1, no: '123456789012', irn: 'b'.repeat(64), ackNo: '12345', ackDate: 'x', transMode: '1', vehicleNo: 'X', fromLocationId: id, toLocationId: ids[0], supplierId: id, invoiceNumber: 'H', code: 'HACK', discountValue: 1, validUntil: day(9), items: [{ itemId: id, productId: id, qty: 1, quantity: 1, rate: 1 }], rates: [{ productId: id, rate: 1 }], message: 'x' });
      const before = await print(), got: string[] = [], tested = routes.filter(r => !r.pub && r.path.includes(':') && !/SUPERADMIN/.test(r.tags) && !/tally|barcode|sku|invoices\/search|auth\/session/.test(r.path)); expect(tested.length).toBeGreaterThan(50);
      for (const r of tested) for (const id of ids) {
        const x = await call(B, r.method, url(r.path, id), r.method === 'GET' ? undefined : body(id));
        if (x.s < 300 && !(r.method === 'GET' && Array.isArray(x.d) && !x.d.length)) got.push(`${r.method} ${r.path}: ${x.s} ${JSON.stringify(x.d).slice(0, 120)}`);
        if (x.s >= 500) got.push(`${r.method} ${r.path}: 500`);
      }
      expect([...new Set(got)]).toEqual([]); expect(await print()).toEqual(before);
    }, 300000);

    it('guesses sent together are all counted; a face login needs the right password, address and device', async () => {
      await Promise.all(Array.from({ length: 12 }, () => call('', 'POST', '/auth/login', { mobile: '9333333332', password: 'guess' }))); await no(429, '', 'POST', '/auth/login', { mobile: '9333333332', password: 'owner1234' });
      const at = { origin: 'http://localhost:5173' };
      expect((await call(A, 'POST', '/auth/passkeys/register/options', { password: 'owner1234' }, { origin: 'http://evil.example' })).s).toBe(400); expect((await call(A, 'POST', '/auth/passkeys/register/options', { password: 'wrong' }, at)).s).toBe(400);
      const o = await call('', 'POST', '/auth/passkeys/login/options', {}, at); expect(o.d.options).toMatchObject({ userVerification: 'required', rpId: 'localhost' });
      const fake = { requestId: o.d.requestId, response: { id: 'x', rawId: 'x', type: 'public-key', response: { clientDataJSON: 'x' } } }; expect((await call('', 'POST', '/auth/passkeys/login/verify', fake, at)).s).toBe(401); expect((await call('', 'POST', '/auth/passkeys/login/verify', fake, at)).s).toBe(400);
    });
  });

  describe('hardware shop', () => {
    const find = async (id: string) => (await ok(A, 'GET', '/products')).find((p: any) => p.id === id);
    const C = { customerMobile: '9555500001', customerName: 'Mohan Thekedar', customerState: 'Madhya Pradesh' };
    it('bought by the box, sold by the piece, returned as a box', async () => {
      const p = await product({ name: 'Screw 1 inch', brand: 'Hilti', purchasePrice: 0, basePrice: 1, altUnit: 'BOX', altFactor: 144, altPrice: 120 });
      expect(p).toMatchObject({ altUnit: 'BOX', altFactor: 144, altPrice: 120 });
      const s = await ok(A, 'POST', '/purchases/suppliers', { name: 'Fastener House', mobile: '9444400001', state: 'Madhya Pradesh' });
      // 5 boxes at 100 with 50 freight: 720 pieces that cost 550
      const b = await ok(A, 'POST', '/purchases', { invoiceNumber: 'H-1', supplierId: s.id, charges: 50, items: [{ productId: p.id, unit: 'BOX', quantity: 5, rate: 100, gstRate: 18 }] });
      const v = await find(p.id); expect(v).toMatchObject({ stock: 720, purchasePrice: 0.6944 }); expect(v.batches[0].cost).toBe(0.7639);
      expect((await ok(A, 'GET', '/purchases')).find((x: any) => x.id === b.id)).toMatchObject({ charges: 50, taxableAmount: 550, cgst: 49.5, totalAmount: 649, items: [{ unit: 'BOX', factor: 144, quantity: 5 }] });

      const { invoice: i } = await ok(A, 'POST', '/invoices', bill([{ productId: p.id, quantity: 2, unit: 'BOX' }, { productId: p.id, quantity: 20 }]));
      expect(i.items.map((x: any) => [x.unit, x.quantity, x.rate, x.taxableAmt])).toEqual([['BOX', 2, 120, 240], ['PCS', 20, 1, 20]]);
      expect(await stockOf(p.id)).toBe(720 - 288 - 20); expect(i.items[0].costAmt).toBe(220);
      await no(400, A, 'POST', '/invoices', bill([{ productId: p.id, quantity: 3, unit: 'BOX', }, { productId: p.id, quantity: 1, unit: 'KG' }]));
      expect(await no(400, A, 'POST', '/invoices', bill([{ productId: p.id, quantity: 3, unit: 'BOX' }]))).toMatch(/412/);
      await ok(A, 'POST', `/invoices/${i.id}/return`, { items: [{ itemId: i.items[0].id, qty: 1 }] }); expect(await stockOf(p.id)).toBe(412 + 144);
      const sold = (await ok(A, 'GET', '/invoices/sales-history')).rows.filter((r: any) => r.productId === p.id); expect(sold.reduce((t: number, r: any) => t + r.qty, 0)).toBe(164);

      const row = (await ok(A, 'GET', '/purchases')).find((x: any) => x.id === b.id).items[0];
      const dn = await ok(A, 'POST', `/purchases/${b.id}/return`, { items: [{ itemId: row.id, qty: 1 }] }); expect(dn.debitNote.total).toBe(118); expect(await stockOf(p.id)).toBe(412);
      await no(400, A, 'PUT', `/products/${p.id}`, { altUnit: 'BOX' }); await no(400, A, 'PUT', `/products/${p.id}`, { altUnit: 'PCS', altFactor: 2 });
      expect(await ok(A, 'PUT', `/products/${p.id}`, { name: 'Screw 1 in' })).toMatchObject({ altUnit: 'BOX', altFactor: 144 });
      expect(await ok(A, 'PUT', `/products/${p.id}`, { altUnit: '' })).toMatchObject({ altUnit: null, altFactor: null });
    });
    it('pipe by the foot out of a length; a purchase can be undone', async () => {
      const p = await product({ name: 'CPVC pipe 1in', unit: 'FT', basePrice: 30, altUnit: 'LENGTH', altFactor: 9.84 });
      const s = (await ok(A, 'GET', '/purchases/suppliers'))[0];
      const b = await ok(A, 'POST', '/purchases', { invoiceNumber: 'H-2', supplierId: s.id, items: [{ productId: p.id, unit: 'LENGTH', quantity: 7, rate: 200, gstRate: 18 }] });
      expect(await stockOf(p.id)).toBe(68.88);
      const { invoice: i } = await ok(A, 'POST', '/invoices', bill([{ productId: p.id, unit: 'LENGTH', quantity: 3 }])); expect(i.items[0].rate).toBe(295.2);
      for (let k = 0; k < 3; k++) await ok(A, 'POST', `/invoices/${i.id}/return`, { items: [{ itemId: i.items[0].id, qty: 1 }] });
      expect(await stockOf(p.id)).toBe(68.88);
      await ok(A, 'DELETE', `/purchases/${b.id}`); expect(await stockOf(p.id)).toBe(0);
    });
    it('freight and site on the bill, GST at the rate of the goods, kept when goods come back', async () => {
      const c = await product({ name: 'Cement', basePrice: 300, gstRate: 18, hsnCode: '2523', unit: 'BAG', stock: 100 }), s = await product({ name: 'Sand', basePrice: 100, gstRate: 5, hsnCode: '2505', unit: 'BAG', stock: 100 });
      const items = [{ productId: c.id, quantity: 10 }, { productId: s.id, quantity: 10 }], charges = [{ name: 'Bhada', amount: 300 }, { name: 'Loading', amount: 100 }];
      const { invoice: i } = await ok(A, 'POST', '/invoices', bill(items, { ...C, charges, site: 'Verma ji ka makaan' }));
      // 3000 + 300 at 18%, 1000 + 100 at 5%
      expect(i).toMatchObject({ grossTaxable: 4000, chargeTotal: 400, totalTaxable: 4400, totalCgst: 324.5, totalSgst: 324.5, grandTotal: 5049, site: 'Verma ji ka makaan', charges });
      expect((await ok(A, 'GET', '/invoices?search=verma')).map((x: any) => x.id)).toEqual([i.id]);
      const all = i.items.map((x: any) => ({ itemId: x.id, qty: 10 }));
      expect((await ok(A, 'POST', `/invoices/${i.id}/return`, { items: all })).refundAmount).toBe(5049 - 459);   // 400 freight + 59 GST stay
      const j = (await ok(A, 'POST', '/invoices', bill(items, { ...C, charges }))).invoice;
      const back = j.items.map((x: any) => ({ itemId: x.id, qty: 10 }));
      await no(400, A, 'POST', `/invoices/${j.id}/return`, { items: back.slice(1), withCharges: true });
      expect((await ok(A, 'POST', `/invoices/${j.id}/return`, { items: back, withCharges: true })).refundAmount).toBe(5049);
      await no(400, A, 'POST', '/invoices', bill([{ productId: c.id, quantity: 1, rate: 0 }], { charges }));
      const q = await ok(A, 'POST', '/quotations', { ...C, items, charges, site: 'Plot 4' }); expect(q).toMatchObject({ grandTotal: 5049, charges, site: 'Plot 4' });
      const g = (await ok(A, 'POST', '/invoices', bill(items, { ...C, customerGstin: '23AAPFU0939F1Z3', customerFirmName: 'Mohan Infra', customerAddress: 'Indore 452001', charges, discount: 504.9 }))).invoice;
      const e = (await ok(A, 'POST', `/gst-return/e-invoice/${g.id}`)).json[0];
      for (const x of e.ItemList) { expect(Math.abs(x.UnitPrice * x.Qty - x.TotAmt)).toBeLessThan(0.02); expect(Math.abs(x.TotAmt - x.Discount - x.AssAmt)).toBeLessThan(0.02); }
      expect(e.ItemList[0].TotAmt).toBeCloseTo(3300, 0); expect(e.ItemList[0].Discount).toBeCloseTo(330, 0);
    });
    it('contractor: brand discount, agreed rate first, udhaar limit and last date', async () => {
      const a = await product({ name: 'Emulsion 20L', brand: 'Asian Paints', basePrice: 1000, stock: 50, altUnit: 'CARTON', altFactor: 2, altPrice: 1900 }), o = await product({ name: 'Putty', brand: 'Birla', basePrice: 500, stock: 50 });
      const party = (await ok(A, 'GET', '/customers/admin/all')).find((x: any) => x.mobile === C.customerMobile);
      await ok(A, 'PUT', `/brand-discounts/${party.id}`, { brand: 'asian paints', percent: 10 }); await ok(A, 'PUT', `/brand-discounts/${party.id}`, { brand: 'ASIAN PAINTS', percent: 15 });
      expect((await ok(A, 'GET', `/customers/search?mobile=${C.customerMobile}`)).brandDiscounts).toEqual([{ brand: 'asian paints', percent: 15 }]);
      const lines = [{ productId: a.id, quantity: 1 }, { productId: a.id, quantity: 1, unit: 'CARTON' }, { productId: o.id, quantity: 1 }];
      expect((await ok(A, 'POST', '/invoices', bill(lines, C))).invoice.items.map((x: any) => x.rate)).toEqual([850, 1615, 500]);
      await ok(A, 'PUT', `/rates/${party.id}`, { productId: a.id, rate: 800 });
      expect((await ok(A, 'POST', '/invoices', bill(lines, C))).invoice.items.map((x: any) => x.rate)).toEqual([800, 1600, 500]);
      await no(404, B, 'PUT', `/brand-discounts/${party.id}`, { brand: 'Birla', percent: 50 });

      await ok(A, 'POST', '/employees', { name: 'Counter', mobile: '9555500009', password: 'count1234', baseSalary: 10000, joinDate: day(0), permissions: { canBill: true, canViewCustomers: true } });
      const W = (await call('', 'POST', '/auth/login', { mobile: '9555500009', password: 'count1234' }, { 'x-forwarded-for': '10.9.9.9' })).d.access_token;
      await no(403, W, 'PUT', `/customers/admin/${party.id}`, { creditLimit: 999999 }); await no(403, W, 'POST', '/products/reprice', { brand: 'Birla', percent: 5 });
      await ok(A, 'PUT', `/customers/admin/${party.id}`, { creditLimit: 1000, creditDays: 15 }); await ok(W, 'PUT', `/customers/admin/${party.id}`, { name: 'Mohan Thekedar', creditLimit: 1000 });
      const udhaar = bill([{ productId: o.id, quantity: 1 }], { ...C, fullPayment: false });
      const u = (await ok(W, 'POST', '/invoices', udhaar)).invoice; expect(new Date(new Date(u.dueDate).getTime() + 330 * 60000).toISOString().slice(0, 10)).toBe(day(15));
      expect(await no(403, W, 'POST', '/invoices', udhaar)).toMatch(/limit/); await ok(W, 'POST', '/invoices', { ...udhaar, fullPayment: true }); await ok(A, 'POST', '/invoices', udhaar);
      await sql.query(`UPDATE "Invoice" SET "dueDate" = now() - interval '1 day' WHERE id = $1`, [u.id]);
      expect((await ok(A, 'GET', '/customers/admin/all')).find((x: any) => x.id === party.id)).toMatchObject({ overdue: 590, totalDue: 1180 });
    });
    it('a new price list moves a whole brand', async () => {
      const x = await product({ name: 'Tap A', brand: 'Jaquar', basePrice: 1000, altUnit: 'BOX', altFactor: 10, altPrice: 9000 }), y = await product({ name: 'Washer', brand: 'jaquar', basePrice: 0.4, purchasePrice: 0.5 });
      const r = { brand: 'Jaquar', percent: 5, roundTo: 5 }, seen = await ok(A, 'POST', '/products/reprice', r);
      expect(seen).toMatchObject({ count: 2, products: [{ old: 1000, price: 1050.85, altPrice: 9449.15 }, { price: 0.42, belowCost: true }] });   // 1240 and 11150 with GST
      expect((await find(x.id)).basePrice).toBe(1000);
      await ok(A, 'POST', '/products/reprice', { ...r, preview: false }); expect((await find(x.id)).basePrice).toBe(1050.85); expect((await find(y.id)).basePrice).toBe(0.42);
      await no(400, A, 'POST', '/products/reprice', { percent: 5 }); await no(404, B, 'POST', '/products/reprice', r);
    });
  });

  describe('the database itself says no, even to a bug or a person with SQL', () => {
    const refuse = async (query: string, args: unknown[], rule: RegExp) => { const e: any = await sql.query(query, args).then(() => null, x => x); expect(e, query).not.toBeNull(); expect(`${e.constraint ?? ''} ${e.message}`).toMatch(rule); };
    const one = async (query: string, ...args: unknown[]) => (await sql.query(query, args)).rows[0];
    let a: string, b: string, inv: any, mine: any, theirs: any;
    beforeAll(async () => {
      a = (await one(`SELECT id FROM "User" WHERE mobile = '9111111111'`)).id; b = (await one(`SELECT "adminId" id FROM "Product" WHERE "adminId" <> $1 LIMIT 1`, a)).id;
      inv = await one(`SELECT * FROM "Invoice" WHERE "adminId" = $1 AND "grandTotal" > 100 LIMIT 1`, a);
      mine = await one(`SELECT * FROM "Product" WHERE "adminId" = $1 AND stock > 0 LIMIT 1`, a); theirs = await one(`SELECT * FROM "Product" WHERE "adminId" = $1 LIMIT 1`, b);
      expect([inv, mine, theirs].every(Boolean)).toBe(true);
    });
    it('one shop can never point to another shop', async () => {
      const party = await one(`SELECT id FROM "Party" WHERE "adminId" = $1 LIMIT 1`, a), loc = await one(`SELECT id FROM "Location" WHERE "adminId" = $1 LIMIT 1`, a);
      await refuse(`INSERT INTO "PartyRate" (id, "adminId", "partyId", "productId", rate, "updatedAt") VALUES ('x', $1, $2, $3, 1, now())`, [a, party.id, theirs.id], /PartyRate_productId_same_shop/);
      await refuse(`INSERT INTO "StockBatch" (id, "adminId", "productId", "locationId") VALUES ('x', $1, $2, $3)`, [b, theirs.id, loc.id], /StockBatch_locationId_same_shop/);
      await refuse(`UPDATE "InvoiceItem" SET "productId" = $2 WHERE "invoiceId" = $1`, [inv.id, theirs.id], /another shop|badla/);
      await refuse(`INSERT INTO "InvoiceItem" (id, "invoiceId", "productId", name, unit, "gstRate", quantity, rate, "taxableAmt", "cgstAmt", "sgstAmt", "igstAmt", total) VALUES ('x', $1, $2, 'x', 'PCS', 0, 1, 1, 1, 0, 0, 0, 1)`, [inv.id, theirs.id], /another shop/);
      await refuse(`INSERT INTO "Expense" (id, "adminId", title, amount, date) VALUES ('x', 'koi-nahi', 'x', 1, now())`, [], /Expense_shop_fk/);
    });
    it('wrong arithmetic is not stored', async () => {
      await refuse(`UPDATE "Product" SET stock = -1 WHERE id = $1`, [mine.id], /stock_not_negative/);
      await refuse(`UPDATE "Invoice" SET "dueAmount" = "dueAmount" + 1 WHERE id = $1`, [inv.id], /due_adds_up/);
      await refuse(`UPDATE "Invoice" SET "paidAmount" = 0 WHERE id = $1 AND "paidAmount" > 0`, [(await one(`SELECT id FROM "Invoice" WHERE "paidAmount" > 0 LIMIT 1`)).id], /due_adds_up/);
      await refuse(`UPDATE "StockMovement" SET direction = 'UP' WHERE "productId" = $1`, [mine.id], /badla/);
      await refuse(`UPDATE "Product" SET "altUnit" = 'BOX', "altFactor" = 0 WHERE id = $1`, [mine.id], /two_units_ok/);
    });
    it('issued bills and history cannot be changed or removed', async () => {
      await refuse(`UPDATE "Invoice" SET "grandTotal" = "grandTotal" - 100, "dueAmount" = "dueAmount" - 100, "roundOff" = "roundOff" - 100 WHERE id = $1`, [inv.id], /badla/);
      await refuse(`UPDATE "Invoice" SET "invoiceNumber" = 'X-1' WHERE id = $1`, [inv.id], /badla/);
      await refuse(`DELETE FROM "Invoice" WHERE id = $1`, [inv.id], /hataya/); await refuse(`DELETE FROM "AuditLog"`, [], /hataya/); await refuse(`UPDATE "CreditNote" SET total = 0`, [], /badla/);
      await sql.query(`UPDATE "Invoice" SET "eWayBillNo" = 'E1' WHERE id = $1`, [inv.id]);   // what may change still can
    });
    it('the shop file has every table, whole, and only this shop', async () => {
      const f = await ok(A, 'GET', '/backup/export'), n = async (t: string) => Number((await one(`SELECT count(*) n FROM "${t}" WHERE "adminId" = $1`, a)).n);
      expect(Object.keys(f)).toHaveLength(27);
      for (const [k, t] of [['invoices', 'Invoice'], ['movements', 'StockMovement'], ['products', 'Product'], ['customers', 'Party'], ['purchases', 'Purchase'], ['documents', 'SalesDoc']]) { expect(f[k], k).toHaveLength(await n(t)); expect(f[k].every((x: any) => x.adminId === a)).toBe(true); }
      const i = f.invoices.find((x: any) => x.id === inv.id); expect(i.grandTotal).toBe(Number(inv.grandTotal)); expect(i.items.length).toBeGreaterThan(0); expect(JSON.stringify(f)).not.toMatch(/passwordHash|razorpayKeySecret/);
    });
  });

  it('books are consistent after everything above', async () => {
    const q = async (s: string) => (await sql.query(s)).rows;
    for (const [name, query] of CHECKS) expect(await q(query), name).toEqual([]);
    expect(JSON.stringify(await q('SELECT "newValue" FROM "AuditLog"'))).not.toMatch(/owner1234|worker1234|"shh"/);
  });
});
