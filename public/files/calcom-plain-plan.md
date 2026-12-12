# Scheduling app: build plan (Cal.com-style, core loop only)

Researched 2026-12-11 from Cal.com's public help centre, API v2 reference, pricing page, FAQ and blog. No source code was read. Where something is my own design choice or inference rather than documented behaviour, it is marked **(inferred)**.

## 1. Scope

**In:** one host sets availability and an event type, shares a link, and a guest books, reschedules or cancels. Web only.

**Out (for now):** teams (round-robin, collective, managed), payments, calendar sync (Google/Outlook), video integrations, workflows/SMS, routing forms, recurring events, seats, organisations, embeds, public API.

Cal.com's free "Individuals" plan already covers this whole loop: unlimited links, availability rules, time zone detection, conflict checks, cancel/reschedule by host or guest, booking questions, requires-confirmation, buffers, minimum notice, limits. Teams features sit behind the paid tiers. So "free plan, one user, no integrations" is a good definition of core.

## 2. Vocabulary

| Term | Meaning |
|---|---|
| Host / organizer | The account owner whose time is booked. |
| Guest / attendee / booker | The person who books. Needs no account. |
| Event type | A bookable template: title, slug, duration, location, rules. Cal.com's help centre now calls these **Links**. |
| Schedule | A named set of weekly hours plus date overrides, in one time zone. A user can have many; one is the default. |
| Date override | Different hours (or "unavailable all day") on a specific date. |
| Slot | A computed bookable start time. Never stored. |
| Booking | A guest's reservation of a slot for an event type. |

## 3. Screens

### Host (signed in)

1. **Sign up / log in.** Pick a username, which becomes the public URL `/{username}`. Set your time zone.
2. **Event types list** (home). Each row has title, duration, URL, a hidden toggle, copy link, preview, duplicate and delete. A "+ New" button opens a dialog asking for title, slug (auto from title) and duration.
3. **Event type editor.** Cal.com uses tabs. Current help pages name them roughly as follows:
   - **Basics:** title, description, slug, duration (optionally several durations with a default), location(s).
   - **Availability:** which schedule to use (defaults to the default schedule).
   - **Limits & buffers:** buffer before/after, minimum notice, slot interval, booking frequency limits (per day/week/month/year), limit future bookings (rolling N calendar/business days, or a fixed date range).
   - **Booking form / Advanced:** booking questions; requires confirmation; disable cancelling; disable rescheduling; hide from profile; success redirect URL.
   - **Appearance:** lock time zone on booking page; default layout (month/week/column).
4. **Availability list.** Lists schedules, one marked "Default", with a "New" button.
5. **Schedule editor.**
   - Weekly hours: a toggle per day ("Unavailable" when off), one or more start–end ranges per day, add/remove range, and "Copy times to…" other days.
   - **Date overrides:** "Add an override", pick date(s), then either set "Which hours are you free?" or "Mark unavailable (All day)". Past overrides drop off.
   - Time zone picker. "Set as default". New schedules start Mon–Fri 09:00–17:00.
6. **Bookings list.** Tabs: **Upcoming, Unconfirmed, Past, Canceled** (Cal.com also has Recurring). Each row shows time, guest, event type and status. The action menu has Reschedule booking, Request reschedule, Edit location, Cancel (with optional reason), and Confirm/Reject for unconfirmed bookings. Actions that don't apply are disabled. Past, cancelled and rejected bookings can't be edited.
7. **Booking detail.** Guest info and their time zone, answers to questions, and a history (created, rescheduled from/to, cancelled by and reason).
8. **Settings.** Profile (name, username, avatar, bio, time zone, 12/24h, week start) and out-of-office date ranges.

### Guest (public, no account)

9. **Profile page** `/{username}`: name, avatar, bio, and a list of non-hidden event types.
10. **Booking page** `/{username}/{slug}`. This is the most important screen.
    - Left: event details (host, title, duration, location, description) and a **time zone selector**, auto-detected from the browser and remembered.
    - Middle: a month calendar where days with slots are highlighted.
    - Right: the selected day's slots, with a 12h/24h toggle.
    - Duration chips if the event offers several durations.
    - A "Requires confirmation" label when relevant.
    - Cal.com also offers week and column layouts. Month view is the default and is enough.
11. **Booking form:** name, email, guests, notes and custom questions, plus a summary of the chosen time and a Confirm button. Back returns to the time picker.
12. **Booking success page** `/booking/{uid}`: "This meeting is scheduled" (or "Booking submitted, awaiting confirmation"), with what/when/where/who, add-to-calendar links, and **Reschedule** and **Cancel** links. **(Layout inferred; Cal.com documents the success state and redirect, not the visuals.)**
13. **Reschedule:** the same booking page in reschedule mode (`/{username}/{slug}?rescheduleUid={uid}`). It shows the original time, excludes the booking's own slot from conflicts, and accepts an optional reason.
14. **Cancel:** shown on the booking page, `/booking/{uid}?cancel=true`. It asks for an optional reason and then shows a "cancelled" confirmation with a link to book again **(inferred)**.

Guests reach screens 12–14 from links in the confirmation email. Possession of the unguessable booking `uid` is the credential.

## 4. User flows

### A. Host setup
1. Sign up, choose a username, set a time zone. A default schedule "Working hours" (Mon–Fri 9–5, host TZ) is created.
2. Create an event type, e.g. "30 min intro". The defaults are the default schedule, no buffers, no minimum notice and instant confirmation **(defaults inferred; Cal.com does not document them)**.
3. Copy the link `/{username}/30min` and share it.

### B. Guest books
1. Open the link. The browser time zone is detected.
2. The client asks the server for slots for the visible month: `GET /api/slots?eventTypeId&start&end&timeZone&duration`.
3. Pick a day, then a time, then fill the form and submit.
4. The server **re-validates** that the slot is still free and inside the rules, then creates the booking with status `accepted`, or `pending` if confirmation is required.
5. Redirect to the success page, or to the event's success redirect URL. Emails go to guest and host with an `.ics` attachment and reschedule/cancel links.

### C. Host confirms (only if "requires confirmation")
- The booking sits in **Unconfirmed**. **Confirm** sets it to `accepted` and sends the confirmation. **Reject** sets it to `rejected` and emails the guest, with an optional reason.
- Options: always require confirmation, or only when booked with less than X notice. You also decide whether pending bookings still block the slot (Cal.com offers this toggle).

### D. Guest reschedules
1. Click "Reschedule" in the email. The booking page opens in reschedule mode.
2. Pick a new slot; the old booking's time doesn't count as busy. Add an optional reason.
3. The server creates a **new booking** with `rescheduledFromUid = old.uid` and marks the old one `cancelled` with `rescheduledToUid = new.uid`. That is how Cal.com's API models it; the status of the old booking is inferred from the API fields.
4. Both parties get a "rescheduled" email.
- Blocked when: the event has rescheduling disabled; the booking is cancelled, rejected or past (unless "allow rescheduling past events" is on); or it's inside a "no reschedule within X minutes" window. Cal.com applies that window to everyone except the organizer.
- If the original was `pending`, the new booking is also `pending`. If the host reschedules, it's auto-confirmed.

### E. Guest cancels
1. Click "Cancel" in the email, enter an optional reason, confirm.
2. Status becomes `cancelled`, with `cancellationReason` and `cancelledBy` stored. Both parties get an email.
- Blocked if the event has cancelling disabled. In Cal.com that blocks the host too.

### F. Host-side actions
- **Reschedule booking:** the host picks the new time directly.
- **Request reschedule:** cancels the booking and emails the guest a link to pick a new time.
- **Cancel:** like the guest flow.
- **Delete:** Cal.com allows a silent, irreversible delete. I recommend skipping it.

## 5. Slot computation (the core algorithm)

Slots are computed on request and never stored. For an event type E, a range [start, end] and a viewer time zone:

1. **Availability windows.** For each calendar date in the *schedule's* time zone, take that weekday's ranges. If a date override exists for that date, replace the day with the override's ranges, or with nothing if marked unavailable **(replace-the-day semantics inferred from the UI wording)**. Convert the windows to UTC instants.
2. **Subtract busy time.** Remove the host's existing bookings (`accepted`, plus `pending` if those block), each expanded by *its* event type's buffers, and out-of-office ranges.
3. **Generate candidates.** Step through each window every `slotInterval` minutes (default = duration). Each candidate is [t, t+duration].
4. **Filter candidates.** Keep a candidate only if:
   - [t − bufferBefore, t + duration + bufferAfter] doesn't overlap busy time. Buffers stack: both the existing booking's and the new event's buffers apply.
   - t ≥ now + minimumNotice.
   - t is inside the booking window (rolling N days, or a date range).
   - The booking-frequency and total-duration limits for that day/week/month/year are not yet reached.
5. **Group by date in the viewer's time zone** and return `{ "YYYY-MM-DD": [{start, end}] }`. That matches Cal.com's `GET /v2/slots` response shape.

**Optimized slots (optional, later):** if a conflict ends mid-grid, also offer slots starting at the conflict's end. Example: window 9:00–11:30, busy 10:00–10:15, 60-minute event. Plain slots: 9:00 only. Optimized: 9:00 and 10:15.

## 6. Data model

My own relational design, shaped by the fields Cal.com's API exposes. All instants are stored in UTC; wall-clock times are stored with an IANA time zone.

```
User
  id, email (unique), username (unique, url-safe), name, avatarUrl, bio
  timeZone (IANA), timeFormat (12|24), weekStart, defaultScheduleId
  passwordHash / auth fields, createdAt

Schedule
  id, userId, name, timeZone (IANA)

ScheduleRule             -- weekly hours
  id, scheduleId, dayOfWeek (0-6), startTime ("HH:MM"), endTime ("HH:MM")

DateOverride
  id, scheduleId, date (YYYY-MM-DD, in schedule TZ)
  startTime, endTime    -- null/null = unavailable all day; multiple rows per date allowed

EventType
  id, userId, title, slug (unique per user), description
  lengthInMinutes, lengthOptions (int[] | null)
  scheduleId (null = user default)
  locations (json: [{type: address|link|phone|attendeePhone|attendeeAddress|attendeeDefined, value, public}])
  slotInterval (null = length)
  minimumBookingNotice (min), beforeEventBuffer (min), afterEventBuffer (min)
  bookingWindow (json: {type: calendarDays|businessDays|range, value, rolling} | null)
  bookingLimitsCount (json: {day?, week?, month?, year?} | null)
  bookingLimitsDuration (json, minutes, multiples of 15 | null)
  requiresConfirmation (none|always|threshold), confirmationThresholdMin
  pendingBlocksSlot (bool)
  disableCancelling (bool), disableRescheduling (bool), rescheduleCutoffMin (int | null)
  allowReschedulingPast (bool)
  lockTimeZone (bool), hidden (bool), successRedirectUrl
  bookingFields (json array, see below)
  position, createdAt, updatedAt

BookingField (json inside EventType)
  slug, label, type (name|email|phone|shortText|longText|number|select|multiSelect|
                     checkbox|checkboxGroup|radioGroup|multiEmail|url|address),
  required, hidden, placeholder, options[]
  -- system fields always present: name, email, location, notes, guests, rescheduleReason

Booking
  id, uid (unguessable, public), userId (host), eventTypeId
  title, startTime (UTC), endTime (UTC)
  status (pending|accepted|cancelled|rejected)
  location (resolved string)
  responses (json: answers keyed by field slug)
  cancellationReason, cancelledBy (email), rejectionReason
  reschedulingReason, rescheduledBy, rescheduledFromUid, rescheduledToUid
  icsUid, icsSequence (bump on every change so calendar clients update)
  createdAt, updatedAt

Attendee
  id, bookingId, name, email, phone, timeZone, locale, isPrimary (vs added guest)

OutOfOffice
  id, userId, start (UTC), end (UTC), reason, notes, notesPublic

BookingEvent              -- audit trail for the "History" tab
  id, bookingId, type (created|confirmed|rejected|rescheduled|cancelled), actor, at, data(json)
```

Indexes and constraints:
- `(userId, slug)` unique on EventType.
- `(userId, startTime)` index on Booking for busy lookups.
- A DB-level guard against double booking. In Postgres, use an exclusion constraint on `tstzrange(startTime − bufBefore, endTime + bufAfter)` per host where status is active. Alternatively, take a per-host advisory lock in the create transaction.

## 7. Notifications

Minimum set, all to host and guest:
- Booking confirmed
- Booking requested (pending; host gets Confirm/Reject links)
- Booking rejected
- Booking rescheduled
- Booking cancelled

Each email carries:
- An `.ics` file with a stable `UID` and incrementing `SEQUENCE`. Use `METHOD:REQUEST` for create and update, `METHOD:CANCEL` for cancel.
- Reschedule and cancel links containing the booking uid.

Cal.com's webhook trigger names make a good internal event list if you add webhooks later: `BOOKING_CREATED`, `BOOKING_REQUESTED`, `BOOKING_RESCHEDULED`, `BOOKING_CANCELLED`, `BOOKING_REJECTED`.

## 8. Things to know before building

- **Time zones are the hard part.**
  - Store instants in UTC.
  - Store weekly hours as wall-clock times plus the schedule's IANA zone.
  - Expand per date, so DST changes move the UTC instants correctly.
  - Group slots by the *viewer's* zone, so a day in the guest's calendar may hold slots from two host days.
  - Use a real TZ library (Temporal, Luxon, date-fns-tz). Test across DST transitions and for a guest in a zone more than 12 hours from the host.
- **Always re-check on submit.** The slot list is a hint. Two guests can pick the same slot; the second must get a clean "slot no longer available" error, enforced by the DB guard in §6.
- **Booking `uid` is a bearer credential** for guest reschedule/cancel. Make it long and random, never sequential. Rate-limit the public endpoints.
- **Reschedule = new booking + old cancelled and linked.** This keeps history, calendar updates and audit simple.
- **Requires confirmation has a policy choice:** do pending bookings block the slot? Cal.com makes it a toggle. Pick "yes" by default for simplicity **(inferred)**.
- **Disable cancelling/rescheduling applies to the host too** in Cal.com. You may prefer guest-only; decide deliberately.
- **Minimum notice when rescheduling** applies to guests, not the organizer.
- **Limits count per period in the host's zone.** Decide your week start; Cal.com lets the user set one.
- **Out of office blocks new bookings but doesn't cancel existing ones.**
- **Validation of booking fields** must run on the server from the event type's field definitions. At least one contact field, email, must be required.
- **Email deliverability** is a real dependency even for a toy. Use a transactional provider or a local catcher such as Mailpit in dev.
- Suggested stack (not prescriptive): Next.js or similar full-stack framework, Postgres, an ORM, a TZ library, and an email provider.

## 9. Suggested build order

1. Auth, user, username, default schedule.
2. Schedule editor (weekly hours + overrides).
3. Event type CRUD (basics only).
4. Slot engine with unit tests (TZ, DST, buffers, notice).
5. Public profile and booking page, then booking creation with the double-book guard.
6. Success page, emails with ICS.
7. Guest cancel, then guest reschedule.
8. Host bookings list and host actions.
9. Limits, booking window, requires-confirmation, booking questions.
10. Nice-to-haves (see `features.csv`, P2).

## 10. Sources

- Help: [What are Links](https://cal.com/help/event-types/event-types), [Manage a booking](https://cal.com/help/bookings/manage-a-booking), [Optimized slots](https://cal.com/help/event-types/optimized-slots), [Availability overview](https://cal.com/help/availabilities/availability-dashboard-overview.md), [Date overrides](https://cal.com/help/availabilities/date-overrides.md), [Booking questions](https://cal.com/help/event-types/booking-questions.md), [Requires confirmation](https://cal.com/help/event-types/how-to-requires.md), [Buffers](https://cal.com/help/event-types/event-buffer.md), [Minimum notice](https://cal.com/help/event-types/min-notice.md), [Disable cancel/reschedule](https://cal.com/help/event-types/disable-canceling-rescheduling.md), [Reschedule past events](https://cal.com/help/event-types/allow-rescheduling.md), [Limit future bookings](https://cal.com/help/event-types/limit-future-bookings.md), [Booking frequency](https://cal.com/help/event-types/booking-frequency.md), [Timezone lock](https://cal.com/help/event-types/timezone-lock.md), [Multiple durations](https://cal.com/help/event-types/multiple-durations.md), [Out of office](https://cal.com/help/availabilities/out-of-office.md), [FAQ](https://cal.com/faq)
- API v2: [Introduction](https://cal.com/docs/api-reference/v2/introduction), [Create event type](https://cal.com/docs/api-reference/v2/event-types/create-an-event-type), [Create booking](https://cal.com/docs/api-reference/v2/bookings/create-a-booking), [Reschedule](https://cal.com/docs/api-reference/v2/bookings/reschedule-a-booking), [Cancel](https://cal.com/docs/api-reference/v2/bookings/cancel-a-booking), [Slots](https://cal.com/docs/api-reference/v2/slots/get-available-time-slots-for-an-event-type), [Create schedule](https://cal.com/docs/api-reference/v2/schedules/create-a-schedule), [Create webhook](https://cal.com/docs/api-reference/v2/webhooks/create-a-webhook), [Agents guide](https://cal.com/docs/agents)
- Marketing: [Pricing](https://cal.com/pricing), [Event types guide (blog, 2025-09)](https://cal.com/blog/event-types-guide-calcom), [v5.5 release (blog, 2025-07)](https://cal.com/blog/calcom-v5-5), [Booker atom (archived docs)](https://coss.com/docs/atoms-deprecated/booker)
- Not available: `cal.com/changelog` returned 404 when fetched.
