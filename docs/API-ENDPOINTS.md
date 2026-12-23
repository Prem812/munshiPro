# API endpoints used by the frontend

Collected from the code. The NestJS backend has to provide all of these. `:id` marks a value filled in at run time.

Socket.IO (server root): emits `joinDM`, `joinTicket`, `ticketMessage`, `ticketStatusChanged`, `sendDM`; listens to `newTicketMessage`, `newDM`, `ticketStatusChanged`.

## ai

| Method | Path | Used in |
|---|---|---|
| GET | `/ai/auto-marketing` | AIFeatures |
| POST | `/ai/chat` | AIChatbot |
| POST | `/ai/command` | AIFeatures |
| POST | `/ai/confirm-price` | AIFeatures |
| GET | `/ai/predictions` | AIFeatures |

## audit

| Method | Path | Used in |
|---|---|---|
| GET | `/audit/logs` | AuditLogs |

## auth

| Method | Path | Used in |
|---|---|---|
| POST | `/auth/login` | Login |
| POST | `/auth/logout` | CustomerLayout, Sidebar, SuperAdminLayout |
| POST | `/auth/pin/set` | PinLock, Settings |
| POST | `/auth/pin/verify` | PinLock, Settings |
| GET | `/auth/profile` | CustomerCart |
| DELETE | `/auth/session/:id` | Settings |
| GET | `/auth/session` | PinLock, Billing, Settings |
| POST | `/auth/verify-otp` | Login |

## bill-themes

| Method | Path | Used in |
|---|---|---|
| DELETE | `/bill-themes/:id` | SuperAdminBillThemes |
| PUT | `/bill-themes/:id` | SuperAdminBillThemes |
| GET | `/bill-themes/my-theme` | AdminBillThemeSelector |
| GET | `/bill-themes/public` | AdminBillThemeSelector |
| POST | `/bill-themes/seed` | SuperAdminBillThemes |
| PUT | `/bill-themes/select` | AdminBillThemeSelector |
| GET | `/bill-themes` | SuperAdminBillThemes |
| POST | `/bill-themes` | SuperAdminBillThemes |

## bookings

| Method | Path | Used in |
|---|---|---|
| PATCH | `/bookings/:id/cancel` | CustomerBookings |
| PATCH | `/bookings/:id/price` | AdminBookings |
| GET | `/bookings/admin/stats` | AdminBookings |
| GET | `/bookings/admin` | AdminBookings |
| GET | `/bookings/my` | CustomerBookings |
| POST | `/bookings` | CustomerBookings |

## coupons

| Method | Path | Used in |
|---|---|---|
| DELETE | `/coupons/:id` | useApi, Coupons |
| PATCH | `/coupons/:id` | Coupons |
| GET | `/coupons/suggest` | Billing |
| POST | `/coupons/validate-subscription` | Subscription |
| POST | `/coupons/validate` | Billing, CustomerCart |
| GET | `/coupons` | useApi, Coupons |
| POST | `/coupons` | useApi, Coupons |

## crm

| Method | Path | Used in |
|---|---|---|
| GET | `/crm/dashboard` | CRM |
| POST | `/crm/leads/:id/calls` | CRM |
| POST | `/crm/leads/:id/convert` | CRM |
| POST | `/crm/leads/:id/meetings` | CRM |
| PUT | `/crm/leads/:id` | CRM |
| GET | `/crm/leads` | CRM |
| POST | `/crm/leads` | CRM |

## customer-orders

| Method | Path | Used in |
|---|---|---|
| PATCH | `/customer-orders/:id/approve` | Orders |
| PATCH | `/customer-orders/:id/cancel` | Orders |
| GET | `/customer-orders/admin-incoming` | Orders |
| GET | `/customer-orders/my-orders` | CustomerOrders |
| POST | `/customer-orders` | syncService, CustomerBills, CustomerCart |

## customers

| Method | Path | Used in |
|---|---|---|
| GET | `/customers/:id/invoices` | usePageData, Customers |
| POST | `/customers/admin/add` | useApi, Customers |
| GET | `/customers/admin/all` | useApi, Customers |
| GET | `/customers/admin/ledger/:id` | useApi, usePageData |
| PUT | `/customers/admin/orders/:id/approve` | useApi |
| GET | `/customers/admin/pending-orders` | useApi |
| GET | `/customers/my-stores` | CustomerBookings, CustomerCart |
| GET | `/customers/search` | Billing |

## employees

| Method | Path | Used in |
|---|---|---|
| DELETE | `/employees/:id` | Employees |
| PUT | `/employees/:id` | Employees |
| POST | `/employees/attendance/bulk` | Employees |
| GET | `/employees/attendance/daily` | useApi, Employees |
| GET | `/employees/my-permissions` | Sidebar |
| PUT | `/employees/salary/:id/pay` | Employees |
| POST | `/employees/salary/generate` | Employees |
| GET | `/employees/salary/monthly` | useApi, Employees |
| GET | `/employees` | useApi, Employees |
| POST | `/employees` | Employees |

## expenses

| Method | Path | Used in |
|---|---|---|
| DELETE | `/expenses/:id` | useApi, Expenses |
| GET | `/expenses` | useApi, Expenses |
| POST | `/expenses` | useApi, Expenses |

## gst-return

| Method | Path | Used in |
|---|---|---|
| GET | `/gst-return/:id` | usePageData |
| GET | `/gst-return/download-csv` | GstReturn |
| POST | `/gst-return/e-invoice/:id` | EInvoice |
| POST | `/gst-return/e-way-bill/:id` | EInvoice |
| POST | `/gst-return/file-gstr1` | GstReturn |
| GET | `/gst-return/filing-config` | GstReturn |
| GET | `/gst-return/gstr1` | GstReturn |
| GET | `/gst-return/gstr3b` | GstReturn |
| GET | `/gst-return/invoice-status/:id` | EInvoice |
| GET | `/gst-return/quarterly` | GstReturn |
| GET | `/gst-return/superadmin/all` | GstReturn, SuperAdminDashboard |

## invoices

| Method | Path | Used in |
|---|---|---|
| POST | `/invoices/:id/notify-due` | Billing |
| POST | `/invoices/:id/pay` | Billing |
| POST | `/invoices/:id/return` | Billing |
| GET | `/invoices/:id` | Billing |
| GET | `/invoices/my-bills` | CustomerBills |
| GET | `/invoices/search/:id` | Billing |
| GET | `/invoices` | useApi, usePageData, Billing, Dashboard, EInvoice, Reports |
| POST | `/invoices` | useApi, Billing |

## locations

| Method | Path | Used in |
|---|---|---|
| GET | `/locations/products` | Billing |
| GET | `/locations` | StockMovements |

## loyalty

| Method | Path | Used in |
|---|---|---|
| POST | `/loyalty/bonus/:id` | LoyaltySummary |
| GET | `/loyalty/my` | CustomerLoyalty |
| POST | `/loyalty/redeem-cashback` | CustomerLoyalty |
| POST | `/loyalty/redeem-points` | CustomerLoyalty |
| GET | `/loyalty/summary` | LoyaltySummary |

## multistore

| Method | Path | Used in |
|---|---|---|
| GET | `/multistore/inventory-summary` | MultiStore |
| GET | `/multistore/stores` | MultiStore |
| POST | `/multistore/stores` | MultiStore |
| PATCH | `/multistore/transfers/:id/cancel` | MultiStore |
| PATCH | `/multistore/transfers/:id/complete` | MultiStore |
| GET | `/multistore/transfers` | MultiStore |
| POST | `/multistore/transfers` | MultiStore |

## notifications

| Method | Path | Used in |
|---|---|---|
| PUT | `/notifications/:id/read` | Sidebar |
| PUT | `/notifications/read-all` | Sidebar |
| GET | `/notifications/unread` | Sidebar, useApi |

## order-list

| Method | Path | Used in |
|---|---|---|
| PUT | `/order-list/:id/status` | OrderList, StockMovements |
| DELETE | `/order-list/:id` | OrderList, StockMovements |
| PUT | `/order-list/:id` | OrderList, StockMovements |
| GET | `/order-list/history` | OrderList, StockMovements |
| GET | `/order-list/pending-inwards` | Purchases, StockMovements |
| POST | `/order-list/send` | OrderList, StockMovements |
| GET | `/order-list` | OrderList, StockMovements |
| POST | `/order-list` | OrderList, StockMovements |

## payments

| Method | Path | Used in |
|---|---|---|
| POST | `/payments/create-temp-order` | Billing |
| POST | `/payments/invoice/:id/create-order` | Billing, PaymentQR |
| GET | `/payments/invoice/:id/status` | PaymentQR |
| POST | `/payments/invoice/:id/upi-qr` | Billing, PaymentQR |
| POST | `/payments/invoice/verify` | Billing, PaymentQR |
| POST | `/payments/order/:id/create-order` | PaymentQR |
| POST | `/payments/order/:id/upi-qr` | PaymentQR |
| POST | `/payments/order/verify` | PaymentQR |
| GET | `/payments/razorpay-key` | Billing, PaymentQR |
| POST | `/payments/razorpay/order` | Subscription |
| POST | `/payments/razorpay/verify` | Subscription |
| GET | `/payments/upi-qr` | Billing, PaymentQR |

## plans

| Method | Path | Used in |
|---|---|---|
| PUT | `/plans/:id` | SuperAdminPlans |
| GET | `/plans/churn` | SuperAdminChurn |
| GET | `/plans/coupon-analytics` | SuperAdminRevenue |
| GET | `/plans/public` | Subscription |
| GET | `/plans/revenue-stats` | SuperAdminRevenue |
| POST | `/plans/seed` | SuperAdminPlans |
| GET | `/plans` | SuperAdminPlans |
| POST | `/plans` | SuperAdminPlans |

## products

| Method | Path | Used in |
|---|---|---|
| GET | `/products/:id/ledger` | Inventory |
| POST | `/products/:id/regenerate-barcode` | BarcodeManager |
| POST | `/products/:id/stock-in` | StockMovements |
| POST | `/products/:id/stock-out` | StockMovements |
| POST | `/products/:id/transfer` | StockMovements |
| DELETE | `/products/:id` | useApi, Inventory |
| PUT | `/products/:id` | useApi, Inventory |
| GET | `/products/barcode/:id` | BarcodeManager, Billing |
| POST | `/products/bulk` | Inventory |
| GET | `/products/low-stock` | useApi, StockMovements |
| GET | `/products/movement-summary` | StockMovements |
| GET | `/products/movements` | useApi, StockMovements |
| GET | `/products/public` | CustomerCart |
| GET | `/products/sku/:id` | BarcodeManager, Billing |
| GET | `/products/valuation` | StockMovements |
| GET | `/products` | SyncManager, useApi, usePageData, BarcodeManager, Billing, CustomerBookings, Dashboard, Inventory, MultiStore, OrderList, Purchases, Reports, StockMovements |
| POST | `/products` | useApi, Inventory, OrderList, StockMovements |

## purchases

| Method | Path | Used in |
|---|---|---|
| DELETE | `/purchases/:id` | Purchases, StockMovements |
| PUT | `/purchases/:id` | Purchases, StockMovements |
| GET | `/purchases/suppliers/:id/ledger` | Purchases, StockMovements |
| POST | `/purchases/suppliers/:id/payment` | Purchases, StockMovements |
| PUT | `/purchases/suppliers/:id` | Purchases, StockMovements |
| GET | `/purchases/suppliers` | useApi, OrderList, Purchases, StockMovements |
| POST | `/purchases/suppliers` | Purchases, StockMovements |
| GET | `/purchases` | useApi, Purchases, StockMovements |
| POST | `/purchases` | useApi, Purchases, StockMovements |

## push

| Method | Path | Used in |
|---|---|---|
| POST | `/push/subscribe` | usePushNotifications |
| POST | `/push/test` | usePushNotifications |
| GET | `/push/vapid-key` | usePushNotifications |

## sa-config

| Method | Path | Used in |
|---|---|---|
| GET | `/sa-config` | SuperAdminAiControl |
| PUT | `/sa-config` | SuperAdminAiControl |

## sa-employees

| Method | Path | Used in |
|---|---|---|
| DELETE | `/sa-employees/:id` | SuperAdminEmployees |
| PUT | `/sa-employees/:id` | SuperAdminEmployees |
| GET | `/sa-employees/roles` | SuperAdminEmployees |
| GET | `/sa-employees` | SuperAdminEmployees |
| POST | `/sa-employees` | SuperAdminEmployees |

## settings

| Method | Path | Used in |
|---|---|---|
| GET | `/settings/allowed-ips` | Settings |
| PUT | `/settings/allowed-ips` | Settings |
| GET | `/settings/check-ip` | App |
| PUT | `/settings/config` | useApi, Settings |
| PUT | `/settings/password` | CustomerSettings, Settings |
| PUT | `/settings/profile` | Settings |
| GET | `/settings` | useApi, Settings, Billing |

## tally

| Method | Path | Used in |
|---|---|---|
| GET | `/tally/:id` | TallyExport |

## tickets

| Method | Path | Used in |
|---|---|---|
| PUT | `/tickets/:id/forward` | Support |
| GET | `/tickets/:id/messages` | SuperAdminTickets, Support |
| PUT | `/tickets/:id/status` | SuperAdminTickets, Support |
| GET | `/tickets/all` | SuperAdminTickets |
| GET | `/tickets/dm/:id` | Support |
| GET | `/tickets/dm/my-admin/id` | Support |
| GET | `/tickets/dm/my-employees/list` | Support |
| GET | `/tickets/dm/unread/count` | Support |
| GET | `/tickets/my` | Support |
| GET | `/tickets` | Support |
| POST | `/tickets` | Support |

## users

| Method | Path | Used in |
|---|---|---|
| PATCH | `/users/admin/:id/status` | ManageShops |
| PUT | `/users/admin/:id/subscription` | ManageShops |
| PUT | `/users/admin/onboarding` | Onboarding |
| POST | `/users/admin/toggle-status` | SuperAdminDashboard |
| POST | `/users/admin/update-subscription` | SuperAdminDashboard |
| GET | `/users/admins` | ManageShops, SuperAdminDashboard |
| POST | `/users/admin` | ManageShops |
| PUT | `/users/customer/onboarding` | CustomerOnboarding |
| GET | `/users/customer/stats` | CustomerDashboard |
| GET | `/users/demo-accounts` | DemoAccounts |
| DELETE | `/users/demo/:id` | DemoAccounts |
| POST | `/users/demo` | DemoAccounts |
| GET | `/users/maintenance` | App, ManageShops |
| PATCH | `/users/profile/update` | CustomerSettings, SuperAdminSettings |
| GET | `/users/stats` | SuperAdminDashboard |
| PATCH | `/users/superadmin/maintenance` | ManageShops |
| POST | `/users/superadmin/send-otp` | ManageShops |
