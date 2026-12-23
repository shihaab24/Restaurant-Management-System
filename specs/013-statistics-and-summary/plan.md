# 013 Statistics and daily summary

**Status:** Built, pending review (autonomous build mode, §22.1)
**Constitution:** §11

## Approach
Rules live in backend services and are tested against a real MongoDB replica set. Routes check input with the shared Zod schemas, then permission and tenant, then call the service. Screens read through TanStack Query and never calculate money.

## Data, API and events
`/outlets/:id/reports`, `/organizations/:id/reports`. The full API is at `/api/v1/openapi.json`, generated from the same schemas.

## Safety
- Only issued bills count. The figures are called "Billed sales".
- Days follow the business day, not the clock.
- The financial year starts on 1 April.

## Migration
None. This is the first version, so there is no earlier data.

## Tests
`backend/test/billing.test.ts`, `e2e/flow.spec.ts`
