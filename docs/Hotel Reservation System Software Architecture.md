# Hotel Reservation System: Software Architecture

Draft based on the project proposal by AMM Amjad · 21 December 2026

## 1. Goals and constraints

Guests search, book and pay online. Staff run arrivals, stays, charges, check-outs and rates for one hotel.

| Driver | What the architecture does about it |
| --- | --- |
| A room is never sold twice (main quality) | Overlap constraint in the database, transactions, timed holds |
| Correct prices, refunds and bills (main quality) | One pricing module, stored price snapshots, verified payment results |
| Security | Role and ownership checks, no card data stored |
| Ease of use | Short mobile booking flow, fast front-desk screens |
| Small team | One application split into modules, one deployment |
| No offline mode in version 1 | Wi-Fi or mobile data is required |

## 2. System overview

The system is a three-tier modular monolith. A React app calls one Node.js/Express API, and PostgreSQL is reached only from the server side. A worker process, built from the same code, expires holds, marks no-shows and sends email. Stripe handles card payments.

*Diagram: One API connects guests, staff, data and Stripe (system architecture · web app, API, worker, data, services)*

## 3. Backend modules

Requests pass through Routes → Controllers → Services → Models (Prisma). Business rules live in services. A module uses another module through its service.

| Module | Responsibility | Main tables |
| --- | --- | --- |
| Auth | Registration, login, tokens, roles | Users, RefreshTokens |
| Users | Guest profiles, staff accounts | Users |
| Rooms | Room types, rooms, amenities, photos, cleaning status | RoomTypes, Rooms, Amenities, RoomPhotos |
| Pricing | Base, weekend and seasonal rates, taxes, refund rules | Rates |
| Availability | Search for free rooms | Reads Rooms, Bookings |
| Bookings | Holds, changes, cancellations, status history | Bookings, BookingStatusHistory |
| Payments | Stripe sessions, webhooks, desk payments, refunds | Payments, Refunds, WebhookEvents |
| Stays | Check-in, extra charges, final bill, check-out | Charges |
| Notifications | Email queue and in-app staff alerts | Notifications |
| Reports | Dashboard and reports (read only) | Reads across modules |

Audit logging is shared by all modules and writes to AuditLogs. `RefreshTokens` and `WebhookEvents` are additions to the proposal’s table list.

## 4. Data design and double-booking protection

The main chain is Room type → Room → Booking → Payment → Check-in → Extra charges → Check-out → Receipt.

A booking is tied to a specific room from the moment it is held. The database itself rejects overlapping active bookings:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE bookings ADD CONSTRAINT no_overlap
EXCLUDE USING gist (
  room_id WITH =,
  daterange(check_in, check_out, '[)') WITH &&
) WHERE (status IN ('HELD', 'CONFIRMED', 'CHECKED_IN'));
```

The `[)` range lets one guest check in on the day another checks out. Prisma’s schema cannot express this constraint, so add it as raw SQL in a migration.

- Before creating a hold, the same transaction expires any overdue hold on that room.
- If two guests choose one room, one insert succeeds and the other returns `409 Conflict`.
- The receptionist may move a booking to another room at check-in. The same constraint protects the move.
- Each booking stores its nightly prices and taxes, so later rate changes do not alter it.
- Money uses `NUMERIC(10,2)`. Stay dates are `DATE` values in the hotel’s local time.

## 5. Booking and payment

### Hold and payment flow

*Diagram: Only a signed Stripe result confirms a booking (hold and payment flow · 8 steps)*

Stripe Checkout cannot expire on its own in less than 30 minutes, so the 10-minute hold is enforced by this system: the worker calls Stripe’s expire-session endpoint when the hold runs out, then releases the room.

- Only the signed webhook confirms a booking. The browser’s return page does not.
- Each Stripe event ID is stored once, so a repeated webhook has no effect.
- If payment arrives after the hold has expired, rebook the room if it is still free. Otherwise refund in full and tell the guest.

### Status life cycle

*Diagram: Every booking has exactly one status (booking status life cycle · 7 states)*

The service layer rejects any other change, and every change is stored in BookingStatusHistory with the time and user.

## 6. Changes, check-out and background jobs

- **Cancel:** the API returns a refund quote. The guest confirms, and the server recalculates before refunding.
- **Change:** availability and price are checked again in one transaction. The difference is charged or refunded.
- **Walk-in and phone:** the receptionist creates the booking and records the desk payment, which confirms it.
- **Check-out:** balance = room charges + taxes + extra charges − net amount paid. Check-out is blocked until it is zero.

| Job | Runs | Action |
| --- | --- | --- |
| Hold expiry | Every minute | Expire the Stripe session, release the room |
| Email outbox | Every minute | Send queued email, retry failures |
| Reminders | Daily | Email guests arriving soon |
| No-show | Daily after the cut-off | Mark no-show, apply the fee |

Emails are queued in the same transaction as the status change, so none is lost if the email provider is down.

## 7. API design

JSON over HTTPS under `/api/v1`, validated with Zod and documented with Swagger.

| Endpoint | Purpose | Roles |
| --- | --- | --- |
| `POST /auth/register`, `/auth/login`, `/auth/refresh` | Accounts and tokens | All |
| `GET /availability` | Free rooms and total prices | Public |
| `POST /bookings` | Create a hold | Guest, Receptionist |
| `POST /bookings/{id}/checkout-session` | Start payment | Guest (own) |
| `GET /bookings/{id}/refund-quote` | Show the refund | Guest (own), Receptionist |
| `POST /bookings/{id}/cancel` | Cancel | Guest (own), Receptionist |
| `PATCH /bookings/{id}` | Change a booking | Guest (own), Receptionist |
| `POST /bookings/{id}/check-in` | Check in | Receptionist |
| `POST /bookings/{id}/charges` | Add an extra charge | Receptionist |
| `POST /bookings/{id}/payments` | Record a desk payment | Receptionist |
| `POST /bookings/{id}/check-out` | Close the stay | Receptionist |
| `PATCH /rooms/{id}/status` | Mark cleaned | Receptionist |
| `POST /webhooks/stripe` | Payment result | Stripe signature |
| `/admin/rooms`, `/admin/rates`, `/admin/staff` | Setup | Admin |
| `GET /reports/{type}` | Reports | Admin |

## 8. Security

- Short-lived access tokens are held in memory. Refresh tokens sit in secure, HTTP-only cookies and are rotated.
- Every endpoint checks the role, and guest endpoints also check ownership.
- Passwords are hashed with Argon2. Login and search are rate limited.
- Card details stay with Stripe.
- Price changes, status changes, payments and refunds are written to an append-only audit log.

## 9. Deployment and operations

Docker Compose on a cloud server runs a reverse proxy (HTTPS and the React build), the API, the worker, PostgreSQL and the monitoring tools. Only the proxy is public. Room photos go to file storage.

- **Delivery:** GitHub Actions runs Jest, Supertest and Playwright, builds images, applies migrations and deploys.
- **Testing priority:** concurrent bookings for one room, repeated and late webhooks, every rate and refund rule.
- **Monitoring:** Prometheus, Grafana and Loki. Alert on failed payments, webhook errors and a stopped worker.
- **Backups:** daily database backups kept off the server, with a restore test before launch.

One server is a single point of failure. It is acceptable for a first version if backups and restore are proven.

## 10. Points to settle before building

- **Cancellation:** the proposal gives a 48-hour free window but no penalty amount.
- **No-show:** set the fee and the cut-off time.
- **Booking changes:** decide whether the cancellation penalty applies when dates are shortened.
- **Room choice:** this draft assigns a room at hold time. Booking by room type only would need a different availability design.
