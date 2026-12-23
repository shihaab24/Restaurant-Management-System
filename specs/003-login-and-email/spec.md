# 003 Login and email

**Status:** Built, pending review (autonomous build mode, §22.1)
**Constitution:** §12, 13

## Problem and outcome
Staff share devices and forget passwords.

People sign in with a 6-digit code by email and stay signed in on their own device.

## Users and permissions
Everyone with a staff record. The permission table is in §4 and `shared/src/permissions`.

## Scope
**In:** Email queue and templates, code login, JWT access tokens, rotating refresh tokens, stay signed in, sign out one or all devices.

**Out:** Passwords, SMS, social login.

## Main and failure flows
Enter email, receive code, type code. Wrong, expired, used and blocked codes each have their own message. An unknown email gets the same answer as a known one.

## Rules
- Codes last 5 minutes, work once, allow 5 tries. A new code cancels the old one.
- 60 seconds between codes, 5 an hour, 10 a day.
- Access tokens last 15 minutes and carry identity only.
- A replaced refresh token used later ends that device's session.
- Signing out or being deactivated works on the next request and closes live connections.

## Screens
`/login` (email, code, resend timer, errors), `/account` (signed in as, sign out, sign out everywhere). Each has loading, empty, error and offline states. `docs/SCREEN_MAP.md` lists the designs used.

## Data, API and events
`users`, `otpChallenges`, `authSessions`, `notifications`. `/auth/*`.

## Acceptance criteria
- The §12 limits hold, even in a burst
- Altered, expired or wrongly signed tokens are refused
- A lost refresh answer can be retried; reuse ends the session
- No code or token appears in logs or the database in readable form

## Still needed from people
The platform email account and a delivery test to real inboxes.

Open questions are in `docs/decisions/open-questions.md`.
