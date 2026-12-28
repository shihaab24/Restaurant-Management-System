# Open questions

Logged during the autonomous build of specs 001 to 013 (§22.1). Each one was settled with the safest choice that invents no business rule. Please confirm or change them during the review.

| # | Spec | Question | What the app does now |
|---|---|---|---|
| 1 | 009 | Session numbers restart each day, so a token such as `AHW-T03-S014-K02` can appear again on another day. Is that acceptable? | A token is unique within one business day. History search shows the date. |
| 2 | 008 | From what hour is a close "late"? | Closing after 6:00 am the next morning is marked late. Before that it is a normal late night. |
| 3 | 012 | If the GST rate changed after the original bill, which rate does a corrected bill use? | The original bill's rate, because the sale happened then. **Please ask the accountant.** |
| 4 | 012 | Should a corrected bill issued after the day closed count in the original day? | Yes, it stays in the original business day, so that day's figures become correct. The summary already sent is not sent again. **Please ask the accountant.** |
| 5 | 013 | Are category sales shown before or after GST? | Before GST. Billed sales include GST. Both are labelled. |
| 6 | 007 | When copying a menu, what happens to dishes that are already there? | They are skipped and stay as they are. |
| 7 | 010 | May free tables be grouped before the first order? | Yes. They stay Available, and the first order starts one party for the group. |
| 8 | 001 | What does the quick search in the design cover? | Pages, tables and dishes the person may see, and a link to search bills. |
| 9 | 011 | Is the bill total rounded to the rupee? | It is an outlet setting. The demo has it on. **Please ask the accountant.** |
| 10 | 009 | Should the running total on a table include GST? | Yes, once GST is set up. It is marked as an estimate. |
| 11 | 009 | §4 did not let a cashier send orders. Is that right for quiet hours with no waiter? | **Answered by the bug sheet (rows 56, 57):** a cashier can take orders. |
| 12 | 010 | Does the kitchen need a printed note for a cancelled item? | No print. The app reminds the cashier to tell the kitchen, as §2 says it is told verbally. |
| 13 | 001 | Where will the system be hosted? | Not chosen. It must be in India, support long WebSocket connections, and serve the app and API from the same site. |
| 14 | 001 | §23.1 mentions `ahwanam-phase-1-2-spec.md`. Is there a copy? | The file was not in the project. Specs 001 to 004 follow the constitution instead. |
| 15 | 003 | Anyone who knows a staff email can use up its codes and keep that person out for a day (bug sheet row 108). May a device that signed in before still ask for a code? | Not changed, because the limit is a written security rule (§12). **The owner has to approve a new rule.** |
| 16 | 012 | A bill made after midnight on 31 March gets a number of the new year, but counts in the old year's report (row 76). Which date decides? | Not changed. Close the day before midnight on 31 March. **Please ask the accountant.** |
| 17 | 006 | Which GST rates may an outlet choose? | 0, 5, 12, 18, 28 and 40%. **Please ask the accountant.** |
| 18 | 005 | On the live menu some soups have "(1/2)" next to the full dish, and it costs **more**. Is that half a portion, or "one by two"? | Guests see it as a portion named `1/2`, with the price that was typed. Nothing is renamed. |
| 19 | 016 | Is a takeaway parcel taxed like dine-in? | Yes: the same GST rate and SAC code. **Please ask the accountant.** |
| 20 | 016 | Do takeaways have their own daily number? | **Approved on 28 December 2026.** 1, 2, 3 each business day, apart from the parties at tables. Invoice numbers stay one series for both. |
| 21 | 016 | What is "share of sales"? | **Approved.** The share of billed sales including GST. |
| 22 | 016 | Does a takeaway that was started again name the void bill? | **Approved.** It prints "Replaces bill", like a corrected bill. |

## Decisions made while building

- **Local mode without Docker.** `npm run local` starts a real MongoDB replica set and a local inbox, because Docker is not installed on the build computer. `docker-compose.yml` does the same with Docker, but has not been run.
- **Photos on disk.** With placeholder ImageKit keys, photos are kept in `backend/.data/media`. Production refuses to start this way.
- **Late email.** Emails are saved with the change that caused them and sent after it, so an email problem never blocks a sale.
- **Public menu caching.** Browsers check with the server on every load. The first version allowed 5 minutes of old content, and the browser tests showed a guest still seeing a hidden dish.
- **Egg dishes.** Older dishes and orders saved as `egg` are read as non-veg. The stored records are not rewritten.
- **Portions on the public menu.** Dishes whose names differ only by a portion, such as `(1/2)` or `HALF`, are shown to guests as one dish. The stored dishes stay separate until an admin uses "Join portions".
- **A smaller database.** The free MongoDB plan has 512 MB. Table sessions could not be dropped: an open one is what makes a table occupied, and a bill is made from it. Notifications could not be dropped either: an email waits there until it is sent. So both are removed when they are finished. The audit log keeps only what no other record shows.
- **Photo links.** A pasted address is shown straight from its website (constitution 1.6). The server no longer downloads it. A link copied from a Google or Bing results page is replaced by the picture address inside it. A menu file can bring the links of all dishes at once.
- **A takeaway has no table session.** It is ordered and billed in one step, so nothing becomes occupied and nothing has to be closed before the day is. Its ticket and bill are the same records as dine-in, with an order type.
- **Old records without an order type are dine-in.** The app reads them that way, so it works before and after the migration in `backend/scripts/migrate-order-type.ts`.
- **One unbilled takeaway cart on each device.** The cashier is warned before leaving it, and it is still there afterwards.
