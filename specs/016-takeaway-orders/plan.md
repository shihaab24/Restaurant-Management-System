# 016 Takeaway orders

**Status:** Approved by the Product Owner on 28 December 2026
**Constitution:** as changed in version 1.8

## Baseline before any change
Commit `cb08692` (`main`), 28 December 2026, Node 26, macOS.

| Check | Result |
|---|---|
| Types, lint, format, both builds | Passed |
| Shared / server / screen tests | 15 / 122 / 41 passed |
| Browser tests | 13 of 13 passed |

## Where the request and the code differ
| The request says | What the code does | What this plan does |
|---|---|---|
| Do not give cashiers general table ordering | They have it since constitution 1.6 (bug sheet rows 56, 57), through `order.submit` | Leaves it. Takeaway gets its own `takeaway.create` |
| Use the next free specs folder | 014 and 015 are reserved in §23.1 | Uses 016 |
| Cashier voids "same business day" | Checked by the day being open, not by the date | Keeps that. After midnight a cashier can still void |
| No price check is mentioned for dine-in | A dine-in order takes the current price without asking. Only the bill total is checked | Takeaway gets its own check. Dine-in stays as it is |
| Empty `tableIds` may clash in the unique index | True, but only for **active** sessions. Tested on a temporary database: the second active empty one is refused, ended ones are not | Takeaway makes no session at all |

## Approach
**No table session.** A session marks a table as occupied. A takeaway occupies nothing, is finished at once, and ended sessions are deleted after a day anyway. So the ticket and the bill share a new id in `sessionId`, and no record is written to `tableSessions`. This has three good effects:
- the unique index on tables is never touched;
- closing the day, the floor and the housekeeping need no change;
- the index `one_live_bill` (one live bill per `sessionId`) still protects each takeaway.

**One transaction**, in this order:
1. Look for the idempotency key on bills and tickets. If found, return the first bill.
2. Read names and prices from the menu, compare them with what the cashier saw.
3. Lock the open day and take the next takeaway number. This is the same lock that closing the day uses.
4. Read the tax settings for the business date. Create the ticket, then the bill through the existing `issue()`, which takes the invoice number.
5. Announce `billing.bill.issued` after the save.

Two counters at once wait for each other on the day record and the number record. MongoDB repeats the one that lost.

**Reused, not copied:** `priceLines` (order), `linesOf`, `issue`, `void`, `print` and `toDto` (bill), `computeBill`, `nextNumber`, `taxConfig`, `startOnOpenDay`.

## Data changes
| Collection | Change |
|---|---|
| `orderTickets` | `orderType`, `takeawayNumber`. No `servingTable` on a takeaway. Lines also keep `optionId` and add-on ids, which "start again" needs |
| `bills` | `orderType`, `takeawayNumber`. `tables` is empty and `servingTable` on lines is an empty text. The void action has a new value `restart` |
| `businessDays` | `takeawayCount`, starts at 0 |

No new collection and no new index. The query for the takeaway filter is checked against a large made-up history, and an index is added only if it is slow.

## API
| Route | Permission | Does |
|---|---|---|
| `GET /outlets/:id/takeaway` | `takeaway.create` | Can a takeaway be billed now? If not, why |
| `POST /outlets/:id/takeaway/quote` | `takeaway.create` | Exact lines, GST and total for a cart, and **every** dish that changed or is gone. Saves nothing |
| `POST /outlets/:id/takeaway/bills` | `takeaway.create` | Creates order, ticket and bill. Needs `Idempotency-Key`, each line's seen amount and the seen total. Answers 409 `ORDER_CHANGED` when they differ |
| `GET /outlets/:id/takeaway/restart/:billId` | `takeaway.create` | The dishes of a voided takeaway as a cart. Also works when the answer to the void was lost |
| `POST /bills/:id/void` | as now | New action `restart`, takeaway only. `reopen` is refused for takeaway |
| `GET /bills` | as now | New filter `orderType` |
| Reports | as now | New part `byType`, plus takeaway top dishes and hours |

## Every place that assumes a table
| Place | Today | Change |
|---|---|---|
| `tableSessions` unique index | One active session per table | Not used by takeaway |
| Bill index `one_live_bill` | One live bill per session | Works, each takeaway has its own id |
| Ticket token | Has the table name | `TAKEAWAY`. Table names have at most 6 characters |
| `linesOf` in billing | Reads `servingTable.label` | Handles a ticket without a table |
| `ticketDto`, table panel | Need a serving table | Only used for table sessions. No change |
| Void, `reopen` | Reads the session and would fail without one | Refused first, with a clear message |
| Void message and email | "T03 is open again", "The table was reopened" | Text for takeaway |
| Receipt, bill window, history list and detail | `tables.join('+')` | One shared helper that gives the table names or "Takeaway 7" |
| Kitchen slip | "Table …", "Waiter" | "TAKEAWAY 7", "Taken by" |
| History search and table filter | By table | Order type filter added. Token and invoice search already work |
| Closing the day | Counts active sessions | No change. The day lock covers a takeaway in progress |
| Forgotten-day email | Counts open tables | No change |
| Statistics, category sales, combined view | From bills | Total is the sum of both types |
| Housekeeping | Deletes ended sessions | No change |
| Live updates | `billing.bill.issued` refreshes history and statistics | No change |
| Cart on the device | One cart per table | Same code with the name `takeaway` in place of a table id |
| Old browser tabs | Know no order type | They show a takeaway with an empty table until the page is reloaded |

## Files
- **Shared:** `permissions`, `schemas`, a new small file for the order label ("T03+T04" or "Takeaway 7"), tests.
- **Server:** `orders/order.service.ts`, new `takeaway/takeaway.service.ts` and `takeaway.routes.ts`, `billing/bill.service.ts`, `bill.models.ts`, `sessions/session.models.ts`, `days/day.model.ts`, `day.service.ts`, `reports/*`, `integrations/email/templates.ts`, `app.ts`.
- **Scripts:** new `migrate-order-type.ts`, `demo-data.ts`.
- **Screens:** `floor/OrderPage.tsx` split into shared parts, new `takeaway/TakeawayPage.tsx`, `floor/FloorPage.tsx`, `floor/cart.ts`, `floor/slip.tsx`, `history/*`, `reports/ReportsPage.tsx`, `app/router.tsx`, `ui/leave.tsx`, `lib/hooks.ts`, styles.
- **Tests:** new `takeaway.test.ts`, `migration.test.ts`, screen tests, `e2e/takeaway.spec.ts`.
- **Docs:** constitution, `PROGRESS.md`, `SCREEN_MAP.md`, `open-questions.md`, `specs/README.md`.

## Migration
`npm run migrate:order-type -w backend` sets `orderType: DINE_IN` on tickets and bills that have none.

- **Dry run is the default.** It shows the database name and the number of records, and writes nothing. It also does not build indexes, which the other scripts do when they connect.
- `--apply` is needed to write. In production `--confirm=<database name>` is needed too.
- It changes only that one field, never a line, amount, number or date. It works in small batches, can be stopped and repeated, and does nothing the second time.
- **The app does not depend on it.** Records without a type are read as dine-in. So the order is: release, check, dry run, approval, backup, apply.
- **Going back:** the previous version ignores the new field and shows takeaway bills with an empty table. Its "Reopen the table" would fail on a takeaway bill and save nothing.

It is not run on production without approval.

## Tests
| Level | Covers |
|---|---|
| Shared | Permission table, request limits (empty, 0, negative, 1.5, 100), order label |
| Server | Each acceptance criterion; two in a row; many at once; forced failure after each step leaves nothing behind; a key used before for something else; day closed at the same moment; after midnight; an earlier day not closed; tax settings incomplete; price up, down, and two changes that cancel out; hidden, archived, removed option; waiter, other outlet, other business; all void actions by role and day; report sums for every period; summary email, also one queued before the update; migration dry run, apply, repeat |
| Screens | Cart warning, changed prices, blocked states, TAKEAWAY and DUPLICATE on paper, history filter in the address |
| Browser | Takeaway from start to end, lost answer, refresh with a cart, offline, void and start again, 360 px and desktop in both themes, and the whole dine-in flow again |

## Risks
| Risk | Protection |
|---|---|
| Splitting the order page breaks dine-in ordering | It is a separate commit with no new behaviour, and all dine-in tests must pass before the next step |
| Statistics change for dine-in | Totals are compared with today's figures on the same data |
| A daily summary email queued before the update cannot be written | The new parts are optional in the template |
| The day record is used by every new order and every takeaway | It is locked late and only for a moment, as now. Tested with many at once |
| Two people share one browser at the counter | As now, the cart shows who started it |
| Slip printed twice, dish cooked twice | Slips are not counted today, for dine-in either. Not changed. The success screen and history show when the bill was printed, not the slip |
