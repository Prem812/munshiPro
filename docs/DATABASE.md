# Database ka design

PostgreSQL, 47 table. Asli design `munshi-backend/prisma/schema.prisma` me hai; jo niyam Prisma nahi likh sakta wo `prisma/migrations/*_database_rules/migration.sql` me hain.

## Mool baatein

- **Dukaan = uske malik ki `User` row.** Dukaan ki har table me `adminId` hota hai. Bill aur purchase ki lines apne bill se dukaan jaanti hain.
- **Paisa `numeric(14,2)`, maatra `numeric(14,3)`, 1 piece ka kharid daam `numeric(14,4)`.** Float kahin nahi, isliye paise ka farak nahi aata.
- **Stock teen jagah milta hai:** `Product.stock` = `StockBatch.quantity` ka jod = `StockMovement` ka jod. Sirf `StockService` ise badalta hai.
- **Bill us din ki photo hai.** Customer ka naam, maal ka naam, HSN, rate aur kharid daam bill me hi likhe jate hain. Baad me product ka daam badle to purana bill nahi badalta.
- **Samay UTC me** rakha jata hai, screen aur GST return India ke samay se bante hain.

## Database khud kya rokta hai

| Niyam | Kaise |
|---|---|
| Ek dukaan ki row doosri dukaan se nahi judti | `(adminId, id)` par foreign key (`*_same_shop`), aur lines par trigger |
| Dukaan jo hai hi nahi, uska data nahi | `*_shop_fk` |
| Stock, rate, paisa minus me nahi | CHECK |
| Bill ka total aur baaki sahi baithe | `Invoice_total_adds_up`, `Invoice_due_adds_up` |
| CGST = SGST, aur IGST ke saath CGST nahi | `Invoice_one_kind_of_gst` |
| Status sirf jaane hue shabd | `*_status_ok` |
| Bana hua bill, credit note, stock ka itihaas, audit log na badle na hate | trigger `*_keep`, `*_fixed` |

Niyam tootne par kuch save nahi hota, screen par "mel nahi baitha" aata hai aur server log me niyam ka naam.

Naya status ya naya hisaab jodna ho to pehle uska CHECK naye migration me badlein.

## Jaanch

```bash
npm run db:check    # sirf padhta hai; stock, bill aur payment ke jod milata hai
```

Backup wapas daalne ke baad, ya koi number ajeeb lage to chalayein.

## Schema badalna

1. `prisma/schema.prisma` badlein.
2. `node scripts/make-migration.mjs <naam>`: SQL ban jayega. CHECK ya trigger usi file me neeche haath se likhein.
3. `npm run db:migrate`.

`prisma migrate dev` ya `prisma db push` **na chalayein**: inhe haath se likhe niyam dikhte nahi, isliye ye unhe hata sakte hain.

Naye niyam purane data par lagte waqt update nahi rokte: purani galat row ho to `db:migrate` chetavni deta hai aur `db:check` use dikhata rehta hai.

Bill, stock ka itihaas ya audit log hataana hi pade (jaise poori dukaan ka data mitana), to pehle us table ka trigger band karna hoga: `ALTER TABLE "Invoice" DISABLE TRIGGER USER`. Pehle backup lein, baad me `ENABLE TRIGGER USER`.

## Kitna bada hoga

60 nakli dukaan, 3 lakh bill (har bill me 3 line): **1.3 GB**, yaani lagbhag 4.4 KB har bill. Roz 100 bill wali dukaan saal me lagbhag 160 MB. Usi data par bill save lagbhag 30 ms, sabse dheemi screen 0.3 second (test server par).

## Tables

### Login aur dukaan

| Table | Kya rakhti hai |
|---|---|
| `User` | Har insaan: super admin, dukaan ka malik, staff, customer. Malik ki row hi dukaan hai. |
| `Session` | Kis phone ya computer par login chalu hai |
| `Passkey` | Chehre ya fingerprint ka login. Sirf public key, chehra kabhi nahi. |
| `AuthChallenge` | Fingerprint login ka 5 minute ka sawal |
| `ShopConfig` | Dukaan ki setting aur keys (encrypt karke) |
| `Counter` | Bill, credit note aadi ka agla number, har saal alag |
| `PushSubscription` | Kis browser par notification bhejna hai |

```mermaid
erDiagram
  User ||--o{ Passkey : userId
  User ||--o{ PushSubscription : userId
  User ||--o{ Session : userId
  BillTheme ||--o{ User : billThemeId
```

### Customer

| Table | Kya rakhti hai |
|---|---|
| `Party` | Customer ya thekedar, udhaar limit ke saath. Har dukaan ki apni list. |
| `PartyRate` | Is customer ke liye is maal ka tay rate |
| `PartyBrandDiscount` | Is customer ko is brand par % chhoot |
| `Loyalty` | Points aur cashback ka balance |
| `LoyaltyTxn` | Points kab mile, kab kate |
| `Coupon` | Discount code aur uski shartein |
| `CustomerOrder` | Customer ka online order, bill banne se pehle |
| `Booking` | Aaj ke rate par advance booking |

```mermaid
erDiagram
  Invoice ||--o{ Booking : invoiceId
  Party ||--o{ Booking : partyId
  Product ||--o{ Booking : productId
  Invoice ||--o{ CustomerOrder : invoiceId
  Party ||--o{ CustomerOrder : partyId
  Party ||--o{ Loyalty : partyId
  Loyalty ||--o{ LoyaltyTxn : loyaltyId
  User ||--o{ Party : userId
  Party ||--o{ PartyBrandDiscount : partyId
  Party ||--o{ PartyRate : partyId
  Product ||--o{ PartyRate : productId
```

### Maal

| Table | Kya rakhti hai |
|---|---|
| `Store` | Dukaan ki branch |
| `Location` | Rack ya godown |
| `Product` | Maal: rate, HSN, GST, do unit, kul stock |
| `StockBatch` | Kaunse rack me, kis daam ka, kitna maal pada hai |
| `StockMovement` | Maal ka har aana-jaana. Badla nahi ja sakta. |
| `SerialNumber` | Ek-ek IMEI ya serial number |
| `StoreTransfer` | Ek branch se doosri me bheja maal |
| `OrderListItem` | Kya mangwana hai |

```mermaid
erDiagram
  Store ||--o{ Location : storeId
  Product ||--o{ OrderListItem : productId
  InvoiceItem ||--o{ SerialNumber : invoiceItemId
  Product ||--o{ SerialNumber : productId
  Location ||--o{ StockBatch : locationId
  Product ||--o{ StockBatch : productId
  Location ||--o{ StockMovement : locationId
  Product ||--o{ StockMovement : productId
  Store ||--o{ StoreTransfer : fromStoreId
  Product ||--o{ StoreTransfer : productId
  Store ||--o{ StoreTransfer : toStoreId
```

### Kharid

| Table | Kya rakhti hai |
|---|---|
| `Supplier` | Jisse maal aata hai |
| `Purchase` | Supplier ka bill |
| `PurchaseItem` | Us bill ki ek line |
| `SupplierPayment` | Supplier ko diya paisa |
| `DebitNote` | Supplier ko wapas kiya maal |

```mermaid
erDiagram
  Purchase ||--o{ DebitNote : purchaseId
  Supplier ||--o{ DebitNote : supplierId
  Supplier ||--o{ Purchase : supplierId
  Product ||--o{ PurchaseItem : productId
  Purchase ||--o{ PurchaseItem : purchaseId
  StockBatch ||--o{ PurchaseItem : stockBatchId
  Purchase ||--o{ SupplierPayment : purchaseId
  Supplier ||--o{ SupplierPayment : supplierId
```

### Bikri

| Table | Kya rakhti hai |
|---|---|
| `Invoice` | Bill. Ban gaya to rakam aur number badal nahi sakte. |
| `InvoiceItem` | Bill ki ek line, jaisi bechi gayi |
| `InvoicePayment` | Bill par aaya ya lautaya paisa |
| `CreditNote` | Customer ne wapas kiya maal |
| `SalesDoc` | Quotation aur delivery challan |
| `PaymentOrder` | Razorpay par shuru hua payment |

```mermaid
erDiagram
  Invoice ||--o{ CreditNote : invoiceId
  User ||--o{ Invoice : createdById
  Party ||--o{ Invoice : partyId
  Store ||--o{ Invoice : storeId
  Invoice ||--o{ InvoiceItem : invoiceId
  Product ||--o{ InvoiceItem : productId
  Invoice ||--o{ InvoicePayment : invoiceId
  Invoice ||--o{ SalesDoc : invoiceId
  Store ||--o{ SalesDoc : storeId
```

### Office

| Table | Kya rakhti hai |
|---|---|
| `Expense` | Dukaan ka kharcha |
| `Employee` | Staff ki naukri: salary, permission |
| `Attendance` | Roz ki haziri |
| `SalarySlip` | Mahine ki salary |
| `Notification` | App ke andar ki soochna |
| `AuditLog` | Kisne kab kya kiya. Badla nahi ja sakta. |
| `Ticket` | Support ki shikayat |
| `TicketMessage` | Shikayat par baatcheet |
| `DirectMessage` | Super admin aur dukaan ki chat |

```mermaid
erDiagram
  Employee ||--o{ Attendance : employeeId
  User ||--o{ DirectMessage : fromId
  User ||--o{ DirectMessage : toId
  User ||--o{ Employee : userId
  Employee ||--o{ SalarySlip : employeeId
  User ||--o{ Ticket : raisedById
  Ticket ||--o{ TicketMessage : ticketId
```

### Platform

| Table | Kya rakhti hai |
|---|---|
| `Plan` | Aapke plan aur unke daam |
| `BillTheme` | Bill ke design |
| `Lead` | Naye grahak jinhe munshiPro bechna hai |
| `PlatformSetting` | Maintenance jaisi poori app ki setting |
