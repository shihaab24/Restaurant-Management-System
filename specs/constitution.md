# Restaurant Management Platform: Constitution

| | |
|---|---|
| Version | 1.8 (amended) |
| Date | 28 December 2026 |
| First client | Ahvanam Restaurant, Bangalore, India |
| Method | Spec-driven development with AI coding agents |

## 0. How to use this document

- **Precedence:** this constitution, then approved feature specs, then plans, then code. A conflict is a defect: stop and raise it.
- **MUST / MUST NOT** are mandatory. **SHOULD** needs a written reason to skip.
- Changes need Product Owner approval, a version bump and a change log entry.

---

## 1. Mission

Give Ahwanam a dependable digital menu and floor-to-bill system, built so more outlets and restaurants can be added by configuration, not by copying code.

### Principles
1. Correct bills and traceable records come before speed or polish.
2. The server decides permissions, prices, totals and state changes.
3. MongoDB is the source of truth.
4. Submitted orders and issued bills are never silently rewritten.
5. Outlet and organization isolation from day one.
6. Built for a busy floor: few taps, clear states, safe on weak internet.
7. A simple modular monolith. No microservices or extra infrastructure without measured need.
8. No invented business rules.

### Success measures
- Staff complete table-to-bill without using the old system for the same order.
- Changes appear on other staff screens without refresh.
- Every bill traces back to its session, tickets and staff.
- No committed data is lost after an internet or power interruption.
- A new outlet is onboarded by configuration only.

---

## 2. Scope

### In scope
Public digital menu (English and Telugu); menu management with portions and add-ons; multiple outlets per owner; tables, merge and unmerge; order tickets; takeaway orders billed at the counter; day open and close; billing with GST and printing; order history; sales statistics; staff and roles; email notifications; real-time updates; menu migration.

### Out of scope
These need a new approved spec:
- **Payments of any kind:** methods, gateway, partial or split payments, refunds, cash drawer
- Discounts, coupons, service charge
- Split bills, moving a party to another table
- Kitchen display or kitchen role (kitchen is told verbally)
- Sold-out toggle, alcohol, packaged retail
- Customer accounts, self-ordering, delivery, reservations, loyalty
- Packing charges, preparing or ready tracking
- Inventory, payroll, attendance
- Full offline ordering
- Self-service SaaS signup, native mobile apps

---

## 3. Glossary

| Term | Meaning |
|---|---|
| Organization | The owner's business. The isolation boundary between clients. |
| Outlet | One restaurant location. Has its own tables, staff, orders, bills and tax details. |
| Membership | A user's role and outlet access within an organization. |
| Platform Admin | Operates the platform and provisions organizations. Not a restaurant role. |
| Business day | The period from an outlet's "Open day" to "Close day". |
| Dining session | One party's visit, from first order to bill. Covers one or more tables. |
| Cart | Items a waiter is collecting but has not submitted. |
| Order ticket | One submitted batch of items, with a token. |
| Order type | Dine-in or takeaway. Set when the order is made, never changed. |
| Takeaway | An order made and billed in one step at the counter, without a table. |
| Bill | An issued, unchangeable record of what was charged. |

---

## 4. Roles and permissions

Deny by default.

| Capability | Admin | Cashier | Waiter | Public |
|---|:-:|:-:|:-:|:-:|
| View public menu | ✅ | ✅ | ✅ | ✅ |
| Manage menu, portions, add-ons | ✅ | — | — | — |
| View tables and active orders | ✅ | ✅ | ✅ | — |
| Take and submit orders | ✅ | ✅ | ✅ | — |
| Create takeaway orders | ✅ | ✅ | — | — |
| Merge and unmerge tables | ✅ | ✅ | ✅ | — |
| Print order ticket slip | ✅ | ✅ | ✅ | — |
| Cancel a submitted item | ✅ | ✅ | — | — |
| Generate and print bills | ✅ | ✅ | — | — |
| Void or correct a bill | ✅ | ✅ same day | — | — |
| Release a table with nothing to bill | ✅ | ✅ | — | — |
| Open and close the day | ✅ | ✅ | — | — |
| Reopen a closed day | ✅ | — | — | — |
| View order history and statistics | ✅ | ✅ | — | — |
| Receive daily sales summary | ✅ | — | — | — |
| Manage staff, tables, outlet and tax settings | ✅ | — | — | — |

Rules:
- Check named permissions (`bill.issue`), mapped from roles in one backend module.
- Hiding a button is not security. The backend enforces every permission.
- An owner's admin membership covers all their outlets. Cashiers and waiters are assigned to specific outlets.
- Outlets are created by the Platform Admin.
- The last active admin cannot be removed or demoted.

---

## 5. Core workflows

**Setup:** Platform Admin creates the organization, outlet and first admin. Admin enters outlet and tax details, adds tables and menu, invites staff.

**Daily:** Admin or cashier opens the day → waiters take orders → cashier or admin bills each table → admin or cashier closes the day → admin receives the summary.

**Waiter:** pick table (or merged group) → browse or search menu → choose portion and add-ons → review cart → submit → tell the kitchen → optionally print slip.

**Cashier:** open table → check items → generate bill (confirm) → print → table is free. The waiter collects money outside the system.

**Takeaway:** cashier or admin presses New takeaway → chooses dishes, portions and add-ons → generates the bill (confirm) → prints the bill and the kitchen slip → the customer waits and takes the parcel. The customer pays outside the system.

---

## 6. Organizations and outlets

- Every operational record carries `organizationId` and `outletId`. Indexes start with the tenant key.
- Repositories require a tenant context. The backend checks membership for the outlet in the URL on every request.
- Another organization's or unauthorized outlet's data returns `404`.
- Each outlet has its own tables, business day, bill number series, GSTIN, FSSAI number, tax settings, printer and one billing counter.
- Each outlet has its own menu, with "copy menu from another outlet".
- The owner can switch outlets and see reports per outlet or combined.
- Differences between clients are configuration. No forks and no client-name conditionals.

---

## 7. Menu

### Items
Name, description, category, photo, diet type (veg / non-veg; a dish with egg is non-veg), display order, price options. Categories are configurable.

- **Portions (optional):** admin defines any set per item, e.g. Mini, Half, Full, each with its own price. Items without portions have one price.
- **Variants:** choices such as flavour or style use the same required-choice mechanism.
- **Add-ons (optional):** named extras with a price; zero or more per line.
- **States:** Visible, Hidden, Archived. Hidden and archived items cannot be ordered. "Remove" means archive.
- Price changes apply only to tickets submitted afterwards.
- **Special offers:** admin edits the price and changes it back later. There is no discount feature.

### Photos
The admin can either:
1. **Upload** a file from their device, or
2. **Paste an image URL.** The address is saved and the browser shows the picture from there. The server never opens it. It MUST be `https` and at most 5,000 characters. The admin previews before saving, and is told that the picture disappears if its website removes it.

When both are given, the upload is shown. Uploads are checked: JPEG/PNG/WebP, max 5 MB, content verified, resized to WebP, metadata removed. Use only photos the restaurant has the right to use.

### Languages
- English is the default. Public and waiter menus have an English / తెలుగు switch.
- Admin can enter Telugu names and descriptions. Missing translations fall back to English.
- Staff controls and bills are English. Translation is structured so more languages can be added.

### Migration
Extract the current static menu into a reviewable file → owner checks names, prices and portions → an import script loads it (dry run first, safe to re-run).

---

## 8. Tables, sessions and orders

### Table states
**Available**, **Occupied**, **Out of service**, **Inactive**. Occupied is derived from the active session, never set by hand. A table with a session cannot be deactivated or removed. **Removing** a table takes it off every screen and frees its name. The record stays stored, because old bills point to it.

### Session lifecycle

```
(first ticket) ─▶ OPEN ──generate bill──▶ CLOSED
                   ├──nothing billable, released──▶ CANCELLED
                   └──merged into another──▶ MERGED
CLOSED ──bill voided, tables still free──▶ OPEN
```

- A session starts when the first order is submitted. The table timer starts then and stops at bill generation.
- Generating the bill closes the session and frees all its tables in one transaction.
- One table can have only one active session.

### Merge and unmerge
- Admin, cashier and waiter can merge by selecting tables. The group is shown as `T03+T04` with one session and one bill.
- Merging two occupied tables moves all tickets into one session. Old tokens do not change.
- Each ticket records **which table in the group it is for**, so staff know where to serve.
- Unmerge removes a table from the group before billing. Items already ordered stay on the group bill; the screen says so before confirming.
- After billing, every table returns to normal automatically.

### Orders
- **In the cart:** add, remove and change freely.
- **After submit:** locked for the waiter. More items means a new ticket.
- **Wrong item or customer changed their mind:** a cashier or admin cancels that line with a reason before billing, and the waiter submits a new ticket. The original stays on record. Without this, a customer could be billed for something never served.
- **After billing:** no item changes. Only the void process in §10.
- Each line snapshots name, portion, add-ons, price and diet type.
- Orders can be submitted only while the business day is open.
- **Takeaway** has no table and no dining session. The order, its ticket and its bill are saved together, or nothing is saved.

### Tokens and slips
- Format: `AHW-T03-S042-K02` = outlet, serving table, session number that day, ticket number in the session. Generated by the server, never reused.
- Takeaway: `AHW-TAKEAWAY-S007-K01` is takeaway number 7 of that business day. Takeaways are counted apart from parties, from 1 each day.
- Optional printable slip: token, group, serving table, items, portions, add-ons, time, waiter.

### Concurrency
- A database unique index stops two sessions on one table.
- Submit, cancel, merge, unmerge and bill each update the session inside a transaction, so no order can slip in while a bill is being made.
- The bill request carries the session version the cashier saw. If it changed, show the new items and ask again.
- Ticket and bill requests carry an idempotency key. Double taps and retries create one record.

---

## 9. Day open and close

- Admin or cashier taps **Open day**. The first action wins and records time and person. Anyone later sees "Opened at 9:00 by …". The time cannot be edited.
- **Close day** works the same way. It is blocked while any session is open. A takeaway needs an open day, and never blocks closing it.
- The **business date** is the date the day was opened. Orders after midnight belong to it.
- If the last day was not closed, it must be closed before a new one opens. It is marked as closed late. Once every table on it is billed or released, one button closes it and opens today, and admins are reminded by email. The system never closes a day by itself.
- A day closed by mistake can be reopened only by an admin, with a reason. Original times are kept in the audit log.
- Closing sends the daily summary (§11).
- The public menu stays visible whether the day is open or not.

---

## 10. Billing and history

The system creates bills. **It does not collect or track money**, so it cannot say whether or how a bill was paid.

### Calculation (server only)
1. Line = (portion price + add-ons) × quantity, excluding cancelled quantity.
2. Subtotal = sum of lines.
3. GST from outlet settings:
   - Added on top: `CGST = SGST = round(subtotal × halfRate)`.
   - Included in price: `CGST = SGST = round(subtotal × halfRate / (1 + fullRate))`; taxable value is the remainder.
4. Round to the nearest rupee if enabled, shown as round-off.

Money is stored as integer paise, rates as basis points. No floating-point money. No automatic service charge.

### GST settings and invoice
- Per outlet, admin-editable: legal name, address, GSTIN, FSSAI licence number, tax scheme, rate with effective date, inclusive or exclusive prices, rounding.
- The bill shows those details, invoice number, date, SAC 996331, tables (or TAKEAWAY and its number), items, taxable value, CGST, SGST and total.
- Invoice numbers are consecutive per outlet per financial year, max 16 characters, e.g. `AH1/26-27/000001`.
- A rate change never alters issued bills. The restaurant's accountant MUST approve a sample bill before go-live.

### Void and correct
Issued bills cannot be edited or deleted. To fix a mistake, void with a reason, then:
- **Reopen the session** (only if the day is open and all its tables are still free) to add or cancel items and bill again, or
- **Issue a corrected bill** by removing items, without reoccupying tables, or
- **Void only**, if there was no sale.

A takeaway is never reopened. Instead it can be **voided and started again** with the same dishes at the current prices, only while that day is open.

Cashiers can do this only while that business day is open; after that, admin only. The voided bill keeps its number, and admins are emailed.

### Printing
Browser printing with an 80 mm receipt layout. A phone or tablet prints only if it can reach the printer; otherwise print from the cashier system. Reprints are marked **DUPLICATE**. A print failure never loses or duplicates a bill.

### History
Read-only. Search by invoice number, token, table, order type, date, staff and amount. Paginated, newest first, showing snapshots, cancellations and voids.

---

## 11. Statistics and daily summary

| Metric | Definition |
|---|---|
| Billed sales | Total of non-void bills, including GST |
| Net sales | Taxable value of those bills |
| GST | CGST + SGST |
| Bill count | Non-void bills |
| Average bill | Billed sales ÷ bill count |
| Cancelled items / voided bills | Count and value, shown separately |

- Label figures **billed**, never "collected".
- For dine-in and for takeaway: bill count, billed sales, net sales, GST, average bill, share of billed sales, and voided bills shown separately. Together they always equal the totals. For takeaway also the top dishes and the busy hours.
- Views: day, week (from Monday), month, quarter and financial year (April to March), with trend graphs.
- Compute from bills. Add stored rollups only if queries become slow.
- **Daily summary email** on close, per outlet: the metrics above, open and close times with who did each, top five items, and the figures for dine-in and takeaway.

---

## 12. Authentication and sessions

### Flow
1. Admin adds an email and role; the person receives an invite.
2. They enter their email. The response is the same whether or not it exists.
3. An eligible user receives a 6-digit code by email, sent with Nodemailer.
4. The backend verifies the code and consumes it in one atomic step, creates a device session in MongoDB, then issues a JWT access token and a refresh token.
5. Every request sends the access token as `Authorization: Bearer`. The backend verifies it, then reads the device session, membership and role from MongoDB each time.
6. When the access token expires, the frontend gets a new one with the refresh token. The user sees nothing.

### OTP rules
6 digits from a secure generator; stored as an HMAC, never plaintext or logged; 5-minute expiry; 5 attempts; single use; a new code cancels the old; 60 s resend wait; 5 per hour and 10 per day per email; per-IP limits.

### Token rules
| | Access token | Refresh token |
|---|---|---|
| Form | Signed JWT (HS256) | Random 256-bit value, not a JWT |
| Lifetime | 15 minutes | Renewed on every use; no fixed end date |
| In the browser | Memory only, never `localStorage` or `sessionStorage` | `HttpOnly`, `Secure`, `SameSite=Strict` cookie, limited to `/api/v1/auth` |
| On the server | Not stored | SHA-256 hash only, in `authSessions` |

- **Claims:** `sub` (user), `sid` (device session), `iss`, `aud`, `iat`, `exp`. Never role, permissions, outlet or email: those come from MongoDB, so a change applies on the next request.
- **Verification:** accept only HS256 and check signature, issuer, audience and expiry. Any failure returns `401`.
- **Signing secret:** at least 256 random bits, different in each environment and separate from the OTP HMAC secret. Tokens carry a key ID (`kid`) so the secret can be rotated without signing everyone out.
- **Rotation:** each refresh issues a new refresh token. The old one stops working when its replacement is first used, so a response lost on weak internet does not sign anyone out.
- **Reuse:** a refresh token presented after its replacement was used is treated as stolen. Revoke that device session and write an audit entry.
- **Concurrent refresh:** the frontend runs one refresh at a time across all tabs, then retries the failed request once.
- **CSRF:** refresh and logout accept only requests whose `Origin` is on the allow-list.
- **Revocation:** logout revokes this device session; "sign out all devices" and deactivation revoke all of that user's sessions. A revoked session fails on the next request, even if its access token has not expired.

### Staying signed in
- **No daily login.** A device stays signed in until logout, deactivation or "sign out all devices". Browsers cap cookie life at about 400 days, so a device unused for that long signs in again.
- Deactivation takes effect on the next request and disconnects live connections.
- For a lost or departed person's device, the admin deactivates or signs them out.
- On a shared device each person signs in with their own email; actions are recorded against whoever is signed in. Show "Signed in as".

---

## 13. Email notifications

| Template | Trigger | Recipient |
|---|---|---|
| `staff-invite` | Admin adds a user | That user |
| `login-otp` | Login request | That user |
| `role-changed` | Role updated | That user |
| `access-revoked` | Deactivated | That user |
| `access-restored` | Reactivated | That user |
| `bill-voided` | Bill voided | Admins |
| `daily-summary` | Day closed | Admins |

- Email only. No SMS, WhatsApp or push. New types need a spec.
- One shared branded layout plus a small typed template per event, HTML and plain text, variables escaped.
- Send with **Nodemailer** behind a provider interface, so the provider can change by configuration.
- Pilot: a dedicated Gmail account with an app password. It is free but **limited** (about 500 recipients per day for a personal account). Never use a staff member's personal mailbox.
- Except OTP, save a notification record in the same transaction as the action; an in-process worker sends it, retries 3 times, then marks it failed. A failed email never blocks the action.
- The record is removed as soon as the email is sent. One that could not be sent stays for 30 days, and a failed invite until the person is invited again, so an admin can send it again.
- OTP is sent directly and never stored with its code.
- Admin can see and resend failed invites. Non-production sends only to allow-listed addresses.

---

## 14. Architecture

```
React SPA ──REST──▶ Express API ──▶ MongoDB (source of truth)
    ▲                   │  ├──▶ Auth module (email OTP + JWT, in the API)
    └────Socket.IO──────┘  ├──▶ ImageKit (images, uploaded via backend)
                           └──▶ Email (Nodemailer → SMTP)
```

| Layer | Choice |
|---|---|
| Frontend | React, TypeScript, Vite, React Router, TanStack Query, React Hook Form, Tailwind with CSS-variable tokens, Recharts |
| Backend | Node.js (LTS, pinned; v22 LTS in dev environment), Express, TypeScript, Zod, Mongoose, pino, helmet |
| Data | MongoDB **replica set** (needed for transactions, including locally) |
| Authentication | Built in the API: email OTP, JWT access tokens (`jose`), rotating refresh tokens in an `HttpOnly` cookie |
| Images | ImageKit (`@imagekit/nodejs`), processed and uploaded via backend (`sharp`, `multer`); frontend never uploads directly to ImageKit in v1 |
| Real time | Socket.IO in the API process |
| Tests | Vitest, Supertest, `mongodb-memory-server` (replica set mode), React Testing Library, Playwright |

- The team deploys. The restaurant buys the domain. Hosting MUST support long-running WebSocket processes.
- One API instance in v1. Add a Socket.IO adapter only when a second is needed.
- The frontend never connects to MongoDB or uploads directly to ImageKit in v1.
- No Firebase service or SDK is used anywhere.
- The frontend and API MUST be served from the same site (for example `app.` and `api.` on one domain), or browsers will not send the refresh cookie.

### Authentication and ImageKit cost
- **Authentication:** runs inside the API with no third-party service and no per-user cost. It depends on email: if email is down, new sign-ins fail but signed-in devices keep working.
- **ImageKit:** check ImageKit's current plan limits (storage, bandwidth, transformations) and set a usage alert before go-live. Cache images long and lazy-load them.

---

## 15. Code structure and standards

```
/
├─ AGENTS.md
├─ specs/
│  ├─ constitution.md
│  ├─ README.md
│  └─ NNN-name/{spec.md, plan.md, tasks.md}
├─ docs/decisions/
├─ shared/src/
│  ├─ schemas/        # Zod API contracts (single source of truth + OpenAPI)
│  ├─ permissions/    # role → named permission map
│  └─ validation/     # shared validators (email, labels, etc.)
├─ frontend/src/
│  ├─ app/            # router, providers, guards, layouts
│  ├─ features/       # landing, auth, dashboard, settings, tables, staff,
│  │                  # account (later: menu, public-menu, orders, billing,
│  │                  # history, statistics, outlets)
│  ├─ components/ui/
│  ├─ lib/            # api, socket, money, dates, i18n
│  └─ styles/
└─ backend/
   ├─ scripts/        # seed, seed-demo, auth-unblock, menu import, migrations
   └─ src/
      ├─ config/  middleware/  common/  realtime/  integrations/
      └─ modules/     # auth, organizations, outlets, staff, menu, tables,
                      # days, sessions, orders, billing, reports,
                      # notifications, audit, public
```

- TypeScript strict; no unexplained `any`; ESLint and Prettier in CI.
- Route → controller → service → repository. Rules and transactions live in services; only repositories touch the database.
- Validate all input with Zod. `shared/` Zod schemas are the single source of truth for API contracts and automatically generate OpenAPI documentation.
- One implementation each for money, date, email and permission logic.
- Add folders and dependencies only when an approved spec needs them.

---

## 16. Data model

| Collection | Holds | Key constraint |
|---|---|---|
| `organizations` | Owner business, branding | unique slug |
| `outlets` | Settings, tax details, code | unique code and slug |
| `users` | Email, name | unique email |
| `memberships` | Role, outlet access, status | unique (organization, user) |
| `otpChallenges` | Hashed code, attempts, expiry | TTL cleanup |
| `authSessions` | One per signed-in device: user, current and previous refresh token hashes, device label, last used, revoked at | unique current token hash; index on user; TTL cleanup |
| `diningTables` | Label, status | unique (outlet, label) among active |
| `menuCategories` | Names, order | per outlet |
| `menuItems` | Names (en, te), portions, add-ons, image, state | per outlet |
| `businessDays` | Date, opened/closed by and at, party and takeaway count | unique (outlet, business date) |
| `tableSessions` | Tables, status, times, version. Ended ones only of the latest business day | **unique (outlet, tableIds) where active** |
| `orderTickets` | Order type, token, serving table or takeaway number, line snapshots, cancellations | unique idempotency key and token |
| `bills` | Number, order type, snapshots, totals, status, replaces | unique (outlet, year, number); one unvoided bill per session |
| `counters` | Atomic number sequences | unique (outlet, scope, key) |
| `notifications` | Emails that are waiting or could not be sent: template, recipient, status, attempts | unique dedupe key |
| `auditLogs` | Actor, action, before/after, reason, only for changes that no other record shows (settings and GST, staff access, a reopened day, a print taken back, a stolen sign-in) | append-only; removed after one year |

- Store UTC; display in the outlet timezone (`Asia/Kolkata`).
- Snapshot names, prices, tax rates, table labels and staff names on tickets and bills.
- Archive instead of deleting anything referenced by history. Orders, bills and business days are never removed.
- Remove what nothing reads any more: every hour the server removes ended table sessions of earlier days, emails that were sent, and audit entries that only repeat an order, a bill or a day.
- No ever-growing arrays. Schema changes need tested migrations.

---

## 17. API conventions

- Auth: `POST /api/v1/auth/otp/request`, `/otp/verify`, `/refresh`, `/logout`, `/logout-all`; `GET /api/v1/auth/me` returns the user, memberships and permissions.
- Staff: `/api/v1/outlets/{outletId}/…`. Owner reports: `/api/v1/organizations/{organizationId}/…`. Public: `/api/v1/public/outlets/{slug}/menu`.
- State changes are explicit actions: `POST …/sessions/{id}/bills`, `POST …/bills/{id}/void`, `POST …/days/open`.
- camelCase JSON; money fields end in `Paise`; ISO 8601 UTC.
- `Idempotency-Key` on ticket, bill and takeaway creation; `expectedVersion` on contested updates.
- 400, 401, 403, 404, 409 conflict, 422 business rule, 429.
- Errors: `{ "error": { "code", "message", "details", "requestId" } }`.
- Cursor pagination on lists. Public responses use an explicit field allow-list.

---

## 18. Real-time

- Commands use REST. Sockets only announce **committed** changes.
- Authenticate sockets with the access token when they connect, and disconnect them when the device session is revoked; the server assigns outlet and role rooms. Clients cannot choose rooms.
- Events: `day.outlet.opened`, `day.outlet.closed`, `table.session.updated`, `order.ticket.submitted`, `order.item.cancelled`, `billing.bill.issued`, `billing.bill.voided`, `menu.item.changed`.
- Payload: event ID, type, outlet, entity ID, version, time. Clients refetch.
- Tolerate duplicates and missed events: ignore older versions; refetch on reconnect and tab focus.
- Show connection status. The public menu uses HTTP caching, not sockets.

---

## 19. UI and UX

**Every screen MUST work on both mobile and desktop.**

| User | Main device |
|---|---|
| Customer | Phone |
| Waiter | Phone or tablet |
| Cashier | Desktop |
| Admin | Both equally |

- Design from 360 px up; no sideways page scrolling.
- Touch targets at least 44 px; WCAG 2.2 AA; keyboard use and visible focus.
- Status uses text or icons, not colour alone.
- Table view shows label, merged group, elapsed time and running total (marked as estimate).
- Confirm bill generation, void, cancel, unmerge and day close, showing what will happen.
- Never show success before the server confirms. Warn before discarding a cart.
- Clear loading, empty, error and offline states.
- Calm, consistent design; little animation; respect reduced motion.

### 19.1 Design screens

The approved visual reference is `design_screens/` (323 desktop screens, listed in `design_screens/All screens.html`). Colours, type, spacing and both themes are defined in `assets/css/ahvanam.css`; icons are in `assets/js/icons.js`.

**This constitution decides what the app does. The screens decide only how it looks.** Differences listed here are already settled: follow this section and do not stop. Stop and ask only about a difference that is not listed.

- **Reuse:** layout, navigation, colours, type, icons, spacing, cards, panels, dialogs, messages, and the day and evening themes. Move the colours and sizes into the design tokens in spec 001.
- **Do not reuse:** the prototype's JavaScript, its browser storage, or its sample names, prices, orders and tax rate. It is a visual prototype, not production code.
- Where text, contrast or touch size in a screen falls short of the rules above, the rules win.

**Where the screens differ**

| Screens show | Build instead |
|---|---|
| Complete Payment, Mark Paid, Pending Payments, payment methods and their chart | Leave out. Generating the bill closes the session and frees the table (§8, §10) |
| Order status Paid, Pending, Cancelled | Bill status Issued or Void, with cancelled items shown on the bill's history (§10) |
| Print Bill before the bill is generated | Print only an issued bill. Before that, only the order slip can be printed (§8) |
| Table status Reserved, Billing, or set by hand | The four states in §8. Occupied comes from the session |
| Adding dishes or changing quantities in the table panel | Waiter cart before submit. After submit, a new ticket or a cancelled line with a reason (§8) |
| Remove Table | Deactivate or remove; both are blocked while a session is active (§8) |
| Sold-out switch and Available / Unavailable filter | Visible, Hidden and Archived states (§7) |
| Delete dish | Archive (§7) |
| One tax line at 5% | CGST and SGST lines, using the outlet's own settings (§10) |
| "Revenue" figures | "Billed sales" and the other metrics in §11 |
| Delete staff member | Deactivate and restore; history keeps the name (§4, §16) |
| Every user sees every page and button | Show only what the role permits, enforced by the backend (§4) |
| Assigned waiter, alerts bell, CSV export, staff phone and call buttons | Leave out until a spec approves them |
| Reset sample data | Leave out |

**Screens still to be designed**

Design these in the same visual style, within the spec that needs them, and get them approved with that spec (§22).

| Spec | Screens |
|---|---|
| 002 | Outlet, tax and branding settings |
| 003 | Email entry, OTP entry with resend and error states, "Signed in as", sign out all devices |
| 004 | Invite and resend invite, admin role, outlet access, outlet switcher |
| 005 | Portions, variants, add-ons, category management, hidden and archived items |
| 006 | Photo by URL with preview, Telugu fields, language switch |
| 007 | Public menu, QR link, menu import review, copy menu between outlets |
| 008 | Open, close and reopen day; out-of-service and inactive tables |
| 009 | Waiter menu, cart, submit, order slip, connection status |
| 010 | Unmerge confirmation, serving table, cancel item with reason, release table |
| 011 | GST settings, bill with CGST and SGST, 80 mm receipt, DUPLICATE reprint |
| 012 | Bill detail, void, reopen session, corrected bill |
| 013 | Quarter and financial-year views, combined outlets, daily summary email |
| 016 | New takeaway, its confirmation and success screen, order type in history and statistics |

Every screen, including the existing 323, also needs a phone layout from 360 px, plus loading, empty, error and offline states.

---

## 20. Security, reliability and performance

### Security
HTTPS; strict CORS and security headers; schema validation that rejects unknown fields and query operators; rate limits; secrets outside source control; separate dev, staging and production; least-privilege credentials; no OTPs or tokens in logs; minimal personal data (review DPDP duties); dependency scans and a penetration test before launch. Audit logins, staff, menu prices, day open/close, merges, cancellations, bills, voids, reprints and settings.

### Internet or power failure
- Everything submitted is already saved on the server and survives restarts.
- The unsent cart is saved on the device and restored.
- Retries are safe (idempotency). The waiter confirms before an old cart is sent.
- Timers continue because they come from the stored start time.
- With no internet, new orders and bills cannot be processed. Use paper slips, then enter them when service returns. Train staff on this.

### Backups and targets
Daily backups and point-in-time recovery, with a restore test before launch; lose at most 15 minutes of data; recover within 2 hours. API p95 under 500 ms; other screens update within 2 s; public menu loads within 2.5 s on 4G. Load-test once peak numbers are known.

---

## 21. Testing

Unit (money, tax, states, permissions), integration (real replica set), component, and end-to-end (login → open day → order → bill → close day).

Mandatory cases:
- Two waiters order on the same free table at once.
- Order submitted while the bill is being made is neither lost nor unbilled.
- Retried ticket or bill creates one record.
- Merge, unmerge and billing a merged group.
- Waiter cannot edit a submitted line or generate a bill, even by direct API call.
- No access to another organization or unassigned outlet.
- Two people opening or closing the day record it once.
- Menu price change leaves old orders and bills unchanged.
- OTP expiry, reuse and limits; deactivated user with a valid token.
- Access token that is expired, tampered with, or signed with another algorithm or secret is rejected.
- Refresh rotates the token; a lost response can be retried; reuse of a replaced token revokes the session.
- Logout and "sign out all devices" stop access on the next request and disconnect sockets.
- Image URL import rejects internal addresses and non-images.
- Daily summary and reports match the bills. Dine-in plus takeaway equals the total.
- Two takeaways at once get different numbers, and one that fails uses no number. A waiter cannot create one, even by direct API call.

CI: typecheck, lint, tests, build, dependency scan. Bug fixes include a regression test.

---

## 22. Spec-driven development

### Workflow
1. **Understand** the repository and existing specs.
2. **Specify** in `spec.md`.
3. **Approve:** Product Owner. Draft → In Review → Approved.
4. **Plan** data, API, events, UI, security, migration and tests.
5. **Task** into small steps.
6. **Implement** one approved task at a time.
7. **Verify** and have a human review.
8. **Document** status, API and decisions.

### A feature spec contains
Problem and outcome; users and permissions; in and out of scope; main and failure flows; business rules and states; screens (mobile and desktop); data, API and events; security and audit; testable acceptance criteria; open questions.

### Definition of Ready
Spec approved, blocking questions answered, permissions and failure cases stated, dependencies done, acceptance criteria testable.

### Definition of Done
Criteria met; tests and CI pass; backend permissions and isolation tested; errors and offline states handled; works on mobile and desktop; docs updated; no secrets or unapproved scope; human reviewed.

### Rules for AI agents
1. Read this document, the spec, the plan and existing code before editing.
2. Change only what the approved task needs.
3. Never invent business rules, tax rates, data or credentials. Ask.
4. Implement in the §23 order. Do not start a spec before the ones it depends on are done.
5. Never weaken authentication, permissions, tenant filtering, validation, audit or tests to make something pass.
6. Never trust client totals, roles, tenant IDs or tokens.
7. No destructive migrations or production changes without human approval.
8. Check current documentation for installed library versions.
9. Report changes, tests run, failures and assumptions honestly.

### 22.1 Autonomous build mode

Approved by the Product Owner for the first build of specs 001–013 only.

- The agent writes each `spec.md`, `plan.md` and `tasks.md`, marks the spec "Built, pending review" and continues without waiting. This replaces the approval, per-task review and screen approval steps.
- Where this document says "stop and ask", the agent logs the question in `docs/decisions/open-questions.md`, takes the safest option that invents no business rule, and continues.
- It still stops before destructive migrations, production changes, weakening security, or guessing how money or bills should work.
- The demo seed may use made-up menu, staff and tax values, labelled DEMO, and must refuse to run in production.
- Work needing people (deployment, accountant approval, real devices and printer, owner inputs) is recorded as pending, never as done.
- Human review happens at the end, before any spec is marked Verified.

---

## 23. Delivery phases

| Phase | Deliverable | Exit condition |
|---|---|---|
| 0 Discovery | Observe current workflow (RestroSoft), collect owner inputs, set up repo and CI | Flow and billing rules approved |
| 1 Foundation | Outlets, login, staff, permissions, email, audit | Isolation and permission tests pass |
| 2 Menu | Admin menu, portions, add-ons, photos, Telugu, import, public menu | Ahwanam's real menu is live |
| 3 Floor | Day open/close, tables, orders, merge, real time | Full service rehearsal on real devices |
| 4 Billing | Bills, GST, printing, voids, history | Accountant approves sample bills |
| 5 Reports | Statistics and daily summary | Figures match bills |
| 6 Pilot | Security and restore tests, training, parallel run, rollback plan | Owner signs off |
| 7 Scale | Next outlet, then next restaurant | Onboarded without code changes |

### 23.1 Build order

One spec is one folder in `specs/`, written, approved and finished (§22) before the next one starts. Related features share a spec. Note: `specs/001-project-setup/ahwanam-phase-1-2-spec.md` delivers specs `001`–`004` **plus table configuration** (pulled forward from `008`); day open/close remains in `008`.

| Spec | Features, built in this order | Depends on | Done when | Needed from owner |
|---|---|---|---|---|
| **Phase 1: Foundation** | | | | |
| `001-project-setup` | Repo, TypeScript, lint, tests, CI; environments; MongoDB replica set; JWT and OTP secrets; error format; design tokens and responsive app shell; hosting choice | — | Empty app deploys to staging (recorded open until hosting chosen) | Domain name, hosting |
| `002-outlets-and-tenancy` | Organization and outlet models; provisioning/seed script; tenant context; outlet settings; logo/cover via ImageKit; audit log writer *(delivered in `001-project-setup` / `ahwanam-phase-1-2-spec.md`)* | 001 | One organization cannot reach another's data | Outlet details, first admin email |
| `003-login-and-email` | Email module and templates; OTP login; JWT access token and rotating refresh token; stay signed in; sign out all devices *(delivered in `001-project-setup` / `ahwanam-phase-1-2-spec.md`)* | 002 | Admin logs in by email code | Platform email account |
| `004-staff-and-roles` | Invite, roles, permissions, deactivate and restore, outlet switcher, staff emails *(delivered in `001-project-setup` / `ahwanam-phase-1-2-spec.md`)* | 003 | Every role is allowed and denied correctly | Staff names, emails, roles |
| **Phase 2: Menu** | | | | |
| `005-menu-management` | Categories; items; portions, variants, add-ons; hide and archive; search and filters | 004 | Admin can build the full menu | Portion and add-on rules |
| `006-photos-and-telugu` | Photo upload (via ImageKit) and URL import; Telugu fields and language switch | 005 | Both photo methods work; missing Telugu falls back to English | Photos, Telugu text |
| `007-public-menu-and-import` | Public menu and QR link; import of the static menu; copy menu between outlets | 006 | **First release: the real menu is live** | Current static menu |
| **Phase 3: Floor** | | | | |
| `008-tables-and-day` | Table setup and states *(table CRUD pulled forward into `001-project-setup` / `ahwanam-phase-1-2-spec.md`)*; dashboard; open, close and reopen day | 004 | Day actions are recorded once, under concurrent taps | Table list |
| `009-ordering-and-live-updates` | Sessions; waiter cart; submit; tokens; order slip; table timer; Socket.IO updates; day close blocked by open sessions | 007, 008 | Order appears on other screens without refresh | — |
| `010-merge-and-corrections` | Merge, unmerge, serving table; cancel submitted items; release table | 009 | Full service rehearsal passes on phones and desktop | — |
| **Phase 4: Billing** | | | | |
| `011-billing-and-printing` | GST settings; bill calculation; invoice numbers; close session and free tables; print and reprint | 010 | Accountant approves sample bills | GSTIN, FSSAI number, tax rate, price inclusive or exclusive, printer |
| `012-history-and-voids` | History search and detail; void, reopen, corrected bill; void email | 011 | Every bill traces to its orders; no bill can be edited | — |
| **Phase 5: Reports** | | | | |
| `013-statistics-and-summary` | Metrics and graphs; outlet and combined views; daily summary email on day close | 012 | Figures match the bills | — |
| `016-takeaway-orders` | Takeaway order and bill in one step; order type in history, statistics and the daily summary | 013 | A counter sale is billed and the figures match | Accountant on GST for takeaway |
| **Phase 6: Go live** | | | | |
| `014-hardening-and-pilot` | Security, load, outage and restore tests; training; parallel run; rollback plan | 013 | Owner signs off | Staff time, real devices and printer |
| **Phase 7: Scale** | | | | |
| `015-new-outlet-onboarding` | Onboarding runbook; second outlet, then another restaurant | 014 | Added without code changes | New outlet details |

The order number shows the default sequence. Specs may run in parallel only when neither depends on the other.

### 23.2 How to work through each spec

1. Collect the owner inputs in its row.
2. Write `spec.md` and get it approved.
3. Write `plan.md` and `tasks.md`.
4. Build one task at a time: backend rules and tests, then API, then screens.
5. Test on a phone and a desktop, then deploy to staging.
6. Demo it, mark it Verified, then start the next spec.

### 23.3 Fixed defaults

- The platform runs alongside RestroSoft until pilot sign-off, then replaces it.
- Tax and licence values are outlet settings. Billing stays disabled until they are complete.
- Hosting is in an India region; the provider is recorded as a decision in spec 001.
- Printing targets 80 mm and is tested on the outlet's actual printer.
- Load-test target per outlet: 50 tables, 20 staff devices, 200 orders an hour.
- The person leading the build is Product Owner and confirms business rules with the restaurant owner.

---

## 24. Commercial principles

- Put scope, payment, ownership of code and data, support and data export in a written agreement.
- Charge setup, recurring hosting and support, and custom work separately.
- Get written permission before using the restaurant's name, logo or screenshots in marketing.
- Turn a client request into a platform feature only when it is genuinely reusable.

---

## 25. Change log

| Version | Change |
|---|---|
| 0.1 – 0.2 | Initial draft; email notifications |
| 1.0 | Merged with the team's draft and owner answers: multi-outlet, no payment handling, portions and add-ons, merge by all staff, day open/close, daily summary, Telugu, menu import |
| 1.1 | Added the spec-by-spec build roadmap; settled open items and proposed rules |
| 1.2 | Replaced Firebase Storage with ImageKit (Firebase for Auth only; backend-only uploads in v1); added `shared/` workspace with Zod schemas as single source of truth generating OpenAPI docs; restored clean §23.1 `001`–`015` build order noting `ahwanam-phase-1-2-spec.md` delivers `001`–`004` + table config; standardized public client spelling to Ahvanam |
| 1.3 | Removed Firebase entirely. Authentication is now built into the API: 6-digit email OTP sent with Nodemailer, JWT access tokens, and rotating refresh tokens tracked per device in MongoDB (`authSessions`). MongoDB for data and ImageKit for images are unchanged. Supersedes the Firebase references in 1.2 and in any earlier spec or code |
| 1.4 | Added §19.1: the design screens set the look, this document sets the behaviour. Settled the known differences and listed the screens still to be designed. No business rule changed |
| 1.5 | Added §22.1: autonomous build mode for the first build of specs 001–013, with human review at the end |
| 1.6 | From the team's bug sheet (see `BUG_TRIAGE.md`): cashiers may take orders (§4); egg counts as non-veg (§7); a pasted photo address is used directly (§7); tables can be removed (§8); a forgotten day can be closed and today opened in one step (§9). Needs Product Owner approval with the merge |
| 1.7 | From the owner, to stay longer on the free database plan: ended table sessions, sent emails and audit entries that repeat another record are no longer kept (§13, §16). Who changed a dish, a price or a table is no longer recorded. Needs Product Owner approval with the merge |
| 1.8 | From the owner: takeaway orders at the counter, with their own permission, number, void rule and figures (§2 to 5, 8 to 11, 16, 17, 19.1, 21, 23.1). Dine-in rules are not changed |
