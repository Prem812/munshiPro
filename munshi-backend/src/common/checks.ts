/** Sums that must agree across tables. The database cannot promise these by itself, so `npm run db:check` looks. Each query lists what is wrong; no rows = fine. */
export const CHECKS: [string, string][] = [
  ['Product ka stock = uske batch ka jod', `SELECT p."adminId" shop, p.name FROM "Product" p LEFT JOIN (SELECT "productId", SUM(quantity) q FROM "StockBatch" GROUP BY 1) b ON b."productId" = p.id WHERE p.stock <> COALESCE(b.q, 0)`],
  ['Product ka stock = aane-jaane ka jod', `SELECT p."adminId" shop, p.name FROM "Product" p LEFT JOIN (SELECT "productId", SUM(CASE direction WHEN 'IN' THEN qty ELSE -qty END) q FROM "StockMovement" GROUP BY 1) m ON m."productId" = p.id WHERE p.stock <> COALESCE(m.q, 0)`],
  ['Bill ka baaki ulta nahi', `SELECT "adminId" shop, "invoiceNumber" AS name FROM "Invoice" WHERE "dueAmount" < 0`],
  ['Bill ka paid = payment ka jod', `SELECT i."adminId" shop, i."invoiceNumber" AS name FROM "Invoice" i LEFT JOIN (SELECT "invoiceId", SUM(amount) a FROM "InvoicePayment" GROUP BY 1) p ON p."invoiceId" = i.id WHERE COALESCE(p.a, 0) <> i."paidAmount" - i."refundedAmount"`],
  ['Bill ka total = lines ka jod', `SELECT i."adminId" shop, i."invoiceNumber" AS name FROM "Invoice" i LEFT JOIN (SELECT "invoiceId", SUM(total) t FROM "InvoiceItem" GROUP BY 1) x ON x."invoiceId" = i.id WHERE COALESCE(x.t, 0) + i."roundOff" <> i."grandTotal"`],
  ['Database ke niyam sab data par lage hain', `SELECT c.conrelid::regclass::text shop, c.conname::text AS name FROM pg_constraint c WHERE NOT c.convalidated AND c.connamespace = current_schema()::regnamespace`],
];
