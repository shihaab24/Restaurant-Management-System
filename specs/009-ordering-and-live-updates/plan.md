# 009 Ordering and live updates

**Status:** Built, pending review (autonomous build mode, §22.1)
**Constitution:** §8, 18

## Approach
Rules live in backend services and are tested against a real MongoDB replica set. Routes check input with the shared Zod schemas, then permission and tenant, then call the service. Screens read through TanStack Query and never calculate money.

## Data, API and events
`tableSessions`, `orderTickets`. `POST /tables/:id/tickets` with `Idempotency-Key`. Socket path `/api/v1/live`. The full API is at `/api/v1/openapi.json`, generated from the same schemas.

## Safety
- The server sets names and prices.
- A sent line can never be edited.
- Clients refetch after events, on reconnect and on focus. Events carry no data.

## Migration
None. This is the first version, so there is no earlier data.

## Tests
`backend/test/floor.test.ts`, `frontend/test/cart.test.ts`, `e2e/flow.spec.ts`
