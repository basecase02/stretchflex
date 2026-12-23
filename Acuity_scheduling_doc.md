# Booking System on Acuity Scheduling: Complete Case Catalogue, Acuity Capabilities and a Heavy-Traffic Playbook (Memberships, Gift Cards, Direct Booking)

Bottom line: Acuity's public API allows 10 requests per second and 20 concurrent connections per IP.\[1\] It has no slot-hold endpoint and cannot take payment through the API. So for traffic spikes, the safest design keeps Acuity's own embedded scheduler as the checkout. Put an edge waiting room in front of it. Use the API and webhooks only for back-office sync, cached availability and reconciliation. Build a custom API checkout only if you also run your own payment, credit and gift-balance ledger with idempotency and per-code locking.

## TL;DR

- **Acuity models all three of your revenue paths as "booking codes"** (packages, gift certificates, subscriptions) plus coupons. Only **one code can be applied per appointment**. Gift certificates cannot buy packages, subscriptions or other gift certificates. A client subscription is **canceled immediately when a renewal payment fails**; there is no grace period. Refunds always happen in Stripe/Square/PayPal and never show up in Acuity reports. Many of the "cases" below are therefore rules your own layer must enforce or explain to customers.
- **The API is the bottleneck under load.** The limit is 10 req/s and 20 concurrent connections per IP, enforced with HTTP 429. API access requires the Premium (or legacy Powerhouse) plan; webhooks work on any plan. Webhooks carry only IDs, so every event costs another GET. Acuity retries a webhook only on a 500 or a connection error, and disables it after 5 days of failures. Budget your API calls the way you would budget money.
- **Heavy-traffic recipe:** cache availability and invalidate it from webhooks. Re-verify with `/availability/check-times` just before booking, and treat `400 not_available` as "slot taken". Put all Acuity writes behind one rate-limited queue with full-jitter backoff. Use idempotency keys on payments and bookings. Lock per gift/membership code. Run a waiting room for drops. Run reconciliation jobs. Never book with `admin=true` from customer flows, because it bypasses availability checks.

## Key Findings

1. **Source of truth.** Acuity owns slots, appointments and code balances. Your system owns traffic control, payments made outside Acuity, and any credit or gift logic Acuity can't express (stacking, member pricing, family sharing, dunning grace).
2. **No reservation primitive.** Official docs describe no hold or reserve endpoint and say nothing about simultaneous bookings. Availability is validated when the appointment is created ("as if the appointment is being booked by a client"). A lost race comes back as `400` with error `not_available`.\[2\] Some third-party guides mention "409"; that is not in Acuity's docs.\[3\]
3. **Payments and the API don't mix natively.** Acuity collects payment only through its own scheduler (Stripe or Square, optionally plus PayPal). A booking created through the API is not charged. A custom front end must charge through your own processor integration and then book, and that payment will not appear in Acuity's payment records.
4. **Codes are the membership and gift primitive.** Codes can be redeemed by count, minutes, dollar amount or unlimited, and restricted to appointment types.\[4\] Expiry is set in days after purchase (blank means never). A code that is still valid can book an appointment as far ahead as your scheduling limits allow, even past the code's expiry date.\[5\]
5. **Load ceiling (my estimate, not an Acuity figure).** At 10 req/s, a fully API-driven booking costs about 3–5 calls (check-times, create, webhook-triggered GET, plus uncached availability reads). That caps a single egress IP at roughly 2–3 bookings per second sustained, and lower if availability isn't cached. The embedded scheduler is served by Acuity's own infrastructure and doesn't consume your API quota.

---

## PART 1 — Exhaustive case catalogue

Legend: H = happy path, A = alternate path, E = edge/failure case. "Acuity" notes refer to Part 2.

### 1.1 Roles

| Role | Core capabilities | Key risks |
|---|---|---|
| Customer (guest) | Browse, book, pay, cancel/reschedule via link | Duplicate client records, lost confirmation emails |
| Customer (logged-in client account) | See upcoming/past appointments and active codes, apply codes | Account-merge issues across emails |
| Member (subscriber) | Book with subscription code, manage payment method, cancel | Failed renewal, credit exhaustion, booking past lapse |
| Gift purchaser | Buy certificate, send or print it, may not be the user | Wrong recipient email, wants a refund |
| Gift recipient | Redeems code, may have no account | Lost code, partial balance, expiry |
| Staff (calendar owner) | Sees own calendar, may book for clients | Overrides availability, double-books |
| Admin/owner | Configures types, codes, payments, refunds, no-shows | Edits to packages affect all buyers; refunds happen outside Acuity |
| System (your middleware) | Caching, queueing, webhooks, reconciliation | Rate limits, duplicates, drift |

### 1.2 Direct booking (pay-per-appointment)

| # | Case | Type | Expected behaviour / rule |
|---|---|---|---|
| D1 | Browse services/appointment types and categories | H | Show only public types; private types via direct link |
| D2 | Select staff/calendar or "any available" | H/A | If no calendar is specified, Acuity picks an available one |
| D3 | View dates then times in customer's time zone | H | Store UTC; display client TZ; send datetime with offset |
| D4 | DST transition day / customer travels across TZ | E | Re-render times on TZ change; test DST boundaries |
| D5 | Intake form required fields, file fields | H/E | Validate before checkout; API can't upload files (URL only) |
| D6 | Pay in full at booking | H | Charge then confirm |
| D7 | Pay deposit, balance later | A | Track amount remaining; collect balance at/after service |
| D8 | Pay later / card on file only | A | Card vaulted; charge no-show/late fees per policy |
| D9 | Add-ons (extra time/price) | A | Add-ons change duration, so re-check availability with add-ons included |
| D10 | Coupon applied | A | One code per appointment |
| D11 | Group class booking, multiple spots (quantity) | A | Capacity decrement equals quantity; overflow goes to waitlist |
| D12 | Multiple appointments in one checkout | A | All-or-nothing vs partial: define policy and show which failed |
| D13 | Recurring appointments | A | Each occurrence validated; partial failures shown individually |
| D14 | Class series (must attend all) | A | Book all sessions or none; waitlist not available for series |
| D15 | Waitlist join when full; notified when spot opens | A | First to book wins, so no automatic hold\[6\] |
| D16 | Buffer/padding times | H | Availability excludes buffers |
| D17 | Minimum notice / maximum advance window | E | Errors `not_available_min_hours_in_advance` / `max_days_in_advance` |
| D18 | Slot taken between viewing and paying (race) | E | Re-check, then create; on `not_available` show alternatives and never charge (or auto-refund) |
| D19 | Two tabs / double-click submit by same customer | E | Idempotency key per checkout attempt; one booking |
| D20 | Abandoned checkout | E | No booking created; release any soft hold in your layer at TTL |
| D21 | Payment declined / 3DS (SCA) challenge fails | E | No booking (pay-then-book) or cancel booking (book-then-pay) |
| D22 | Payment succeeded but booking create failed | E | Compensate: auto-refund or rebook alternative within SLA |
| D23 | Booking created but payment capture failed | E | Cancel appointment with `noEmail` and notify customer |
| D24 | Confirmation email/SMS; SMS opt-in required | H | `smsOptIn` only where the type requires opt-in |
| D25 | Reminders, follow-ups | H | Follow-up emails stop on cancel/no-show |
| D26 | Customer reschedule within policy | H | Same-type reschedule; check overlap with own slot using ignore-IDs |
| D27 | Reschedule outside policy window | E | Blocked for client; admin override |
| D28 | Customer cancel within policy, refund | H | Refund via processor; Acuity sends admin a payment link |
| D29 | Late cancel fee | A | Charge card on file (Stripe/Square only) |
| D30 | No-show | E | Admin marks no-show at cancel; code credit forfeited\[7\] |
| D31 | Staff/admin-created booking (phone, walk-in) | A | Admin booking can override availability; must be deliberate |
| D32 | Walk-in, in-person POS payment | A | Book as admin, charge via card reader/tap-to-pay |
| D33 | Guest vs logged-in duplicate client records | E | Dedupe on normalized email; codes attach by email |
| D34 | Staff calendar blocked/synced external event after cache | E | Cache invalidation; check-times before create |
| D35 | Price change between browse and pay | E | Price locked at checkout session start or re-confirmed |
| D36 | Appointment type deleted/hidden mid-session | E | Graceful error, refresh catalogue |
| D37 | Resource limits (rooms/equipment) across calendars | E | check-times validates resources per calendar only, so verify again at create |

### 1.3 Memberships / subscriptions / packages

| # | Case | Type | Expected behaviour / rule |
|---|---|---|---|
| M1 | Buy subscription (card required; PayPal not allowed) | H | Code issued and attached to client email |
| M2 | Recurring billing each cycle | H | Receipt each charge; code reloaded |
| M3 | Included credits per period (count/minutes/$/unlimited) | H | Decrement per booking |
| M4 | Member-only pricing/discount | A | Not native: private appointment types, member calendar, or coupon |
| M5 | Member-only availability | A | Private appointment types/calendar for members |
| M6 | Book with membership credit | H | Code validated for appointment type before create |
| M7 | Credits exhausted mid-period | E | `certificate_uses` error; offer pay-per-booking or upgrade |
| M8 | Rollover vs expiry of unused credits | A | Acuity supports rollover subscriptions; otherwise credits reset on renewal |
| M9 | Upgrade/downgrade, proration | E | Not native; cancel and re-subscribe; handle proration in your billing layer |
| M10 | Pause/freeze | E | Not native; emulate (cancel and reactivate, or your own billing) |
| M11 | Member cancels | H | Remaining balance usable until next renewal date; no reload\[8\] |
| M12 | Admin cancels manually | A | No email is sent by Acuity; notify the member yourself\[9\] |
| M13 | Renewal payment fails (dunning) | E | Acuity cancels the subscription and emails the client; client reactivates via link\[8\] |
| M14 | Grace period after failure | E | Not native for client subscriptions; implement in your layer if wanted |
| M15 | Booking made before lapse for a date after lapse | E | Acuity allows it (valid code can book as far ahead as limits allow); decide policy and enforce in your layer |
| M16 | Cancel booking, return credit | H | Normal cancel returns the value; no-show forfeits it |
| M17 | Family/shared membership | E | Code isn't bound to the booker (anyone with the code can use it); use per-person codes or your own entitlement layer |
| M18 | Refund membership | E | Via processor; adjust or delete code manually |
| M19 | Membership credit plus paid add-on | E | One code per appointment; dollar-value codes can cover add-ons; otherwise charge the add-on separately |
| M20 | Membership plus coupon | E | Not stackable in Acuity (one code) |
| M21 | Package (non-renewing bundle) purchase and use | H | Expiry N days after purchase or never |
| M22 | Package expired | E | `expired_certificate` |
| M23 | Code with no remaining uses hidden from client account until renewal | A | Explain this in UI so members don't think the code was lost\[10\] |
| M24 | Admin edits a package/subscription definition | E | Change affects every purchaser; version products instead\[4\] |
| M25 | Square plus SCA card entered by admin | E | Acuity can't store SCA-affected cards entered by admin\[11\] |
| M26 | Owner's Acuity account itself lapses / changes billing cycle | E | Changing billing cycle can cancel active client subscriptions; expired account blocks booking\[12\]\[13\] |

### 1.4 Gift cards / gift certificates

| # | Case | Type | Expected behaviour / rule |
|---|---|---|---|
| G1 | Buy for self | H | Code attached to buyer's email |
| G2 | Buy for someone else, enter recipient | H | Deliver code to recipient; buyer gets receipt |
| G3 | Scheduled delivery (e.g. on a birthday) | A | Not documented natively; build in your layer (send stored code on date) |
| G4 | Printable certificate | A | Enable "Show a printable gift certificate after purchasing"\[14\] |
| G5 | Fixed $ amount | H | Partial redemption leaves a balance; shortfall paid by another method |
| G6 | Service-specific (count of appointments of type X) | H | Valid only for selected types |
| G7 | Minutes-based | A | Unusable if remaining minutes < one appointment |
| G8 | Package-type gift (bundle) | A | Count per type |
| G9 | Redeem at checkout | H | Validate with certificates/check first |
| G10 | Partial redemption / remaining balance | H | Receipt shows remaining balance and expiry\[15\] |
| G11 | Gift card plus card payment for difference | H | Acuity charges the difference for $-value codes\[4\] |
| G12 | Gift card plus coupon or membership | E | Not combinable in Acuity (one code) |
| G13 | Gift card toward membership, package or another gift card | E | Not allowed in Acuity\[4\] |
| G14 | Expiry | E | Set "Expires after"; must meet local law (see below) |
| G15 | Lost code / resend | A | Admin looks up order; client account shows active codes |
| G16 | Balance check | A | Client account, receipt, or API certificates lookup |
| G17 | Booking paid by gift card cancelled | H | Value restored to the code (not to the card) unless no-show |
| G18 | Refund/cancel the gift card itself | E | Refund via processor; delete code in Acuity (manual, two systems) |
| G19 | Transfer to another person | A | Code is a bearer token; admin can reassign code to a client account |
| G20 | Code guessing/brute force | E | Rate-limit code checks per IP/session; CAPTCHA; alert on failure spikes |
| G21 | Double redemption race (two bookings at once with one $ code) | E | Serialize per code in your layer; reconcile with Acuity |
| G22 | Gift purchase rush (holiday) | E | Store purchases go through Acuity checkout; watch `order.completed` webhooks |
| G23 | Gift bought in person with cash | A | Admin "Add Code"; note these are excluded from order export\[16\] |
| G24 | Acuity gift certificate vs Squarespace Commerce gift card | E | Separate systems; not interchangeable\[17\] |

**Gift card expiry law (high level; not legal advice):**
- **US:** the federal CARD Act requires covered gift card funds to stay valid for at least 5 years from issue or last load, and allows inactivity fees only after 12 months of inactivity. Some states go further: California Civil Code §1749.5(a) makes it "unlawful for any person or entity to sell a gift certificate to a purchaser that contains… an expiration date", and the same section bans service and dormancy fees. Acuity's own guide notes that "Expiration dates are regulated at the state level."\[17\]
- **Australia:** per the ACCC, "Most gift cards sold on or after 1 November 2019 must be redeemable for at least three years after the date they were supplied or purchased" and "Businesses cannot charge post-supply fees." The expiry date must be shown clearly. Bird & Bird puts the maximum penalty for a body corporate at $30,000.
- **UK:** secondary sources conflict. The more reliable ones say there is no statutory minimum and terms must be fair and clearly disclosed. Some sites claim 5 years; I could not verify that.\[18\]\[19\]
- **EU:** there is no EU-wide rule; minimums vary by member state. In Germany, §§195 and 199(1) BGB set a 3-year regular limitation period running from the end of the year of purchase. Bavaria's consumer portal notes that if the redemption period is too short, "die regelmäßige Verjährung von drei Jahren (§195 BGB)" applies instead.
- **Safest default:** no expiry, or at least 5 years, disclosed at purchase.

### 1.5 Cross-cutting interactions

| # | Case | Rule |
|---|---|---|
| X1 | Payment source precedence | Acuity accepts one code. Your rule: valid membership credit for an included service, then gift code, then card. Never silently consume a gift balance when a membership credit applies |
| X2 | Reschedule when paid by code | Credit stays attached; no new decrement |
| X3 | Cancel when paid by code | Value returns to the code; no-show forfeits |
| X4 | Cancel when paid by card plus code remainder | Code value restored by Acuity; card portion refunded via processor manually |
| X5 | Price change after purchase | Count-based codes are immune; $-codes cover less; communicate this |
| X6 | Taxes | Configure in Acuity/processor; gift cards are usually taxed at redemption, not sale (check locally) |
| X7 | Multi-location | Calendars per location; staff time zones need Premium |
| X8 | Multi-currency | One account currency; separate Acuity accounts per currency |
| X9 | Notifications | Suppress Acuity emails (`noEmail`) only if you send your own |
| X10 | Reporting/reconciliation | Refunds don't appear in Acuity; API/Add Code codes are excluded from order export, so reconcile processor ↔ Acuity ↔ your ledger daily |
| X11 | Customer account merging | Codes attach by email; merging requires reassigning codes |
| X12 | Data privacy | API key has no scopes (full account access); store as a secret; minimize PII in logs and caches; HIPAA BAA only on Premium |

---

## PART 2 — How Acuity supports (or doesn't) each case

### 2.1 Product model (official help docs)

- **Booking codes.** Packages, gift certificates and subscriptions all issue codes. Packages don't auto-renew. Subscriptions renew on a billing cycle. Gift certificates are for "someone else".\[20\] Buying with the same email adds the code to the client's account even when they're logged out, and admins can assign codes manually.\[10\]
- **Redeemable value:** total number of appointments per type, total minutes, total dollar amount, or unlimited.\[4\]
  - Dollar codes: the client "is charged the difference" if the balance is short, and "only" dollar codes can be used toward add-ons.\[4\]
  - Minutes codes: unusable if less than one appointment's worth remains.\[4\]
- **Expiry:** "Expires after" N days from purchase; blank means never. "The code is valid until the expiration date, though clients can use the code to book an appointment as far into the future as your scheduling limits allow."\[5\]
- **One code per appointment:** "Clients can only apply one code to an appointment they book. That includes package, gift certificate and subscription codes as well as coupon codes."\[21\]\[22\]
- **Gift certificate limits:** recipients "can't use them to buy packages, subscriptions, or more gift certificates", and they "can only be used for purchases through Acuity".\[4\] They are separate from Squarespace Commerce gift cards.\[17\]
- **Coupons:** can be one-time-use and can expire. For packages, a coupon's expiry limits when it can be used to buy the package, not when the package can be used to book.\[21\]\[22\]
- **Subscriptions:**
  - PayPal can't be used for subscriptions; a stored card is required.\[11\]
  - "If a client's payment method fails… their subscription is canceled." Clients reactivate by updating the payment method through the link in their emails.\[8\]
  - After a cancel, the balance can still be redeemed "until what would've been the next renewal date".\[8\]
  - Rollover subscriptions exist.\[23\]
  - Some legacy plans carry fees for selling subscriptions.\[23\]
  - With Square, Acuity can't store SCA-affected cards entered by the admin.\[11\]
- **Cancel vs no-show:** a normal cancel adds the code value back. A no-show forfeits the credit.\[7\]\[24\]
- **Refunds:** "You can't issue a refund through Acuity." Refunds go through Stripe, Square or PayPal and "don't appear in Acuity, including in reports".\[25\]
- **Order export:** excludes codes generated with "Add Code" or the API.\[16\]
- **Editing products:** changes "affect every client who's purchased" the item.\[4\]
- **Payments:**
  - Processors: Stripe or Square (not both), optionally paired with PayPal.\[26\]\[27\]
  - All support deposits, pay-later and tips.\[27\]
  - Not supported: buy-now-pay-later services and Squarespace Payments.\[27\]\[28\]
  - Charging a saved card later needs Stripe or Square, is capped at 150% of appointment cost, and isn't available for packages, gift certificates or subscriptions.\[29\]
- **Capacity:**
  - "Appointments per time slot" limit, class "Max number of people", and an optional quantity field for multiple spots (not for class series).\[30\]\[31\]
  - A class placed on a calendar blocks other appointments on that calendar.\[32\]
  - "Acuity prevents double booking by default."\[30\]
- **Waitlist:**
  - Available for appointments and individual class sessions, not class series.\[33\]\[34\]
  - Standard and Premium plans; SMS alerts.\[34\]
  - The first person to book after the alert gets the spot.\[6\]
  - An unofficial vendor blog dates class waitlists to October 2026.\[35\]
- **Plans and pricing (late 2026):**
  - Starter $16/$20, Standard $27/$34 (annual/monthly per month).\[36\]\[37\]\[38\]\[39\]\[40\]
  - Premium is now $55/$69. PricingSaaS Pulse caught the change on acuityscheduling.com between its Oct 12 and Oct 19, 2026 captures: "Premium plan price increased from $49 to $55 per month (annual billing)… monthly-billing price $61 to $69." bbook.app read $55/$69 on the pricing page on Nov 14, 2026. Guides quoting $49/$61 predate the change.
  - Packages, subscriptions/memberships, gift certificates and the waitlist need Standard or above. API, custom CSS, HIPAA BAA and staff time zones need Premium.\[14\]\[40\]\[41\]
- **Recent product changes:**
  - Squarespace support notes that "Squarespace Scheduling is now officially Acuity Scheduling."\[12\]
  - Forum users report stricter editing of paid/deposit appointments after an October 26 release (unofficial).\[42\]
  - If the owner's own Acuity plan renewal fails, Squarespace-managed billing gives a 15-day grace period before booking is disabled.\[12\]

### 2.2 API (official developer docs)

- **Auth.**
  - Basic auth uses User ID plus API key, found under Integrations → API → view credentials.\[43\]
  - OAuth2 is for multi-account apps. Register a client, use `https://acuityscheduling.com/oauth2/authorize` with `scope=api-v1`, exchange the code at `/oauth2/token`, and send `Authorization: Bearer`. No refresh token or expiry is documented. Disconnect via `/oauth2/disconnect`.\[44\]
  - API access: "available on the Premium or Powerhouse plan". Webhooks: "available on any plan level", with "a 25 webhooks limit per contributor".\[43\]
- **Endpoints relevant to your cases:**
  - Appointments: `GET/POST /appointments`, `GET/PUT /appointments/:id`, `PUT /appointments/:id/cancel`, `PUT /appointments/:id/reschedule`, `GET /appointments/:id/payments` (read only).\[45\]
  - Catalogue: `GET /appointment-addons`, `GET /appointment-types`.\[45\]
  - Availability: `GET /availability/dates|times|classes`, `POST /availability/check-times`.\[45\]
  - Blocks: `GET/POST /blocks`, `DELETE /blocks/:id`. Calendars: `GET /calendars`.\[45\]
  - Certificates: `GET/POST /certificates`, `DELETE /certificates/:id`, `GET /certificates/check`.\[45\]
  - Clients: `GET/POST/PUT/DELETE /clients`. Also `GET /forms`, `GET /labels`, `GET /me`.\[45\]
  - Store: `GET /orders`, `GET /orders/:id`, `GET /products`.\[45\]
- **POST /appointments:**
  - Required: datetime, appointmentTypeID, firstName, lastName, email. Optional: calendarID (auto-picked if omitted), timezone, certificate, fields, addonIDs, labels (max 1), smsOptIn.\[2\]
  - "Availability and forms are validated as if the appointment is being booked by a client by default."\[2\]
  - `admin=true` "disables availability and attribute validations" and requires calendarID. `noEmail=true` suppresses confirmations.\[2\]
  - Errors return `400` with codes including `not_available`, `no_available_calendar`, `not_available_min_hours_in_advance`, `not_available_max_days_in_advance`, `invalid_certificate`, `expired_certificate`, `certificate_uses`, `invalid_certificate_type`.\[2\]
  - There is no payment parameter. Third-party integration guides consistently say API bookings bypass Acuity's payment collection.\[46\]\[47\]
- **POST /availability/check-times:**
  - Accepts an array of {datetime, appointmentTypeID, calendarID}.\[45\]
  - Returns `"valid": true`, or `false` "along with a reason".\[45\]
  - "Validation happens per-calendar and global limits like resources will only be considered for individual calendars."\[45\]
  - Exact reason values could not be confirmed.
- **Certificates:**
  - `GET /certificates/check?certificate=&appointmentTypeID=&email=` validates a code for a type, and optionally for a client email (single-use coupons).\[48\]\[49\]
  - `POST /certificates` creates codes for a package (`productID`) or coupon (`couponID`), with optional custom code and email assignment.\[50\]
  - `GET /certificates` filters by product, order, appointment type or email. Responses include remaining counts or minutes and expiry, so treat them as secrets.\[49\]
  - `GET /products` returns type (`appointments`/`minutes`/`product`), `expires` (days, null = never) and `appointmentTypeCounts`.\[51\]
  - No balance-adjust endpoint is documented. Balances change only through bookings, cancels and admin edits.
- **PUT /appointments/:id:** updates whitelisted fields; `certificate` can be set by admins only. Reschedule and cancel are separate endpoints,\[52\] and cancel as admin can set `noShow`.\[53\]

### 2.3 Rate limits and errors

- **Official:** "Our API is currently rate limited to 10 requests a second and 20 concurrent connections from an IP", returned as `429 too_many_requests`.\[1\]
- **Unofficial (integrator reports):**
  - Live 429 responses carry no rate-limit headers; at most a Retry-After header is read.\[54\]
  - List endpoints have no paging, only a `max` cap.\[55\]
  - The API key has no scopes.\[55\]
- No published burst allowance, per-account quota or throttling guidance beyond "back off" exists. Treat 10 rps per egress IP as a hard ceiling, and don't try to multiply it by spreading across IPs, which likely breaks the developer terms.

### 2.4 Webhooks

- **Events:** `scheduled`, `rescheduled`, `canceled`, `changed` (catch-all; using it together with the specific events "may lead to duplicate requests"), and `order.completed` for package, gift and subscription orders.\[56\]
- **Payload:** form-encoded `action`, `id`, plus `calendarID` and `appointmentTypeID` for appointments. You must GET the full record.\[56\]
- **Signature:** `x-acuity-signature` is a base64 HMAC-SHA256 of the raw body. It is keyed by the main admin's API key for static webhooks, or the creating user's key for dynamic ones.\[56\]
- **Retries:** only on HTTP 500 or connection errors, at 2s, 30s, 1m, 5m, 10m, 15m, 30m, 1h, then 12h. The docs say retrying stops after 24 hours, and the webhook is disabled after 5 days of continued failures and must be re-enabled manually.\[56\]
- **Not documented:** ordering, deduplication, timeout, replay,\[57\] and events for subscription renewal or renewal failure. You must poll and reconcile for those.

### 2.5 Double booking and races

- **Official:**
  - Double booking is prevented by default.
  - Booking validation happens at create.
  - A lost race returns `not_available`.
- **Not documented:**
  - Any slot hold during checkout.
  - Whether the embedded scheduler reserves a slot while the client pays.
  - Whether concurrent redemptions of the same dollar code are atomic.

Design as if none of these protections exist. Re-check, create, handle `not_available`, and reconcile code balances.

### 2.6 Embedded scheduler vs custom API front end

| Dimension | Embedded Acuity scheduler (iframe/link) | Custom UI on the API |
|---|---|---|
| Plan needed | Any (codes need Standard+) | Premium |
| Load on your API quota | None for browsing/booking | Every read and write counts toward 10 rps |
| Payments, deposits, tips, codes | Native | You build payment; codes via `certificate` |
| Gift/package/subscription purchase | Native store | No documented API to sell them; link to store |
| UX control, member logic, stacking | Limited | Full (but stacking still can't exist inside Acuity) |
| Spike risk | Acuity's capacity; you add an edge waiting room | You own queueing, caching, retries |
| Recommendation | **Default for spikes and all purchases** | Only for flows that genuinely need it, behind a queue |

---

## PART 3 — Handling heavy traffic on an Acuity-backed system

General best practice is labelled as such. Acuity specifics come from Part 2.

### 3.1 Reference architecture

1. **Edge:** CDN plus WAF, bot management and per-IP rate limits. A virtual waiting room (Cloudflare Waiting Room or Queue-it) covers drop pages: class release, membership window opening, holiday gift sale.
2. **Read path:** your Availability Service serves cached `dates/times/classes` per (appointmentType, calendar, date). A single background poller refreshes them within the rate budget. Webhooks trigger targeted invalidation.
3. **Write path:** your Booking API → idempotency store → per-slot and per-code locks → **Acuity Gateway** (the single process or token bucket that talks to Acuity at ≤ 8 rps and ≤ 15 concurrent) → Acuity.
4. **Payments:** your Stripe account for custom flows, using PaymentIntents with manual capture and idempotency keys.
5. **Webhook ingress:** verify signature → persist raw body → return 200 fast → queue → idempotent worker → GET the record through the Gateway → upsert the local mirror.
6. **Ledger:** a local mirror of appointments, codes and balances, orders, and payments. Nightly and hourly reconciliation against Acuity and the processor.
7. **Observability:** metrics, SLOs and alerts (3.10).

### 3.2 Caching availability (best practice applied to Acuity)

- **What to cache:**
  - Appointment types, calendars, add-ons, forms and products: TTL in hours; invalidate on admin change.
  - Available dates per month: TTL 1–5 minutes.
  - Times per date: TTL 15–60 seconds normally, and 5–10 seconds during drops (served from one refresher, never per user).
- **Stale-while-revalidate:** serve slightly stale slots with a "times update live" note. Never let a user miss of the cache fan out to Acuity; use request coalescing so there is one in-flight fetch per key.
- **Invalidation:** on a `scheduled`, `rescheduled` or `canceled` webhook, purge the key for that appointmentTypeID, calendarID and date. Blocks and synced external calendars produce no webhook, so short TTLs are mandatory.
- **Always re-verify:** call `POST /availability/check-times` with add-ons and calendar when the user clicks "Book". Then create. Still handle `not_available` at create, because check-times is not a hold and validates resources only per calendar.

### 3.3 Throttling, backoff and isolation

- **Token bucket** in the Gateway, sized below Acuity's limit (e.g. 8 rps, 15 concurrent), shared by every worker and process through Redis. One shared egress IP means one shared budget.
- **Priority lanes (bulkheads):** bookings and cancels first, then the webhook fetches that confirm them, then customer-facing availability refresh, then reporting and backfills. Pause the low lanes during drops.
- **429 and 5xx handling:**
  - Retry with capped exponential backoff and full jitter, as in Marc Brooker's AWS Architecture Blog analysis: sleep a random 0..min(cap, base·2^n). Honour Retry-After if present.\[58\]\[59\]
  - Retry at one layer only. The Amazon Builders' Library warns that five layers each retrying three times multiply load 243×.\[60\]
  - Never auto-retry a 400 (`not_available` and similar).
- **Circuit breaker:** open when the Acuity error rate or p95 latency crosses a threshold. While open, serve cached availability read-only, queue booking intents with a "we'll confirm in minutes" state (or show a maintenance message), and probe in half-open mode.
- **Timeouts:** about 5–8 seconds per Acuity call. A timed-out POST /appointments may have succeeded, so look the appointment up (by email, datetime and type) before retrying.

### 3.4 Waiting room for drop events (best practice)

- Use it for scheduled releases. Cloudflare's documented methods are FIFO, Random, Passthrough and Reject.\[61\]
  - Random admission (or Queue-it's randomized pre-queue) is fairer against fast bots for timed drops. FIFO suits unplanned surges.\[62\]
  - Visitors are tracked by cookie, and the page refreshes every 20 seconds.\[61\]\[63\]
  - Cloudflare's troubleshooting FAQ says: "In the case of a rapid spike — rising to several thousand users within a minute — the global state propagation process takes approximately two minutes." During that time data centers "may consume a portion that collectively exceeds 100% of the global budget allocated for new users." Cookie-less bots count as inactive users.
- **Admission rate:** your safe booking throughput, measured in load tests, divided by your conversion ratio. Admit no more users per minute than can complete bookings within the Acuity budget.
- Pre-warm caches before the drop opens. Freeze admin edits to types and products during the drop.

### 3.5 Idempotency and deduplication

- Generate a **checkout idempotency key** client-side and keep it across retries. Store `(key, request_hash, state, result)` with a unique index, and replay the stored result for duplicates.
- **Stripe:** send `Idempotency-Key` on every POST. Stripe saves the first result, including 500 errors, keys can be up to 255 characters, and they are pruned after at least 24 hours. Same key with different parameters is an error.\[64\]\[65\] Derive the payment key from your checkout key plus attempt number, so that a new card after a decline gets a new key.
- **Acuity has no idempotency header.** Emulate one: before any retried create, query `GET /appointments` filtered by email, type and date to check whether your booking already exists. Store the Acuity appointment ID against the checkout key as soon as it's returned.
- **Webhook dedupe:** key on (action, id), plus the record's state after fetch. Use upserts, not inserts.

### 3.6 Soft holds in your own layer

- Acuity can't hold a slot, so build a soft hold in your layer with a Redis `SET slot:{type}:{cal}:{datetime} checkout_id NX PX 600000` and a TTL of 5–10 minutes.
  - It stops your own users from racing each other and lets you show "held for you for 10:00".
  - It does not stop Acuity-native bookings (embedded page, staff, admin app). Still run check-times and create.
- **Group classes:** keep a hold counter per class `remaining = capacity − booked − active_holds`. Decrement atomically with a Lua/WATCH script, and release on TTL expiry or failure.
- **Blocks as holds (risky):** creating an Acuity block to reserve a 1:1 slot costs 2 API calls per hold and leaves orphan blocks if you crash, so avoid it except for high-value appointments.

### 3.7 Preventing oversell and double redemption

- **Slots:** use a per-slot lock (above), then check-times, then create. Acuity's validation at create is the final arbiter.
- **Membership credits and gift balances:**
  1. Take a per-code distributed lock (Redis with a fencing token, or a DB row lock on `codes` where the version matches).
  2. Call `/certificates/check`, then create with `certificate`, then release.
  3. Only one booking per code is ever in flight. This closes the double-spend window, since Acuity's atomicity for concurrent code use is undocumented.
  4. Mirror the balance locally with optimistic locking (`UPDATE … SET balance=balance-x, version=version+1 WHERE id=? AND version=?`).
- **Brute force:** gift codes are bearer secrets. Rate-limit `/certificates/check` proxies per IP, session and account (e.g. 5 per minute, 20 per day). Add CAPTCHA after failures. Use uniform error messages. Alert on failure spikes. Never expose a raw Acuity proxy that lists certificates.

### 3.8 Webhook ingestion at scale

- Verify the HMAC on the raw body with constant-time compare. Persist it, return 200 within about 1 second, and do the work asynchronously.
- Return 500 only for errors worth retrying, because Acuity retries only 500 and connection errors.\[66\] Alert immediately if the endpoint is failing, since Acuity disables the webhook after 5 days.
- **Ordering:** don't trust arrival order.\[57\] Always fetch the current record and apply last-state-wins using the fetched fields.
- **Budget:** each webhook costs a GET, so during a drop with 1,000 bookings that is 1,000 calls (100 seconds at 10 rps). Coalesce by appointment ID and put these in a lower-priority lane than bookings.
- **Reconciliation:**
  - Every 5–15 minutes, list appointments changed in a recent window.
  - Nightly, do a full diff of appointments, orders and certificates against your mirror and the processor.
  - Poll subscription state for renewal failures, since no webhook exists for them.

### 3.9 Payment ordering and sagas

- **Recommended for custom flows:**
  1. Authorize (PaymentIntent with `capture_method=manual`).
  2. check-times, then create appointment.
  3. Capture.
  4. If create fails, void the authorization. If capture fails, cancel the appointment (`noEmail`) and notify.
- **Pay-then-book** (immediate capture) needs an auto-refund compensation. **Book-then-pay** needs an auto-cancel at a payment timeout.
- Persist saga state per checkout so a crashed worker resumes.
- **Embedded scheduler flows:** Acuity orchestrates payment and booking itself. You only observe via webhooks.
- **Gift card and membership purchases:** keep them on Acuity's store; there is no documented sell API. Listen to `order.completed`, then GET `/orders/:id`\[56\] and `/certificates?orderID=`.
- **Under load:** set Stripe/Square idempotency, expect 3DS latency, and keep holds longer than the worst payment time.

### 3.10 Degradation, abuse, testing, monitoring

- **User messaging:**
  - "This time was just booked; here are the nearest 3 times."
  - "Your card was not charged" (or "refund issued automatically") on failure.
  - A queue-position screen during drops.
  - A read-only mode and link to the embedded Acuity page when your Gateway's circuit is open.
- **Bots and abuse:** WAF bot score, per-IP/session/account booking limits, one active hold per customer per drop, max bookings per member per window, email verification for new accounts on drop days.
- **Load testing:**
  - Never load-test production Acuity. Build an Acuity mock that enforces 10 rps and 20 concurrency, returns 429, injects `not_available` races, latency and 500s, and emits signed webhooks with duplicates and out-of-order delivery.
  - Contract-test the mock against a sandbox Acuity account at low rate.
  - Test spikes of 10–50× normal traffic through the waiting room.
- **Metrics and SLOs:**
  - Acuity call rate vs budget, 429 rate (target ≈ 0), p95 latency.
  - Booking success rate and time-to-confirm (e.g. p95 < 5 seconds), `not_available` rate.
  - Hold expiry rate, compensation (refund/void) count.
  - Webhook lag and failure count (page on any 5xx streak).
  - Reconciliation drift count (target 0), code-check failure spikes.

### 3.11 Prioritized checklist

1. Confirm Premium for API; keep webhooks on any plan.
2. Single Acuity Gateway with token bucket (≤ 8 rps, ≤ 15 concurrent), priority lanes, full-jitter backoff, circuit breaker.
3. Availability cache with coalescing, short TTL and webhook invalidation; check-times before every create.
4. Idempotency keys end-to-end; Stripe keys on every POST; lookup-before-retry for Acuity creates.
5. Soft holds (slot and class counters) with TTL; per-code locks for memberships and gift cards.
6. Webhook ingress: verify → persist → 200 → queue → idempotent fetch/upsert; alert on failures.
7. Reconciliation jobs (appointments, orders, certificates, processor refunds, subscription status).
8. Waiting room plus bot rules for scheduled drops; pre-warm caches; freeze admin edits.
9. Saga for custom payments (authorize → book → capture; void or refund on failure).
10. Mock-Acuity load tests and dashboards and SLOs before the first promotion.

---

## PART 4 — Test cases

| ID | Area | Scenario | Expected result |
|---|---|---|---|
| T01 | Direct | Book an open slot, full payment | One appointment, one charge, confirmation sent |
| T02 | Direct | Deposit flow | Deposit charged; balance due shown; balance collectable later |
| T03 | Direct | Slot taken between view and submit (mock `not_available`) | No charge (or auto-void); 3 alternatives shown |
| T04 | Direct | Double-click submit / network retry | Exactly one appointment and one charge (idempotency replay) |
| T05 | Direct | Timeout on create, which actually succeeded | Lookup finds existing appointment; no duplicate |
| T06 | Direct | Min-notice and max-advance violations | Correct error mapped to friendly message |
| T07 | Direct | DST day and customer in another TZ | Times correct in both TZs; stored with offset |
| T08 | Direct | Add-on extends duration into a busy slot | check-times rejects; user told to pick another time |
| T09 | Direct | Card declined / 3DS failure | No appointment; hold released |
| T10 | Direct | Capture fails after booking | Appointment canceled with `noEmail`; customer notified |
| T11 | Direct | Cancel within policy | Appointment canceled; refund issued in processor; ledger updated |
| T12 | Direct | Late cancel and no-show | Fee charged to card on file; code credit forfeited on no-show |
| T13 | Direct | Admin books over a block | Allowed only through the staff tool; never from the customer API path |
| T14 | Class | Last spot, 50 concurrent users | Exactly 1 booking; 49 get "full" and a waitlist offer |
| T15 | Class | Quantity 3 with 2 spots left | Rejected or partial per policy; no oversell |
| T16 | Class | Waitlist notify then first-to-book | Only first booker succeeds; others see "taken" |
| T17 | Recurring | 10 occurrences, 2 unavailable | Policy applied; failed dates listed; charges match |
| T18 | Member | Book with valid subscription code | Credit decremented by 1; $0 charge |
| T19 | Member | Credits exhausted | `certificate_uses` → offer pay-per-visit |
| T20 | Member | Same code used in 2 simultaneous checkouts with 1 credit left | One succeeds; other gets a clear error; no negative balance |
| T21 | Member | Renewal fails | Subscription canceled; reactivation link works; your grace logic (if any) applied |
| T22 | Member | Booking dated after the subscription lapses | Your configured policy enforced (allow or block) |
| T23 | Member | Cancel a booking paid by code | Credit restored; no-show variant forfeits |
| T24 | Member | Member tries code plus coupon | Clear "one code per booking" message |
| T25 | Member | Paid add-on with count-based code | Add-on charged separately or blocked per design |
| T26 | Gift | Buy for recipient, delivery email | Recipient gets code; buyer gets receipt; `order.completed` processed once |
| T27 | Gift | $100 code on $60 service | $40 balance remains; receipt shows balance and expiry |
| T28 | Gift | $50 code on $80 service | $30 charged to card; booking confirmed |
| T29 | Gift | Expired code | `expired_certificate` message; support path offered |
| T30 | Gift | Try to buy membership with gift code | Rejected with explanation |
| T31 | Gift | 100 wrong code guesses from one IP | Throttled after threshold; CAPTCHA; alert fired |
| T32 | Gift | Cancel booking paid by gift code | Value restored to the code, not the card |
| T33 | Gift | Refund the gift card purchase | Processor refund plus Acuity code deleted; reconciliation shows no drift |
| T34 | Webhook | Invalid signature | 4xx; not processed |
| T35 | Webhook | Duplicate `changed` + `scheduled` | Single upsert; one cache purge |
| T36 | Webhook | Out-of-order canceled-then-rescheduled | Final mirror equals the fetched current state |
| T37 | Webhook | Endpoint down for 2 hours | Retries recovered; reconciliation fills gaps; alert fired |
| T38 | Load | 10× normal traffic on mock (10 rps / 20 conc) | 429 rate ≈ 0 at Gateway; p95 confirm < SLO |
| T39 | Load | Drop: 20k users in waiting room | Admission matches configured rate; no oversell; queue fair |
| T40 | Load | Acuity mock returns 500s/latency | Breaker opens; read-only mode; no duplicate bookings after recovery |
| T41 | Load | Retry storm simulation | Single-layer retries; total calls ≤ budget |
| T42 | Recon | Payment exists with no appointment | Detected within 15 minutes; auto-refund or rebook |
| T43 | Recon | Appointment exists with no payment (custom flow) | Detected; cancel or collect per policy |
| T44 | Security | API key exposure check | Key only server-side; logs scrubbed of codes and PII |

---

## Caveats

- Pricing: the Premium price changed on acuityscheduling.com between Oct 12 and Oct 19, 2026, according to PricingSaaS Pulse captures: "Premium plan price increased from $49 to $55 per month (annual billing)… monthly-billing price $61 to $69." Guides quoting $49/$61 are out of date. Verify on the live pricing page before you budget.
- Officially undocumented, so treat as unknown: slot holds, atomicity of concurrent code redemption, the check-times reason values, webhook ordering and timeouts, the GET /orders schema, OAuth token expiry and plan dependency, and any webhook for subscription renewal or failure.
- The webhook docs say both "stop attempting if unsuccessful for 24 hours" and "disable after 5 days".\[56\] Monitor rather than rely on either.
- Recent changes (class waitlists, stricter editing of paid appointments) come from vendor blogs and forums, not release notes.
- Gift card law is summarized from secondary sources and is not legal advice. UK sources conflict.
- Throughput figures (bookings per second) are my own estimates from the 10 rps limit, not Acuity numbers.

## Rules and decision guide (for SKILL.md)

1. **Acuity is the system of record** for slots, appointments and code balances. Your layer is the source of truth for traffic, custom payments and the policies Acuity lacks.
2. **Default to the embedded scheduler** for checkout and for all package, gift and subscription sales. Use the API (Premium) only for custom flows and sync.
3. **Treat 10 req/s and 20 concurrent per IP as a hard budget.** All calls go through one Gateway capped at about 80%, with priority lanes: writes, then webhook fetches, then availability, then reports.
4. **Never call Acuity per page view.** Serve cached availability (seconds-level TTL during drops) with request coalescing and webhook invalidation.
5. **Always check-times, then create.** Treat `400 not_available` as "slot taken": don't retry, show alternatives, and void or refund.
6. **Never use `admin=true` in customer paths.** It disables availability validation.\[2\]
7. **Retry only 429, 5xx and network errors**, with capped full-jitter backoff at one layer. Honour Retry-After. Look up before re-creating after a timeout.
8. **Idempotency everywhere:** a checkout key stored server-side, Stripe `Idempotency-Key` on every POST, and webhook upserts keyed by (action, id).
9. **Hold in your layer, not Acuity's:** Redis slot holds and class counters with a 5–10 minute TTL. Holds never replace the create-time check.
10. **One code per booking (Acuity rule).** Precedence is membership credit, then gift code, then card. No stacking of coupon with code. Gift codes can't buy memberships, packages or gifts.\[4\]\[22\]
11. **Lock per code** before validating or redeeming membership and gift codes. Rate-limit code checks and alert on guessing.
12. **Payment saga** for custom flows: authorize → check → create → capture. Compensate with void, refund or cancel and `noEmail`.
13. **Refunds happen in the processor, never in Acuity.** Record them in your ledger and reconcile daily.
14. **Subscription renewal failure cancels immediately in Acuity.** Any grace period, pause, proration or family sharing must be built by you.\[8\]
15. **Webhooks:** verify HMAC → persist → 200 fast → async fetch. Return 500 only for retryable errors. Alert before the 5-day auto-disable. Reconcile on a schedule.
16. **For drops:** waiting room (random admission for timed releases), admission rate at or below measured booking throughput, pre-warmed caches, frozen admin edits, bot rules.
17. **Load-test against a mock Acuity, never production.** SLOs: 429≈0, booking p95 < 5 seconds, reconciliation drift = 0.
18. **Gift card expiry:** default to none, or at least 5 years, disclosed at sale. Respect US state, Australian (3-year) and EU national rules.

## Sources

1. [API Errors](https://developers.acuityscheduling.com/reference/api-errors)
2. [/appointments](https://developers.acuityscheduling.com/reference/post-appointments)
3. [Acuity Scheduling booking API for AI agents](https://jentic.com/apis/acuityscheduling.com/acuityscheduling)
4. [Creating and editing gift certificates](https://help.acuityscheduling.com/hc/en-us/articles/28615773415053-Creating-and-editing-gift-certificates)
5. [Creating and editing packages](https://help.acuityscheduling.com/hc/en-us/articles/16676883484813-Creating-and-editing-packages)
6. [Acuity Scheduling’s New Waitlist: A Faster Way to Grab an Open Appointment — Appliance Yikes LLC](https://www.applianceyikes.com/blog/acuity-schedulings-new-waitlist-a-faster-way-to-grab-an-open-appointment)
7. [Marking appointments as no-shows](https://help.acuityscheduling.com/hc/en-us/articles/36176963261325-Marking-appointments-as-no-shows)
8. [Managing client subscriptions](https://help.acuityscheduling.com/hc/en-us/articles/28615961734797-Managing-client-subscriptions)
9. [Which email notifications can I send to clients?](https://help.acuityscheduling.com/hc/en-us/articles/16676948151309-Email-notifications-for-Acuity-Scheduling-clients)
10. [Use client accounts with your business](https://help.acuityscheduling.com/hc/en-us/articles/16676924729997-Use-client-accounts-with-your-business)
11. [Buying packages, gift certificates, and subscriptions](https://help.acuityscheduling.com/hc/en-us/articles/16676923706253-Buying-packages-gift-certificates-and-subscriptions)
12. [Fix failed renewal payments](https://support.squarespace.com/hc/en-us/articles/227747167-Why-did-my-renewal-payment-fail)
13. [Acuity billing (if you use Acuity’s log in process)](https://help.acuityscheduling.com/hc/en-us/articles/47334812945805-Acuity-billing-if-you-use-Acuity-s-log-in-process)
14. [Offering holiday deals in Acuity Scheduling](https://help.acuityscheduling.com/hc/en-us/articles/16676885912973-Offering-holiday-deals-in-Acuity-Scheduling)
15. [Sending your clients receipts](https://help.acuityscheduling.com/hc/en-us/articles/16676813537293-Sending-your-clients-receipts)
16. [Managing packages, gift certificates, and subscriptions orders](https://help.acuityscheduling.com/hc/en-us/articles/16676932165005-Managing-packages-gift-certificates-and-subscriptions-orders)
17. [Create Online Gift Certificates for Your Small Business - Acuity Scheduling](https://acuityscheduling.com/learn/create-gift-certificates-online)
18. [How Long Does a Gift Card Last? Expiration Rules & Tips](https://party.alibaba.com/gift/how-long-does-a-gift-card-last)
19. [Gift card expiry laws by country](https://wrappedgiftcards.com/guides/gift-card-expiry-laws)
20. [Packages, gift certificates, and subscriptions overview](https://help.acuityscheduling.com/hc/en-us/articles/16676947677325-Packages-gift-certificates-and-subscriptions-overview)
21. [Creating coupons for appointments and packages in Acuity Scheduling](https://help.acuityscheduling.com/hc/en-us/articles/16676933307789-Creating-coupons-for-appointments-and-packages-in-Acuity-Scheduling?channel=email&subchannel=engagement&campaign=expired-trialers)
22. [Creating coupons for appointments and packages in Acuity Scheduling](https://help.acuityscheduling.com/hc/en-us/articles/16676933307789-Creating-coupons-for-appointments-and-packages-in-Acuity-Scheduling)
23. [Creating subscriptions](https://help.acuityscheduling.com/hc/en-us/articles/28615820183309-Creating-subscriptions)
24. [Gift Cards policy, refund, cancelation - Acuity Scheduling - Squarespace Forum](https://forum.squarespace.com/topic/256777-gift-cards-policy-refund-cancelation/)
25. [Handle refunds and price adjustments](https://help.acuityscheduling.com/hc/en-us/articles/28052155599885-Handle-refunds-and-price-adjustments)
26. [How to Choose the Right Payment Processor for Your Business - Acuity Scheduling](https://acuityscheduling.com/learn/how-to-choose-a-payment-processor)
27. [Choose a payment processor](https://help.acuityscheduling.com/hc/en-us/articles/16676914206477-Choose-a-payment-processor)
28. [Acuity Scheduling Pricing (2026): Plans, Costs & Fees](https://schedulingkit.com/pricing-guides/acuity-scheduling-pricing)
29. [Collect payment for appointments by charging a client’s card](https://help.acuityscheduling.com/hc/en-us/articles/47290551556237-Collect-payment-for-appointments-by-charging-a-client-s-card)
30. [Using overlapping appointments and double booking in Acuity Scheduling](https://help.acuityscheduling.com/hc/en-us/articles/16676952402957-Using-overlapping-appointments-and-double-booking-in-Acuity-Scheduling)
31. [Let clients book multiple spots for appointments and classes](https://help.acuityscheduling.com/hc/en-us/articles/47241733203725-Let-clients-book-multiple-spots-for-appointments-and-classes)
32. [Creating and editing group classes](https://help.acuityscheduling.com/hc/en-us/articles/16676883946253-Creating-and-editing-group-classes)
33. [Offer a waitlist](https://help.acuityscheduling.com/hc/en-us/articles/45351314004109-Offer-a-waitlist)
34. [Fill Canceled Slots With Waitlist Software - Acuity Scheduling](https://acuityscheduling.com/learn/fill-slots-with-waitlist-software)
35. [Does Acuity Scheduling Have a Waitlist? (Classes and Appointments in 2026)](https://www.aculio.com/blog/does-acuity-scheduling-have-a-waitlist)
36. [Acuity Scheduling Pricing: Plans, Fees and Real Costs](https://www.onethreadapp.com/blog/acuity-scheduling-pricing/)
37. [Acuity Scheduling Pricing 2026: Starter, Standard, Premium](https://cal.id/guides/acuity-scheduling-pricing)
38. [Acuity Scheduling Pricing 2026: Plans, Renewals & Real Cost](https://quillbooking.com/acuity-scheduling-pricing/)
39. [Acuity Scheduling pricing explained (2026)](https://bbook.app/acuity-scheduling-pricing/)
40. [Acuity Scheduling Pricing 2026: Starter vs Standard vs Premium, Cost per Calendar, and the API Catch](https://superdupr.com/blog/acuity-scheduling-pricing)
41. [Acuity Scheduling pricing in 2026: plans and yearly cost](https://sprintful.com/compare/acuity-pricing)
42. [Can no longer edit "fully paid" appointments - Business Services - Acuity Scheduling Forum](https://forum.acuityscheduling.com/topic/7445-can-no-longer-edit-fully-paid-appointments/)
43. [Using custom CSS, webhooks, and APIs](https://help.acuityscheduling.com/hc/en-us/articles/16676949253389-Using-custom-CSS-webhooks-and-APIs)
44. [OAuth2](https://developers.acuityscheduling.com/docs/oauth2)
45. [/availability/check-times](https://developers.acuityscheduling.com/reference/availability-check-times)
46. [Acuity Scheduling + V0 Integration](https://rapidevelopers.com/v0-integrations/acuity-scheduling)
47. [Lovable Acuity Scheduling Integration: API Guide](https://www.rapidevelopers.com/lovable-integration/acuity-scheduling)
48. [/certificates/check](https://developers.acuityscheduling.com/reference/get-certificates-check)
49. [Acuity Scheduling MCP Server for AI Agents](https://corsair.dev/integrations/acuityscheduling)
50. [/certificates](https://developers.acuityscheduling.com/reference/post-certificates)
51. [/products](https://developers.acuityscheduling.com/reference/get-products)
52. [/appointments/:id](https://developers.acuityscheduling.com/reference/put-appointments-id)
53. [AcuityScheduling](https://www.postman.com/api-evangelist/workspace/acuity-scheduling/documentation/35240-6d1e0a74-da97-491f-8c79-151aa3d740b8)
54. [feat(acuityscheduling): add Acuity Scheduling plugin by Corsair-ops · Pull Request #3224 · corsairdev/corsair · GitHub](https://github.com/corsairdev/corsair/pull/3224)
55. [Acuity Scheduling MCP server: tools, setup and limits](https://cogny.com/integrations/acuity-scheduling/tools)
56. [Webhooks](https://developers.acuityscheduling.com/docs/webhooks)
57. [Acuity Scheduling webhooks: events, payloads and signature verification](https://hookdeck.com/webhooks/acuity-scheduling)
58. [Set AI agent retry backoff with jitter before your next API outage - Startup Fortune](https://startupfortune.com/set-ai-agent-retry-backoff-with-jitter-before-your-next-api-outage)
59. [Set AI agent retry backoff with jitter before your next API outage — wpnews](https://wpnews.pro/news/set-ai-agent-retry-backoff-with-jitter-before-your-next-api-outage)
60. [Cloud-to-Cloud Integration Without Vendor Lock-in - DEV Community](https://dev.to/vitaly_bykov_dd10957baace/cloud-to-cloud-integration-without-vendor-lock-in-2fok)
61. [Why ticket sites make you wait on purpose: how a virtual waiting room works - DEV Community](https://dev.to/systemdesignsimple/why-ticket-sites-make-you-wait-on-purpose-how-a-virtual-waiting-room-works-2f3e)
62. [How virtual waiting rooms work: token buckets, queue position, and fair ordering](https://blog.crawlex.net/blog/how-virtual-waiting-rooms-work/)
63. [Cloudflare Waiting Room docs · Cloudflare Waiting Room docs](https://ts.cloudflare.community/waiting-room/)
64. [Stripe API reference](https://stripe.com/docs/api/idempotent_requests?lang=node&amp;javascript=false)
65. [stripe.com](https://stripe.com/docs/idempotency)
66. [Acuity Scheduling webhooks in production: duplicates, ordering, retries and timeouts](https://hookdeck.com/webhooks/acuity-scheduling/guide-duplicates-ordering-retries-timeouts)
