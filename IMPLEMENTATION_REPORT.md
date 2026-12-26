# What was changed

Branch `feat/ahwanam-bugfixes-and-menu-redesign`, made from `main` at `1137643`. Every row of the bug sheet, with cause and result, is in [`BUG_TRIAGE.md`](BUG_TRIAGE.md). The new customer menu is in [`MENU_REDESIGN_REPORT.md`](MENU_REDESIGN_REPORT.md).

Nothing was deployed. The live site, its database and its settings were not touched.

## The most important changes

**Menu and import**

- A menu file sent again, or several times at once, is saved once. When the answer of the server is lost, the page says so and can check what was saved.
- The same dish cannot be added, restored or imported twice in one category. Extra spaces and invisible letters do not make another name.
- A dish can have an upload and a link. The upload is shown first. The preview shows what guests will see.
- Copying 650 dishes happens in one step instead of 650.

**Orders and bills**

- A cashier can take orders.
- One order is saved once, also from two tabs or after a lost answer.
- The bill must have the total that was on the screen. If it changed, the cashier looks again.
- Dishes taken off by a corrected bill stay off when the table is opened again.
- Two outlets can never use the same bill number.
- A print that failed does not make the next one a DUPLICATE.

**Business day**

- When a day was forgotten, admins get one email, no new party starts on it, and one button closes it and opens today. The app never closes a day by itself.

**Staff and sign-in**

- Signing out, removing or changing a person reaches their open pages within seconds.
- A code that could not be emailed does not count, and the page says that email is not working.
- An invite with a wrong address can be corrected or cancelled.

**Settings**

- GSTIN, FSSAI, phone, PIN code and GST rates are checked in the form and on the server with the same rules from `shared/`.
- Two people cannot overwrite each other without a message.

**Search and history**

- Suggestions while typing, one button to clear all filters, and filters that stay after a refresh.

## Rules that changed

They are in `specs/constitution.md`, version 1.6. **The Product Owner should confirm them with the merge.**

1. Cashiers may take orders.
2. A dish with egg is non-veg.
3. A pasted photo address is used directly. The server no longer downloads it.
4. A table can be removed. Its old bills stay.
5. A forgotten day can be closed and today opened in one step.

## Data

- There is no migration script, and no stored record is deleted or rewritten when this version starts.
- New fields are optional. Older dishes, bills, outlets and staff are read as before. Dishes stored as `egg` are read as non-veg.
- The app adds new indexes by itself at the first start. With few bills this takes moments.
- Going back to the earlier version after this one has been used was not tested.

## Security

- Pictures from any `https` website may load. Scripts and everything else stay limited to the app itself.
- The page of a menu now contains the restaurant's name and address as text for link previews. Both are made safe, and a test tries to break it.
- The list of all server addresses is off in production.
- Permissions are checked on the server. The tests try each role on what it may not do.
- The part of the server that opened pasted addresses is gone, and its risk with it.

## Tests

Run on 26 December 2026 on a Mac with Node 26, against a real MongoDB replica set in a temporary folder.

| Command                                                          | Result                                  |
| ---------------------------------------------------------------- | --------------------------------------- |
| `npm run typecheck`, `npm run lint`, `npm run format:check`      | Passed                                  |
| `npm test -w shared`                                             | 14 of 14 passed                         |
| `npm test -w backend`                                            | 109 of 109 passed (72 before this work) |
| `npm test -w frontend`                                           | 35 of 35 passed (12 before this work)   |
| `npm run build`                                                  | Passed                                  |
| `npm run e2e`: admin, cashier, waiter and guest in Chrome        | 11 of 11 passed                         |
| `npm run e2e`: every screen at 1440 px and 360 px, with pictures | 2 of 2 passed                           |
| Guest menu at 360, 375, 390 and 430 px with 666 dishes           | Passed                                  |
| `npm audit --audit-level=high`                                   | No known problems                       |

New tests carry the row number of the sheet: `backend/test/reported-admin.test.ts`, `backend/test/reported-floor.test.ts`, `frontend/test/reported.test.tsx`, `frontend/test/menu.test.tsx`, `frontend/test/cart.test.ts`.

One older test said "a cashier cannot order". It now says the opposite, because the rule changed. No other rule was loosened to make a test pass.

**Not tested:** the live site, a real iPhone or Android phone, Safari, an 80 mm printer, a person with a screen reader, real Gmail and ImageKit accounts, two years of bills, and many people at once.

## Before and after the merge

1. **Before going live, replace the photo of Mughlai Chicken Biryani** (row 8). It shows a person, and photos will be visible with this version.
2. **`TRUST_PROXY` in Render** (row 5). It is 0, so all visitors share one sign-in limit. Set it to `1`, then check from two different networks that each has its own `RateLimit` count. If both still share one, try `2`. Do not go higher than needed, because a visitor could then pretend to be someone else.
3. **Put the server and the database in the same region** (row 72). Each step now loses about 80 ms.
4. In Settings, save the Google review link, and check the outlet's address with its PIN code.
5. In Menu, correct spelling and missing Telugu texts (rows 30 and 90), and use "Join portions" where it fits.
6. Keep one server (row 80).

No other setting changed.

## Open questions

In `docs/decisions/open-questions.md`: the sign-in limit (15), bills after midnight on 31 March (16), GST rates (17) and "(1/2)" soups (18).
