# 007 Public menu and import

**Status:** Built, pending review (autonomous build mode, §22.1)
**Constitution:** §7

## Problem and outcome
Guests need the menu on their phone, and the current menu must not be typed in by hand.

A QR code opens a fast public menu, made for phones. A file fills it.

The guest's way: curtain → chef with two platters → Veg or Non-Veg → categories → dishes. See `MENU_REDESIGN_REPORT.md`.

## Users and permissions
Public reads. Admin imports and copies. The permission table is in §4 and `shared/src/permissions`.

## Scope
**In:** Public menu, QR code, import with a check first, copy between outlets.

**Out:** Ordering by guests, reservations, accounts.

## Main and failure flows
Choose a CSV file, see every change and problem, then save. Any problem saves nothing. Saving the same file twice changes nothing.

## Rules
- The public answer holds only listed fields.
- Every visible dish can be reached, also when its category is unknown or missing.
- Veg and Non-Veg come from the dish, never from its name.
- The choice of Veg, Non-Veg or All never locks. It can be changed on every page.
- Another choice of Veg, Non-Veg or All opens its categories, also from inside a category. A search stays. No page says only that a category has no such dishes.
- Animations are off for people who chose less motion.
- Import never removes a dish.
- A file may have a photo link for each dish, in the column `image_url` (or `image`, `photo`, `photo url`). It fills the dish's photo link. An empty cell keeps the photo the dish has. An uploaded photo stays in front of a link. A link that is not `https` is left out and named, and the dish is still saved. The list shows every photo before saving.
- The sample file has every column.
- Copy skips dishes that are already there.
- Browsers check with the server on every load, so a hidden dish is gone at once.

## Screens
`/m/:slug`, `/menu/import`, QR in `/settings`. Each has loading, empty, error and offline states. `docs/SCREEN_MAP.md` lists the designs used.

## Data, API and events
`GET /public/outlets/:slug/menu`, `POST /menu/import`, `POST /menu/copy`.

## Acceptance criteria
- The menu opens without signing in
- A dry run shows adds, changes and problems
- A second import changes nothing, also when the first answer never arrived
- All 653 dishes of the real menu are shown exactly once

## Still needed from people
The current static menu file. A speed test on 4G.

Open questions are in `docs/decisions/open-questions.md`.
