# 001 Project setup

**Status:** Built, pending review (autonomous build mode, §22.1)
**Constitution:** §14, 15, 19, 20, 23

## Problem and outcome
There was only a visual prototype. The team needs one codebase that runs, checks itself and looks like the approved design.

One command starts the whole system on a laptop without real credentials, and another checks all of it.

## Users and permissions
Developers. No screens of its own except the page frame. The permission table is in §4 and `shared/src/permissions`.

## Scope
**In:** npm workspaces (`shared`, `backend`, `frontend`), TypeScript, lint, format, tests, CI; MongoDB replica set; generated JWT and OTP secrets; error format; design tokens; app frame for desktop and phone; local inbox and disk photo store.

**Out:** Hosting, domain and staging. They need people.

## Main and failure flows
Start: check settings, connect, listen. A missing or placeholder setting stops the start and names what is missing. Any unexpected error returns a request id and no internals.

## Rules
- Settings are checked before anything else starts.
- Production refuses placeholders, http and the disk photo store.
- Codes and tokens never reach the logs.
- Colours, type and spacing live only in `tokens.css`, for day and evening.

## Screens
Page frame, navigation, search, theme. Phone: navigation slides in, controls are at least 44 px. Each has loading, empty, error and offline states. `docs/SCREEN_MAP.md` lists the designs used.

## Data, API and events
`/health`, `/ready`, `/api/v1/openapi.json`. No collections.

## Acceptance criteria
- A fresh clone runs with `npm install`, `npm run setup`, `npm run local`
- Missing settings stop the start with a clear message
- `npm run check` covers types, lint, format, tests and build
- Pages fit 360 px without sideways scrolling

## Still needed from people
Hosting choice, domain and the staging deployment. Docker Compose has not been run, because Docker is not installed on the build computer.

Open questions are in `docs/decisions/open-questions.md`.
