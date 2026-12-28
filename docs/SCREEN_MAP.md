# Screen map

Made from every picture in `design_screens/` and the missing-screen list in §19.1 of the constitution.
"Existing" means the design exists and the app has it. "Missing" means no design existed, so the screen was derived.

Every screen has a phone layout from 360 px, plus loading, empty, error and offline states. None of those had a design.

Totals: 279 designs used, 44 left out under §19.1, 32 screens derived.

## Derived screens (no design existed)

| Screen | Status | Route | Roles | Spec | Based on |
| --- | --- | --- | --- | --- | --- |
| Outlet details, tax and branding settings | missing, derived | `/settings` | Admin | 002, 011 | Settings |
| Email entry | missing, derived | `/login` | Everyone | 003 | Settings card, sidebar colours |
| Code entry with resend, wrong, expired and blocked states | missing, derived | `/login` | Everyone | 003 | Settings card |
| Account: signed in as, sign out, sign out all devices, appearance | missing, derived | `/account` | All staff | 003 | Settings |
| Invite staff, resend invite, admin role, outlet access | missing, derived | `/staff` | Admin | 004 | Add Waiter |
| Outlet switcher | missing, derived | `top bar` | Anyone with two outlets | 004 | Statistics range list |
| Portions, variants and add-ons | missing, derived | `/menu (dish editor)` | Admin | 005 | Edit dish |
| Category management | missing, derived | `/menu (Categories)` | Admin | 005 | Merge Tables |
| Hidden and archived dishes | missing, derived | `/menu` | Admin | 005 | Unavailable only |
| Photo by address with preview, Telugu fields | missing, derived | `/menu (dish editor)` | Admin | 006 | Edit dish |
| Language switch | missing, derived | `/m/:slug` | Public | 006 | Theme switch |
| Public menu | missing, derived | `/m/:slug` | Public | 007 | Menu catalogue |
| QR link | missing, derived | `/settings` | Admin | 007 | Settings |
| Menu import review | missing, derived | `/menu/import` | Admin | 007 | Order History table |
| Copy menu between outlets | missing, derived | `/menu (Copy)` | Admin | 007 | Add Table |
| Open, close and reopen day; past days | missing, derived | `/day` | Admin, cashier | 008 | Settings, Order History table |
| Out-of-service and inactive tables | missing, derived | `/` | Admin | 008 | Table panel |
| Waiter menu and cart | missing, derived | `/order/:tableId` | Admin, waiter | 009 | Menu catalogue, table panel |
| Submit, party changed, unsent cart and retry messages | missing, derived | `/order/:tableId` | Admin, waiter | 009 | Confirm dialog, merged note |
| Order slip print | missing, derived | `/` | All staff | 009 | Print Bill |
| Connection status and offline banner | missing, derived | `all` | All staff | 009 | Service card |
| Unmerge confirmation | missing, derived | `/` | All staff | 010 | Remove Table dialog |
| Serving table on each order | missing, derived | `/` | All staff | 010 | Table panel |
| Cancel item with reason | missing, derived | `/` | Admin, cashier | 010 | Remove Table dialog |
| Release table | missing, derived | `/` | Admin, cashier | 010 | Remove Table dialog |
| GST settings and dated rates | missing, derived | `/settings` | Admin | 011 | Settings |
| Bill review with CGST and SGST; changed-order warning | missing, derived | `/` | Admin, cashier | 011 | Table 02 - Bill |
| 80 mm receipt and DUPLICATE reprint | missing, derived | `print` | Admin, cashier | 011 | View Invoice |
| Takeaway: menu and cart, bill check, blocked day or GST, number screen | missing, derived | `/takeaway` | Admin, cashier | 016 | Order page, bill review |
| Takeaway on the bill and kitchen slip, history filter, statistics by order type | missing, derived | `/orders`, `/statistics` | By permission | 016 | Bill, order history, statistics cards |
| Bill detail, void, reopen table, corrected bill | missing, derived | `/orders` | Admin, cashier | 012 | Order details, Cancel Order |
| Quarter and financial-year views, combined outlets | missing, derived | `/statistics` | Admin, cashier (combined: admin) | 013 | Statistics |
| Daily summary email | missing, derived | `email` | Admin | 013 | Statistics cards |
| No access, page not found | missing, derived | `all` | Everyone | 001 | Empty state |

## Design screens

Pictures of the same panel for different tables, dishes or people share one screen in the app.

| Design screen | Status | Route | Roles | Spec | Difference |
| --- | --- | --- | --- | --- | --- |
| 1 Home / 001 Home | existing | / | All staff, by permission | 008/009 |  |
| 1 Home / 002 Filter - Available | existing | / | All staff, by permission | 008/009 |  |
| 1 Home / 003 Filter - Occupied | existing | / | All staff, by permission | 008/009 |  |
| 1 Home / 004 Filter - Reserved | existing | / | All staff, by permission | 008 | Reserved is not a table state; the fourth filter is Out of service |
| 1 Home / 005 Filter - Billing | existing | / | All staff, by permission | 008 | Billing is not a table state; shown as Occupied |
| 1 Home / 006 Quick search | existing | / | All staff, by permission | 001 | Pages, tables and dishes |
| 1 Home / 007 Quick search - Results | existing | / | All staff, by permission | 001 | Pages, tables and dishes |
| 1 Home / 008 Alerts | excluded | – | – | – | Alerts bell is left out (§19.1) |
| 1 Home / 009 Alerts - Marked read | excluded | – | – | – | Alerts bell is left out (§19.1) |
| 1 Home / 010 Profile menu | existing | / | All staff, by permission | 003 | Adds Signed in as and Account |
| 1 Home / 011 Evening theme | existing | / | All staff, by permission | 001 |  |
| 1 Home / 012 Merge Tables | existing | / | All staff, by permission | 010 |  |
| 1 Home / 013 Merge Tables - Selected | existing | / | All staff, by permission | 010 |  |
| 1 Home / 014 Merge Tables - Confirmed | existing | / | All staff, by permission | 010 |  |
| 1 Home / 015 Merged table panel | existing | / | All staff, by permission | 010 |  |
| 1 Home / 016 Merged table - Unmerged | existing | / | All staff, by permission | 010 |  |
| 1 Home / 017 Add Table | existing | / | All staff, by permission | 008 | Without the waiter field |
| 1 Home / 018 Add Table - Waiter list | excluded | – | – | – | No assigned waiter (§19.1) |
| 1 Home / 019 Add Table - Created | existing | / | All staff, by permission | 008 | Without the waiter field |
| 1 Home / 020 Table 01 panel | existing | / | All staff, by permission | 008/009 |  |
| 1 Home / 021 Table 01 - Status list | existing | / | All staff, by permission | 008 | Available, Out of service, Inactive; Occupied comes from the order |
| 1 Home / 022 Table 01 - Waiter list | excluded | – | – | – | No assigned waiter (§19.1) |
| 1 Home / 023 Table 01 - Dish list | existing | /order/:tableId | All staff, by permission | 009 | Moved to the order page with a cart; submitted items are not edited |
| 1 Home / 024 Table 01 - Dish added | existing | /order/:tableId | All staff, by permission | 009 | Moved to the order page with a cart; submitted items are not edited |
| 1 Home / 025 Table 01 - Past orders | existing | / | All staff, by permission | 012 |  |
| 1 Home / 026 Table 01 - Remove Table | existing | / | All staff, by permission | 008 | Deactivate table instead of remove |
| 1 Home / 027 Table 01 - Removed | existing | / | All staff, by permission | 008 | Deactivate table instead of remove |
| 1 Home / 028 Table 02 panel | existing | / | All staff, by permission | 008/009 |  |
| 1 Home / 029 Table 02 - Status list | existing | / | All staff, by permission | 008 | Available, Out of service, Inactive; Occupied comes from the order |
| 1 Home / 030 Table 02 - Waiter list | excluded | – | – | – | No assigned waiter (§19.1) |
| 1 Home / 031 Table 02 - Dish list | existing | /order/:tableId | All staff, by permission | 009 | Moved to the order page with a cart; submitted items are not edited |
| 1 Home / 032 Table 02 - Dish added | existing | /order/:tableId | All staff, by permission | 009 | Moved to the order page with a cart; submitted items are not edited |
| 1 Home / 033 Table 02 - Quantity up | existing | /order/:tableId | All staff, by permission | 009 | Moved to the order page with a cart; submitted items are not edited |
| 1 Home / 034 Table 02 - Quantity down | existing | /order/:tableId | All staff, by permission | 009 | Moved to the order page with a cart; submitted items are not edited |
| 1 Home / 035 Table 02 - Bill | existing | / | All staff, by permission | 011 |  |
| 1 Home / 036 Table 02 - Bill generated | existing | / | All staff, by permission | 011 |  |
| 1 Home / 037 Table 02 - Print Bill | existing | / | All staff, by permission | 011 | After the bill is issued. Before that only the order slip prints |
| 1 Home / 038 Table 02 - Complete Payment | excluded | – | – | – | No payments (§19.1) |
| 1 Home / 039 Table 02 - Paid | excluded | – | – | – | No payments (§19.1) |
| 1 Home / 040 Table 02 - Past orders | existing | / | All staff, by permission | 012 |  |
| 1 Home / 041 Table 02 - Remove Table | existing | / | All staff, by permission | 008 | Deactivate table instead of remove |
| 1 Home / 042 Table 02 - Removed | existing | / | All staff, by permission | 008 | Deactivate table instead of remove |
| 1 Home / 043 Table 03 panel | existing | / | All staff, by permission | 008/009 |  |
| 1 Home / 044 Table 03 - Status list | existing | / | All staff, by permission | 008 | Available, Out of service, Inactive; Occupied comes from the order |
| 1 Home / 045 Table 03 - Waiter list | excluded | – | – | – | No assigned waiter (§19.1) |
| 1 Home / 046 Table 03 - Dish list | existing | /order/:tableId | All staff, by permission | 009 | Moved to the order page with a cart; submitted items are not edited |
| 1 Home / 047 Table 03 - Dish added | existing | /order/:tableId | All staff, by permission | 009 | Moved to the order page with a cart; submitted items are not edited |
| 1 Home / 048 Table 03 - Quantity up | existing | /order/:tableId | All staff, by permission | 009 | Moved to the order page with a cart; submitted items are not edited |
| 1 Home / 049 Table 03 - Quantity down | existing | /order/:tableId | All staff, by permission | 009 | Moved to the order page with a cart; submitted items are not edited |
| 1 Home / 050 Table 03 - Bill | existing | / | All staff, by permission | 011 |  |
| 1 Home / 051 Table 03 - Bill generated | existing | / | All staff, by permission | 011 |  |
| 1 Home / 052 Table 03 - Print Bill | existing | / | All staff, by permission | 011 | After the bill is issued. Before that only the order slip prints |
| 1 Home / 053 Table 03 - Complete Payment | excluded | – | – | – | No payments (§19.1) |
| 1 Home / 054 Table 03 - Paid | excluded | – | – | – | No payments (§19.1) |
| 1 Home / 055 Table 03 - Past orders | existing | / | All staff, by permission | 012 |  |
| 1 Home / 056 Table 03 - Remove Table | existing | / | All staff, by permission | 008 | Deactivate table instead of remove |
| 1 Home / 057 Table 03 - Removed | existing | / | All staff, by permission | 008 | Deactivate table instead of remove |
| 1 Home / 058 Table 04 panel | existing | / | All staff, by permission | 008/009 |  |
| 1 Home / 059 Table 04 - Status list | existing | / | All staff, by permission | 008 | Available, Out of service, Inactive; Occupied comes from the order |
| 1 Home / 060 Table 04 - Waiter list | excluded | – | – | – | No assigned waiter (§19.1) |
| 1 Home / 061 Table 04 - Dish list | existing | /order/:tableId | All staff, by permission | 009 | Moved to the order page with a cart; submitted items are not edited |
| 1 Home / 062 Table 04 - Dish added | existing | /order/:tableId | All staff, by permission | 009 | Moved to the order page with a cart; submitted items are not edited |
| 1 Home / 063 Table 04 - Quantity up | existing | /order/:tableId | All staff, by permission | 009 | Moved to the order page with a cart; submitted items are not edited |
| 1 Home / 064 Table 04 - Quantity down | existing | /order/:tableId | All staff, by permission | 009 | Moved to the order page with a cart; submitted items are not edited |
| 1 Home / 065 Table 04 - Bill | existing | / | All staff, by permission | 011 |  |
| 1 Home / 066 Table 04 - Bill generated | existing | / | All staff, by permission | 011 |  |
| 1 Home / 067 Table 04 - Print Bill | existing | / | All staff, by permission | 011 | After the bill is issued. Before that only the order slip prints |
| 1 Home / 068 Table 04 - Complete Payment | excluded | – | – | – | No payments (§19.1) |
| 1 Home / 069 Table 04 - Paid | excluded | – | – | – | No payments (§19.1) |
| 1 Home / 070 Table 04 - Past orders | existing | / | All staff, by permission | 012 |  |
| 1 Home / 071 Table 04 - Remove Table | existing | / | All staff, by permission | 008 | Deactivate table instead of remove |
| 1 Home / 072 Table 04 - Removed | existing | / | All staff, by permission | 008 | Deactivate table instead of remove |
| 1 Home / 073 Table 05 panel | existing | / | All staff, by permission | 008/009 |  |
| 1 Home / 074 Table 05 - Status list | existing | / | All staff, by permission | 008 | Available, Out of service, Inactive; Occupied comes from the order |
| 1 Home / 075 Table 05 - Waiter list | excluded | – | – | – | No assigned waiter (§19.1) |
| 1 Home / 076 Table 05 - Dish list | existing | /order/:tableId | All staff, by permission | 009 | Moved to the order page with a cart; submitted items are not edited |
| 1 Home / 077 Table 05 - Dish added | existing | /order/:tableId | All staff, by permission | 009 | Moved to the order page with a cart; submitted items are not edited |
| 1 Home / 078 Table 05 - Past orders | existing | / | All staff, by permission | 012 |  |
| 1 Home / 079 Table 05 - Remove Table | existing | / | All staff, by permission | 008 | Deactivate table instead of remove |
| 1 Home / 080 Table 05 - Removed | existing | / | All staff, by permission | 008 | Deactivate table instead of remove |
| 1 Home / 081 Table 06 panel | existing | / | All staff, by permission | 008/009 |  |
| 1 Home / 082 Table 06 - Status list | existing | / | All staff, by permission | 008 | Available, Out of service, Inactive; Occupied comes from the order |
| 1 Home / 083 Table 06 - Waiter list | excluded | – | – | – | No assigned waiter (§19.1) |
| 1 Home / 084 Table 06 - Dish list | existing | /order/:tableId | All staff, by permission | 009 | Moved to the order page with a cart; submitted items are not edited |
| 1 Home / 085 Table 06 - Dish added | existing | /order/:tableId | All staff, by permission | 009 | Moved to the order page with a cart; submitted items are not edited |
| 1 Home / 086 Table 06 - Quantity up | existing | /order/:tableId | All staff, by permission | 009 | Moved to the order page with a cart; submitted items are not edited |
| 1 Home / 087 Table 06 - Quantity down | existing | /order/:tableId | All staff, by permission | 009 | Moved to the order page with a cart; submitted items are not edited |
| 1 Home / 088 Table 06 - Bill | existing | / | All staff, by permission | 011 |  |
| 1 Home / 089 Table 06 - Bill generated | existing | / | All staff, by permission | 011 |  |
| 1 Home / 090 Table 06 - Print Bill | existing | / | All staff, by permission | 011 | After the bill is issued. Before that only the order slip prints |
| 1 Home / 091 Table 06 - Complete Payment | excluded | – | – | – | No payments (§19.1) |
| 1 Home / 092 Table 06 - Paid | excluded | – | – | – | No payments (§19.1) |
| 1 Home / 093 Table 06 - Past orders | existing | / | All staff, by permission | 012 |  |
| 1 Home / 094 Table 06 - Remove Table | existing | / | All staff, by permission | 008 | Deactivate table instead of remove |
| 1 Home / 095 Table 06 - Removed | existing | / | All staff, by permission | 008 | Deactivate table instead of remove |
| 1 Home / 096 Table 07 panel | existing | / | All staff, by permission | 008/009 |  |
| 1 Home / 097 Table 07 - Status list | existing | / | All staff, by permission | 008 | Available, Out of service, Inactive; Occupied comes from the order |
| 1 Home / 098 Table 07 - Waiter list | excluded | – | – | – | No assigned waiter (§19.1) |
| 1 Home / 099 Table 07 - Dish list | existing | /order/:tableId | All staff, by permission | 009 | Moved to the order page with a cart; submitted items are not edited |
| 1 Home / 100 Table 07 - Dish added | existing | /order/:tableId | All staff, by permission | 009 | Moved to the order page with a cart; submitted items are not edited |
| 1 Home / 101 Table 07 - Past orders | existing | / | All staff, by permission | 012 |  |
| 1 Home / 102 Table 07 - Remove Table | existing | / | All staff, by permission | 008 | Deactivate table instead of remove |
| 1 Home / 103 Table 07 - Removed | existing | / | All staff, by permission | 008 | Deactivate table instead of remove |
| 1 Home / 104 Table 08 panel | existing | / | All staff, by permission | 008/009 |  |
| 1 Home / 105 Table 08 - Status list | existing | / | All staff, by permission | 008 | Available, Out of service, Inactive; Occupied comes from the order |
| 1 Home / 106 Table 08 - Waiter list | excluded | – | – | – | No assigned waiter (§19.1) |
| 1 Home / 107 Table 08 - Dish list | existing | /order/:tableId | All staff, by permission | 009 | Moved to the order page with a cart; submitted items are not edited |
| 1 Home / 108 Table 08 - Dish added | existing | /order/:tableId | All staff, by permission | 009 | Moved to the order page with a cart; submitted items are not edited |
| 1 Home / 109 Table 08 - Quantity up | existing | /order/:tableId | All staff, by permission | 009 | Moved to the order page with a cart; submitted items are not edited |
| 1 Home / 110 Table 08 - Quantity down | existing | /order/:tableId | All staff, by permission | 009 | Moved to the order page with a cart; submitted items are not edited |
| 1 Home / 111 Table 08 - Bill | existing | / | All staff, by permission | 011 |  |
| 1 Home / 112 Table 08 - Bill generated | existing | / | All staff, by permission | 011 |  |
| 1 Home / 113 Table 08 - Print Bill | existing | / | All staff, by permission | 011 | After the bill is issued. Before that only the order slip prints |
| 1 Home / 114 Table 08 - Complete Payment | excluded | – | – | – | No payments (§19.1) |
| 1 Home / 115 Table 08 - Paid | excluded | – | – | – | No payments (§19.1) |
| 1 Home / 116 Table 08 - Past orders | existing | / | All staff, by permission | 012 |  |
| 1 Home / 117 Table 08 - Remove Table | existing | / | All staff, by permission | 008 | Deactivate table instead of remove |
| 1 Home / 118 Table 08 - Removed | existing | / | All staff, by permission | 008 | Deactivate table instead of remove |
| 2 Menu / 001 Menu | existing | /menu | Admin | 005 |  |
| 2 Menu / 002 Category - Starters | existing | /menu | Admin | 005 |  |
| 2 Menu / 003 Category - Main Course | existing | /menu | Admin | 005 |  |
| 2 Menu / 004 Category - Desserts | existing | /menu | Admin | 005 |  |
| 2 Menu / 005 Category - Beverages | existing | /menu | Admin | 005 |  |
| 2 Menu / 006 Search results | existing | /menu | Admin | 005 |  |
| 2 Menu / 007 Availability list | existing | /menu | Admin | 005 | Visible, Hidden and Archived instead of sold out |
| 2 Menu / 008 Available only | existing | /menu | Admin | 005 | Visible, Hidden and Archived instead of sold out |
| 2 Menu / 009 Unavailable only | existing | /menu | Admin | 005 | Visible, Hidden and Archived instead of sold out |
| 2 Menu / 010 Sort list | existing | /menu | Admin | 005 |  |
| 2 Menu / 011 Sort - Low to High | existing | /menu | Admin | 005 |  |
| 2 Menu / 012 Sort - High to Low | existing | /menu | Admin | 005 |  |
| 2 Menu / 013 Evening theme | existing | /menu | Admin | 005 |  |
| 2 Menu / 014 Add New Item | existing | /menu | Admin | 005 |  |
| 2 Menu / 015 Add New Item - Category list | existing | /menu | Admin | 005 |  |
| 2 Menu / 016 Add New Item - Photo chosen | existing | /menu | Admin | 006 | Upload or paste an address |
| 2 Menu / 017 Add New Item - Filled in | existing | /menu | Admin | 005 |  |
| 2 Menu / 018 Add New Item - Saved | existing | /menu | Admin | 005 |  |
| 2 Menu / 019 Heirloom Burrata - Edit | existing | /menu | Admin | 005 |  |
| 2 Menu / 020 Heirloom Burrata - Choose Photo | existing | /menu | Admin | 006 | Upload or paste an address |
| 2 Menu / 021 Heirloom Burrata - Saved | existing | /menu | Admin | 005 |  |
| 2 Menu / 022 Heirloom Burrata - Sold out | existing | /menu | Admin | 005 | Visible, Hidden and Archived instead of sold out |
| 2 Menu / 023 Heirloom Burrata - Delete | existing | /menu | Admin | 005 | Archive instead of delete |
| 2 Menu / 024 Heirloom Burrata - Deleted | existing | /menu | Admin | 005 | Archive instead of delete |
| 2 Menu / 025 Truffle Risotto - Edit | existing | /menu | Admin | 005 |  |
| 2 Menu / 026 Truffle Risotto - Choose Photo | existing | /menu | Admin | 006 | Upload or paste an address |
| 2 Menu / 027 Truffle Risotto - Saved | existing | /menu | Admin | 005 |  |
| 2 Menu / 028 Truffle Risotto - Sold out | existing | /menu | Admin | 005 | Visible, Hidden and Archived instead of sold out |
| 2 Menu / 029 Truffle Risotto - Delete | existing | /menu | Admin | 005 | Archive instead of delete |
| 2 Menu / 030 Truffle Risotto - Deleted | existing | /menu | Admin | 005 | Archive instead of delete |
| 2 Menu / 031 Atlantic Salmon - Edit | existing | /menu | Admin | 005 |  |
| 2 Menu / 032 Atlantic Salmon - Choose Photo | existing | /menu | Admin | 006 | Upload or paste an address |
| 2 Menu / 033 Atlantic Salmon - Saved | existing | /menu | Admin | 005 |  |
| 2 Menu / 034 Atlantic Salmon - Sold out | existing | /menu | Admin | 005 | Visible, Hidden and Archived instead of sold out |
| 2 Menu / 035 Atlantic Salmon - Delete | existing | /menu | Admin | 005 | Archive instead of delete |
| 2 Menu / 036 Atlantic Salmon - Deleted | existing | /menu | Admin | 005 | Archive instead of delete |
| 2 Menu / 037 Rack of Lamb - Edit | existing | /menu | Admin | 005 |  |
| 2 Menu / 038 Rack of Lamb - Choose Photo | existing | /menu | Admin | 006 | Upload or paste an address |
| 2 Menu / 039 Rack of Lamb - Saved | existing | /menu | Admin | 005 |  |
| 2 Menu / 040 Rack of Lamb - Sold out | existing | /menu | Admin | 005 | Visible, Hidden and Archived instead of sold out |
| 2 Menu / 041 Rack of Lamb - Delete | existing | /menu | Admin | 005 | Archive instead of delete |
| 2 Menu / 042 Rack of Lamb - Deleted | existing | /menu | Admin | 005 | Archive instead of delete |
| 2 Menu / 043 Espresso Tiramisu - Edit | existing | /menu | Admin | 005 |  |
| 2 Menu / 044 Espresso Tiramisu - Choose Photo | existing | /menu | Admin | 006 | Upload or paste an address |
| 2 Menu / 045 Espresso Tiramisu - Saved | existing | /menu | Admin | 005 |  |
| 2 Menu / 046 Espresso Tiramisu - Sold out | existing | /menu | Admin | 005 | Visible, Hidden and Archived instead of sold out |
| 2 Menu / 047 Espresso Tiramisu - Delete | existing | /menu | Admin | 005 | Archive instead of delete |
| 2 Menu / 048 Espresso Tiramisu - Deleted | existing | /menu | Admin | 005 | Archive instead of delete |
| 2 Menu / 049 Citrus Spritz - Edit | existing | /menu | Admin | 005 |  |
| 2 Menu / 050 Citrus Spritz - Choose Photo | existing | /menu | Admin | 006 | Upload or paste an address |
| 2 Menu / 051 Citrus Spritz - Saved | existing | /menu | Admin | 005 |  |
| 2 Menu / 052 Citrus Spritz - In stock | existing | /menu | Admin | 005 | Visible, Hidden and Archived instead of sold out |
| 2 Menu / 053 Citrus Spritz - Delete | existing | /menu | Admin | 005 | Archive instead of delete |
| 2 Menu / 054 Citrus Spritz - Deleted | existing | /menu | Admin | 005 | Archive instead of delete |
| 3 Order History / 001 Order History | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 002 Completed Orders | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 003 Pending Payments | excluded | – | – | – | No payments; bill status is Issued or Void |
| 3 Order History / 004 Cancelled Orders | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 005 Search results | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 006 Date list | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 007 Date - Today | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 008 Date - Last 7 Days | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 009 Date - Last 30 Days | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 010 Status list | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 011 Sort list | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 012 Sort - Oldest First | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 013 Sort - High to Low | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 014 Sort - Low to High | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 015 Next page | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 016 Exported | excluded | – | – | – | No CSV export (§19.1) |
| 3 Order History / 017 Evening theme | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 018 Mark Paid | excluded | – | – | – | No payments; bill status is Issued or Void |
| 3 Order History / 019 Mark Paid - Done | excluded | – | – | – | No payments; bill status is Issued or Void |
| 3 Order History / 020 Cancel Order | existing | /orders | Admin, cashier | 012 | Becomes Void bill with a reason |
| 3 Order History / 021 Cancel Order - Done | existing | /orders | Admin, cashier | 012 | Becomes Void bill with a reason |
| 3 Order History / 022 ORD-10421 - Details | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 023 ORD-10421 - View Invoice | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 024 ORD-10421 - Print Invoice | existing | /orders | Admin, cashier | 011 | 80 mm receipt, DUPLICATE on reprints |
| 3 Order History / 025 ORD-10422 - Details | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 026 ORD-10422 - View Invoice | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 027 ORD-10422 - Print Invoice | existing | /orders | Admin, cashier | 011 | 80 mm receipt, DUPLICATE on reprints |
| 3 Order History / 028 ORD-10423 - Details | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 029 ORD-10423 - View Invoice | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 030 ORD-10423 - Print Invoice | existing | /orders | Admin, cashier | 011 | 80 mm receipt, DUPLICATE on reprints |
| 3 Order History / 031 ORD-10420 - Details | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 032 ORD-10420 - View Invoice | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 033 ORD-10420 - Print Invoice | existing | /orders | Admin, cashier | 011 | 80 mm receipt, DUPLICATE on reprints |
| 3 Order History / 034 ORD-10424 - Details | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 035 ORD-10424 - View Invoice | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 036 ORD-10424 - Print Invoice | existing | /orders | Admin, cashier | 011 | 80 mm receipt, DUPLICATE on reprints |
| 3 Order History / 037 ORD-10419 - Details | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 038 ORD-10419 - View Invoice | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 039 ORD-10419 - Print Invoice | existing | /orders | Admin, cashier | 011 | 80 mm receipt, DUPLICATE on reprints |
| 3 Order History / 040 ORD-10418 - Details | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 041 ORD-10418 - View Invoice | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 042 ORD-10418 - Print Invoice | existing | /orders | Admin, cashier | 011 | 80 mm receipt, DUPLICATE on reprints |
| 3 Order History / 043 ORD-10425 - Details | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 044 ORD-10425 - View Invoice | existing | /orders | Admin, cashier | 012 |  |
| 3 Order History / 045 ORD-10425 - Print Invoice | existing | /orders | Admin, cashier | 011 | 80 mm receipt, DUPLICATE on reprints |
| 3 Order History / 046 Print Invoice - Sent | existing | /orders | Admin, cashier | 011 | 80 mm receipt, DUPLICATE on reprints |
| 4 Statistics / 001 Statistics | existing | /statistics | Admin, cashier | 013 | Billed sales instead of revenue |
| 4 Statistics / 002 Date range list | existing | /statistics | Admin, cashier | 013 | Billed sales instead of revenue |
| 4 Statistics / 003 Last 7 Days | existing | /statistics | Admin, cashier | 013 | Billed sales instead of revenue |
| 4 Statistics / 004 Last 30 Days | existing | /statistics | Admin, cashier | 013 | Billed sales instead of revenue |
| 4 Statistics / 005 Weekly | existing | /statistics | Admin, cashier | 013 | Billed sales instead of revenue |
| 4 Statistics / 006 Monthly | existing | /statistics | Admin, cashier | 013 | Billed sales instead of revenue |
| 4 Statistics / 007 Revenue Trend - Table view | existing | /statistics | Admin, cashier | 013 | Billed sales instead of revenue |
| 4 Statistics / 008 Order Volume - Table view | existing | /statistics | Admin, cashier | 013 | Billed sales instead of revenue |
| 4 Statistics / 009 Top-Selling Dishes - Table view | existing | /statistics | Admin, cashier | 013 | Billed sales instead of revenue |
| 4 Statistics / 010 Category Revenue - Table view | existing | /statistics | Admin, cashier | 013 | Billed sales instead of revenue |
| 4 Statistics / 011 Payment Methods - Table view | excluded | – | – | – | No payment methods (§19.1) |
| 4 Statistics / 012 Evening theme | existing | /statistics | Admin, cashier | 013 | Billed sales instead of revenue |
| 4 Statistics / 013 Total Revenue - Orders | existing | /statistics | Admin, cashier | 013 | Billed sales instead of revenue |
| 4 Statistics / 014 Today's Revenue - Orders | existing | /statistics | Admin, cashier | 013 | Billed sales instead of revenue |
| 4 Statistics / 015 Weekly Revenue - Orders | existing | /statistics | Admin, cashier | 013 | Billed sales instead of revenue |
| 4 Statistics / 016 Monthly Revenue - Orders | existing | /statistics | Admin, cashier | 013 | Billed sales instead of revenue |
| 4 Statistics / 017 Card payments - Orders | excluded | – | – | – | No payment methods (§19.1) |
| 4 Statistics / 018 UPI payments - Orders | excluded | – | – | – | No payment methods (§19.1) |
| 4 Statistics / 019 Cash payments - Orders | excluded | – | – | – | No payment methods (§19.1) |
| 4 Statistics / 020 Truffle Risotto - In Menu | existing | /statistics | Admin, cashier | 013 | Billed sales instead of revenue |
| 4 Statistics / 021 Rack of Lamb - In Menu | existing | /statistics | Admin, cashier | 013 | Billed sales instead of revenue |
| 4 Statistics / 022 Atlantic Salmon - In Menu | existing | /statistics | Admin, cashier | 013 | Billed sales instead of revenue |
| 4 Statistics / 023 Heirloom Burrata - In Menu | existing | /statistics | Admin, cashier | 013 | Billed sales instead of revenue |
| 4 Statistics / 024 Espresso Tiramisu - In Menu | existing | /statistics | Admin, cashier | 013 | Billed sales instead of revenue |
| 4 Statistics / 025 Revenue on 17 Dec - Orders | existing | /statistics | Admin, cashier | 013 | Billed sales instead of revenue |
| 4 Statistics / 026 Revenue on 18 Dec - Orders | existing | /statistics | Admin, cashier | 013 | Billed sales instead of revenue |
| 4 Statistics / 027 Revenue on 19 Dec - Orders | existing | /statistics | Admin, cashier | 013 | Billed sales instead of revenue |
| 4 Statistics / 028 Revenue on 20 Dec - Orders | existing | /statistics | Admin, cashier | 013 | Billed sales instead of revenue |
| 4 Statistics / 029 Revenue on 21 Dec - Orders | existing | /statistics | Admin, cashier | 013 | Billed sales instead of revenue |
| 4 Statistics / 030 Revenue on 22 Dec - Orders | existing | /statistics | Admin, cashier | 013 | Billed sales instead of revenue |
| 4 Statistics / 031 Revenue on 23 Dec - Orders | existing | /statistics | Admin, cashier | 013 | Billed sales instead of revenue |
| 5 Staff / 001 Staff Management | existing | /staff | Admin | 004 |  |
| 5 Staff / 002 Active Staff | existing | /staff | Admin | 004 |  |
| 5 Staff / 003 Cashiers | existing | /staff | Admin | 004 |  |
| 5 Staff / 004 Waiters | existing | /staff | Admin | 004 |  |
| 5 Staff / 005 Search results | existing | /staff | Admin | 004 |  |
| 5 Staff / 006 Role list | existing | /staff | Admin | 004 |  |
| 5 Staff / 007 Status list | existing | /staff | Admin | 004 |  |
| 5 Staff / 008 Inactive staff | existing | /staff | Admin | 004 | Deactivate and restore |
| 5 Staff / 009 Evening theme | existing | /staff | Admin | 004 |  |
| 5 Staff / 010 Add Waiter | existing | /staff | Admin | 004 |  |
| 5 Staff / 011 Add Waiter - Role list | existing | /staff | Admin | 004 |  |
| 5 Staff / 012 Add Waiter - Filled in | existing | /staff | Admin | 004 |  |
| 5 Staff / 013 Add Waiter - Saved | existing | /staff | Admin | 004 |  |
| 5 Staff / 014 Add Cashier | existing | /staff | Admin | 004 |  |
| 5 Staff / 015 Add Cashier - Role list | existing | /staff | Admin | 004 |  |
| 5 Staff / 016 Add Cashier - Filled in | existing | /staff | Admin | 004 |  |
| 5 Staff / 017 Add Cashier - Saved | existing | /staff | Admin | 004 |  |
| 5 Staff / 018 Arjun Mehta - Edit | existing | /staff | Admin | 004 |  |
| 5 Staff / 019 Arjun Mehta - Saved | existing | /staff | Admin | 004 |  |
| 5 Staff / 020 Arjun Mehta - Suspended | existing | /staff | Admin | 004 | Deactivate and restore |
| 5 Staff / 021 Arjun Mehta - Delete | existing | /staff | Admin | 004 | Deactivate and restore |
| 5 Staff / 022 Arjun Mehta - Deleted | existing | /staff | Admin | 004 | Deactivate and restore |
| 5 Staff / 023 Arjun Mehta - Email | excluded | – | – | – | No call or email buttons (§19.1) |
| 5 Staff / 024 Arjun Mehta - Call | excluded | – | – | – | No call or email buttons (§19.1) |
| 5 Staff / 025 Priya Nair - Edit | existing | /staff | Admin | 004 |  |
| 5 Staff / 026 Priya Nair - Saved | existing | /staff | Admin | 004 |  |
| 5 Staff / 027 Priya Nair - Suspended | existing | /staff | Admin | 004 | Deactivate and restore |
| 5 Staff / 028 Priya Nair - Delete | existing | /staff | Admin | 004 | Deactivate and restore |
| 5 Staff / 029 Priya Nair - Deleted | existing | /staff | Admin | 004 | Deactivate and restore |
| 5 Staff / 030 Priya Nair - Email | excluded | – | – | – | No call or email buttons (§19.1) |
| 5 Staff / 031 Priya Nair - Call | excluded | – | – | – | No call or email buttons (§19.1) |
| 5 Staff / 032 Kabir Sharma - Edit | existing | /staff | Admin | 004 |  |
| 5 Staff / 033 Kabir Sharma - Saved | existing | /staff | Admin | 004 |  |
| 5 Staff / 034 Kabir Sharma - Suspended | existing | /staff | Admin | 004 | Deactivate and restore |
| 5 Staff / 035 Kabir Sharma - Delete | existing | /staff | Admin | 004 | Deactivate and restore |
| 5 Staff / 036 Kabir Sharma - Deleted | existing | /staff | Admin | 004 | Deactivate and restore |
| 5 Staff / 037 Kabir Sharma - Email | excluded | – | – | – | No call or email buttons (§19.1) |
| 5 Staff / 038 Kabir Sharma - Call | excluded | – | – | – | No call or email buttons (§19.1) |
| 5 Staff / 039 Riya Kapoor - Edit | existing | /staff | Admin | 004 |  |
| 5 Staff / 040 Riya Kapoor - Saved | existing | /staff | Admin | 004 |  |
| 5 Staff / 041 Riya Kapoor - Suspended | existing | /staff | Admin | 004 | Deactivate and restore |
| 5 Staff / 042 Riya Kapoor - Delete | existing | /staff | Admin | 004 | Deactivate and restore |
| 5 Staff / 043 Riya Kapoor - Deleted | existing | /staff | Admin | 004 | Deactivate and restore |
| 5 Staff / 044 Riya Kapoor - Email | excluded | – | – | – | No call or email buttons (§19.1) |
| 5 Staff / 045 Riya Kapoor - Call | excluded | – | – | – | No call or email buttons (§19.1) |
| 5 Staff / 046 Vikram Singh - Edit | existing | /staff | Admin | 004 |  |
| 5 Staff / 047 Vikram Singh - Saved | existing | /staff | Admin | 004 |  |
| 5 Staff / 048 Vikram Singh - Activated | existing | /staff | Admin | 004 | Deactivate and restore |
| 5 Staff / 049 Vikram Singh - Delete | existing | /staff | Admin | 004 | Deactivate and restore |
| 5 Staff / 050 Vikram Singh - Deleted | existing | /staff | Admin | 004 | Deactivate and restore |
| 5 Staff / 051 Vikram Singh - Email | excluded | – | – | – | No call or email buttons (§19.1) |
| 5 Staff / 052 Vikram Singh - Call | excluded | – | – | – | No call or email buttons (§19.1) |
| 5 Staff / 053 Kavya Nair - Edit | existing | /staff | Admin | 004 |  |
| 5 Staff / 054 Kavya Nair - Saved | existing | /staff | Admin | 004 |  |
| 5 Staff / 055 Kavya Nair - Suspended | existing | /staff | Admin | 004 | Deactivate and restore |
| 5 Staff / 056 Kavya Nair - Delete | existing | /staff | Admin | 004 | Deactivate and restore |
| 5 Staff / 057 Kavya Nair - Deleted | existing | /staff | Admin | 004 | Deactivate and restore |
| 5 Staff / 058 Kavya Nair - Email | excluded | – | – | – | No call or email buttons (§19.1) |
| 5 Staff / 059 Kavya Nair - Call | excluded | – | – | – | No call or email buttons (§19.1) |
| 5 Staff / 060 Rohan Kapoor - Edit | existing | /staff | Admin | 004 |  |
| 5 Staff / 061 Rohan Kapoor - Saved | existing | /staff | Admin | 004 |  |
| 5 Staff / 062 Rohan Kapoor - Suspended | existing | /staff | Admin | 004 | Deactivate and restore |
| 5 Staff / 063 Rohan Kapoor - Delete | existing | /staff | Admin | 004 | Deactivate and restore |
| 5 Staff / 064 Rohan Kapoor - Deleted | existing | /staff | Admin | 004 | Deactivate and restore |
| 5 Staff / 065 Rohan Kapoor - Email | excluded | – | – | – | No call or email buttons (§19.1) |
| 5 Staff / 066 Rohan Kapoor - Call | excluded | – | – | – | No call or email buttons (§19.1) |
| 6 Settings / 001 Settings | existing | /settings | Admin | 002 |  |
| 6 Settings / 002 Preferences saved | existing | /settings | Admin | 002 |  |
| 6 Settings / 003 Evening theme | existing | /settings | Admin | 001 | Also on the Account page |
| 6 Settings / 004 Auto theme | existing | /settings | Admin | 001 | Also on the Account page |
| 6 Settings / 005 Motion off | existing | /settings | Admin | 001 | Also on the Account page |
| 6 Settings / 006 Export CSV - Done | excluded | – | – | – | No CSV export (§19.1) |
| 6 Settings / 007 Reset data | existing | /settings | Admin | 002 |  |
| 6 Settings / 008 Reset data - Done | existing | /settings | Admin | 002 |  |
