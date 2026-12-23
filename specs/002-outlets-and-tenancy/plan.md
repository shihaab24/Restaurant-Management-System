# 002 Outlets and tenancy

**Status:** Built, pending review (autonomous build mode, §22.1)
**Constitution:** §6, 16, 20

## Approach
Rules live in backend services and are tested against a real MongoDB replica set. Routes check input with the shared Zod schemas, then permission and tenant, then call the service. Screens read through TanStack Query and never calculate money.

## Data, API and events
`organizations`, `outlets`, `auditLogs`. `GET/PATCH /outlets/:id`, `PUT /outlets/:id/branding`. The full API is at `/api/v1/openapi.json`, generated from the same schemas.

## Safety
- The outlet comes from the address and is checked against the person's access on every request.
- A model cannot be queried without a tenant.
- Audit entries are only ever added.

## Migration
None. This is the first version, so there is no earlier data.

## Tests
`backend/test/access.test.ts`
