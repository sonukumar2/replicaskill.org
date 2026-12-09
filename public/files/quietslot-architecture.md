# Architecture: Quietslot (a rebuild of the core features of the scheduling app in `recon.md`)

Purpose: a learning walkthrough. Runs on one laptop at `http://localhost:3000`, never deployed.
No external or paid service is called at any point in this build.

UI text rule: every label, heading and email line in Quietslot is written fresh. No name, logo, copy
or colours from the original. Screen IDs (S01 to S24) and flow IDs (F01 to F10) refer to `recon.md`.

## Stack

| layer | choice | why |
| --- | --- | --- |
| web | Next.js (App Router) + TypeScript, Node runtime only | Your stack. Server components render pages, server actions take form posts, so there is no separate API server |
| styling | Tailwind, tokens from `/replica-design` | Your stack. The tokens come next, so the slice uses plain Tailwind defaults |
| database | SQLite file `data/quietslot.db` through `node:sqlite` (`DatabaseSync`), Node >= 22.13 | Built into Node: no native module and no server. One file you can open, copy or delete |
| migrations | `migrations/0001_init.sql` (= `replica/schema.sql`), applied by a 30-line runner using `PRAGMA user_version` | No migration tool or extra table. The runner applies each file above the current version in a transaction |
| data access | Raw SQL in `lib/data/*.ts`, one module per table group, every function takes `userId` | No ORM to learn alongside the domain. The SQL stays visible, which suits a walkthrough |
| validation | zod (pure JS) | One schema per action input, so form errors and types come from the same place |
| dates | Luxon (pure JS) | Clear IANA-zone arithmetic with defined DST-gap behaviour. Node 22 has no `Temporal` |
| auth | Email + password. Hash with `crypto.scrypt`, session token in an httpOnly cookie, SHA-256 of the token in `sessions` | Built into Node. Each piece is small enough to read in one sitting |
| payments | None in this build. Plan: L2 below, with a fake local checkout | Out of scope |
| email | `outbox_emails` table, written in the same transaction as the change. Read at `/dev/outbox` | Nothing leaves the laptop, and every email the app would have sent can be inspected |
| jobs | None in M1 to M3. M4 adds `npm run worker`, a Node script that loops every 60 s | Reminders are a could-have. A loop on the laptop is enough |
| tests | Vitest for `lib/slots` and `lib/data`, each test on a fresh `:memory:` database | The slot engine is where the bugs will be |
| hosting | `npm run dev` on the laptop | Never deployed |

One process, one database file, one connection. No microservices.

### Layout

```
app/
  (auth)/signup, (auth)/login
  (app)/event-types, (app)/availability, (app)/bookings, (app)/settings, onboarding   <- signed in
  [username]/page.tsx, [username]/[slug]/page.tsx                                     <- public
  booking/[uid], reschedule/[uid], dev/outbox, api/slots, api/bookings/[uid]/ics
lib/
  db/index.ts        one DatabaseSync, cached on globalThis; the pragmas; tx(fn)
  db/migrate.ts      runs migrations/*.sql against PRAGMA user_version
  auth.ts            hash/verify, createSession, requireUser() (reads the cookie, then a DB lookup)
  slots.ts           pure function: rules + overrides + bookings + settings + now -> slots
  data/*.ts          every SQL statement lives here
  email/*.ts         template functions -> { subject, text, ics }
migrations/0001_init.sql
```

## Schema

Tables: **9**: `users`, `sessions`, `schedules`, `availability_rules`, `date_overrides`,
`event_types`, `booking_questions`, `bookings`, `outbox_emails`. Full SQL: `replica/schema.sql`.

Access rules: **one authorisation check per query in the data layer.** SQLite has no row level
security. Rules:

- Every `lib/data` function that reads or writes host data takes `userId` from `requireUser()` and
  puts `where user_id = ?` (or `host_id = ?`) in the SQL. `user_id` is never read from a form.
- Child tables (`availability_rules`, `date_overrides`) use a composite FK `(schedule_id, user_id)`,
  so a row cannot point at another user's schedule.
- Public reads (booking page, profile) go through separate `lib/data/public.ts` functions. They
  select only public columns and skip `hidden` event types on the profile.
- A guest holds no account. The booking `uid` (128 random bits) is their capability for view,
  cancel and reschedule. The internal `id` never appears in a URL.

Key design decisions, with the SQLite version of each Postgres rule:

| rule | how it is done here |
| --- | --- |
| uuid ids | `id text primary key`, `crypto.randomUUID()` in the data layer |
| times in UTC | text `YYYY-MM-DDTHH:MM:SS.sssZ`, enforced by a `glob` check on booking times. Fixed width, so string comparison = time comparison |
| weekly hours | integer minutes since local midnight in the schedule's zone (`540`-`1020` = 9 to 5), one row per range per weekday |
| jsonb | `text check (json_valid(...))` |
| enums | `check (status in (...))` |
| updated_at | one `after update` trigger per table |
| no double booking | `before insert/update` triggers raise `slot_taken` when two live bookings (`accepted`, `pending`) of one host overlap. A partial unique index on `(host_id, start_at)` is the backstop |
| one default schedule | partial unique index `on schedules (user_id) where is_default = 1` |
| reschedule chain | the new row's `rescheduled_from_id` points at the old one. The old row gets `status = 'rescheduled'`. A unique index means each booking is replaced at most once. "Rescheduled to" is the reverse lookup, so there is only one link to keep consistent |
| on delete | user -> everything **cascade** (account deletion erases all). Schedule -> event_types.schedule_id **set null** (falls back to the default). Event type -> bookings **set null** (the booking keeps its snapshot of title, length and location, because the guest still has a meeting) |
| money | none in this build. L2 uses integer cents plus `currency` |

## API

Server actions are `POST` (Next.js server actions, with the framework's own origin check). Pages are
server components (`GET`). "host" means `requireUser()` passes. "guest(uid)" means anyone holding the
booking's uid. Every action validates input with zod and returns `{ ok: true, ... } | { ok: false, fieldErrors }`.

### F01: sign up, log in, onboarding

| method path | does | who | input | output | flow |
| --- | --- | --- | --- | --- | --- |
| GET `/signup` | sign-up form (S01) | public | | page | F01 |
| POST action `signUp` | creates the user, a default schedule (Mon-Fri 9-5 in the browser's zone), one starter event type (30 min) and a session | public | email, password (>= 8), username, timeZone (hidden field, from `Intl`) | redirect `/onboarding` or fieldErrors (email or username taken, reserved username) | F01 |
| GET `/login` | log-in form (not in recon, needed for a local app) | public | | page | F01 |
| POST action `logIn` | verifies the scrypt hash, new session, cookie | public | email, password | redirect `/event-types` or one generic error | F01 |
| POST action `logOut` | deletes the session row, clears the cookie | host | | redirect `/login` | |
| GET `/onboarding` | name, username, time zone with a live preview of the public URL (S02, steps 2 only) | host | | page | F01 |
| POST action `completeOnboarding` | saves the profile, sets `onboarded = 1` | host | name, username, timeZone | redirect `/event-types` | F01 |
| GET `/settings/profile` | S15 | host | | page | |
| POST action `updateProfile` | name, username, bio, time zone, 12/24h | host | those fields | ok or fieldErrors | |

### F02 and F03: availability

| method path | does | who | input | output | flow |
| --- | --- | --- | --- | --- | --- |
| GET `/availability` | schedule list with default badge (S07) | host | | page | F02 |
| POST action `createSchedule` | new schedule with Mon-Fri 9-5 | host | name | redirect `/availability/:id` | F02 |
| GET `/availability/[id]` | weekly editor and overrides (S08, S09) | host (owner) | | page or 404 | F02 |
| POST action `updateSchedule` | replaces all rules of the schedule in one transaction. Rejects overlapping or reversed ranges | host (owner) | id, name, timeZone, rules[] {day, start, end} | ok or fieldErrors per day | F02 |
| POST action `setDefaultSchedule` | clears the old default, sets the new one (one transaction) | host (owner) | id | ok | F02 |
| POST action `deleteSchedule` | deletes. Refuses the default schedule | host (owner) | id | ok or error | F02 |
| POST action `saveDateOverride` | replaces the overrides for the given dates | host (owner) | scheduleId, dates[], ranges[] or allDayOff | ok or fieldErrors | F03 |
| POST action `deleteDateOverride` | removes one date's overrides | host (owner) | scheduleId, date | ok | F03 |

### F04: event types

| method path | does | who | input | output | flow |
| --- | --- | --- | --- | --- | --- |
| GET `/event-types` | list with copy-link (S03) and a create dialog (S04) | host | | page | F04 |
| POST action `createEventType` | creates one. Slug derived from the title unless given | host | title, slug, lengthMinutes, description | redirect `/event-types/:id` or fieldErrors (slug taken) | F04 |
| GET `/event-types/[id]` | editor (S05): Setup, then Availability, Limits, Booking form, Policies tabs as milestones add them | host (owner) | | page or 404 | F04 |
| POST action `updateEventType` | saves the settings in the tabs | host (owner) | id + fields | ok or fieldErrors | F04 |
| POST action `setEventTypeHidden` | toggles hidden | host (owner) | id, hidden | ok | F04 |
| POST action `deleteEventType` | deletes. Existing bookings keep their snapshot | host (owner) | id | ok | F04 |
| POST action `saveBookingQuestion` | adds or edits one question (S06) | host (owner) | eventTypeId, question | ok or fieldErrors (slug taken) | F04 |
| POST action `deleteBookingQuestion` | removes one | host (owner) | id | ok | F04 |

### F05 to F07: the guest side

| method path | does | who | input | output | flow |
| --- | --- | --- | --- | --- | --- |
| GET `/[username]` | public profile with non-hidden event types (S17) | public | | page or 404 (S23) | F05 |
| GET `/[username]/[slug]` | booker (S18, S19). `?date=YYYY-MM-DD&slot=<iso>` drives the steps | public | `tz`, `month`, `date`, `slot` query | page or 404 | F05 |
| GET `/api/slots` | available slots for a range, grouped by date in the guest's zone | public | eventTypeId, from, to (dates), tz, rescheduleUid? | `{ slots: { "2026-12-10": ["2026-12-10T14:00:00.000Z", ...] } }` | F05, F06 |
| POST action `createBooking` | re-checks the slot with the slot engine, inserts the booking and its outbox emails in one `BEGIN IMMEDIATE` transaction | public | eventTypeId, start (UTC iso), name, email, notes, responses, guestTimeZone, requestKey | redirect `/booking/:uid`, or `slot_taken` (S19 error state) or fieldErrors | F05 |
| GET `/booking/[uid]` | confirmation and status (S20). `?cancel=1` shows the cancel form (S21) | guest(uid) or host (owner) | | page or 404 | F05, F07 |
| GET `/api/bookings/[uid]/ics` | `.ics` download | guest(uid) or host | | `text/calendar` | F05 |
| POST action `cancelBookingAsGuest` | sets cancelled. Writes emails to both sides | guest(uid) | uid, reason? | redirect `/booking/:uid` | F07 |
| GET `/reschedule/[uid]` | the booker in reschedule mode, with a banner showing the old time (S22) | guest(uid) | | page, or the S20 page if the booking is cancelled or past | F06 |
| POST action `rescheduleBooking` | one transaction: old row -> `rescheduled`, insert the new row with `rescheduled_from_id`, emails. A pending booking stays pending | guest(uid) or host (owner) | uid, start, reason?, requestKey | redirect `/booking/:newUid` or `slot_taken` | F06, F08 |

### F08 and F09: the host's bookings

| method path | does | who | input | output | flow |
| --- | --- | --- | --- | --- | --- |
| GET `/bookings/[tab]` | tabs `upcoming`, `unconfirmed`, `past`, `cancelled` (S10). `?uid=` opens the details sheet (S11) | host | tab, uid? | page | F08 |
| POST action `cancelBookingAsHost` | cancels and emails the guest (S12) | host (owner) | id, reason? | ok | F08 |
| POST action `confirmBooking` | pending -> accepted. The overlap trigger still applies | host (owner) | id | ok or `slot_taken` | F09 |
| POST action `rejectBooking` | pending -> rejected, emails the guest | host (owner) | id, reason? | ok | F09 |
| POST action `requestReschedule` | cancels and emails the guest a link to the booker | host (owner) | id, reason? | ok | F08 |

The host's own "reschedule booking" is `rescheduleBooking` with a session instead of a uid.

### Dev only

| method path | does | who | input | output | flow |
| --- | --- | --- | --- | --- | --- |
| GET `/dev/outbox` | every outbox email, newest first, body and `.ics` (S24) | anyone on localhost. Returns 404 unless `NODE_ENV !== 'production'` | | page | all |
| POST action `markOutboxRead` | sets status read | same | id | ok | |

**Count:** 14 pages, 26 server actions, 2 route handlers.

**Webhooks in:** none. **Webhooks out:** none. (L1 and L2 below would add them.)

**Jobs:** none until M4. Then `npm run worker` (`scripts/worker.ts`) loops every 60 s and writes
`reminder_guest` outbox rows for bookings starting within 24 h. The dedupe key is
`<booking_id>:reminder_guest`, so a restart or a double tick is safe. Expired sessions are deleted
when someone logs in (`delete from sessions where expires_at < now`). No job is needed for that.

### The slot engine (`lib/slots.ts`)

A pure function with no I/O, so every case is a unit test:

```
computeSlots({ schedule: {timeZone, rules, overrides}, eventType: {length, buffers, notice, windowDays},
               busy: [{start, end}], range: {from, to}, guestTimeZone, now }) -> Record<guestDate, isoUtc[]>
```

1. For each local date in the range, in the **schedule's** zone (pad one day each side), take the
   overrides for that date if there are any, otherwise the weekday's rules.
2. Walk each range from its start in steps of the length (M4: the slot interval), building wall-clock
   times with Luxon in the schedule's zone, then converting to UTC. Drop a time that does not
   round-trip, because it fell in a DST gap.
3. Drop a slot if `start < now + notice`, if it is past the booking window, or if
   `[start - before, end + after]` overlaps a busy interval.
4. Group what is left by the date in the **guest's** zone and clip to the requested range.

`busy` = the host's live bookings in the range, across **all** event types, minus the booking being
rescheduled.

## The parts that bite

- **Time zones and DST:** availability is wall-clock time in the schedule's zone. Bookings are UTC
  instants. The guest sees their own zone. These are three different "days", so a slot at 23:30 for
  the host can be tomorrow for the guest. Pad the query by a day each side and regroup. Test DST
  weeks in both directions: US 2026-03-08 and 2026-11-01 (`America/New_York`), EU 2026-03-29 and
  2026-10-25 (`Europe/London`). Also test a zone with a 30-minute offset (`Asia/Kolkata`) and one
  far east (`Pacific/Auckland`). Validate every zone string against `Intl.supportedValuesOf('timeZone')`.
- **Idempotency:** the booker renders a `requestKey` (uuid) into the form. `bookings.request_key` is
  unique, so a double-click or a retry returns the existing booking instead of a second one. Outbox
  rows use `insert ... on conflict (dedupe_key) do nothing`. They are written in the same transaction
  as the booking, so an email exists if and only if its booking does.
- **Races:** two guests submitting the same slot. `createBooking` runs `BEGIN IMMEDIATE` (takes the
  write lock at once), re-runs the slot check with buffers, then inserts. The overlap trigger is the
  last line, even if the app check has a bug. Map SQLite's `slot_taken` error to the S19 "that time was
  just taken" state and refetch slots. Prove it in M1 with two tabs.
- **Transactions must be synchronous:** there is one shared `DatabaseSync` connection per process. If
  an async server action `await`s between `BEGIN` and `COMMIT`, another request's statements run
  *inside* that transaction. `tx(fn)` in `lib/db` takes only a synchronous `fn`. Validate and fetch
  first, then do the whole transaction in one synchronous call.
- **`node:sqlite` inside Next.js:** load it with `process.getBuiltinModule('node:sqlite')` in
  `lib/db/index.ts` so the bundler never tries to resolve it (if you prefer `import`, add it to
  `serverExternalPackages`). Never import `lib/db` from `middleware.ts` or any `runtime = 'edge'`
  file. Middleware only checks that the cookie exists and redirects. The real session check is
  `requireUser()` in each page and action. Cache the connection on `globalThis`, or dev hot reload
  opens a new one on every edit. Run `pragma foreign_keys = on` on every connection: SQLite leaves
  FKs off by default, and then every `on delete` rule silently does nothing.
- **Reschedule ordering:** mark the old booking `rescheduled` **before** inserting the new one, in the
  same transaction. Otherwise moving a meeting by 15 minutes collides with itself in the overlap
  trigger. The slot engine also excludes the old booking (`rescheduleUid`).
- **Route collisions:** `/[username]` sits at the root, so reserve every top-level segment
  (`signup`, `login`, `onboarding`, `event-types`, `availability`, `bookings`, `settings`, `booking`,
  `reschedule`, `api`, `dev`, `_next`, `favicon.ico`) in the username check.
- **Guest links are capabilities:** anyone with `/booking/<uid>` can cancel. That is the trade-off
  for guests without accounts. Use 16 random bytes (`crypto.randomBytes(16).toString('base64url')`),
  never the internal id, and return 404 (not 403) for unknown uids.
- **Multi-tenancy:** one table of users, separated by `user_id` in every query and by the composite
  FKs. Add a test that logs in as user B and calls each host action with user A's ids. Every call
  should 404.
- **GDPR deletion:** deleting a user cascades to everything they own. Guests have no account. Their
  data is in `bookings` and `outbox_emails`, findable by `guest_email` (indexed) if someone asks.
- **Rate limits, file sizes, search, realtime, offline, deliverability:** they do not apply on one
  laptop. There are no uploads (avatars are initials), no full-text search (bookings are filtered in
  SQL), no realtime (a conflict is caught on submit), no email delivery (outbox). Each would matter
  only if this were ever deployed.

## Build order

Every milestone runs `npm run dev`, `npm test` and the "done when" check before moving on.

### M1. Vertical slice (one session, ugly on purpose)

Goal: a host signs up and gets a link, a guest books it, and the host sees the booking. That proves
Next.js + `node:sqlite` + the slot engine + the overlap trigger work together.

- **Screens:** S01 sign up (plus a bare `/login`); S03 event types as a plain list with an inline
  "new" form instead of the S04 dialog; S18 + S19 as one server-rendered page listing the next
  7 days of slots in the guest's zone (a small client component adds `?tz=` from `Intl` on first
  load), then the form with name, email and notes; S20 confirmation; S10 as one "upcoming" list;
  `/dev/outbox`.
- **Tables used:** `users`, `sessions`, `schedules`, `availability_rules`, `event_types`,
  `bookings`, `outbox_emails` (the whole `schema.sql` is applied, and the other two wait).
- **Routes:** `signUp`, `logIn`, `logOut`, `createEventType`, `createBooking`; pages `/signup`,
  `/login`, `/event-types`, `/[username]/[slug]`, `/booking/[uid]`, `/bookings/upcoming`, `/dev/outbox`.
- **Slot engine:** weekly rules + existing bookings + `now` only (no overrides, buffers, notice or
  window yet), with the DST tests from day one.
- **Not in M1:** onboarding, the availability editor (the Mon-Fri 9-5 default is enough), cancel,
  reschedule, the month calendar, styling.
- **Done when:** sign up -> copy the link -> book it in a private window with a different `tz` ->
  the booking shows in the host's list at the right local time -> two outbox emails exist -> the same
  slot submitted from a second tab gets "slot taken" -> `npm test` is green, including the DST weeks.

### M2. Must-haves (the rest of the 22 "must" rows)

- **Onboarding (F01):** S02 reduced to step 2 (name, username, time zone with preview). S16 app shell
  with the sidebar.
- **Availability (F02):** S07 (one default schedule), S08 weekly editor with several ranges per day,
  time zone select, overlap errors. Action `updateSchedule`.
- **Event types (F04):** S04 dialog, S05 Setup tab (title, slug, description, length, location:
  address or meeting link), copy-link. Actions `updateEventType`, `deleteEventType`.
- **Booking page (F05):** S18 month calendar + slot list + time zone selector, backed by `GET /api/slots`.
  S19 validation and the slot-taken state. S23 not found.
- **Guest changes (F06, F07):** S21 cancel with reason, S22 reschedule. Actions
  `cancelBookingAsGuest`, `rescheduleBooking`.
- **Host bookings (F08):** S10 tabs Upcoming / Past / Cancelled, S12 cancel dialog. Action
  `cancelBookingAsHost`.
- **Emails (S24):** booked (host + guest) with reschedule and cancel links. The cancelled and
  rescheduled emails are a "should", but they are one template each on top of these actions, so they
  ship here.
- Tables: all of M1 plus nothing new.

### M3. Should-haves (except calendar sync, which moves to L1)

- **M3a, availability and limits:** S07 several schedules with a default (`createSchedule`,
  `setDefaultSchedule`, `deleteSchedule`); S09 date overrides (`saveDateOverride`,
  `deleteDateOverride`, table `date_overrides`); copy times to other days (client-side in S08); S05
  Availability tab (pick a schedule) and Limits tab (buffers, minimum notice, booking window);
  hidden toggle; S17 public profile.
- **M3b, the booking workflow:** requires confirmation, with the Unconfirmed tab and
  `confirmBooking` / `rejectBooking` (F09); host reschedule; `requestReschedule`; S11 details sheet;
  S05 Booking form tab + S06 question editor (table `booking_questions`, `responses` JSON);
  `.ics` route + add-to-calendar links (Google and Outlook web links are plain URLs, not API calls);
  the request, accepted and rejected emails.

### M4. Could-haves

Multiple durations; slot interval separate from length; booking limits per day, week or month;
disable cancelling or rescheduling per event type (also hides the email links); 12/24h toggle; week
and column booker layouts; bookings filters with date presets; mark no-show; email reminders with
`npm run worker`. Each one that needs columns gets its own migration (`0002_...sql`).
Seats and recurring come last. Seats replace the overlap trigger with a seat count per slot,
and recurring adds a `recurring_group_id` plus up to 32 rows created in one transaction.
Private single-use links add a `private_links` table (hash, uses left, expires at).

### M5. Fixes from replica-entrepreneur

Empty until `/replica-entrepreneur` has run. Its findings get added here as their own milestone.

### Later milestones (out of scope for this build, planned only)

Each of these needs an outside service in the original. On this laptop-only build, each would start
as a local adapter behind an interface, so the real provider could only be added if you ever lift
the no-external-services rule.

- **L1. Calendar sync (F10, S13).** A `BusyTimesSource` interface feeding the `busy` input of
  `computeSlots`. First adapter: a local `.ics` file the host uploads or points at on disk. Tables:
  `calendar_sources` (user_id, kind, path, check_conflicts), `busy_cache` (source_id, start_at,
  end_at, fetched_at). A real Google or CalDAV adapter (OAuth, token refresh, write-back, a
  `booking_references` table for external event ids) only if the rule is lifted.
- **L2. Payments.** `event_types.price_cents integer`, `currency text check (length(currency) = 3)`,
  a `payments` table (booking_id, amount_cents, currency, status, provider_ref unique) and a
  booking status `awaiting_payment` that holds the slot for 15 minutes. Start with a fake local
  checkout page that marks the payment paid. A real provider's webhook would need an idempotent
  handler keyed on its event id.
- **L3. Teams.** `teams`, `memberships` (team_id, user_id, role check in ('owner','admin','member')),
  `event_types.team_id` (with a check that exactly one of user_id or team_id is set), and per-host
  overlap still enforced per `host_id`. Round-robin and collective scheduling become a merge of
  several hosts' slot sets. Access rules move from `user_id = ?` to "is a member of the team".
- **L4. Marketplace / apps.** An `installed_apps` table (user_id, app_key, config JSON) and a local
  registry of adapters (L1's calendar sources, a meeting-link generator). No partner integrations.

## Summary

- **Stack:** Next.js App Router + TypeScript + Tailwind, SQLite via `node:sqlite`, raw SQL, scrypt +
  cookie sessions, a local email outbox. Everything runs on one laptop.
- **Tables:** 9. **Routes:** 14 pages, 26 server actions, 2 route handlers.
- **Riskiest parts:** (1) the slot engine across three time zones and DST; (2) double booking and
  reschedule ordering, which depend on the trigger plus synchronous `BEGIN IMMEDIATE` transactions;
  (3) running `node:sqlite` inside Next.js (bundler resolution, no Edge runtime, one cached
  connection, `foreign_keys` on).
- **Next step:** `/replica-design`.
