# 011 Billing and printing

**Status:** Built, pending review (autonomous build mode, §22.1)
**Constitution:** §10

## Approach
Rules live in backend services and are tested against a real MongoDB replica set. Routes check input with the shared Zod schemas, then permission and tenant, then call the service. Screens read through TanStack Query and never calculate money.

## Data, API and events
`bills`, `counters`. `/sessions/:id/bills`, `/bills/:id/print`. Event `billing.bill.issued`. The full API is at `/api/v1/openapi.json`, generated from the same schemas.

## Safety
- All money is whole paise and is calculated only on the server.
- Billing stays off until GST settings are complete.
- Numbers run without gaps and restart each financial year.
- The rate of the business day applies.
- Every print after the first says DUPLICATE.

## Migration
None. This is the first version, so there is no earlier data.

## Tests
`shared/src/shared.test.ts`, `backend/test/billing.test.ts`, `e2e/flow.spec.ts`
