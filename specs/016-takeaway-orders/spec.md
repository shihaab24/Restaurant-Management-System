# 016 Takeaway orders

**Status:** Approved by the Product Owner on 28 December 2026
**Constitution:** §2, 4, 5, 8, 9, 10, 11, 16, 17, 21 (version 1.8)

## Problem and outcome
A customer orders at the billing counter, waits and takes the parcel. No table is involved. Today every order and every bill needs a table, so these sales cannot be billed.

The cashier enters the dishes, generates the bill and prints it, all on one screen. Takeaway bills use the same numbers, the same GST and the same history as dine-in bills.

## Users and permissions
| Capability | Permission | Admin | Cashier | Waiter |
|---|---|:-:|:-:|:-:|
| Create a takeaway order and its bill | `takeaway.create` (new) | yes | yes | no |
| Print, void or correct a takeaway bill | `bill.issue`, `bill.void` (as now) | yes | yes, while that day is open | no |
| See takeaway in history and statistics | `history.view`, `report.view` (as now) | yes | yes | no |

No other permission changes. The server checks every one of them.

## Scope
**In:** order type on orders and bills; takeaway screen; bill and kitchen slip marked TAKEAWAY; history filter; statistics and daily summary by order type; void, corrected bill, and "void and start again"; a migration for old records.

**Out:** payments or paid status, packing charges, discounts, delivery, customer accounts, phone numbers, preparing or ready tracking.

## Main flow
1. The cashier presses **New takeaway** on the tables screen.
2. The server says whether a takeaway can be billed now. If the day is not open, an earlier day was not closed, or the tax settings are incomplete, the screen says so before a cart can be built.
3. The cashier picks dishes, portions, add-ons and quantities. The cart shows prices before GST, as the dine-in cart does.
4. **Generate bill** asks the server for the exact bill, and shows the dishes, GST and total.
5. The cashier confirms. The server saves the order, its ticket and its bill together, or saves nothing.
6. The success screen shows the takeaway number, **Print bill**, **Print kitchen slip** and **New takeaway**.

## Failure flows
| What happens | What the cashier sees | What is saved |
|---|---|---|
| Day not open | "Open the day first", with the button to open it | Nothing |
| The day is closed while the bill is being made | One of the two finishes first. Either the bill is in that day and its summary, or it is refused and the cart stays | Bill, or nothing |
| An earlier day was never closed (after 6 am) | Close it first. Same rule as for a new party | Nothing |
| Tax settings incomplete | Blocked before the cart, with what is missing. An admin gets a link to Settings | Nothing |
| A price changed, or a dish, portion or add-on left the menu | Each change is marked with old and new price. The cashier must confirm again | Nothing until confirmed |
| Double tap, retry or lost answer | The same bill comes back | One bill |
| No connection | "We do not know if the bill was made." The cart is locked and the same request can be sent again safely. Success is never shown | One bill at most |
| Refresh, Back or leaving with a cart that is not billed | A warning first. The cart is also kept on this device | Nothing |
| Print failed or was cancelled | The bill stays. "No, it did not" takes the count back, as now. A later copy says DUPLICATE | Bill |

## Rules
**Order type**
- Every ticket and bill is `DINE_IN` or `TAKEAWAY`. It is set when the record is made and never changes.
- A record without a type is read as `DINE_IN`, so old records work before, during and after the migration.

**Number and token**
- Takeaway has its own number. It starts at 1 each business day and never repeats that day.
- Token: `AHW-TAKEAWAY-S007-K01` is takeaway number 7. A table name has at most 6 characters, so no table can ever make the same token.
- A corrected bill keeps the takeaway number. "Void and start again" gets a new one.

**Money and tax**
- Same calculation, GST rate, rounding, SAC code and invoice number series as dine-in.
- The client sends ids, quantities and the prices the cashier saw. The server uses only its own prices. The prices that were seen are used only to notice a change.
- 1 to 60 different dishes, 1 to 99 of each. An empty cart, zero, a negative or part quantity, and an unknown portion or add-on are refused.

**Day**
- The bill belongs to the open business date, also after midnight.
- A takeaway order is finished as soon as it is saved, so it never blocks closing the day.

**Voids and corrections**
- As now: a reason is required, a cashier can void only while that business day is open, an admin also later, and admins are emailed.
- A takeaway cannot be reopened. The server refuses it, and the screen does not offer it.
- **Corrected bill:** take dishes off. A new bill with a new number is made at once, at the original GST rate.
- **Void and start again:** voids the bill, then opens a new takeaway cart with the same dishes at today's prices. Only while that day is open. The next bill made from that cart says which bill it replaces, as a reopened table does now. If the cart is never billed, the void stands.
- **Void only:** there was no sale.

**Statistics**
- For each order type: bills, billed sales, net sales, GST, average bill, share of billed sales, and void bills shown apart.
- Dine-in plus takeaway always equals the total, to the paisa. The total is their sum, so it cannot differ.
- Takeaway also has its five top dishes, and bills for each hour of the day in the outlet's time zone (Asia/Kolkata).
- A corrected bill counts in the hour of the first sale, as now.

## Screens
| Screen | Desktop | Phone, from 360 px |
|---|---|---|
| Tables, `/` | **New takeaway** as the primary button in the page header | A bar fixed at the bottom with the same button, like the cart bar on the order screen. It never covers the last table |
| Takeaway, `/takeaway` | Search and categories on the left, cart on the right | Menu, then a cart bar that opens the cart |
| Confirm | Dishes, CGST, SGST, total | The same, full width |
| Success, `/takeaway?bill=…` | Large number, total, three buttons. Stays after a refresh | The same, stacked |
| Order History | All, Dine-in and Takeaway filter. A "Takeaway 7" text badge in place of the table | The same |
| Bill and slip on paper | TAKEAWAY and the number, large, in place of the table | – |
| Statistics | A dine-in and takeaway comparison, takeaway top dishes, takeaway busy hours | One column |

The tables screen is the cashier's first page after signing in, and the page they bill from, so the button goes there. All parts reuse the existing components, colours and both themes. No design screen shows takeaway, so these are derived screens. Each has loading, empty, error and offline states.

## Data, API and events
See `plan.md`. No new collection and no new event. Other screens update from the existing `billing.bill.issued` and `billing.bill.voided`.

## Security and audit
- `takeaway.create` is checked by the server. A waiter gets 403. Another outlet answers 404, as everywhere, so it does not show that it exists.
- The ticket and the bill already record who and when, so nothing is repeated in the audit log (constitution 1.7).

## Acceptance criteria
1. A cashier and an admin can bill a takeaway. A waiter and a person from another outlet are refused by the server.
2. If any step fails, there is no ticket, no bill, no used takeaway number and no used invoice number.
3. Two takeaways in a row both work, and so do two at the same moment. Their numbers are different and have no gap.
4. The same request sent twice, also at the same moment, makes one bill.
5. A dine-in bill and a takeaway bill with the same dishes have the same GST and total.
6. A changed price or a dish that was hidden or archived is shown and must be confirmed again.
7. A takeaway made while the day is being closed is either in that day's summary or refused.
8. A bill made after midnight has the open business date.
9. Bill and slip say TAKEAWAY. A second print of the bill says DUPLICATE.
10. History finds a takeaway by token and by invoice number, and its filter shows only takeaways.
11. For every period, dine-in plus takeaway equals the total for each figure. Void bills are in neither.
12. Void, corrected bill and "void and start again" follow the rules above. Reopening is refused.
13. The migration changes only the order type, does nothing the second time, and its dry run writes nothing.
14. Every earlier test passes unchanged, and the dine-in flow still works from start to end.
15. The screens work at 360 px and on desktop, in both themes.

## Questions, answered
The defaults were approved with the spec.

| # | Question | Default |
|---|---|---|
| A | Should takeaway have its own daily number, or share the party number with tables? | Its own: 1, 2, 3. Sharing would give the customer numbers such as 42, 45, 46 |
| B | Is `TAKEAWAY` in the token right, or a shorter mark such as `TA`? | `TAKEAWAY`. A table can be named `TA` today, so a shorter mark also needs a new rule for table names |
| C | Is "Replaces bill" wanted on the bill made after "void and start again"? | Yes, as for a reopened table |
| D | GST and SAC 996331 for takeaway | The same as dine-in, as the request says. **Please let the accountant confirm it with the sample bill** |
| E | Is share of sales measured with or without GST? | With GST, on billed sales |
