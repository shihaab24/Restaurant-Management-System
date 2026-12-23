# 005 Menu management

**Status:** Built, pending review (autonomous build mode, §22.1)
**Constitution:** §7

## Problem and outcome
The menu changes often, and past orders must not change with it.

An admin can build the full menu, with portions, variants and add-ons.

## Users and permissions
Admin edits. Waiter and public read what is visible. The permission table is in §4 and `shared/src/permissions`.

## Scope
**In:** Categories and their order, dishes, one price or choices, add-ons, visible, hidden, archived, search and filters.

**Out:** Sold-out switch, alcohol, discounts.

## Main and failure flows
Add a category, then dishes. Hiding removes a dish from guests and new orders. Archiving keeps it for the record.

## Rules
- A dish has one price, or at least two choices with their own prices. Never both.
- A category can be removed only when empty.
- Orders copy names and prices, so later changes never reach them.

## Screens
`/menu`, dish editor, categories. One column on a phone. Each has loading, empty, error and offline states. `docs/SCREEN_MAP.md` lists the designs used.

## Data, API and events
`menuCategories`, `menuItems`. `/outlets/:id/menu/*`. Event `menu.item.changed`.

## Acceptance criteria
- Portions, variants and add-ons can be added and changed
- Hidden and archived dishes cannot be ordered
- A price change leaves old orders and bills unchanged

## Still needed from people
Portion and add-on rules from the owner.

Open questions are in `docs/decisions/open-questions.md`.
