# 008 Tables and business day

**Status:** Built, pending review (autonomous build mode, §22.1)
**Constitution:** §8, 9

## Approach
Rules live in backend services and are tested against a real MongoDB replica set. Routes check input with the shared Zod schemas, then permission and tenant, then call the service. Screens read through TanStack Query and never calculate money.

## Data, API and events
`diningTables`, `businessDays`. `/tables`, `/days`. Events `day.outlet.opened`, `day.outlet.closed`. The full API is at `/api/v1/openapi.json`, generated from the same schemas.

## Safety
- States: Available, Occupied, Out of service, Inactive. Occupied comes only from an order.
- One open day per outlet.
- A day cannot close while any order is open.
- Closing after 6 am the next morning is marked late.

## Migration
None. This is the first version, so there is no earlier data.

## Tests
`backend/test/floor.test.ts`, `e2e/flow.spec.ts`
