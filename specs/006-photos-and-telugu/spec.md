# 006 Photos and Telugu

**Status:** Built, pending review (autonomous build mode, §22.1)
**Constitution:** §7

## Problem and outcome
Guests choose with their eyes, and many read Telugu.

Each dish can have a photo and Telugu text.

## Users and permissions
Admin. The permission table is in §4 and `shared/src/permissions`.

## Scope
**In:** Upload, photo by address with preview, resize, storage, Telugu fields, language switch.

**Out:** Uploading straight from the browser to ImageKit; machine translation.

## Main and failure flows
Choose a file or paste an address, preview, save. Files that are not photos, are too big, or point to internal addresses are refused.

## Rules
- The content is checked, not the file name.
- Every redirect of a pasted address is checked again.
- Missing Telugu falls back to English.
- Without ImageKit keys, photos are kept on disk, in development only.

## Screens
Photo picker in the dish editor and settings. Language switch on the public menu. Each has loading, empty, error and offline states. `docs/SCREEN_MAP.md` lists the designs used.

## Data, API and events
`POST /menu/images`, `POST /menu/images/from-url`.

## Acceptance criteria
- Both ways to add a photo work
- Internal addresses and non-photos are refused
- Missing Telugu shows English

## Still needed from people
ImageKit keys and a test against the real service. Photos and Telugu text from the owner.

Open questions are in `docs/decisions/open-questions.md`.
