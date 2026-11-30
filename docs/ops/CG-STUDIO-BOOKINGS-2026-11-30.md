# CG Studios: internal booking calendar

The Studio bookings tab sits beside the existing Company calendar. Think of
the studio as one room, not a crew member. A room-only booking can coexist
with a field shoot. Lighting setup and a CG-run shoot require an explicit
crew availability check; this release does not assign staff or write Outlook.
No studio event enters the client publishing schedule.

Managers set recurring hours per weekday, then book one to three whole hours
for studio only, studio plus lighting setup, or a CG shoot. The confirmed internal default is 08:00–20:00 SAST Monday through Sunday.
Managers can adjust or close each weekday. Prices are not configured. Two room bookings cannot
overlap; an adjacent booking is allowed. Exact Christmas operational holds
are protected and still managed in the existing seasonal tracker. Closing
weekday availability does not cancel existing bookings.

Only active managers/admins can write or read customer names and telephone
numbers. Active staff see occupancy without identity; clients and anonymous
users get nothing. No payment field, file upload, customer message, direct
table access or public booking URL. Cancellation releases the time without
erasing its internal audit record. The existing public Wix booking checkout
stays in place. Do not advertise open hours across both systems until an
authoritative booking/closure import or coordinated single source is verified.

Local checks:
- Production TypeScript/Vite build and scoped lint.
- Node slot tests plus Company Calendar regression tests.
- Disposable PostgreSQL-compatible PGlite migration and RPC acceptance:
  tenant/role walls, inactive denial, repeating hours, strict overlap,
  adjacency, Christmas hold, idempotency, crew acknowledgment, cancellation.
- Browser fixture against synthetic RPCs at 375 px and 1440 px; no production
  session, booking, or provider credential in the fixture.

Release boundaries: review exact code/database diff and existing #712 calendar
changes; run current full-database migration/role acceptance; approve the
exact migration and a prebuilt hosted candidate under #679; test the company
admin/staff views on phone and preserve rollback. Before a website link, choose
a single studio availability authority, reconcile current Wix reservations,
approve service rates/rules and decide how to verify payments privately.
This increment does not enable public intake, payment, site migration or any
production configuration change.

## Pricing direction, not prices

Weekday room-only rentals from 08:00 to 17:00 get a premium because the
team normally uses the studio then. Keep the quote for CG-assisted work
separate; it need not carry the same daytime room-only premium. Weekday
evenings from 17:00 to 20:00 have a separate rate band. Saturday has its
own band and Sunday carries the highest weekend premium. No rand amounts
are approved. Decide how to quote a booking spanning 17:00 before enabling
public prices or collecting payments. These regular hours do not extend
the seasonal Christmas offer.
