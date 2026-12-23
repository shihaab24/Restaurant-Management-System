# 004 Staff and roles

**Status:** Built, pending review (autonomous build mode, §22.1)
**Constitution:** §4, 13

## Problem and outcome
Waiters, cashiers and owners must each see and do only their part.

Admins manage people. The server enforces every permission; screens only hide what is not allowed.

## Users and permissions
Admin manages. Waiter and cashier are managed. The permission table is in §4 and `shared/src/permissions`.

## Scope
**In:** Invite, resend, role, outlet access, deactivate, restore, outlet switcher, staff emails.

**Out:** Custom roles, attendance, payroll, phone numbers.

## Main and failure flows
Invite by email, the person signs in with a code. Changing or ending access sends an email. The last active admin cannot be removed, even by two people at once.

## Rules
- One permission table in `shared/src/permissions` is used by the server and the screens.
- Staff are deactivated, never deleted. Old records keep their names.
- A failed email is tried 3 more times, then shown as failed.

## Screens
`/staff` cards and editor. Outlet switcher in the top bar when someone has two outlets. Each has loading, empty, error and offline states. `docs/SCREEN_MAP.md` lists the designs used.

## Data, API and events
`memberships`. `/outlets/:id/staff`.

## Acceptance criteria
- Every role is allowed and refused correctly, by direct API call as well
- A deactivated person is out on their next request
- One active admin always remains

## Still needed from people
Real names, emails and roles.

Open questions are in `docs/decisions/open-questions.md`.
