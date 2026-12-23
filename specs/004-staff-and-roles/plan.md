# 004 Staff and roles

**Status:** Built, pending review (autonomous build mode, §22.1)
**Constitution:** §4, 13

## Approach
Rules live in backend services and are tested against a real MongoDB replica set. Routes check input with the shared Zod schemas, then permission and tenant, then call the service. Screens read through TanStack Query and never calculate money.

## Data, API and events
`memberships`. `/outlets/:id/staff`. The full API is at `/api/v1/openapi.json`, generated from the same schemas.

## Safety
- One permission table in `shared/src/permissions` is used by the server and the screens.
- Staff are deactivated, never deleted. Old records keep their names.
- A failed email is tried 3 more times, then shown as failed.

## Migration
None. This is the first version, so there is no earlier data.

## Tests
`backend/test/access.test.ts`, `e2e/flow.spec.ts`
