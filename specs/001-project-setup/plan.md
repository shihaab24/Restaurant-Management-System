# 001 Project setup

**Status:** Built, pending review (autonomous build mode, §22.1)
**Constitution:** §14, 15, 19, 20, 23

## Approach
Rules live in backend services and are tested against a real MongoDB replica set. Routes check input with the shared Zod schemas, then permission and tenant, then call the service. Screens read through TanStack Query and never calculate money.

## Data, API and events
`/health`, `/ready`, `/api/v1/openapi.json`. No collections. The full API is at `/api/v1/openapi.json`, generated from the same schemas.

## Safety
- Settings are checked before anything else starts.
- Production refuses placeholders, http and the disk photo store.
- Codes and tokens never reach the logs.
- Colours, type and spacing live only in `tokens.css`, for day and evening.

## Migration
None. This is the first version, so there is no earlier data.

## Tests
`backend/test/auth.test.ts` (settings), `e2e/screens.spec.ts`, `.github/workflows/ci.yml`
