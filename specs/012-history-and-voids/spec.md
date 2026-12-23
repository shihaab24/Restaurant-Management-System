# 012 History and voids

**Status:** Built, pending review (autonomous build mode, §22.1)
**Constitution:** §10

## Problem and outcome
Wrong bills happen and must stay on record.

Every bill can be found and traced, and corrected without editing.

## Users and permissions
Cashier and admin. After the day closes only an admin voids. The permission table is in §4 and `shared/src/permissions`.

## Scope
**In:** Search, detail, void, reopen the table, corrected bill, void email.

**Out:** Refunds.

## Main and failure flows
Find the bill, void it with a reason, then reopen the table, issue a corrected bill or stop.

## Rules
- A void bill keeps its number and leaves the sales figures.
- A corrected bill links both ways and keeps the original tax rate.
- A table in use by someone else is not reopened.

## Screens
`/orders`, bill detail, void box. Each has loading, empty, error and offline states. `docs/SCREEN_MAP.md` lists the designs used.

## Data, API and events
`/bills`, `/bills/:id/void`. Event `billing.bill.voided`.

## Acceptance criteria
- Search works by number, token, table, staff, date and amount
- Each bill shows its orders, cancellations and people
- Admins get an email for each void

## Still needed from people
—

Open questions are in `docs/decisions/open-questions.md`.
