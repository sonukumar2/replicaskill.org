# Deploy checklist: Quietslot

Date: 2026-12-13  Commit: `e3fc691` plus the uncommitted changes from this run (listed below)  Go from user: **not yet**

**This was a local dry run. Nothing was deployed, no account was used, nothing was created remotely.**
Host: Cloudflare Workers. Placeholder domain: `example.com`. No domain was bought.

**The real deploy is blocked.** The app runs correctly on the local Workers runtime, but the
preflight gate fails on six items:

1. Parity: 4 of 22 must-have features are not done.
2. No end-to-end suite and no bug list exist (replica-test has not been run).
3. No privacy policy or terms pages.
4. No account deletion.
5. No favicon and no OG image.
6. No email is ever sent, so guests and hosts get no confirmation email in production.

Marks: `[x]` passed, `[ ]` failed or not done, `n/a` not applicable to this app.
**YOU** marks every step only you can do (accounts, sign-in, payment, DNS, the go decision).

## Preflight (all must pass)

All commands were run on 2026-12-13 with Node v22.23.5.

- [ ] **e2e suite green: 0 passed / 0. FAILS, blocks the deploy.**
  `npx playwright test` exits 1 with `Error: No tests found`. There is no Playwright config and no
  spec file in `app/`, and `@playwright/test` is not installed. replica-test has not been run.
  Two HTTP checks stand in for it, and both pass, but neither uses a browser:
  - `npm --prefix app run smoke` (Node, `next start`): **34/34 checks pass**.
  - `npm --prefix app run walk:cf` (Workers runtime, local preview): **7/7 steps, 26 checks pass**. Details under "Local Workers preview".
- [ ] **no open S1 or S2 bugs: cannot be checked, blocks the deploy.** No bug reports exist in
  `replica/`, because replica-test has not been run. The two missing must-haves below would each be
  filed as S1 or S2.
- [ ] **parity: must-haves 18 of 22 done, feature score 55.4 / 100. FAILS, blocks the deploy.**
  `parity.py` says "Not shippable yet: 4 must-have features are not done":
  - Guest can reschedule from a link: no
  - Host can cancel a booking: no
  - Month calendar with available days and slot list: partial (7-day list)
  - Confirmation email with reschedule and cancel links: partial (no reschedule link, and see the email item below)
- [x] **rebrand sweep clean on the source tree** (`sweep.py` exit 0: "Clean. Nothing of the original's name, domain or colours found.").
  One thing to know: after a Workers build the same command **exits 1 with 2 hits**, both in the
  generated, gitignored file `app/.cloudflare/types/index.d.ts` (Cloudflare's own type comments:
  "horizontal and verti**cal video**s" matches the avoid-name "Cal Video"). They are false
  positives in build output, not in your code. Run the sweep on a clean checkout, before building.
- n/a **store listing** (`listing.py`): no store listing, no mobile app.
- [x] **production build passes.** `npm --prefix app run build` (Next.js 15.5.29: types, lint,
  build) passes before and after the changes. `npm --prefix app run build:vinext` (the Workers
  build) also passes. `npm --prefix app test`: **35/35 pass** before and after.
- [ ] **privacy policy and terms live, every processor listed: FAILS, blocks the deploy.** Neither
  page exists. The only processor today would be Cloudflare (hosting and database).
- [x] **cookie banner: not needed.** The only cookie is `qs_session` (sign-in, httpOnly), which is
  essential. There is no analytics or tracking.
- [ ] **account deletion works: FAILS, blocks the deploy.** The schema cascades on user delete, but
  there is no action or screen that deletes an account (`/settings/profile` is a stub).
- [ ] **favicon, titles, OG image, emails, app icon are yours: FAILS in part.** Page titles are
  yours. There is no favicon (`app/public/` is empty) and no OG image. App icon: n/a.
- [ ] **email: nothing is sent. Blocks a real launch.** Booking and cancel emails are only written
  to the `outbox_emails` table, and `/dev/outbox` returns 404 in a production build (checked on the
  preview). With no email provider in scope, a guest who books gets the confirmation page and
  nothing else.

Also found, not on the skill's list:

- `npm --prefix app audit --omit=dev`: **9 advisories (3 high, 6 moderate)**. Before this run it was
  3 (PostCSS inside `next`, Zod). vinext adds `vite` 8.3.0 (fix: `npm audit fix`) and `fflate` via
  `@vercel/og`. The Next and Zod fixes are major upgrades.
- Cloudflare's guide describes vinext as beta.
- No browser was used in this run. Pages, forms, redirects and the stylesheet were checked over
  HTTP. Client-side hydration under vinext, layout and keyboard use were not looked at.
- There is no rate limit on sign-up, log-in or booking.
- CPU limit not verified: sign-up and log-in hash the password with scrypt (22 to 68 ms wall time
  locally). If the first real sign-up fails with a CPU limit error, the plan's CPU limit is the cause.

## What was changed to run on Workers

Cloudflare's Next.js guide (page dated 2026-11-05) recommends **vinext** as the default and keeps
the OpenNext adapter for apps that cannot migrate. `npx vinext check` reported 94% compatible. Its
one flag is `__dirname` in `eslint.config.mjs`, which is not runtime code.

The Workers Node.js compatibility page lists `node:sqlite` as a **non-functional stub**. `node:fs`,
`node:path` and `node:crypto` are supported, and `nodejs_compat` is on by default from compatibility
date 2026-08-04, so no flag is set.

The database is therefore the SQLite storage of **one Durable Object that also runs the app**. It has
a synchronous SQLite API, so `lib/data/*` is untouched: same SQL, same triggers, same synchronous
transactions. D1 was the alternative. Its API is asynchronous and has no interactive transactions,
so it would have meant rewriting all seven data modules and the double-booking logic.

| file | change |
| --- | --- |
| `app/worker/index.ts` (new) | Worker entry: forwards every request to the `QuietslotApp` Durable Object, which runs vinext's handler |
| `app/worker/db.ts` (new) | 60-line adapter from Durable Object SQLite to the `DatabaseSync` calls the app uses, plus a migration runner (versions in a `schema_migrations` table, because `pragma user_version` is not allowed there) |
| `app/lib/db/index.ts` | `tx()` uses the platform's `transactionSync` when present. The Node path is unchanged |
| `app/migrations/0001_init.sql`, `replica/schema.sql` | The `start_at` / `end_at` format check is split into three GLOBs. Workers' SQLite refuses a GLOB pattern over 50 bytes, and the first booking failed with "LIKE or GLOB pattern too complex". Same rule, same result on Node |
| `app/cloudflare.config.ts`, `app/vite.config.ts` (new, from `vinext init`) | Worker name `quietslot`, assets, `APP_URL`, the Durable Object export |
| `app/package.json` | `vinext init` added `"type": "module"`, vinext, `@vinext/cloudflare`, `cf`, `@cloudflare/vite-plugin`, Vite 8 and raised React 19.1.0 to ^19.3.1 (vinext's peer). vitest went from 2 to 5, because vitest 2 pins Vite 5. New scripts: `cf:check`, `build:cf-preview`, `preview:cf`, `preview:cf:reset`, `walk:cf` |
| `app/tsconfig.json` | `worker` excluded, so `next build` does not type-check Workers-only code |
| `app/scripts/walk-core-flow.mjs` (new) | The HTTP walk used below |
| `app/.gitignore`, `app/README.md` | Build output ignored. A short preview section |

Limits of this design, to accept or revisit before going live:

- Every request runs through one single-threaded object in one location. That matches the plan
  ("one process, one database file, one connection") and suits a small booking app. It does not
  scale out.
- The object's location is fixed when it is first created. If you need EU data residency, that has
  to be set in `worker/index.ts` before the first production request. It is not set now.

## Local Workers preview: what worked

`npm --prefix app run build:cf-preview`, then `npm --prefix app run preview:cf` (workerd through
`vite preview`, port 8799, local state in `app/.cloudflare/state`), then
`npm --prefix app run walk:cf`. The server was stopped afterwards and port 8799 refuses connections.

| step | result |
| --- | --- |
| 1. Sign up | **worked.** `/signup` 200, form post 303 to `/onboarding`, session cookie set, the same username again refused |
| 2. Onboarding | **worked.** `/onboarding` 200, form post 303 to `/event-types` |
| 3. Create an event type | **worked.** 303 to its editor, listed with link `http://localhost:8799/<host>/intro-chat`, an edit saved and read back |
| 4. Open the public booking page | **worked.** Profile and booking page 200 with no cookie, open slots listed for a guest in Europe/Berlin |
| 5. Book a slot | **worked** on the second attempt. The first attempt returned 500 (the GLOB limit above). After the fix: 303 to `/booking/<uid>?new=1` |
| 6. See the confirmation | **worked.** Page says "You're booked" and shows the meeting title |

Extra checks on the same preview, all passed: a double submit returns the same booking, the same
slot from a second tab gets "slot taken", the `.ics` route returns the event, the host sees the
booking, middleware redirects a signed-out visitor (307 to `/login`), logging in again works, an
unknown username is 404, the stylesheet under `/_next/static/` is served.

Read straight from the local database: `foreign_keys` = 1, migration 1 recorded, 2 outbox rows per
booking. A raw overlapping insert was refused by the trigger (`slot_taken`) and a malformed
timestamp by the check. After a server restart the earlier host's booking page and confirmation
still returned 200.

Not walked on Workers: weekly hours editor, guest cancel (both pass on Node in `smoke`).

## Production

- [ ] **separate production database, backups on, migrations in the deploy.**
  - Separate: yes by construction. The local preview database is a folder on this laptop and is
    never uploaded. The first deploy creates an empty production one from the `QuietslotApp` export
    in `cloudflare.config.ts`. There is no `d1 create` step and no database ID to copy.
  - Migrations: run by the app when the object starts after a deploy (`worker/db.ts`). Never by hand.
  - Backups: SQLite Durable Objects keep 30 days of point-in-time recovery, but restoring is an API
    call from inside the object and **no restore route is written**. Not done.
- [x] **env vars.** There is one, `APP_URL`, set in `cloudflare.config.ts` at build time (default
  `https://example.com`). No secrets, no `.env.example`. `QUIETSLOT_DB` is used only on Node.
- n/a **Stripe**: no payments.
- n/a **OAuth redirect URIs**: email and password only.
- n/a **Google OAuth verification**.
- n/a **email sending domain**: no email provider (see the email blocker above).

## Domain (Cloudflare, `example.com`)

A Worker custom domain needs the domain's DNS to be on Cloudflare. Cloudflare then creates the DNS
record and the certificate for the Worker itself, so the skill's `A @` and `CNAME www` rows do not
apply.

- [ ] **YOU**: buy the domain at any registrar.
- [ ] **YOU**: Cloudflare dashboard, add the site `example.com`, then at the registrar set the two
  nameservers Cloudflare shows you. Wait until the zone is "Active".
- [ ] `A @`: **not set by hand.** Created by Cloudflare when the Worker is deployed with
  `domains: ["example.com"]` (deploy step 4).
- [ ] **YOU**: `AAAA www -> 100::`, proxied (orange cloud). A placeholder so the redirect below has
  something to attach to.
- [ ] **YOU**: canonical host is the apex. Rules, Redirect Rules, create: hostname equals
  `www.example.com`, dynamic redirect to `concat("https://example.com", http.request.uri.path)`,
  status 301, preserve query string.
- n/a **SPF, DKIM, DMARC** for sending. Optional, because this domain sends no mail: **YOU** can add
  `TXT @ "v=spf1 -all"` and `TXT _dmarc "v=DMARC1; p=reject;"` so nobody can spoof it.
- [ ] **YOU**: HTTPS valid on `https://example.com` and on the www redirect. SSL/TLS, Edge
  Certificates, turn on "Always Use HTTPS".

## Watch

- [ ] error tracking: not set up. Adding `observability: { enabled: true }` to the worker in `cloudflare.config.ts` turns on Workers Logs.
- [ ] uptime checks: not set up. **YOU**: a health check on `https://example.com/login` (expects 200) and on one public booking page.
- [ ] analytics: none (so no banner). Cloudflare Web Analytics is cookie-free if you want one.
- [ ] core flow done on the live site, desktop and phone: not done, nothing is live.

First week: 5xx rate and CPU-limit errors on `POST /signup` and `POST /login`, any "slot_taken" or
"pattern too complex" errors in the logs, and Durable Object storage size.

## The real deploy: commands for you

Do none of this until the blockers at the top are closed and you say go. Every line is **YOU**: I
ran none of them. `cf` is Cloudflare's CLI, installed in `app/node_modules` by `vinext init`. I
could not run `cf` here, so confirm the two `cf` commands with `--help` first.

```sh
# 0. Clean checkout, then the gate again
python3 .claude/skills/replica-brand/sweep.py . --config replica/brand.json   # before any build
python3 .claude/skills/replica-diff/parity.py replica/features.csv
npm --prefix app ci
npm --prefix app test
npm --prefix app run build

# 1. YOU: sign in (opens a browser). From inside app/
cd app
npx cf auth login

# 2. YOU: your account ID (dashboard URL: dash.cloudflare.com/<account-id>)
export CLOUDFLARE_ACCOUNT_ID=<your account id>

# 3. YOU: first deploy, on the workers.dev address, to check it before the domain points at it
npm run deploy:vinext -- --dry-run    # validates the setup, builds and uploads nothing
APP_URL=https://quietslot.<your-subdomain>.workers.dev npm run deploy:vinext

# 4. YOU: walk the core flow on that address (creates one real test account)
node scripts/walk-core-flow.mjs https://quietslot.<your-subdomain>.workers.dev

# 5. YOU: once example.com is Active on Cloudflare, add this line to the worker in
#    cloudflare.config.ts, next to `name`:      domains: ["example.com"],
#    then deploy again with the real origin
APP_URL=https://example.com npm run deploy:vinext

# 6. YOU: walk it on the domain, then do it by hand on your phone
node scripts/walk-core-flow.mjs https://example.com
```

Production database steps, in order:

1. **YOU**: nothing to create. Step 3 creates the Durable Object namespace with SQLite storage.
2. The first request after step 3 creates the object and runs `0001_init.sql`. Automatic.
3. **YOU**: check it. Sign up on the live address. If that works, the schema is in place.
4. Later schema changes: add `app/migrations/0002_*.sql` and deploy. The runner applies it once.
   Never edit `0001_init.sql` again after the first production deploy.
5. **YOU**, before real users: decide on a restore route (not written) and on EU residency (not set).

To roll back a bad deploy: **YOU**, in the dashboard under Workers, `quietslot`, Deployments, pick
the previous version. A rollback does not undo a migration.
