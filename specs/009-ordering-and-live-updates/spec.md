# 009 Ordering and live updates

**Status:** Built, pending review (autonomous build mode, §22.1)
**Constitution:** §8, 18

## Problem and outcome
Waiters order on phones with weak signal, and everyone must see the same thing.

An order is saved exactly once and shows on other screens within 2 seconds.

## Users and permissions
Waiter, cashier and admin order (constitution 1.6). All see. The permission table is in §4 and `shared/src/permissions`.

## Scope
**In:** Orders, cart, choices, submit, tokens, slip, timer, live updates.

**Out:** Kitchen screen, full offline ordering.

## Main and failure flows
Choose dishes, check the cart, send. If the answer is lost, the same order is sent again with the same key. A cart from earlier must be confirmed. If the party changed, the app asks.

## Rules
- The server sets names and prices.
- A sent line can never be edited.
- Clients refetch after events, on reconnect and on focus. Events carry no data.

## Screens
`/order/:tableId`. On a phone the cart is a drawer with a bar at the bottom. Each has loading, empty, error and offline states. `docs/SCREEN_MAP.md` lists the designs used.

## Data, API and events
`tableSessions`, `orderTickets`. `POST /tables/:id/tickets` with `Idempotency-Key`. Socket path `/api/v1/live`.

## Acceptance criteria
- Two waiters on a free table make one party
- A retried order makes one ticket
- Other screens change without a refresh
- A waiter cannot change a sent line by any route

## Still needed from people
Rehearsal on real phones and Wi-Fi.

Open questions are in `docs/decisions/open-questions.md`.
