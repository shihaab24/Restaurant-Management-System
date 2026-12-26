# The new customer menu

What a guest sees after scanning the QR code, and how it was built and checked.
Pictures are in [`docs/screens`](docs/screens): every file that starts with `public-menu`.

## The guest's way

| Step          | What happens                                                                                                                                                                                 |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Curtain       | A gold curtain opens, once per visit, in about 3 seconds. A tap skips it.                                                                                                                    |
| Chef          | "What would you like to explore?" The chef holds two covered platters, **VEG** and **NON-VEG**. Both are real buttons, also for a keyboard or a screen reader. Below is "Explore Full Menu". |
| Platter opens | The chosen lid lifts, and the menu follows in under a second.                                                                                                                                |
| Categories    | Cards in two columns under short headings such as "Soups & Starters". Each card has a photo or a drawing, the name and the real number of dishes.                                            |
| Dishes        | Photo or drawing, name, veg or non-veg mark, description, portions, add-ons and price.                                                                                                       |

On every page after the chef:

- **Veg / Non-Veg / All** stays at the top. It changes the cards, the counts and the search. The choice never locks.
- **Search** covers names and descriptions in English and Telugu, inside the chosen food type. It shows the number of results, has a clear button, and offers "Search in All" when nothing is found. It also finds other spellings: `paneer` finds "PANNER".
- **Categories** opens a panel from the bottom with all categories and counts, for a direct jump.
- The phone's Back button works. The page address holds the choice, so a link to one category can be shared.
- The header keeps the name, address, language and light or dark look. A tap on the name shows the full address, the phone number and the Google review button.

The old row of category pills is gone. Nothing replaces it with another sideways row.

## No dish gets lost

- The 27 categories of the real menu come from the database. No list of categories is written into the code.
- Words in a category's name only decide under which heading and with which drawing it appears. An unknown category goes under "More". A dish without a category goes into "Other dishes".
- Veg or non-veg is always the value saved with the dish. It is never guessed from the name.
- Empty categories are not shown.
- A test with 653 dishes in the 27 real category names checks that every dish appears exactly once, in All and in Veg plus Non-Veg.
- Dishes that differ only by a portion, such as "Sweet Corn Veg Soup (1/2)", are shown as one dish with portions. So the full copy of the live menu, with the demo dishes, shows 570 cards for 666 stored dishes.
- The public menu contains only visible dishes, so everything a guest sees can be ordered. A hidden dish is gone at the next load. A price of 0 shows "Ask for the price".
- Names typed in capitals are shown as "Chicken Dum Biryani". The stored name does not change.

## Files

| File in `frontend/src/features/public` | Purpose                                                                       |
| -------------------------------------- | ----------------------------------------------------------------------------- |
| `PublicMenuPage.tsx`                   | The pages                                                                     |
| `ChefArt.tsx`, `Curtain.tsx`           | The drawings, as SVG                                                          |
| `menu.ts`                              | Grouping, search, photo sizes                                                 |
| `words.ts`                             | English and Telugu texts                                                      |
| `menu.css`                             | The look. The colours are in `styles/tokens.css`: deep teal, warm gold, ivory |

No new library was added. The animations are CSS and move only position, size and opacity.

## Speed

Measured on a computer with Chrome acting as a phone with a processor four times slower, with 666 dishes stored. Middle of three tries.

| Connection                   | Chef can be tapped | Category page opened directly |
| ---------------------------- | ------------------ | ----------------------------- |
| Slow 4G (1.6 Mbit/s, 150 ms) | 2.0 s              | 4.5 s                         |
| Fast 4G (9 Mbit/s, 40 ms)    | 0.6 s              | 1.1 s                         |

- The test copy does not compress its files, so the slow figures are on the careful side. The live site was not measured.
- A page has about 460 parts. The old one had 8,716 (row 82).
- Guests no longer download the staff part of the app. Their main file went from 719 to 460 KB before compression.
- Photos load only near the screen, and ImageKit sends them in the size that is shown.
- The menu is asked for once. Search and filters work on the phone, without waiting for the server.

## Checked

| Check                                                                    | Result                     |
| ------------------------------------------------------------------------ | -------------------------- |
| 360, 375, 390 and 430 px wide: nothing scrolls sideways                  | Passed on 9 pages per size |
| Buttons and links at least 44 px                                         | Passed on the same pages   |
| Page errors in the browser                                               | None                       |
| Automatic accessibility check (axe 4.14.1), light and dark, 8 pages each | No faults                  |
| Less motion: no curtain, no movement                                     | Passed                     |
| English and Telugu                                                       | Passed                     |
| Automatic tests in `frontend/test/menu.test.tsx` and `e2e/flow.spec.ts`  | Passed                     |

## Not checked

- A real phone, Safari on an iPhone, and a person using a screen reader.
- The live site.

## For the owner

1. The live menu has no dish photos yet. The drawings fill the gap. Photos appear as soon as they are added.
2. Some soups cost **more** as "(1/2)" than as a full dish. Does it mean half, or "one by two"? See question 18 in `docs/decisions/open-questions.md`.
3. Names such as "PANNER" and "BIRIYANI'S" are spelling mistakes in the menu itself. They can be corrected on the Menu page.
4. "BOX CRICKET" is a category of the live menu. It is shown under "More".
