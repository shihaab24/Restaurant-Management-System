# 013 Statistics and daily summary

**Status:** Built, pending review (autonomous build mode, §22.1)
**Constitution:** §11

## Problem and outcome
The owner wants to know how the day went.

Figures that always match the bills.

## Users and permissions
Cashier and admin. Admin gets the email and the combined view. The permission table is in §4 and `shared/src/permissions`.

## Scope
**In:** Day, week, month, quarter, financial year; graphs; combined outlets; summary email on close.

**Out:** Export, forecasts, profit.

## Main and failure flows
Choose a period and step through time. Closing the day sends the summary to every admin.

## Rules
- Only issued bills count. The figures are called "Billed sales".
- Days follow the business day, not the clock.
- The financial year starts on 1 April.

## Screens
`/statistics`. Every graph has a table view. Each has loading, empty, error and offline states. `docs/SCREEN_MAP.md` lists the designs used.

## Data, API and events
`/outlets/:id/reports`, `/organizations/:id/reports`.

## Acceptance criteria
- Outlet, combined and email figures equal the sum of the bills
- Voids are left out
- Cashiers cannot see the combined view

## Still needed from people
—

Open questions are in `docs/decisions/open-questions.md`.
