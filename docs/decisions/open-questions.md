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
| 11 | 009 | §4 does not let a cashier send orders. Is that right for quiet hours with no waiter? | A cashier cannot send orders. An admin can. |
| 12 | 010 | Does the kitchen need a printed note for a cancelled item? | No print. The app reminds the cashier to tell the kitchen, as §2 says it is told verbally. |
| 13 | 001 | Where will the system be hosted? | Not chosen. It must be in India, support long WebSocket connections, and serve the app and API from the same site. |
| 14 | 001 | §23.1 mentions `ahwanam-phase-1-2-spec.md`. Is there a copy? | The file was not in the project. Specs 001 to 004 follow the constitution instead. |

## Decisions made while building

- **Local mode without Docker.** `npm run local` starts a real MongoDB replica set and a local inbox, because Docker is not installed on the build computer. `docker-compose.yml` does the same with Docker, but has not been run.
- **Photos on disk.** With placeholder ImageKit keys, photos are kept in `backend/.data/media`. Production refuses to start this way.
- **Late email.** Emails are saved with the change that caused them and sent after it, so an email problem never blocks a sale.
- **Public menu caching.** Browsers check with the server on every load. The first version allowed 5 minutes of old content, and the browser tests showed a guest still seeing a hidden dish.
