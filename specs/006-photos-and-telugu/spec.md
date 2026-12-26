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
Choose a file or paste an address, preview, save. Files that are not photos or are too big are refused. A pasted address must be `https`; the browser shows it from there, and the server never opens it (constitution 1.6).

## Rules
- The content is checked, not the file name.
- An uploaded photo is shown before a pasted address.
- Missing Telugu falls back to English.
- Without ImageKit keys, photos are kept on disk, in development only.

## Screens
Photo picker in the dish editor and settings. Language switch on the public menu. Each has loading, empty, error and offline states. `docs/SCREEN_MAP.md` lists the designs used.

## Data, API and events
`POST /menu/images` for uploads. A pasted address is saved with the dish as `imageLink`.

## Acceptance criteria
- Both ways to add a photo work
- Non-photos and addresses without `https` are refused
- Missing Telugu shows English

## Still needed from people
ImageKit keys and a test against the real service. Photos and Telugu text from the owner.

Open questions are in `docs/decisions/open-questions.md`.
