# Build log: Quietslot

App: `app/` (Next.js 15.5 App Router + TypeScript + Tailwind v4, SQLite through `node:sqlite`).
Scope this session (agreed): Step 1 (shell) + Step 2 (M1 vertical slice), plus the M2 must-have
screens that could be finished properly. Stopped there.

## How it was checked

| check | result |
| --- | --- |
| `npm --prefix app test` (vitest) | **35/35 pass.** 19 slot-engine tests: DST weeks for New York (2026-03-08, 2026-11-01) and London (2026-03-29, 2026-10-25), the spring gap, the repeated fall-back hour, Asia/Kolkata (+05:30), Pacific/Auckland host with a London guest, a host slot landing on the guest's next day, busy, buffers, notice, booking window, overrides. 16 data-layer tests on fresh `:memory:` DBs: sign-up defaults, booking + outbox, request-key reuse, slot taken, overlap across meeting types, the raw overlap trigger, guest cancel, delete keeps the booking snapshot, weekly-hours replace, multi-tenancy (user B gets nothing from user A's ids), composite FK |
| `npm --prefix app run build` | **passes** (types + lint + build), no warnings besides Node's "SQLite is experimental" notice |
| `npm --prefix app run smoke` | **34/34 checks pass.** Starts `next start` on a throwaway DB and port, then drives the slice over real HTTP by submitting the actual HTML forms (server actions work without JS): sign up → onboarding → overlapping hours refused → hours saved → meeting type created → duplicate URL refused → guest in Europe/Berlin books (first slot 10:00 New York shown as 16:00) → invalid email refused → double submit returns the same booking → second tab gets "slot taken" → .ics has the right start → host sees it at 10:00 New York time → guest cancels with a reason → host sees it under Cancelled → outbox holds exactly 4 emails → 404s for unknown user and uid → host pages redirect to log in → slots API rejects a bad zone. Then stops the server |
| `npm --prefix app run seed` | creates the demo host + one meeting type; idempotent on re-run. Demo login is in `app/README.md` |
| Tokens only | grep finds no hex, `px`, `rgb()` or arbitrary length values in `app/`, `components/`, `lib/` |
| Original's name/copy | grep finds no occurrence in `app/`. Every label was written fresh (vocabulary from `design/components.md`: meeting types, hours, meetings) |

**Not checked, and why.** There is no browser in this environment, so:
- **No screenshots** were saved to `replica/clone-screens/`, so replica-diff has nothing to compare yet.
- **390 px and 1440 px widths were not looked at.** Layouts are written mobile-first with `md:`/`lg:` breakpoints (sidebar ↔ top bar + bottom nav, booker columns stack), but nobody has seen them.
- **Keyboard-only and screen-reader passes were not run.** The markup is built for them (labels on every input, `aria-describedby` for help and errors, `aria-current` in nav, skip link, live regions for "Copied" and save status, focus moved after removing a time block), but this is untested.
- **Browser console errors were not checked.** Server logs during the smoke run were clean.

## Screens

Date for every row: 2026-12-09. "Done" means every state the recon lists for that screen in this
milestone's scope, but see "Not checked" above: no screen has passed the visual, width or keyboard
items of the definition of done.

| ID | screen | status | what is missing | harder than expected |
| --- | --- | --- | --- | --- |
| S01 | Sign up | done | Google/SSO buttons (out of scope: local auth) | React 19 resets forms after every action, so each action returns the submitted values to refill the form |
| S02 | Onboarding | partial | Steps 1 and 3 (plan, connect calendar) and avatar, by design (M2 builds step 2 only). Time zone list is a native select, not searchable | Had to move the starter schedule to the confirmed zone too, or the hours stay in the sign-up guess |
| S03 | Meeting types list | done | Hidden toggle on the row and the row "…" menu (duplicate, delete) | — |
| S04 | New meeting type | partial | It's an inline form in a `<details>` disclosure on S03, not a dialog (M1 plan). Radix Dialog not installed yet | — |
| S05 | Meeting type editor | partial | Setup tab only (the M2 scope). Availability, Limits, Booking form, Policies tabs are M3. Delete has no confirm dialog | — |
| S06 | Booking question editor | not built | Everything (M3b) | — |
| S07 | Hours list | partial | Lists schedules with summary, zone and Default badge. No "New", no row menu, no set default (M3a) | Summarising rules into "Mon–Fri, 10:00–12:00, 13:00–16:00" needed its own grouping helper |
| S08 | Weekly hours editor | partial | Works: day on/off, several blocks per day, zone, overlap and reversed-block errors (client and server), unsaved-changes note. Missing: copy times to other days, date overrides section, set-as-default toggle. Day toggle is a checkbox, not the Switch primitive | — |
| S09 | Day exception dialog | not built | Everything (M3a). The slot engine already applies overrides (tested) | — |
| S10 | Meetings list | partial | Coming up / Done / Cancelled tabs grouped by day in the host's zone, with empty states. Missing: Unconfirmed tab (M3b), filters (M4), row menu, bulk select, loading skeleton | — |
| S11 | Meeting details sheet | not built | Rows link to the S20 page for now | — |
| S12 | Host action dialogs (cancel etc.) | not built | **Host cancel is a must-have and is not done** | — |
| S13 | Calendars settings | stub | Route says "Not built yet" (L1) | — |
| S14 | Video link settings | stub | Route says "Not built yet" (L4) | — |
| S15 | Profile settings | stub | Route says "Not built yet" (M2). Onboarding sets name, link name and zone meanwhile | — |
| S16 | App shell | done | Sidebar with nav + user block (booking page, log out), mobile top bar + bottom nav, skip link. The user block is plain links, not a dropdown menu | — |
| S17 | Public profile | done | — | — |
| S18 | Booker: pick a time | partial | Server-rendered 7-day list in the guest's zone with earlier/later, browser-zone detection, zone selector, empty state with "show later days". Missing: month calendar (a must row, so partial), 12/24h toggle, layouts, loading skeleton | Three different "days" (host's rules, UTC bookings, guest's date) meet here. Padding the query a day each side and regrouping was needed for the Auckland/London case |
| S19 | Booker: details form | done | Validation errors, slot no longer open, slot taken on submit (from a second tab), double submit returns the same booking. Custom questions are M3b | Proving "slot taken" needed a real second request; the smoke test does it over HTTP |
| S20 | Meeting confirmed | done | Accepted / pending / cancelled / declined / moved / past states, .ics download. Missing: Google and Outlook add-to-calendar links; "Reschedule" link (S22 not built) | — |
| S21 | Guest cancel | done | Optional reason; refused for past and already-cancelled meetings | — |
| S22 | Guest reschedule | stub | **A must-have and not done.** The route exists and says rescheduling isn't available yet | — |
| S23 | Not found | done | — | — |
| S24 | Emails (outbox) | partial | Booked (host + guest) and guest-cancelled (host + guest), each with an .ics, viewable at `/dev/outbox`. Missing: reschedule link in emails, reschedule/request/accept/reject templates, "mark read" | — |

**Count, 24 screens:**
- done 8: S01 S03 S16 S17 S19 S20 S21 S23
- partial 8: S02 S04 S05 S07 S08 S10 S18 S24
- stub 4: S13 S14 S15 S22
- not built 4: S06 S09 S11 S12

**Must-haves (features.csv): 18 yes, 2 partial, 2 no, of 22.**
- partial: month calendar (S18 shows a 7-day list); confirmation emails (no reschedule link).
- no: **guest reschedule (S22)** and **host cancel (S11/S12)**. Both are must rows that were in M2
  and did not fit this session. Reschedule is the bigger one: it needs the booker in reschedule mode,
  the `rescheduled_from_id` chain with the "mark old row first" ordering, and its own emails.

## Things that were bigger than they looked

- **The guest's day vs the host's day.** The slot engine is small, but only because the DST tests
  came first. The cases that would have shipped wrong without them: the spring-forward gap (02:00–03:00
  on 2026-03-08 New York must produce nothing), and an Auckland Thursday-morning slot that is a London
  Wednesday evening.
- **Progressive enhancement as a test harness.** No browser meant no click-through. Submitting the
  real rendered forms over HTTP (server actions accept plain multipart posts) turned out to be a solid
  end-to-end test. It is kept as `npm run smoke`. Its HTML scraping is deliberately simple and is
  tied to this markup.
- **Next 15 + `node:sqlite`.** Worked first time via `process.getBuiltinModule('node:sqlite')`, as the
  architecture said. `export const dynamic = "force-dynamic"` on the root layout keeps the build from
  touching the DB. Vitest needed an inline PostCSS config to stop it loading Next's.

## Deviations from the plan, stated plainly

- **Commits:** shell and slice were built together and committed as one commit, not "shell, commit,
  slice, commit". The shell's layout imports the slice's log-out action, so a shell-only commit
  would not have built.
- **Radix primitives are not installed yet.** `components/ui` has Button, SubmitButton, Field,
  TextInput (prefix/suffix), Textarea, a native Select, Badge, EmptyState, StatusBanner, Avatar,
  CopyLink, PageHeader/Panel. Dialog, DropdownMenu, Switch, Tabs (as a component), Toast, Sheet,
  MonthCalendar, Skeleton and the `/design` gallery route are still to build.
- **"No native npm modules"** is read as "no compiled-from-source addons like better-sqlite3".
  Next (SWC), Tailwind v4 (oxide, lightningcss), vitest and tsx (esbuild) ship prebuilt platform
  binaries, which the toolchain needs. SQLite itself is Node's built-in.
- **Dependencies:** `npm audit --omit=dev` reports PostCSS advisories inside `next` and a Zod
  memory-exhaustion advisory. Both fixes are major upgrades (Next 16, Zod 4). Exposure is low on a
  laptop-only app (PostCSS only sees our own CSS at build time; all Zod inputs are bounded), but this
  should be revisited before anything else is built on top.
- **Favicon:** the template's icon was removed; there is no icon until replica-brand.

## Next

1. M2 must-haves still open: **guest reschedule (S22 + `rescheduleBooking`)**, **host cancel (S12 +
   `cancelBookingAsHost`)**, then the month calendar (S18) backed by the existing `/api/slots`.
2. Install the Radix primitives and build Dialog, Switch, DropdownMenu, Toast, MonthCalendar, Skeleton,
   with the `/design` gallery.
3. S04 as a dialog, S15 profile settings, reschedule link in emails.
4. Screenshots and the 390/1440/keyboard checks the first time a browser is available.

The data layer is already real (SQLite, not a fake), so the next skill is **`/replica-test`**, once
the remaining M2 rows are built.
