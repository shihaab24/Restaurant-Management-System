# 011 Billing and printing

**Status:** Built, pending review (autonomous build mode, §22.1)
**Constitution:** §10

## Problem and outcome
Bills are legal documents.

Correct GST bills with unbroken numbers that nobody can edit.

## Users and permissions
Cashier and admin. The permission table is in §4 and `shared/src/permissions`.

## Scope
**In:** GST settings, dated rates, calculation, numbers, issue, print, DUPLICATE.

**Out:** Payments, discounts, service charge, split bills.

## Main and failure flows
Review, generate, print. If the order changed after the review, the new items are shown and must be accepted.

## Rules
- All money is whole paise and is calculated only on the server.
- Billing stays off until GST settings are complete.
- Numbers run without gaps and restart each financial year.
- The rate of the business day applies.
- Every print after the first says DUPLICATE.

## Screens
Bill review, bill, 80 mm receipt, GST settings. Each has loading, empty, error and offline states. `docs/SCREEN_MAP.md` lists the designs used.

## Data, API and events
`bills`, `counters`. `/sessions/:id/bills`, `/bills/:id/print`. Event `billing.bill.issued`.

## Acceptance criteria
- A retried or double-tapped bill is made once
- An order arriving during billing is neither lost nor unbilled
- CGST and SGST add up to the paisa
- No route edits or deletes a bill

## Still needed from people
Accountant approval, GSTIN, FSSAI, rate and price mode, and a test on the real printer.

Open questions are in `docs/decisions/open-questions.md`.
