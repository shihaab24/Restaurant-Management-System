# For anyone (or any AI) working on this code

1. Read `specs/constitution.md` first. It decides behaviour. `design_screens/` decides only how things look.
2. Read `docs/PROGRESS.md` for where things stand, then the spec folder you are working on.
3. Ask before inventing a rule about money, tax, permissions or data. Log it in `docs/decisions/open-questions.md`.

## Where things are

- `shared/`: Zod schemas, permission table, money and date rules. Both sides use these. Change them here first.
- `backend/src/modules/*`: routes check input and permission, services hold the rules, repositories hold the queries.
- `frontend/src/features/*`: one folder per part of the app. `lib/` talks to the server, `ui/` holds shared parts, `styles/tokens.css` holds every colour.
- `e2e/`: the full flow in a real browser, and a picture of every screen.
- `assets/`, `design_screens/`, `index.html` and the six page folders are the old prototype. Keep them, but never copy their code or sample data.

## Rules that are easy to break

- Money is whole paise and is calculated only on the server.
- Every query on business data takes a tenant. The models refuse to run without one.
- Every change runs in `inTransaction`, with its emails and events inside, and its audit entry if `AUDITED` in `audit.ts` lists it.
- Never store what another record already holds. `housekeeping.ts` removes what nothing reads. It never touches orders, bills or days.
- Submitted lines and bills are never edited or deleted. Things are cancelled, voided or archived beside the original.
- Screens show success only after the server has answered.
- Codes, tokens and secrets are never logged.
- Never weaken a check or a test to make something pass.

## Before you finish

`npm run check` and `npm run e2e`. Update `docs/PROGRESS.md`. A bug fix comes with a test.
