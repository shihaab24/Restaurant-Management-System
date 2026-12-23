# 008 Tables and business day

**Status:** Built, pending review (autonomous build mode, §22.1)
**Constitution:** §8, 9

## Problem and outcome
Sales belong to a business day that can end after midnight, and two people often tap at once.

Tables and days have clear states that are recorded once.

## Users and permissions
All see tables. Admin sets them up. Cashier and admin open and close. Only admin reopens. The permission table is in §4 and `shared/src/permissions`.

## Scope
**In:** Table setup and states, floor screen, open, close, reopen, past days.

**Out:** Reservations, floor plan drawing.

## Main and failure flows
Open, serve, close. Later taps get the same day and who opened it. A day left open must be closed first.

## Rules
- States: Available, Occupied, Out of service, Inactive. Occupied comes only from an order.
- One open day per outlet.
- A day cannot close while any order is open.
- Closing after 6 am the next morning is marked late.

## Screens
`/`, `/day`, table editor. Each has loading, empty, error and offline states. `docs/SCREEN_MAP.md` lists the designs used.

## Data, API and events
`diningTables`, `businessDays`. `/tables`, `/days`. Events `day.outlet.opened`, `day.outlet.closed`.

## Acceptance criteria
- Two people opening or closing record it once
- An order arriving during the close is not lost
- Reopening needs an admin and a reason, and keeps the first times

## Still needed from people
The real table list.

Open questions are in `docs/decisions/open-questions.md`.
