# 006 Photos and Telugu

**Status:** Built, pending review (autonomous build mode, §22.1)
**Constitution:** §7

## Approach
Rules live in backend services and are tested against a real MongoDB replica set. Routes check input with the shared Zod schemas, then permission and tenant, then call the service. Screens read through TanStack Query and never calculate money.

## Data, API and events
`POST /menu/images`, `POST /menu/images/from-url`. The full API is at `/api/v1/openapi.json`, generated from the same schemas.

## Safety
- The content is checked, not the file name.
- Every redirect of a pasted address is checked again.
- Missing Telugu falls back to English.
- Without ImageKit keys, photos are kept on disk, in development only.

## Migration
None. This is the first version, so there is no earlier data.

## Tests
`backend/test/menu.test.ts`, `frontend/test/screens.test.tsx`
