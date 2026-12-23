# 007 Public menu and import

**Status:** Built, pending review (autonomous build mode, §22.1)
**Constitution:** §7

## Approach
Rules live in backend services and are tested against a real MongoDB replica set. Routes check input with the shared Zod schemas, then permission and tenant, then call the service. Screens read through TanStack Query and never calculate money.

## Data, API and events
`GET /public/outlets/:slug/menu`, `POST /menu/import`, `POST /menu/copy`. The full API is at `/api/v1/openapi.json`, generated from the same schemas.

## Safety
- The public answer holds only listed fields.
- Import never removes a dish.
- Copy skips dishes that are already there.
- Browsers check with the server on every load, so a hidden dish is gone at once.

## Migration
None. This is the first version, so there is no earlier data.

## Tests
`backend/test/menu.test.ts`, `e2e/flow.spec.ts`
