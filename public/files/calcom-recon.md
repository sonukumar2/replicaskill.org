# Recon map: Cal.com (web app)

Scope: the core scheduling loop. A host sets availability and creates an event type, then shares a booking link. A guest books, reschedules or cancels.
For: a learning walkthrough, not a product.
Date: 2026-12-07

Method: public sources only (help center, pricing, marketing site, public API v2 reference, GitHub releases, terms). No account was used. No browser was available, so **no screenshots were saved**; see `screens/README.md`. No app JavaScript, bundles or network traffic were read.

## Sources

| # | source | URL | notes |
| --- | --- | --- | --- |
| 1 | help center index | https://cal.com/help/llms.txt | Machine-readable index of every help article. The app calls event types **Links**. |
| 2 | help: availability | https://cal.com/help/availabilities/availability-dashboard-overview.md | Schedules, weekly hours, "Copy times to", overrides, time zone, default schedule, troubleshooter |
| 3 | help: date overrides | https://cal.com/help/availabilities/date-overrides.md | Set custom hours for a date, or mark it unavailable |
| 4 | help: event types | https://cal.com/help/event-types/event-types.md | Name, URL, duration, availability, location; personal or team |
| 5 | help: create first link | https://cal.com/help/event-types/create-first-event.md | "New booking link" dialog: title, URL, description, length |
| 6 | help: minimum notice | https://cal.com/help/event-types/min-notice.md | Limits & buffers tab; unit is minutes, hours or days |
| 7 | help: buffers | https://cal.com/help/event-types/event-buffer.md | Before and after event |
| 8 | help: requires confirmation | https://cal.com/help/event-types/how-to-requires.md | Always, or when booked with less than X notice |
| 9 | help: seats | https://cal.com/help/event-types/offer-seats.md | Seats per booking; Waiting / In the room |
| 10 | help: recurring | https://cal.com/help/event-types/create-recurring.md | Every 1–20 weeks, months or years; up to 32 occurrences |
| 11 | help: booking questions | https://cal.com/help/event-types/booking-questions.md | Custom fields, identifiers, email or phone as the contact field |
| 12 | help: disable cancel/reschedule | https://cal.com/help/event-types/disable-canceling-rescheduling.md | Applies to host and guest |
| 13 | help: limit future bookings | https://cal.com/help/event-types/limit-future-bookings.md | Calendar days, business days, or a date range |
| 14 | help: booking limits | https://cal.com/help/event-types/user-booking-limits.md | Per day, week, month or year |
| 15 | help: private links | https://cal.com/help/event-types/private-links.md | Hashed URLs that expire after a number of uses or on a date |
| 16 | help: manage a booking | https://cal.com/help/bookings/manage-a-booking.md | Bookings tabs, details sheet, options menu, confirm or reject |
| 17 | help: bookings filters | https://cal.com/help/bookings/past-bookings-filtering.md | Date range and Created at filters, presets, saved filters |
| 18 | help: create account | https://cal.com/help/quick-start/create-account.md | /signup with username, email and password, or Google or SAML |
| 19 | help: onboarding | https://cal.com/help/quick-start/complete-onboarding.md | Three steps: plan, details, connect calendar |
| 20 | help: calendars & conferencing | https://cal.com/help/my-account/calendars-and-conferencing.md | Check for conflicts, "Add events to", default conferencing app |
| 21 | help: profile | https://cal.com/help/my-account/profile-settings.md | Avatar, username, name, about |
| 22 | help: success redirect params | https://cal.com/help/event-types/booking-success-page-query-params.md | What a booking carries (uid, times, attendee, location) |
| 23 | pricing | https://cal.com/pricing | Free tier includes the whole core loop; teams, routing and insights are paid |
| 24 | marketing home | https://cal.com | The core loop in their words: connect calendars, set availability, share your link |
| 25 | API v2 intro | https://cal.com/docs/api-reference/v2/introduction | Bearer auth; `cal-api-version` header on each endpoint |
| 26 | API: bookings | https://cal.com/docs/api-reference/v2/bookings/create-a-booking.md (plus get, reschedule, cancel, confirm, decline) | Booking fields, status enum, reschedule chain |
| 27 | API: event types | https://cal.com/docs/api-reference/v2/event-types/create-an-event-type.md, .../get-an-event-type.md | Every event-type setting as a field |
| 28 | API: schedules | https://cal.com/docs/api-reference/v2/schedules/create-a-schedule.md, .../get-a-schedule.md | availability[] and overrides[] |
| 29 | API: slots | https://cal.com/docs/api-reference/v2/slots/get-available-time-slots-for-an-event-type.md | Slots keyed by date; `bookingUidToReschedule` |
| 30 | API: me | https://cal.com/docs/api-reference/v2/me/get-my-profile.md | User fields |
| 31 | releases | https://github.com/calcom/cal.com/releases | Served the **cal.diy** releases page (v6.1.x–v6.2.0). https://cal.com/changelog returned 404. |
| 32 | terms | https://cal.com/terms | Version 2.0, §4.3(k): see "Terms" below |
| — | app store listing | — | Skipped: the scope is the web app |
| — | walkthrough videos | — | Not watched (no browser) |
| — | user's own account | — | Skipped: there is no account, as agreed |

### Terms

Cal.com's terms (§4.3(k)) forbid using **the hosted Services** to develop a competing product. §4.3(f) forbids reverse engineering them, and §4.3(d) forbids scraping. This recon used none of those: no account was opened, nothing was scraped, and no code was inspected. It reads public documentation only, for a learning project. If this ever becomes a product, keep it that way and do not use a Cal.com account to build it. The open-source fork (cal.diy, MIT) is a separate licence, but the pack's rule stands anyway: write every line fresh and never copy its code.

## Core loop

A host publishes when they are free, and anyone with the link books a time that fits both calendars, with no back-and-forth. The pricing page puts the whole loop on the free tier. Teams, routing and analytics are what they charge for.

## Screens

Routes marked *(guess)* are not confirmed by any public source. They are plausible paths for the clone to use.

### Host (signed in)

| ID | screen | route / how to reach | purpose | key components | states seen |
| --- | --- | --- | --- | --- | --- |
| S01 | Sign up | `/signup` | Create an account; the username becomes the public URL | Username input with domain prefix, email, password, Google button, SSO button | empty, filled, error (username taken, premium username) |
| S02 | Onboarding wizard | right after sign-up | 1) plan (personal, team, organization) 2) name, username, avatar, bio with live preview 3) connect a calendar or skip | Stepper, cards, avatar upload, preview pane, provider "Connect" rows, "Skip for now" | each step, skipped calendar, finished ("Welcome") |
| S03 | Event types list ("Links") | sidebar **Links** (`/event-types` *(guess)*) | See every booking link, copy it, toggle hidden | List rows (title, `/username/slug`, length badge), copy-link button, hidden toggle, row menu (duplicate, delete), "New" button | empty (no links), filled, hidden link |
| S04 | New event type dialog | S03 **New booking link** | Create a link | Dialog; Title, URL with prefix, Description, Length (min) | empty, slug auto-filled, error (slug taken) |
| S05 | Event type editor | click a row in S03 (`/event-types/:id` *(guess)*) | Every setting for one link | Vertical tabs: **Setup** (title, description, URL, duration or multiple durations, locations), **Availability** (pick schedule), **Limits & buffers** (before/after buffer, minimum notice, slot interval, booking frequency, total duration, future-booking window, first slot only), **Booking form** (questions), **Recurring**, **Policies / Privacy & security** (requires confirmation, private links, disable cancelling/rescheduling), **Payments & Seats**, **Advanced** (destination calendar, redirect on booking, lock time zone); header with preview link and Save | filled, dirty (unsaved), saving, error, disabled option (seats with attendee-address location) |
| S06 | Booking question editor | S05 › Booking form › Edit / Add question | Add or edit one form field | Dialog; input type select, label, identifier, placeholder, required toggle, options list (select types) | new, edit, locked (default fields), error (identifier taken) |
| S07 | Availability list | sidebar **Availability** (`/availability` *(guess)*) | List schedules | Rows (name, summary of hours, time zone, **Default** badge), **New** button, row menu | one default schedule, several, empty (in theory) |
| S08 | Schedule editor | click a schedule (`/availability/:id` *(guess)*) | Set weekly hours | Editable title, 7 day rows (toggle, then start–end selects, **+** add range, **×** remove, copy icon), **Copy times to** popover (day checklist, Select all, Apply), time zone select, **Set as default** toggle, Save, Date overrides section, troubleshooter card | default Mon–Fri 9–5, day off ("Unavailable"), several ranges, overlap error, dirty |
| S09 | Date override dialog | S08 › **Add an override** | Change one or more dates | Month calendar (multi-select), "Which hours are you free?" ranges, **Mark unavailable (All day)** toggle, Save override | none picked, hours set, all-day unavailable; past overrides are archived |
| S10 | Bookings list | sidebar **Bookings** (`/bookings/upcoming` from the help URL `?uid=`) | Manage bookings | Tabs **Upcoming / Unconfirmed / Recurring / Past / Canceled**, filter button with date presets, active filter pills, saved filters, rows grouped by day (time, title, attendees, location link), row **…** menu, checkboxes for bulk actions, list or calendar view toggle | empty per tab, filled, filtered, unconfirmed badge, loading |
| S11 | Booking details sheet | click a row; `?uid=<uid>` in the URL | Read one booking and act on it | Side sheet with **Info** (time, host, attendees with their local time on hover, location, notes, answers) and **History**; options menu: Reschedule booking, Request reschedule, Edit location, Add/Remove guests, Add to calendar, Mark as no-show, Cancel event, Delete booking | upcoming, past (cannot edit), cancelled, pending (Confirm / Reject) |
| S12 | Booking action dialogs | from S11 / S10 | Confirm a destructive action | Cancel dialog (optional reason), Reject dialog (optional reason), Request-reschedule dialog (optional reason), Delete confirm | open, submitting, error |
| S13 | Calendars settings | Settings › My account › Calendars (`/settings/my-account/calendars`) | Connect calendars; choose which ones block time and where new events go | Provider rows, **Check for conflicts** toggle per calendar, **Add events to** select, Remove app | empty ("Connect your first calendar"), connected, auth error |
| S14 | Conferencing settings | Settings › My account › Conferencing (`/settings/my-account/conferencing`) | Default video app | App rows, **Default** badge, Set as default | Cal Video only, several apps |
| S15 | Profile settings | Settings › My account › Profile | Name, username, avatar, about (shown on the public page) | Avatar upload, inputs, Update button | filled, username taken |
| S16 | App shell | every signed-in page | Navigation | Sidebar (Links, Bookings, Availability, Apps, Settings), user menu, mobile bottom nav *(guess)* | desktop, mobile |

### Guest (no account)

| ID | screen | route / how to reach | purpose | key components | states seen |
| --- | --- | --- | --- | --- | --- |
| S17 | Public profile | `cal.com/<username>` | List the host's public links | Avatar, name, bio, cards for each link (title, length, description) | filled, no public links, unknown user (404) |
| S18 | Booker: pick a time | `cal.com/<username>/<slug>` | Choose a date and slot | Left panel (host, title, length or duration picker, location, description, time zone select, "Requires confirmation" label); month calendar with available days marked; slot list for the chosen day; 12h/24h toggle; layout switch **month / week / column** (API `bookerLayouts`) | loading, available, no slots this month (jump to next), time zone locked, private link expired (404), event hidden or disabled |
| S19 | Booker: details form | after picking a slot (same page, next step) | Enter details and confirm | Name, email (or phone), extra guests, notes, custom questions, chosen time summary, **Back**, **Confirm** | empty, validation errors, submitting, **slot taken** (conflict on submit), reschedule mode (prefilled, with a reason field) |
| S20 | Booking confirmed | after S19 (`/booking/<uid>` *(guess)*; redirect URL params include `uid`) | Show what was booked | Status heading (booked, or "submitted, awaiting confirmation" when pending), what / when / who / where, add-to-calendar links (Google, Outlook, ICS), "Need to make a change? Reschedule or Cancel" links | accepted, pending, cancelled, rescheduled (points to the new booking), past |
| S21 | Guest cancel | link in the email or on S20 (`/booking/<uid>?cancel=true` *(guess)*) | Cancel with an optional reason | Reason textarea, Cancel button, back link | open, submitted (cancelled state on S20), cancelling disabled, already cancelled |
| S22 | Guest reschedule | link in the email (`/reschedule/<uid>` *(guess)*), which opens S18 in reschedule mode | Pick a new time | S18 plus a "Rescheduling" banner showing the former time; slots exclude the booking itself (API `bookingUidToReschedule`) | open, rescheduling disabled, already cancelled, past booking |
| S23 | Not found / unavailable | bad username or slug, expired private link | Fail cleanly | Message, home link | 404 |
| S24 | Emails (not a screen) | sent on each event | Tell both sides | Templates: booked (host and guest, with an .ics file), pending request (host), confirmed / rejected (guest), rescheduled, cancelled, reschedule requested; reschedule and cancel links are hidden when disabled (release v6.1.15) | each type |

## Flows

```
F01 Host signs up and gets a shareable link
    S01 -> S02 (plan -> details -> connect calendar or skip) -> S03 (a default link exists *(guess)*)
    happy path clicks: ~7 plus typing (submit sign-up, 3x Continue, Connect or Skip, copy link)
    edge: username taken, premium username, calendar OAuth denied, skip calendar

F02 Host sets weekly availability
    S16 -> S07 -> S08 (toggle days, edit ranges, Copy times to) -> Save
    happy path clicks: ~6 (Availability, open schedule, toggle Sat off, change end time x2 selects, Save)
    edge: overlapping ranges, end before start, time zone change, no days enabled, deleting the first range of a day (bug fixed in v6.1.13)

F03 Host blocks a day off
    S08 -> S09 (pick date, Mark unavailable) -> Save override -> Save
    happy path clicks: 5
    edge: several dates at once, partial-day hours, date in the past

F04 Host creates an event type and shares it
    S03 -> S04 (title, length) -> Continue -> S05 (location, buffers, schedule) -> Save -> copy link
    happy path clicks: 4 plus typing (New, Continue, Save, Copy)
    edge: slug taken, seats with attendee address (blocked), several durations, hidden link

F05 Guest books a meeting   <- the number to beat
    S17 (optional) -> S18 pick day -> pick slot -> S19 fill form -> Confirm -> S20
    happy path clicks: 3 plus typing (day, slot, Confirm)
    edge: no slots this month, guest in a different time zone (or time zone locked), slot taken while the
          form was open, minimum notice hides today, outside the booking window, booking limit reached,
          requires confirmation (pending), DST switch inside the range, invalid email

F06 Guest reschedules
    email link -> S22 (S18 in reschedule mode) -> pick day -> slot -> S19 (prefilled, reason) -> Confirm -> S20 (new uid)
    happy path clicks: 4 (email link, day, slot, Confirm)
    edge: rescheduling disabled, inside the minimum notice for rescheduling, booking already cancelled,
          booking was pending (stays pending), old booking marked cancelled and linked to the new one

F07 Guest cancels
    email link -> S20 -> Cancel -> S21 (reason) -> Confirm -> S20 cancelled state
    happy path clicks: 3
    edge: cancelling disabled, already cancelled, past booking

F08 Host reviews and acts on bookings
    S10 -> S11 -> options menu -> Reschedule booking (S18 as host) | Request reschedule (S12) | Cancel event (S12)
    happy path clicks: 4 for a cancel (Bookings, row, Cancel event, Confirm)
    edge: past booking (read-only), recurring ("Cancel all remaining"), host cancels after guest rescheduled

F09 Host confirms or rejects a pending booking
    S10 Unconfirmed tab -> Confirm | Reject (S12, reason) -> guest gets an email
    happy path clicks: 2-3
    edge: slot now taken by another booking, request expired (past)

F10 Busy times from a connected calendar block slots
    S13 connect Google -> Check for conflicts on -> S18 hides overlapping slots; new bookings are written to the "Add events to" calendar
    edge: token expired, provider rate limit, all-day busy events, the booking's own event shown as busy on reschedule
```

## Components

| component | variants | states | used on |
| --- | --- | --- | --- |
| Button | primary, secondary, minimal/ghost, destructive, icon | default, hover, focus, disabled, loading | all |
| Text input | plain, with prefix (`cal.com/`), with suffix (`mins`) | default, focus, error, disabled | S01, S02, S04, S05, S06, S15, S19 |
| Textarea | — | default, error | S04, S05, S12, S19, S21 |
| Select / combobox | plain, searchable (time zone), multi | open, closed, disabled | S05, S08, S13, S18 |
| Time range picker | start and end selects in 15-min steps | valid, overlap error | S08, S09 |
| Toggle switch | with label, with description | on, off, disabled | S05, S08, S09, S13, S03 (hidden) |
| Day availability row | day toggle + ranges + add/remove/copy | available, unavailable | S08 |
| Copy-times popover | day checklist + Select all + Apply | — | S08 |
| Month calendar | single-date (booker), multi-date (overrides) | available day, unavailable day, selected, today, past, loading | S09, S18, S22 |
| Slot list / slot button | 12h, 24h, with seats left count | default, selected, hover | S18, S22 |
| Booker layout switch | month, week, column | — | S18 |
| Dialog / modal | form, confirm, destructive confirm | open, submitting, error | S04, S06, S09, S12 |
| Sheet (side panel) | details with tabs | open, loading | S11 |
| Tabs | horizontal (bookings), vertical (event editor) | active, inactive, with count | S05, S10, S11 |
| Badge | default, length, unconfirmed, requires confirmation, expired, hidden | — | S03, S05, S07, S10, S18 |
| Dropdown menu | row "…" menu | item enabled or greyed out | S03, S07, S10, S11, S13 |
| List row | event type row, schedule row, booking row | hover, selected | S03, S07, S10 |
| Filter pills + date presets | Today, Last 7/30/90 days, MTD, YTD, Custom | active, cleared, saved | S10 |
| Empty state | icon + heading + body + action | — | S03, S10 (per tab), S13, S18 (no slots) |
| Toast | success, error | shown, dismissed | after every save or action |
| Avatar | user, initials fallback | — | S02, S15, S17, S18, S11 |
| Copy-link button | icon, with text | copied | S03, S05 |
| Stepper | 3 steps | current, done | S02 |
| Phone input | with country code | valid, invalid | S19 (phone bookings) |
| Sidebar nav | desktop, mobile | active item | S16 |
| Status banner | rescheduling, pending, cancelled | — | S20, S22 |

## Inferred data model

```
User         id, uuid, username (unique), email, name, avatar_url, bio, time_zone (IANA),
             week_start, time_format (12|24), locale, default_schedule_id
             evidence: API /v2/me, S01, S02, S15
             confidence: high

Schedule     id, owner_id -> User, name, time_zone, is_default
             evidence: API schedules, S07, S08
             confidence: high

AvailabilityRule  id, schedule_id, days (set of Monday..Sunday), start_time (HH:MM), end_time (HH:MM)
             evidence: API availability[] (days array + HH:MM), S08 several ranges per day
             confidence: high (storage shape is a guess: one row per range is simplest)

DateOverride id, schedule_id, date, start_time, end_time   (no times / zero range = unavailable all day)
             evidence: API overrides[], S09 "Mark unavailable (All day)", help: archived after the date
             confidence: high for fields; how "unavailable" is encoded is a guess

EventType    id, owner_id -> User, title, slug (unique per user), description, length_minutes,
             length_options int[], schedule_id -> Schedule (null = user default), hidden,
             locations jsonb [{type: address|link|integration|phone|attendeeAddress|attendeePhone|attendeeDefined, value, public}],
             before_buffer, after_buffer, minimum_notice_minutes, slot_interval,
             booking_limits jsonb {day, week, month, year}, duration_limits jsonb,
             booking_window jsonb {type: businessDays|calendarDays|range, value, rolling},
             requires_confirmation jsonb {type: always|time, notice_threshold, block_unconfirmed},
             seats_per_slot (null = off), recurrence jsonb {frequency, interval, occurrences},
             disable_cancelling, disable_rescheduling {minutes_before},
             lock_time_zone, success_redirect_url, color, booker_layouts jsonb
             evidence: API create/get event type, S05 tabs, help articles 6-15
             confidence: high for fields; jsonb packing is a design choice

BookingField id, event_type_id, slug (identifier), label, type (shortText|longText|email|phone|address|number|
             select|multiSelect|checkbox|checkboxGroup|radioGroup|multiEmail|url), required, hidden,
             placeholder, options jsonb, position, is_system (name, email, location, notes, guests, rescheduleReason)
             evidence: API bookingFields, help booking-questions, S06
             confidence: high (could also live as a jsonb array on EventType; that is what the API shape suggests)

Booking      id, uid (public, unguessable), event_type_id, host_user_id, title, description,
             start_at (UTC), end_at (UTC), status (accepted|pending|cancelled|rejected),
             location (resolved string, e.g. a video URL), responses jsonb (keyed by field slug),
             cancellation_reason, cancelled_by_email, rescheduling_reason, rescheduled_by_email,
             rescheduled_from_uid, rescheduled_to_uid, recurring_booking_uid, ics_uid, created_at, updated_at
             evidence: API BookingOutput, S10, S11, S20, help manage-a-booking, redirect params
             confidence: high. Rescheduling makes a NEW booking linked by from/to uid and cancels the old one
             (inferred from the from/to fields and the "cancelled, rescheduled to <uid>" error).

Attendee     id, booking_id, name, email, phone, time_zone, locale, absent (no-show), seat_uid (seated only)
             evidence: API BookingAttendee, guests[], S11 attendee hover time
             confidence: high

CalendarConnection  id, user_id, provider (google|office365|apple|caldav|ics), credentials (encrypted),
             external account email, status
             evidence: S13, help calendars
             confidence: medium (fields are a guess; the entity is certain)

SelectedCalendar  id, connection_id, external_calendar_id, check_conflicts (bool)
DestinationCalendar  user_id or event_type_id, connection_id, external_calendar_id
             evidence: S13 "Check for conflicts" and "Add events to", per-link override in Advanced
             confidence: medium

BookingReference  id, booking_id, type (calendar|video), external_id, meeting_url
             evidence: guess. Something has to remember the external calendar event id to update or delete it on reschedule or cancel.
             confidence: guess

SlotReservation  id, event_type_id, start_at, end_at, reserved_until, client_token
             evidence: API slots/reserve-a-slot endpoints exist (not read in detail)
             confidence: medium. Optional for a learning build; a unique index on the booking time does most of the job.
```

Relationships: User 1-n Schedule, Schedule 1-n AvailabilityRule, Schedule 1-n DateOverride, User 1-n EventType, EventType n-1 Schedule (optional), EventType 1-n BookingField, EventType 1-n Booking, Booking 1-n Attendee, Booking 0-1 Booking (rescheduled_to), User 1-n CalendarConnection, CalendarConnection 1-n SelectedCalendar, Booking 1-n BookingReference.

Derived, not stored: **Slot**. It is computed on request from the schedule rules, overrides, the event length and slot interval, buffers, minimum notice, the booking window, existing bookings, limits and external busy times. The API returns slots as `{ "YYYY-MM-DD": [ {start} ] }`.

## Feature matrix

See `features.csv`. Must: 22, should: 17, could: 12, skip: 9.

## Out of scope (cannot or should not be cloned)

- **The Cal.com name, logo, the "Cal Video" brand and the marketing copy.** Use your own.
- **The App Store and its 100+ partner integrations** (HubSpot, Salesforce, Zapier and the rest). Those are partner deals. Build one calendar adapter and one video option.
- **Cal Video (their hosted video service, recordings and transcripts).** That is infrastructure, not a feature. Put a plain meeting link or a Jitsi URL in the location instead.
- **Cal.ai phone agent, Discover marketplace, Events/webinars, coss.com.** These are separate products outside this slice.
- **Premium usernames and the cal.com/<username> namespace.** That namespace is theirs.
- **Teams, organizations, round-robin, routing forms, SSO/SCIM, compliance (HIPAA, SOC 2).** These are paid tiers, a different product from this slice.
- **Existing users, their bookings and their data.**
- **Their source code.** Even with the MIT fork available, the pack writes everything fresh.

## Size

Screens 24 (16 host, 8 guest including emails), flows 10, entities 11 (plus Slot, which is computed).

Hard parts:
1. **Slot computation.** Weekly rules in the host's time zone, rendered in the guest's time zone, across DST changes. Overrides, buffers, minimum notice, the booking window, limits and busy times all apply on top. Most of the logic is here, and it needs good unit tests.
2. **Calendar integration.** Google/Microsoft OAuth, a free/busy read on every slot request (cache it), writing, updating and deleting the external event on book, reschedule and cancel, and refreshing expired tokens. For a learning build, start with a fake "busy times" adapter and add Google last.
3. **Booking integrity and notifications.** Stop two guests taking the same slot (a transaction plus a unique or exclusion constraint), keep the reschedule chain consistent (new booking, old one cancelled, external event moved), and send emails with .ics files and tokenized reschedule and cancel links that a guest without an account can use safely.

Size: **M** (a few weeks) for the must and should rows as a learning walkthrough. The must rows alone, with fake calendar busy times and console emails, are about an **S** (a weekend). No promise of a perfect clone.
