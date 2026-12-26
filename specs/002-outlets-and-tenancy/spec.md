# 002 Outlets and tenancy

**Status:** Built, pending review (autonomous build mode, §22.1)
**Constitution:** §6, 16, 20

## Problem and outcome
Several businesses, each with several outlets, share one system. Nobody may reach another business.

Every record belongs to one business and one outlet, and every query says which.

## Users and permissions
Admin changes outlet details, logo and cover. Everyone else reads the name. The permission table is in §4 and `shared/src/permissions`.

## Scope
**In:** Businesses, outlets, setup script, tenant context, outlet settings, logo and cover, audit log.

**Out:** Self-service signup.

## Main and failure flows
`npm run provision` makes the business, outlet and first admin. Changing details writes an audit entry. Someone else's outlet answers 404, as if it did not exist.

## Rules
- The outlet comes from the address and is checked against the person's access on every request.
- A model cannot be queried without a tenant.
- Audit entries are only ever added, and MongoDB removes them after a year. Only changes that no other record shows are written (`AUDITED` in `audit.ts`).

## Screens
`/settings`: details, logo, cover. Same page on a phone, in one column. Each has loading, empty, error and offline states. `docs/SCREEN_MAP.md` lists the designs used.

## Data, API and events
`organizations`, `outlets`, `auditLogs`. `GET/PATCH /outlets/:id`, `PUT /outlets/:id/branding`.

## Acceptance criteria
- One business cannot read or change another's data by any route
- An unassigned outlet of the same business is hidden too
- Every settings change is in the audit log

## Still needed from people
Real outlet details, first admin email, logo and cover.

Open questions are in `docs/decisions/open-questions.md`.
