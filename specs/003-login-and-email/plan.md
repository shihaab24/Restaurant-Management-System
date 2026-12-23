# 003 Login and email

**Status:** Built, pending review (autonomous build mode, §22.1)
**Constitution:** §12, 13

## Approach
Rules live in backend services and are tested against a real MongoDB replica set. Routes check input with the shared Zod schemas, then permission and tenant, then call the service. Screens read through TanStack Query and never calculate money.

## Data, API and events
`users`, `otpChallenges`, `authSessions`, `notifications`. `/auth/*`. The full API is at `/api/v1/openapi.json`, generated from the same schemas.

## Safety
- Codes last 5 minutes, work once, allow 5 tries. A new code cancels the old one.
- 60 seconds between codes, 5 an hour, 10 a day.
- Access tokens last 15 minutes and carry identity only.
- A replaced refresh token used later ends that device's session.
- Signing out or being deactivated works on the next request and closes live connections.

## Migration
None. This is the first version, so there is no earlier data.

## Tests
`backend/test/auth.test.ts`, `e2e/flow.spec.ts`
