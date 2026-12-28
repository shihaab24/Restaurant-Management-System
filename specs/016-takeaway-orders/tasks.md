# 016 Takeaway orders

**Status:** Approved by the Product Owner on 28 December 2026

Each task is one commit, and all checks pass before the next.

- [x] 1. Constitution 1.8, spec marked Approved, `specs/README.md`
- [x] 2. Shared: order type, `takeaway.create`, request and answer schemas, unit tests
- [x] 3. Data: order type and takeaway number on tickets and bills, takeaway count on days, safe reading of old records
- [x] 4. Migration script with dry run, and its tests
- [x] 5. Server: menu check that reports every change, status, quote
- [x] 6. Server: create order, ticket and bill in one transaction, with tests for failure, retry, two counters and closing the day
- [x] 7. Server: void rules, start again, email text, tests
- [x] 8. Server: history filter, statistics by order type, daily summary, tests
- [x] 9. Screens: move the dish list, choices and cart out of the order page. The dine-in tests must pass before anything is added
- [x] 10. Screens: New takeaway button, takeaway page, confirm, success, leave warning
- [x] 11. Screens: TAKEAWAY on bill and slip, history filter and badge, void window
- [x] 12. Screens: statistics by order type
- [x] 13. Demo data with a few takeaways (labelled DEMO)
- [x] 14. Browser tests: takeaway from start to end, dine-in again, 360 px and desktop, both themes
- [x] 15. `npm run check`, `npm run e2e`, check for secrets, `docs/PROGRESS.md`, `docs/SCREEN_MAP.md`, open questions
- [x] 16. Push `feature/takeaway-orders` and open the pull request
- [ ] Needed from people: approval of this spec, the accountant on takeaway GST, a test on the real 80 mm printer, approval before the migration runs on production
