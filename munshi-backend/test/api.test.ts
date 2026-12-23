// Runs the built server against a real, empty PostgreSQL database:
//   TEST_DATABASE_URL=postgresql://user:pass@localhost:5432/munshi_test npm test
// The database is WIPED. Without TEST_DATABASE_URL this file is skipped.
import { ChildProcess, execFileSync, spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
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

  it('books are consistent after everything above', async () => {
    const q = async (s: string) => (await sql.query(s)).rows;
    expect(await q(`SELECT p.name FROM "Product" p LEFT JOIN (SELECT "productId", SUM(quantity) q FROM "StockBatch" GROUP BY 1) b ON b."productId" = p.id WHERE p.stock <> COALESCE(b.q, 0)`)).toEqual([]);
    expect(await q(`SELECT p.name FROM "Product" p LEFT JOIN (SELECT "productId", SUM(CASE direction WHEN 'IN' THEN qty ELSE -qty END) q FROM "StockMovement" GROUP BY 1) m ON m."productId" = p.id WHERE p.stock <> COALESCE(m.q, 0)`)).toEqual([]);
    expect(await q(`SELECT 1 FROM "StockBatch" WHERE quantity < 0`)).toEqual([]);
    expect(await q(`SELECT "invoiceNumber" FROM "Invoice" WHERE "dueAmount" <> "grandTotal" - "returnedAmount" - "paidAmount" + "refundedAmount" OR "dueAmount" < 0`)).toEqual([]);
    expect(await q(`SELECT i."invoiceNumber" FROM "Invoice" i JOIN (SELECT "invoiceId", SUM(amount) a FROM "InvoicePayment" GROUP BY 1) p ON p."invoiceId" = i.id WHERE p.a <> i."paidAmount" - i."refundedAmount"`)).toEqual([]);
    expect(await q(`SELECT i."invoiceNumber" FROM "Invoice" i JOIN (SELECT "invoiceId", SUM(total) t FROM "InvoiceItem" GROUP BY 1) x ON x."invoiceId" = i.id WHERE x.t + i."roundOff" <> i."grandTotal"`)).toEqual([]);
    expect(JSON.stringify(await q('SELECT "newValue" FROM "AuditLog"'))).not.toMatch(/owner1234|worker1234|"shh"/);
  });
});
