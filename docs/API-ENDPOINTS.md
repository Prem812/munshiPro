# API endpoints

Backend ke code se nikala gaya. "Kaun" me role ya employee ki permission hai; khaali = login zaroori ya controller ka apna rule.

Socket.IO (server root), login token `auth: { token }` me: `joinDM`, `joinTicket`, `ticketMessage`, `ticketStatusChanged`, `sendDM`; wapas `newTicketMessage`, `newDM`, `ticketStatusChanged`.

## ai

| Method | Path | Kaun |
|---|---|---|
| GET | `/ai/auto-marketing` | ADMIN |
| POST | `/ai/chat` | ADMIN |
| POST | `/ai/command` | canManageInventory |
| POST | `/ai/confirm-price` | canEditRate |
| GET | `/ai/predictions` | ADMIN |

## audit

| Method | Path | Kaun |
|---|---|---|
| GET | `/audit/logs` | ADMIN, SUPERADMIN |

## auth

| Method | Path | Kaun |
|---|---|---|
| POST | `/auth/login` | Public |
| POST | `/auth/logout` | SUPERADMIN, ADMIN, EMPLOYEE, CUSTOMER |
| GET | `/auth/passkeys` | sab login wale |
| DELETE | `/auth/passkeys/:id` | sab login wale |
| POST | `/auth/passkeys/login/options` | Public |
| POST | `/auth/passkeys/login/verify` | Public |
| POST | `/auth/passkeys/register/options` | sab login wale |
| POST | `/auth/passkeys/register/verify` | sab login wale |
| POST | `/auth/pin/set` | ADMIN |
| POST | `/auth/pin/verify` | ADMIN |
| GET | `/auth/profile` | SUPERADMIN, ADMIN, EMPLOYEE, CUSTOMER |
| GET | `/auth/session` | SUPERADMIN, ADMIN, EMPLOYEE, CUSTOMER |
| DELETE | `/auth/session/:id` | SUPERADMIN, ADMIN, EMPLOYEE, CUSTOMER |
| POST | `/auth/verify-otp` | Public |

## backup

| Method | Path | Kaun |
|---|---|---|
| GET | `/backup/export` | ADMIN |

## bill-themes

| Method | Path | Kaun |
|---|---|---|
| GET | `/bill-themes` | SUPERADMIN |
| POST | `/bill-themes` | SUPERADMIN |
| DELETE | `/bill-themes/:id` | SUPERADMIN |
| PUT | `/bill-themes/:id` | SUPERADMIN |
| GET | `/bill-themes/my-theme` | ADMIN, EMPLOYEE |
| GET | `/bill-themes/public` | ADMIN |
| POST | `/bill-themes/seed` | SUPERADMIN |
| PUT | `/bill-themes/select` | ADMIN |

## bookings

| Method | Path | Kaun |
|---|---|---|
| POST | `/bookings` | CUSTOMER |
| PATCH | `/bookings/:id/cancel` | CUSTOMER, ADMIN |
| PATCH | `/bookings/:id/price` | ADMIN |
| GET | `/bookings/admin` | ADMIN |
| GET | `/bookings/admin/stats` | ADMIN |
| GET | `/bookings/my` | CUSTOMER |

## challans

| Method | Path | Kaun |
|---|---|---|
| GET | `/challans` | canBill |
| POST | `/challans` | canBill |
| POST | `/challans/:id/cancel` | canBill |

## coupons

| Method | Path | Kaun |
|---|---|---|
| GET | `/coupons` | canManageCoupons, canBill |
| POST | `/coupons` | canManageCoupons |
| DELETE | `/coupons/:id` | canManageCoupons |
| PATCH | `/coupons/:id` | canManageCoupons |
| GET | `/coupons/suggest` | canBill |
| POST | `/coupons/validate` | ADMIN, EMPLOYEE, CUSTOMER, canBill |
| POST | `/coupons/validate-subscription` | ADMIN |

## credit-notes

| Method | Path | Kaun |
|---|---|---|
| GET | `/credit-notes` | canBill, canViewReports |

## crm

| Method | Path | Kaun |
|---|---|---|
| GET | `/crm/dashboard` | SUPERADMIN |
| GET | `/crm/leads` | SUPERADMIN |
| POST | `/crm/leads` | SUPERADMIN |
| PUT | `/crm/leads/:id` | SUPERADMIN |
| POST | `/crm/leads/:id/calls` | SUPERADMIN |
| POST | `/crm/leads/:id/convert` | SUPERADMIN |
| POST | `/crm/leads/:id/meetings` | SUPERADMIN |

## customer-orders

| Method | Path | Kaun |
|---|---|---|
| POST | `/customer-orders` | CUSTOMER |
| PATCH | `/customer-orders/:id/approve` | canViewOrders |
| PATCH | `/customer-orders/:id/cancel` | canViewOrders |
| GET | `/customer-orders/admin-incoming` | canViewOrders |
| GET | `/customer-orders/my-orders` | CUSTOMER |

## customers

| Method | Path | Kaun |
|---|---|---|
| GET | `/customers/:id/invoices` | canViewCustomers, canBill |
| PUT | `/customers/admin/:id` | canViewCustomers |
| POST | `/customers/admin/:id/login` | ADMIN |
| POST | `/customers/admin/add` | canViewCustomers |
| GET | `/customers/admin/all` | canViewCustomers |
| GET | `/customers/admin/ledger/:id` | canViewCustomers |
| PUT | `/customers/admin/orders/:id/approve` | canViewOrders |
| GET | `/customers/admin/pending-orders` | canViewOrders |
| GET | `/customers/my-stores` | CUSTOMER |
| GET | `/customers/search` | canBill, canViewCustomers |

## dashboard

| Method | Path | Kaun |
|---|---|---|
| GET | `/dashboard/summary` | canViewDashboard |

## daybook

| Method | Path | Kaun |
|---|---|---|
| GET | `/daybook` | canBill |

## debit-notes

| Method | Path | Kaun |
|---|---|---|
| GET | `/debit-notes` | canManagePurchases |

## dues

| Method | Path | Kaun |
|---|---|---|
| GET | `/dues` | canBill, canViewCustomers |
| POST | `/dues/:customerId/pay` | canBill |
| POST | `/dues/:customerId/remind` | canBill, canViewCustomers |

## employees

| Method | Path | Kaun |
|---|---|---|
| GET | `/employees` | ADMIN |
| POST | `/employees` | ADMIN |
| DELETE | `/employees/:id` | ADMIN |
| PUT | `/employees/:id` | ADMIN |
| POST | `/employees/attendance/bulk` | ADMIN |
| GET | `/employees/attendance/daily` | ADMIN |
| GET | `/employees/my-permissions` | ADMIN, EMPLOYEE |
| GET | `/employees/permission-list` | ADMIN |
| PUT | `/employees/salary/:id/pay` | ADMIN |
| POST | `/employees/salary/generate` | ADMIN |
| GET | `/employees/salary/monthly` | ADMIN |

## expenses

| Method | Path | Kaun |
|---|---|---|
| GET | `/expenses` | canManageExpenses |
| POST | `/expenses` | canManageExpenses |
| DELETE | `/expenses/:id` | canManageExpenses |

## gst-return

| Method | Path | Kaun |
|---|---|---|
| GET | `/gst-return/cmp08` | ADMIN |
| GET | `/gst-return/download-csv` | ADMIN |
| POST | `/gst-return/e-invoice/:id` | ADMIN |
| PUT | `/gst-return/e-invoice/:id` | ADMIN |
| POST | `/gst-return/e-way-bill/:id` | ADMIN |
| PUT | `/gst-return/e-way-bill/:id` | ADMIN |
| POST | `/gst-return/file-gstr1` | ADMIN |
| GET | `/gst-return/filing-config` | ADMIN |
| GET | `/gst-return/gstr1` | ADMIN |
| GET | `/gst-return/gstr1-json` | ADMIN |
| GET | `/gst-return/gstr3b` | ADMIN |
| GET | `/gst-return/invoice-status/:id` | ADMIN |
| GET | `/gst-return/quarterly` | ADMIN |
| GET | `/gst-return/superadmin/all` | SUPERADMIN |

## health

| Method | Path | Kaun |
|---|---|---|
| GET | `/health` | Public |

## invoices

| Method | Path | Kaun |
|---|---|---|
| GET | `/invoices` | canBill, canViewReports |
| POST | `/invoices` | canBill |
| GET | `/invoices/:id` | canBill, canViewReports |
| POST | `/invoices/:id/notify-due` | canBill |
| POST | `/invoices/:id/pay` | canBill |
| POST | `/invoices/:id/return` | canBill |
| GET | `/invoices/my-bills` | CUSTOMER |
| GET | `/invoices/sales-history` | ADMIN |
| GET | `/invoices/search/:no` | canBill |

## locations

| Method | Path | Kaun |
|---|---|---|
| GET | `/locations` | canViewInventory, canBill, canManagePurchases |
| POST | `/locations` | canManageInventory |
| DELETE | `/locations/:id` | canManageInventory |
| PUT | `/locations/:id` | canManageInventory |
| GET | `/locations/products` | canViewInventory, canBill |

## loyalty

| Method | Path | Kaun |
|---|---|---|
| POST | `/loyalty/bonus/:id` | ADMIN |
| GET | `/loyalty/my` | CUSTOMER |
| POST | `/loyalty/redeem-cashback` | CUSTOMER |
| POST | `/loyalty/redeem-points` | CUSTOMER |
| GET | `/loyalty/summary` | ADMIN |

## multistore

| Method | Path | Kaun |
|---|---|---|
| GET | `/multistore/inventory-summary` | ADMIN |
| GET | `/multistore/stores` | canBill, canViewInventory |
| POST | `/multistore/stores` | ADMIN |
| PUT | `/multistore/stores/:id` | ADMIN |
| GET | `/multistore/transfers` | ADMIN |
| POST | `/multistore/transfers` | ADMIN |
| PATCH | `/multistore/transfers/:id/cancel` | ADMIN |
| PATCH | `/multistore/transfers/:id/complete` | ADMIN |

## notifications

| Method | Path | Kaun |
|---|---|---|
| PUT | `/notifications/:id/read` | ADMIN |
| PUT | `/notifications/read-all` | ADMIN |
| GET | `/notifications/unread` | ADMIN, EMPLOYEE |

## order-list

| Method | Path | Kaun |
|---|---|---|
| GET | `/order-list` | canManagePurchases |
| POST | `/order-list` | canManagePurchases |
| DELETE | `/order-list/:id` | canManagePurchases |
| PUT | `/order-list/:id` | canManagePurchases |
| PUT | `/order-list/:id/status` | canManagePurchases |
| GET | `/order-list/history` | canManagePurchases |
| GET | `/order-list/pending-inwards` | canManagePurchases |
| POST | `/order-list/send` | canManagePurchases |

## payments

| Method | Path | Kaun |
|---|---|---|
| POST | `/payments/create-temp-order` | canBill |
| POST | `/payments/invoice/:id/create-order` | sab login wale, canBill |
| GET | `/payments/invoice/:id/status` | sab login wale, canBill |
| POST | `/payments/invoice/:id/upi-qr` | sab login wale, canBill |
| POST | `/payments/invoice/verify` | sab login wale, canBill |
| POST | `/payments/order/:id/create-order` | CUSTOMER |
| POST | `/payments/order/:id/upi-qr` | CUSTOMER |
| POST | `/payments/order/verify` | CUSTOMER |
| GET | `/payments/razorpay-key` | sab login wale, canBill |
| POST | `/payments/razorpay/order` | ADMIN |
| POST | `/payments/razorpay/verify` | ADMIN |
| GET | `/payments/upi-qr` | sab login wale, canBill |

## plans

| Method | Path | Kaun |
|---|---|---|
| GET | `/plans` | SUPERADMIN |
| POST | `/plans` | SUPERADMIN |
| PUT | `/plans/:id` | SUPERADMIN |
| GET | `/plans/churn` | SUPERADMIN |
| GET | `/plans/coupon-analytics` | SUPERADMIN |
| GET | `/plans/public` | Public |
| GET | `/plans/revenue-stats` | SUPERADMIN |
| POST | `/plans/seed` | SUPERADMIN |

## products

| Method | Path | Kaun |
|---|---|---|
| GET | `/products` | ADMIN, EMPLOYEE, CUSTOMER, canViewInventory, canBill, canManagePurchases |
| POST | `/products` | canManageInventory |
| DELETE | `/products/:id` | canManageInventory |
| PUT | `/products/:id` | canManageInventory |
| PUT | `/products/:id/batches/:batchId` | canManageInventory |
| GET | `/products/:id/ledger` | canViewInventory |
| POST | `/products/:id/regenerate-barcode` | canManageInventory |
| GET | `/products/:id/serials` | canViewInventory, canBill |
| POST | `/products/:id/stock-in` | canManageInventory |
| POST | `/products/:id/stock-out` | canManageInventory |
| POST | `/products/:id/transfer` | canManageInventory |
| GET | `/products/barcode/:code` | canViewInventory, canBill |
| POST | `/products/bulk` | canManageInventory |
| GET | `/products/low-stock` | canViewInventory |
| GET | `/products/movement-summary` | canViewInventory |
| GET | `/products/movements` | canViewInventory |
| GET | `/products/public` | CUSTOMER |
| GET | `/products/sku/:sku` | canViewInventory, canBill |
| GET | `/products/valuation` | ADMIN |
| POST | `/products/reprice` | ADMIN |
| POST | `/products/variants` | canManageInventory |

## purchases

| Method | Path | Kaun |
|---|---|---|
| GET | `/purchases` | canManagePurchases |
| POST | `/purchases` | canManagePurchases |
| DELETE | `/purchases/:id` | canManagePurchases |
| PUT | `/purchases/:id` | canManagePurchases |
| POST | `/purchases/:id/return` | canManagePurchases |
| DELETE | `/purchases/payments/:id` | ADMIN |
| GET | `/purchases/suppliers` | canManagePurchases |
| POST | `/purchases/suppliers` | canManagePurchases |
| PUT | `/purchases/suppliers/:id` | canManagePurchases |
| GET | `/purchases/suppliers/:id/ledger` | canManagePurchases |
| POST | `/purchases/suppliers/:id/payment` | canManagePurchases |

## push

| Method | Path | Kaun |
|---|---|---|
| POST | `/push/subscribe` | ADMIN, EMPLOYEE, CUSTOMER |
| POST | `/push/test` | ADMIN, EMPLOYEE, CUSTOMER |
| GET | `/push/vapid-key` | SUPERADMIN, ADMIN, EMPLOYEE, CUSTOMER |

## quotations

| Method | Path | Kaun |
|---|---|---|
| GET | `/quotations` | canBill |
| POST | `/quotations` | canBill |
| POST | `/quotations/:id/cancel` | canBill |

## rates

| Method | Path | Kaun |
|---|---|---|
| GET | `/brand-discounts/:partyId` | canViewCustomers, canBill |
| PUT | `/brand-discounts/:partyId` | ADMIN |
| GET | `/rates/:partyId` | canViewCustomers, canBill |
| PUT | `/rates/:partyId` | ADMIN |
| DELETE | `/rates/:partyId/:productId` | ADMIN |

## reports

| Method | Path | Kaun |
|---|---|---|
| GET | `/reports/annual` | ADMIN |

## sa-config

| Method | Path | Kaun |
|---|---|---|
| GET | `/sa-config` | SUPERADMIN |
| PUT | `/sa-config` | SUPERADMIN |

## sa-employees

| Method | Path | Kaun |
|---|---|---|
| GET | `/sa-employees` | SUPERADMIN |
| POST | `/sa-employees` | SUPERADMIN |
| DELETE | `/sa-employees/:id` | SUPERADMIN |
| PUT | `/sa-employees/:id` | SUPERADMIN |
| GET | `/sa-employees/roles` | SUPERADMIN |

## settings

| Method | Path | Kaun |
|---|---|---|
| GET | `/settings` | ADMIN |
| GET | `/settings/allowed-ips` | ADMIN |
| PUT | `/settings/allowed-ips` | ADMIN |
| GET | `/settings/bill` | ADMIN, EMPLOYEE |
| GET | `/settings/check-ip` | ADMIN, EMPLOYEE |
| PUT | `/settings/config` | ADMIN |
| PUT | `/settings/password` | SUPERADMIN, ADMIN, EMPLOYEE, CUSTOMER |
| PUT | `/settings/profile` | ADMIN |

## tally

| Method | Path | Kaun |
|---|---|---|
| GET | `/tally/:type` | ADMIN |

## tickets

| Method | Path | Kaun |
|---|---|---|
| GET | `/tickets` | sab login wale |
| POST | `/tickets` | ADMIN, EMPLOYEE |
| PUT | `/tickets/:id/forward` | ADMIN |
| GET | `/tickets/:id/messages` | sab login wale |
| PUT | `/tickets/:id/status` | sab login wale |
| GET | `/tickets/all` | SUPERADMIN |
| GET | `/tickets/dm/:id` | ADMIN, EMPLOYEE |
| GET | `/tickets/dm/my-admin/id` | EMPLOYEE |
| GET | `/tickets/dm/my-employees/list` | ADMIN |
| GET | `/tickets/dm/unread/count` | sab login wale |
| GET | `/tickets/my` | sab login wale |

## users

| Method | Path | Kaun |
|---|---|---|
| POST | `/users/admin` | SUPERADMIN |
| PATCH | `/users/admin/:id/status` | SUPERADMIN |
| PUT | `/users/admin/:id/subscription` | SUPERADMIN |
| PUT | `/users/admin/onboarding` | ADMIN |
| POST | `/users/admin/toggle-status` | SUPERADMIN |
| POST | `/users/admin/update-subscription` | SUPERADMIN |
| GET | `/users/admins` | SUPERADMIN |
| PUT | `/users/customer/onboarding` | CUSTOMER |
| GET | `/users/customer/stats` | CUSTOMER |
| POST | `/users/demo` | SUPERADMIN |
| GET | `/users/demo-accounts` | SUPERADMIN |
| DELETE | `/users/demo/:id` | SUPERADMIN |
| GET | `/users/maintenance` | Public |
| PATCH | `/users/profile/update` | SUPERADMIN, CUSTOMER |
| GET | `/users/stats` | SUPERADMIN |
| PATCH | `/users/superadmin/maintenance` | SUPERADMIN |
| POST | `/users/superadmin/send-otp` | SUPERADMIN |
