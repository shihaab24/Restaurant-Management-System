# 005 Menu management

**Status:** Built, pending review (autonomous build mode, §22.1)
**Constitution:** §7

## Approach
Rules live in backend services and are tested against a real MongoDB replica set. Routes check input with the shared Zod schemas, then permission and tenant, then call the service. Screens read through TanStack Query and never calculate money.

## Data, API and events
`menuCategories`, `menuItems`. `/outlets/:id/menu/*`. Event `menu.item.changed`. The full API is at `/api/v1/openapi.json`, generated from the same schemas.

## Safety
- A dish has one price, or at least two choices with their own prices. Never both.
- A category can be removed only when empty.
- Orders copy names and prices, so later changes never reach them.

## Migration
None. This is the first version, so there is no earlier data.

## Tests
`backend/test/menu.test.ts`, `backend/test/floor.test.ts`
