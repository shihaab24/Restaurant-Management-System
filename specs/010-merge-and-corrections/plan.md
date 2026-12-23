# 010 Merge and corrections

**Status:** Built, pending review (autonomous build mode, §22.1)
**Constitution:** §8

## Approach
Rules live in backend services and are tested against a real MongoDB replica set. Routes check input with the shared Zod schemas, then permission and tenant, then call the service. Screens read through TanStack Query and never calculate money.

## Data, API and events
`/tables/merge`, `/sessions/:id/*`. Events `table.session.updated`, `order.item.cancelled`. The full API is at `/api/v1/openapi.json`, generated from the same schemas.

## Safety
- Original quantities stay. Cancellations are added beside them.
- Tokens never change after a merge.
- Release works only when nothing is left to bill.

## Migration
None. This is the first version, so there is no earlier data.

## Tests
`backend/test/floor.test.ts`, `e2e/flow.spec.ts`
