# 010 Merge and corrections

**Status:** Built, pending review (autonomous build mode, §22.1)
**Constitution:** §8

## Problem and outcome
Parties push tables together, and mistakes happen.

Merging and cancelling are safe and leave a record.

## Users and permissions
All merge. Cashier and admin cancel and release. The permission table is in §4 and `shared/src/permissions`.

## Scope
**In:** Merge, unmerge, serving table, cancel with reason, release.

**Out:** Moving a party, split bills.

## Main and failure flows
Merge joins orders into one. Unmerging a table leaves its food on the group. Cancelling takes part or all of a line.

## Rules
- Original quantities stay. Cancellations are added beside them.
- Tokens never change after a merge.
- Release works only when nothing is left to bill.

## Screens
Merge box, table panel, cancel box, release and unmerge confirmations. Each has loading, empty, error and offline states. `docs/SCREEN_MAP.md` lists the designs used.

## Data, API and events
`/tables/merge`, `/sessions/:id/*`. Events `table.session.updated`, `order.item.cancelled`.

## Acceptance criteria
- A merged group gets one bill and frees every table
- Every cancellation has a name, time and reason
- A change based on an old view is refused

## Still needed from people
Service rehearsal with staff.

Open questions are in `docs/decisions/open-questions.md`.
