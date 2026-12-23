# 012 History and voids

**Status:** Built, pending review (autonomous build mode, §22.1)
**Constitution:** §10

## Approach
Rules live in backend services and are tested against a real MongoDB replica set. Routes check input with the shared Zod schemas, then permission and tenant, then call the service. Screens read through TanStack Query and never calculate money.

## Data, API and events
`/bills`, `/bills/:id/void`. Event `billing.bill.voided`. The full API is at `/api/v1/openapi.json`, generated from the same schemas.

## Safety
- A void bill keeps its number and leaves the sales figures.
- A corrected bill links both ways and keeps the original tax rate.
- A table in use by someone else is not reopened.

## Migration
None. This is the first version, so there is no earlier data.

## Tests
`backend/test/billing.test.ts`, `e2e/flow.spec.ts`
