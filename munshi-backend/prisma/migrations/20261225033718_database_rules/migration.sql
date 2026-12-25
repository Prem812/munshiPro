-- DropIndex
DROP INDEX "Supplier_adminId_idx";

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Party_adminId_id_key" ON "Party"("adminId", "id");

-- CreateIndex
CREATE INDEX "PartyRate_productId_idx" ON "PartyRate"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "Store_adminId_id_key" ON "Store"("adminId", "id");

-- CreateIndex
CREATE INDEX "Location_storeId_idx" ON "Location"("storeId");

-- CreateIndex
CREATE UNIQUE INDEX "Location_adminId_id_key" ON "Location"("adminId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Product_adminId_id_key" ON "Product"("adminId", "id");

-- CreateIndex
CREATE INDEX "StoreTransfer_productId_idx" ON "StoreTransfer"("productId");

-- CreateIndex
CREATE INDEX "OrderListItem_productId_idx" ON "OrderListItem"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "Supplier_adminId_id_key" ON "Supplier"("adminId", "id");

-- CreateIndex
CREATE INDEX "Purchase_supplierId_idx" ON "Purchase"("supplierId");

-- CreateIndex
CREATE UNIQUE INDEX "Purchase_adminId_id_key" ON "Purchase"("adminId", "id");

-- CreateIndex
CREATE INDEX "PurchaseItem_purchaseId_idx" ON "PurchaseItem"("purchaseId");

-- CreateIndex
CREATE INDEX "PurchaseItem_productId_idx" ON "PurchaseItem"("productId");

-- CreateIndex
CREATE INDEX "SupplierPayment_purchaseId_idx" ON "SupplierPayment"("purchaseId");

-- CreateIndex
CREATE INDEX "SupplierPayment_adminId_createdAt_idx" ON "SupplierPayment"("adminId", "createdAt");

-- CreateIndex
CREATE INDEX "DebitNote_purchaseId_idx" ON "DebitNote"("purchaseId");

-- CreateIndex
CREATE INDEX "DebitNote_supplierId_idx" ON "DebitNote"("supplierId");

-- CreateIndex
CREATE INDEX "DebitNote_adminId_date_idx" ON "DebitNote"("adminId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_adminId_id_key" ON "Invoice"("adminId", "id");

-- CreateIndex
CREATE INDEX "CreditNote_invoiceId_idx" ON "CreditNote"("invoiceId");

-- CreateIndex
CREATE INDEX "CustomerOrder_partyId_idx" ON "CustomerOrder"("partyId");

-- CreateIndex
CREATE INDEX "Booking_partyId_idx" ON "Booking"("partyId");

-- CreateIndex
CREATE INDEX "Booking_productId_idx" ON "Booking"("productId");

-- CreateIndex
CREATE INDEX "Notification_adminId_createdAt_idx" ON "Notification"("adminId", "createdAt");

-- ───────────── Written by hand: what Prisma's schema cannot say. Explained in docs/DATABASE.md ─────────────

-- Adds one rule. New rows must always obey it. If old rows break it, the update still goes through and a warning names the rule.
CREATE FUNCTION pg_temp.rule(tbl text, rule_name text, def text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I %s NOT VALID', tbl, rule_name, def);
  BEGIN
    EXECUTE format('ALTER TABLE %I VALIDATE CONSTRAINT %I', tbl, rule_name);
  EXCEPTION WHEN check_violation OR foreign_key_violation THEN
    RAISE WARNING 'Purane data me gadbad: % (%). %', rule_name, tbl, SQLERRM;
  END;
END $$;

-- 1. Every shop-owned row belongs to a shop that exists
SELECT pg_temp.rule(t, t || '_shop_fk', 'FOREIGN KEY ("adminId") REFERENCES "User"(id)')
FROM unnest(ARRAY['Counter','Party','Store','Product','Supplier','Expense','Employee','Coupon','Notification','SalesDoc','PaymentOrder','Ticket']) t;

-- 2. A row can only point to a row of the same shop: (adminId, id) travel together
SELECT pg_temp.rule(t, t || '_' || col || '_same_shop', format('FOREIGN KEY ("adminId", %I) REFERENCES %I ("adminId", id)', col, parent))
FROM (VALUES
  ('Location','storeId','Store'), ('StockBatch','productId','Product'), ('StockBatch','locationId','Location'),
  ('StockMovement','productId','Product'), ('StockMovement','locationId','Location'), ('SerialNumber','productId','Product'),
  ('StoreTransfer','productId','Product'), ('StoreTransfer','fromStoreId','Store'), ('StoreTransfer','toStoreId','Store'), ('OrderListItem','productId','Product'),
  ('Purchase','supplierId','Supplier'), ('SupplierPayment','supplierId','Supplier'), ('SupplierPayment','purchaseId','Purchase'), ('DebitNote','supplierId','Supplier'), ('DebitNote','purchaseId','Purchase'),
  ('PartyRate','partyId','Party'), ('PartyRate','productId','Product'), ('PartyBrandDiscount','partyId','Party'), ('Loyalty','partyId','Party'),
  ('Invoice','partyId','Party'), ('Invoice','storeId','Store'), ('InvoicePayment','invoiceId','Invoice'), ('CreditNote','invoiceId','Invoice'),
  ('SalesDoc','storeId','Store'), ('SalesDoc','invoiceId','Invoice'), ('CustomerOrder','partyId','Party'), ('CustomerOrder','invoiceId','Invoice'),
  ('Booking','partyId','Party'), ('Booking','productId','Product'), ('Booking','invoiceId','Invoice')
) r(t, col, parent);

SELECT pg_temp.rule(t, t || '_' || col || '_fk', format('FOREIGN KEY (%I) REFERENCES %I(id) ON DELETE %s', col, parent, del))
FROM (VALUES
  ('Invoice','createdById','User','SET NULL'), ('SerialNumber','invoiceItemId','InvoiceItem','SET NULL'), ('PurchaseItem','stockBatchId','StockBatch','SET NULL'),
  ('Ticket','raisedById','User','NO ACTION'), ('PushSubscription','userId','User','CASCADE'), ('DirectMessage','fromId','User','CASCADE'), ('DirectMessage','toId','User','CASCADE')
) r(t, col, parent, del);

-- Bill and purchase lines carry no adminId of their own, so their product is checked against the bill's shop
CREATE FUNCTION line_same_shop() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE shop text;
BEGIN
  IF TG_TABLE_NAME = 'InvoiceItem' THEN SELECT "adminId" INTO shop FROM "Invoice" WHERE id = NEW."invoiceId";
  ELSE SELECT "adminId" INTO shop FROM "Purchase" WHERE id = NEW."purchaseId"; END IF;
  IF shop IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Product" WHERE id = NEW."productId" AND "adminId" = shop) THEN
    RAISE EXCEPTION '% line points to a product of another shop', TG_TABLE_NAME USING ERRCODE = 'foreign_key_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "InvoiceItem_same_shop" BEFORE INSERT OR UPDATE OF "productId", "invoiceId" ON "InvoiceItem" FOR EACH ROW EXECUTE FUNCTION line_same_shop();
CREATE TRIGGER "PurchaseItem_same_shop" BEFORE INSERT OR UPDATE OF "productId", "purchaseId" ON "PurchaseItem" FOR EACH ROW EXECUTE FUNCTION line_same_shop();

-- 3. Numbers that can never be right
SELECT pg_temp.rule(t, t || '_' || rule_name, 'CHECK (' || def || ')')
FROM (VALUES
  ('Product','stock_not_negative','stock >= 0'),
  ('Product','prices_ok','"purchasePrice" >= 0 AND "basePrice" >= 0 AND "gstRate" BETWEEN 0 AND 100 AND "minQuantity" >= 0 AND "maxQuantity" >= 0'),
  ('Product','two_units_ok','("altUnit" IS NULL AND "altFactor" IS NULL) OR ("altUnit" IS NOT NULL AND "altFactor" > 0 AND "altUnit" <> unit AND COALESCE("altPrice", 0) >= 0)'),
  ('StockBatch','quantity_not_negative','quantity >= 0 AND cost >= 0'),
  ('StockMovement','direction_ok','direction IN (''IN'',''OUT'') AND qty >= 0 AND "newStock" >= 0'),
  ('SerialNumber','status_ok','status IN (''IN_STOCK'',''SOLD'',''SCRAPPED'')'),
  ('StoreTransfer','ok','quantity > 0 AND "fromStoreId" <> "toStoreId" AND status IN (''PENDING'',''COMPLETED'',''CANCELLED'')'),
  ('OrderListItem','status_ok','status IN (''PENDING'',''SENT'',''COMPLETED'',''CANCELLED'')'),
  ('Party','credit_ok','COALESCE("creditLimit", 0) >= 0 AND COALESCE("creditDays", 0) >= 0'),
  ('PartyRate','rate_ok','rate >= 0'),
  ('PartyBrandDiscount','percent_ok','percent > 0 AND percent <= 100'),
  ('Purchase','amounts_ok','charges >= 0 AND "taxableAmount" >= 0 AND cgst >= 0 AND sgst >= 0 AND igst >= 0 AND "paidAmount" >= 0'),
  ('Purchase','total_adds_up','"totalAmount" = "taxableAmount" + cgst + sgst + igst'),
  ('PurchaseItem','ok','quantity > 0 AND "returnedQty" BETWEEN 0 AND quantity AND factor > 0 AND rate >= 0 AND "gstRate" BETWEEN 0 AND 100'),
  ('Invoice','amounts_ok','discount >= 0 AND "chargeTotal" >= 0 AND "totalTaxable" >= 0 AND "totalCgst" >= 0 AND "totalSgst" >= 0 AND "totalIgst" >= 0 AND "grandTotal" >= 0 AND "paidAmount" >= 0 AND "returnedAmount" >= 0 AND "refundedAmount" >= 0'),
  ('Invoice','total_adds_up','"grandTotal" = "totalTaxable" + "totalCgst" + "totalSgst" + "totalIgst" + "roundOff"'),
  ('Invoice','due_adds_up','"dueAmount" = "grandTotal" - "returnedAmount" - "paidAmount" + "refundedAmount"'),
  ('Invoice','one_kind_of_gst','"totalCgst" = "totalSgst" AND ("totalIgst" = 0 OR "totalCgst" = 0)'),
  ('Invoice','status_ok','"paymentStatus" IN (''PAID'',''PARTIAL'',''UNPAID'') AND "docType" IN (''TAX_INVOICE'',''BILL_OF_SUPPLY'',''INVOICE_CUM_BILL'',''COMPOSITION'',''NON_GST'')'),
  ('InvoiceItem','ok','quantity > 0 AND "returnedQty" BETWEEN 0 AND quantity AND factor > 0 AND rate >= 0 AND "gstRate" BETWEEN 0 AND 100 AND "taxableAmt" >= 0'),
  ('CreditNote','money_adds_up','total >= 0 AND total = refunded + "dueReduced"'),
  ('DebitNote','total_adds_up','total = taxable + cgst + sgst + igst'),
  ('SalesDoc','kind_ok','kind IN (''QT'',''DC'') AND status IN (''OPEN'',''BILLED'',''CANCELLED'')'),
  ('Coupon','ok','"discountType" IN (''PERCENTAGE'',''FLAT'') AND "discountValue" >= 0 AND "usageCount" >= 0'),
  ('Loyalty','not_negative','points >= 0 AND "cashbackBalance" >= 0'),
  ('CustomerOrder','status_ok','status IN (''PENDING'',''APPROVED'',''CANCELLED'')'),
  ('Booking','ok','quantity > 0 AND "advanceAmount" >= 0 AND status IN (''ACTIVE'',''REDEEMED'',''CANCELLED'',''EXPIRED'')'),
  ('Expense','amount_ok','amount >= 0'),
  ('Attendance','status_ok','status IN (''PRESENT'',''ABSENT'',''HALF_DAY'',''LEAVE'',''HOLIDAY'')'),
  ('SalarySlip','month_ok','month BETWEEN 1 AND 12 AND year BETWEEN 2000 AND 2200 AND "netPayable" >= 0'),
  ('Counter','next_ok','next >= 1'),
  ('User','role_ok','role IN (''SUPERADMIN'',''ADMIN'',''CUSTOMER'') OR (role = ''EMPLOYEE'' AND "adminId" IS NOT NULL)'),
  ('User','gst_scheme_ok','"gstScheme" IN (''REGULAR'',''COMPOSITION'')')
) r(t, rule_name, def);

-- 4. An issued bill stays as issued. Mistakes are corrected with a credit note, and bill numbers must have no gaps.
CREATE FUNCTION keep_record() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% ka record badla ya hataya nahi ja sakta', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
END $$;
CREATE TRIGGER "Invoice_keep" BEFORE DELETE ON "Invoice" FOR EACH ROW EXECUTE FUNCTION keep_record();
CREATE TRIGGER "Invoice_fixed" BEFORE UPDATE ON "Invoice" FOR EACH ROW
  WHEN ((OLD."adminId", OLD."invoiceNumber", OLD.date, OLD."partyId", OLD."partyGstin", OLD."isInterState", OLD."docType", OLD.discount, OLD."totalTaxable", OLD."totalCgst", OLD."totalSgst", OLD."totalIgst", OLD."roundOff", OLD."grandTotal")
    IS DISTINCT FROM (NEW."adminId", NEW."invoiceNumber", NEW.date, NEW."partyId", NEW."partyGstin", NEW."isInterState", NEW."docType", NEW.discount, NEW."totalTaxable", NEW."totalCgst", NEW."totalSgst", NEW."totalIgst", NEW."roundOff", NEW."grandTotal"))
  EXECUTE FUNCTION keep_record();
CREATE TRIGGER "InvoiceItem_keep" BEFORE DELETE ON "InvoiceItem" FOR EACH ROW EXECUTE FUNCTION keep_record();
CREATE TRIGGER "InvoiceItem_fixed" BEFORE UPDATE ON "InvoiceItem" FOR EACH ROW
  WHEN ((OLD."invoiceId", OLD."productId", OLD.name, OLD."hsnCode", OLD."gstRate", OLD.quantity, OLD.factor, OLD.rate, OLD."taxableAmt", OLD."cgstAmt", OLD."sgstAmt", OLD."igstAmt", OLD.total)
    IS DISTINCT FROM (NEW."invoiceId", NEW."productId", NEW.name, NEW."hsnCode", NEW."gstRate", NEW.quantity, NEW.factor, NEW.rate, NEW."taxableAmt", NEW."cgstAmt", NEW."sgstAmt", NEW."igstAmt", NEW.total))
  EXECUTE FUNCTION keep_record();
CREATE TRIGGER "CreditNote_keep" BEFORE UPDATE OR DELETE ON "CreditNote" FOR EACH ROW EXECUTE FUNCTION keep_record();
CREATE TRIGGER "StockMovement_keep" BEFORE UPDATE OR DELETE ON "StockMovement" FOR EACH ROW EXECUTE FUNCTION keep_record();
CREATE TRIGGER "AuditLog_keep" BEFORE UPDATE OR DELETE ON "AuditLog" FOR EACH ROW EXECUTE FUNCTION keep_record();
