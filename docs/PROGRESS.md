# Progress

Read this first when picking up the work. Rules are in `specs/constitution.md`, and open decisions in `docs/decisions/open-questions.md`.

**Where things are:** specs 001 to 013 are built and waiting for human review. 016 (takeaway orders) is built on `feature/takeaway-orders` and waits for review. 014 (pilot) and 015 (next outlet) have not started. An earlier version runs on Render.

| Spec | Built | Server tests | Browser tests | Waiting for |
|---|---|---|---|---|
| 001 Project setup | Yes | Yes | Yes | Hosting, domain, staging |
| 002 Outlets and tenancy | Yes | Yes | Pictures only | Real outlet details |
| 003 Login and email | Yes | Yes | Yes | Platform email account |
| 004 Staff and roles | Yes | Yes | Role pages only | Staff list |
| 005 Menu management | Yes | Yes | Hide and show only | Portion and add-on rules |
| 006 Photos and Telugu | Yes | Yes | Telugu only | ImageKit keys, photos, Telugu text |
| 007 Public menu and import | Yes | Yes | Public menu only | Current menu file |
| 008 Tables and day | Yes | Yes | Yes | Table list |
| 009 Ordering and live updates | Yes | Yes | Yes | Rehearsal on real phones |
| 010 Merge and corrections | Yes | Yes | Merge and cancel | Rehearsal with staff |
| 011 Billing and printing | Yes | Yes | Yes | Accountant, GSTIN, FSSAI, printer |
| 012 History and voids | Yes | Yes | Yes | Review |
| 013 Statistics and summary | Yes | Yes | Yes | Review |
| 016 Takeaway orders | Yes | Yes | Yes | Review, accountant, migration on the live database |

## 26 December 2026: the bug sheet and the new customer menu

All 109 rows of the team's bug sheet were checked. See `BUG_TRIAGE.md`, `IMPLEMENTATION_REPORT.md` and `MENU_REDESIGN_REPORT.md` in the main folder. The work is on the branch `feat/ahwanam-bugfixes-and-menu-redesign` and waits for review. Constitution 1.6 lists the rules that changed.

## 26 December 2026: photo links

- The menu import reads the photo link of each dish from the file (`image_url`), and shows the photos before saving. Files up to 3 MB are accepted, was 1 MB.
- The sample file has every column, filled in.
- A link copied from a Google or Bing results page becomes the address of the picture. A link that shows no picture now says why and what to do.
- On the guest menu, choosing Veg, Non-Veg or All inside a category now opens the categories of that choice. Before, a category such as Veg Soups showed only "No Non-Veg dishes here".
- The database keeps less: table sessions of earlier days, sent emails and audit entries that repeat a bill or an order are removed every hour (`backend/src/housekeeping.ts`, constitution 1.7).

## 27 December 2026: Instagram and Facebook on the guest menu

- The guest menu shows Google review, Instagram and Facebook side by side, at the end of the menu and in "Contact and details" (`frontend/src/features/public/Social.tsx`). A link that is empty is not shown.
- An admin changes the two pages in Settings, Outlet details. The live outlet (`ahvanam-main`) starts with its own pages, from `outlet.model.ts`, until an admin saves something else. The database needs no change.

## 28 December 2026: takeaway orders

- Admins and cashiers have a New takeaway button on Table Management. One action makes the order, the kitchen ticket and the bill, or nothing at all. The rules are in `specs/016-takeaway-orders` and constitution 1.8.
- A takeaway has its own number each business day (1, 2, 3) and a token such as `AHW-TAKEAWAY-S007-K01`. It uses the same bill numbers and GST as a table.
- Order History has a filter and a badge. A void takeaway can start again with the same dishes. Statistics and the daily summary show dine-in and takeaway apart.
- On a phone, a void bill in Order History now shows a Void label under its amount. The Status column did not fit there.
- Old bills have no order type and are read as dine-in, so the app works before and after the migration. `npm run migrate:order-type -w backend` only counts. It writes with `--apply`, and in production also needs `--confirm=<database name>`. It has not been run on the live database and needs the owner's approval first.

## What was there at the start

The visual prototype (`index.html`, `assets/`, six page folders), 323 design screens and the constitution. There was no application code, no Firebase code and no spec files. The file `ahwanam-phase-1-2-spec.md` named in §23.1 was not in the project. Everything in `shared/`, `backend/`, `frontend/` and `e2e/` was written new. The prototype was kept and none of its code was reused.

## Checks

Last run on 28 December 2026:

| Check | Result |
|---|---|
| `npm run check`: types, lint, format, build | Passed |
| Shared rules (money, dates, validation) | 19 of 19 passed |
| Server, against a real MongoDB replica set | 153 of 153 passed |
| Screen parts | 46 of 46 passed |
| `npm run e2e`: full table flow in Chrome | 11 of 11 passed |
| `npm run e2e`: takeaway from start to end | 9 of 9 passed |
| `npm run e2e`: every screen at 1440 px and 360 px | 2 of 2 passed. Pictures are in `docs/screens` |
| `npm audit` | No known problems |
| README steps on a clean copy (23 December) | Installed, set up and started (Node 26, macOS) |

`docs/SCREEN_MAP.md` lists which design each screen came from.

## Not checked

- Node 22 and 24. Everything was run on Node 26.
- `docker-compose.yml` and the GitHub checks in `.github/workflows/ci.yml`: Docker is not installed on the build computer, and the GitHub checks run after a push.
- ImageKit, Gmail and MongoDB Atlas: no real keys. The app was tested with the local photo store, inbox and database.
- A real 80 mm printer (also for the takeaway bill and slip), real phones, 4G speed, and heavy load.
- The accountant has not confirmed that takeaway uses the same GST and SAC code as dine-in.
- The order type migration ran only on test databases.
- Screen readers. Names, focus and keyboard use were built in, but no person has tested them.
