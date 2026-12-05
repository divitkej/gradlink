# Pre-launch audit report

Master audit of GradLeap (`https://gradleap.online`) for go-live, run on 2026-12-05 against `main` at "Merge pull request #81" plus the fixes on branch `claude/gracious-curie-ncb7n8`. Statuses: PASS, FAIL, FIXED, BLOCKED, REQUIRES MY ACTION, NOT APPLICABLE (definitions in `go-live-test-results.md`).

Companion documents:

| Document | What it holds |
|---|---|
| `go-live-test-results.md` | Every test, where it ran and its result |
| `security-remediation.md` | Security findings S1 to S14 |
| `owner-go-live-actions.md` | The 15 actions only the owner can do, with steps |
| `production-readiness.md` | Production configuration and the launch verdict |

## 1. Baseline

The brief named an earlier audit at commit `60723d9` on branch `claude/lucid-gates-8xzp5j`, with its report in this file. Neither the commit nor the branch exists on GitHub, and no commit in the repository's history holds this file, so that work was not recoverable and could not be reconciled line by line. Its findings, as quoted in the brief (owner database role, 35 tables of grants, four `example.com` accounts, the 21st.dev key, six pill-shaped components, about 1,895 KiB of Worker bundle, no automated tests), were all re-checked from scratch and appear below with today's evidence. This report replaces it.

The repository's own checklists (`launch.md`, `security.md` and the others in this folder) were up to date with `main` and are the source for earlier fixes.

## 2. What changed in this run

Two commits on `claude/gracious-curie-ncb7n8`, not pushed or deployed:

| Commit | Change |
|---|---|
| "Open only GradLeap codes in the scanner, add canonical URLs and tests, square off pill labels" | Scanner opens only GradLeap profile codes (`lib/scan-link.ts`, `components/scan/Scanner.tsx`); canonical URLs on public pages; `/favicon.ico` redirects to `/icon.svg`; labels and chips use the small radius instead of full pills; 28 unit tests (`tests/unit/`, `npm test`, Node's built-in runner); the 68-check end-to-end API test (`scripts/e2e-api.mjs`, `npm run test:e2e`, localhost and a test database only); `npm run check` now includes the unit tests |
| "Let the owner dashboard header wrap on narrow phones" | `/admin` header no longer pushes Refresh off screen at 375 and 390 px |

A third commit adds these five documents and the checklist updates.

## 3. Findings by area

### Authentication and email

| Item | Status | Evidence |
|---|---|---|
| Registration validation (email, password, role, domain rules) | PASS | e2e 1 to 7, 13, 17, 25; unit tests for domain rules |
| Confirm token: single use, expiry, made-up tokens | PASS | e2e 8 to 11 (local) |
| Sign-in: same message for wrong password and unknown email; persistence; tampered cookie | PASS | e2e 14 to 16, 67 |
| Password reset: request, expiry, reuse, old password refused, other sessions signed out | PASS | e2e 21 to 23, 68 (local) |
| Protected routes and data API when signed out | PASS | e2e 66; live: data API 401, admin API 404 |
| Links in emails use `https://gradleap.online` | PASS | `APP_URL` in `wrangler.jsonc`; `lib/server/auth-api.ts` |
| Sender `GradLeap <contact@gradleap.online>` through Resend | PASS | `EMAIL_FROM` in `wrangler.jsonc`; DKIM and `send` records live |
| Confirm email arrives in a real inbox | REQUIRES MY ACTION | Never checked live. Owner action 2 |
| Reset email arrives in a real inbox | PASS on 2026-11-12 (`launch.md`); not re-run | Owner action 3 re-checks |
| Resend delivery logs | BLOCKED | The connector in this session belongs to another Resend account. Owner action 1 |
| Gmail inbox check | BLOCKED | Gmail connector needs signing in again. Owner action 1 |
| DMARC policy | FAIL (Medium) | `p=none`, no `rua`. Owner action 3 |
| Sign-out ends the session on the server | FAIL (Low) | Clears the cookie only. S5 |

Acceptance criterion "a new user can register, receive a confirmation email, verify, sign in, reset, change password, sign in again": every step passed locally; the two email-arrival steps are REQUIRES MY ACTION.

### Database

| Item | Status | Evidence |
|---|---|---|
| `gradlink_app` privileges: CRUD on every public table, no TRUNCATE, no CREATE, default privileges for future tables, not a superuser member | PASS | Read-only queries on `production` |
| No sequences or functions that need extra grants | PASS | None in `public` (ids are text UUIDs) |
| App needs nothing beyond `gradlink_app` | PASS | All local runs used `e2e_app`, which only inherits `gradlink_app` |
| Live site uses `gradlink_app` | FAIL (High) | Pooler connection is `neondb_owner`. S1, owner action 4 |
| Integrity: credentials, emails, roles, events, codes, registrations, scans, bookings, waitlists, messages | PASS | 16 consistency checks, all 0 |
| Orphaned role rows | FAIL (Low) | 8 `example.com` rows. Owner action 6 |
| Test accounts | FAIL (Low) | 4 of 6 profiles. Script tested on a copy. Owner action 6 |
| Concurrent booking of the last place | PASS | e2e 38 (row lock inside a transaction) |
| Attendance idempotent and owner-only | PASS | e2e 49, 50, 55 |
| Score consistent between student and college, duplicate scans do not count twice | PASS | e2e 51, 52 |
| Unused `event_passes` table | Low | 0 rows, no code. Decision 15n |
| Backups | REQUIRES MY ACTION | 6-hour history on the Free plan; older archived branches exist, the newest backup from 2026-10-29. Owner actions 5 and 15m |
| Production has no events, sessions, scans or messages yet | Note | Real-device tests need one test event (owner action 10) |

No schema change was needed, so no migration is proposed.

### Roles and journeys

All journeys ran end to end on the local server against the test branch. The brief's "organiser" and "college" are the same account type in GradLeap (`event_manager`, shown as "College" or "Event Manager"); there is no separate organiser role.

| Journey | Status | Evidence |
|---|---|---|
| A. Student: register, verify, sign in, profile, join event, book session, scan, attendance, passport, score, sign out, sign back in | PASS (local) | e2e 24 to 55, 67 |
| B. Organiser (college): event, codes, sessions, bookings, attendance, duplicate attendance, passport and score | PASS (local) | e2e 29 to 55 |
| C. College: attendees, analytics, restricted data, profile | PASS (local), with a gap | e2e 35, 36, 53, 54. The college sidebar has no Profile page by owner decision (`audit-follow-ups.md`) |
| Company: join, scan, shortlist, message, bulk message, interviews, offers, queue, résumés | PASS (local) | e2e 32, 46, 56 to 65 |
| D. Admin: owner pages, domain approval, non-owner refused | PASS (local); live signed-out 404 PASS | e2e 19, 20; owner action 9 for the live signed-in check |
| Admin "user, company, event, organiser management" | NOT APPLICABLE | The owner pages are an overview and college domain approvals only. No management screens are advertised, so none were invented |
| Notifications | PASS (local) | e2e 40, 63 (in-app only; no email notifications are built or claimed) |

### QR scanner, attendance, passport and score

| Item | Status | Evidence |
|---|---|---|
| Valid QR opens the profile; a scan needs the QR key; wrong or missing key records nothing | PASS | e2e 42 to 47; browser check |
| Invalid QR (Wi-Fi, other sites, `//`, `../`) | FIXED | S3 |
| Scan in someone else's name, outsider scans, wrong event | PASS | e2e 44, 45 |
| Duplicate scan does not change the score | PASS | e2e 52 |
| Expired QR | NOT APPLICABLE | QR codes do not expire by design (S8) |
| Session-specific QR | NOT APPLICABLE | Attendance is marked by the organiser per booking, not by scanning a session code |
| Score computed on the server and capped | PASS | `lib/engagement.ts` called by the server; unit tests; e2e 51 |
| Client cannot set attendance or scores | PASS | e2e 26, 49 |
| Camera denied | PASS (simulated) | Browser check, message shown |
| Camera granted on a phone, printed QR, network loss | REQUIRES MY ACTION | Owner actions 10 and 11 |
| Camera switching | NOT APPLICABLE | Rear camera only, no switch in the app |

### Public website and marketing accuracy

| Item | Status | Evidence |
|---|---|---|
| All public routes 200, branded 404 | PASS | Live |
| Footer and navbar links | PASS | `landing-page.md` automated checks; no change since |
| Contact information | FAIL (Low) | Personal Gmail as `OPERATOR.email`. Decision 15k |
| Marketing claims vs product | FAIL (Medium) | Table below. Decision 15a to 15i |
| Privacy Policy analytics sentence | FAIL (Low) | No beacon live. S11, decision 15j |

#### Marketing accuracy

Checked against the code by a read-through of every landing, pricing and legal component, with the main citations re-checked by hand. Nothing was changed: each line needs the owner's approval (owner action 15).

| Claim | Where | Finding | Proposed wording |
|---|---|---|---|
| "Setup in 48 hours" | `components/landing/CTASection.tsx` | Colleges wait for manual domain approval with no deadline | "Set up your first event in minutes once approved" |
| "No contract lock-in" | same | Contradicts the Terms: Pro is a year in advance, renewing, not refunded | "Start free, upgrade when you need reports" |
| "Dedicated onboarding" | same | A service promise with nothing behind it | Keep only if it will be done, else "Personal help getting started" |
| "Priority support" | `lib/billing.ts` | No support channel beyond one email | "Email support from the GradLeap team" |
| "Live scan monitor" | `lib/billing.ts` | College dashboard does not refresh by itself | "Scan monitor for every event" |
| "real-time layer", "in real time" | `SpatialShowcaseSection.tsx`, `AnalyticsSection.tsx` | Same | "live layer", "on its dashboard" |
| "A verified career identity for every student" | `SpatialShowcaseSection.tsx` | Only certificates and coding scores are verified | "One career profile for every student, with verified certificates and coding scores" |
| "Avg response 1.8 days" | `AnalyticsSection.tsx` | The product never computes response time | "Interviews booked: 19" |
| Leaderboard and recent scans cards with a pulsing "Live" badge | `LiveEventSection.tsx` | Not labelled as sample data, unlike every other mock card | Add the sample-data label, drop the pulse |
| "AED 3,600 per campus / year" | `lib/billing.ts`, Terms | The charge comes from the `STRIPE_PRICE_PRO` secret, which is not set | Set the Stripe price to match before taking payments |
| Free for students and employers; Starter features; Pro report, CSV, year-over-year, league table; booth queues; passport; sessions and waitlists; interviews and offers; readiness and résumé checks; candidate pipeline | Landing and pricing | Built and tested | No change |
| Integrations (LinkedIn, ATS, WhatsApp, SMS, AI) | Nowhere | Not claimed | No change |

Unbuilt features already listed in `features-to-build.md` stay tracked there.

### Design, responsive and accessibility

| Item | Status | Evidence |
|---|---|---|
| Pill-shaped labels and chips | FIXED | 12 places changed to `var(--r-sm)`; avatars, dots, bars, counts and toasts left round on purpose. `dashboard.md` |
| `/admin` header overflow at 375 and 390 px | FIXED | Re-checked at 320 to 375 |
| No horizontal scroll at 360 px and wider | PASS | Every page tested, emulated |
| Overflow at 320 px on 4 screens | FAIL (Low) | Left as is: fixing means reflowing, which the brief rules out |
| Real phone and tablet rendering | REQUIRES MY ACTION | Owner actions 10 to 12 |
| Accessibility | Not audited | No screen-reader or contrast audit was run in this pass; recommended after launch |

### SEO and social previews

| Item | Status |
|---|---|
| Title, description, Open Graph and Twitter tags, 1200 x 630 image | PASS (live) |
| `robots.txt` and `sitemap.xml` | PASS (live) |
| Canonical URLs | FIXED locally, not deployed |
| `/favicon.ico` | FIXED locally, not deployed |
| `og:url` on sub-pages points at the home page (inherited from the layout) | Low, left: share cards on sub-pages show the home page card, which is the intended brand card |
| Structured data (JSON-LD) | NOT APPLICABLE for launch |
| WhatsApp and LinkedIn previews | REQUIRES MY ACTION (actions 13, 14) |

### Performance

| Item | Status | Evidence |
|---|---|---|
| Worker bundle | PASS | 1,892.76 KiB gzip of 3,072 KiB |
| Public pages answer within about 1.7 s from this container, uncached | PASS | Live `curl` timings, 0.4 to 1.7 s |
| Fonts self-hosted at build (`next/font`), no runtime third-party scripts | PASS | `app/layout.tsx`, CSP |
| LCP, CLS, INP | Not measured | No Lighthouse here and no new tools allowed |
| Low-end Android smoothness and heat | REQUIRES MY ACTION | Action 12 |

### Integrations inventory

| Service | Used for | Configured | Failure behaviour | Status |
|---|---|---|---|---|
| Cloudflare Workers (`gradlink`) | Hosting, custom domains, KV `UPLOADS`, WAF rate rule on `/api/auth/*` | `wrangler.jsonc`, GitHub Actions deploy | Health check after each deploy | PASS |
| Neon Postgres (`Gradlink`, Singapore) | All data, per-IP rate limits | `DATABASE_URL` secret | `/api/health` reports the database | PASS, with S1 open |
| Resend | Confirm and reset emails | `RESEND_API_KEY` secret, `EMAIL_FROM` | Rejected sends are logged; without the key, accounts confirm at once | PASS (config); inbox REQUIRES MY ACTION |
| Stripe | Placement Pro checkout and webhook | No Stripe secrets set | Checkout shows "email us to upgrade"; webhook answers 503 | NOT APPLICABLE for launch (payments off). Set all three secrets together before taking payments |
| Coursera, Credly, LeetCode, Codeforces | Verifying student certificates and coding scores | Public endpoints, 12 s timeouts | The item stays unverified | PASS earlier (`launch.md`, 144 checks); not re-run |
| jsQR | Decoding QR in browsers without a native detector | Bundled library | Camera error message | PASS |
| GitHub Actions | Typecheck, lint, unit tests, migrate, deploy, health | Repository secrets | Deploy skipped without secrets | PASS (workflow read; not run here) |
| Cloudflare Web Analytics | Named in the Privacy Policy | Not present on the live site | n/a | FAIL (accuracy), S11 |

No authentication provider beyond GradLeap's own; no other service is used.

## 4. Remaining risks in one place

| Risk | Severity | Owner |
|---|---|---|
| Live site on the owner database role | High | Action 4 |
| 21st.dev key in public history | High (third-party account only) | Action 7 |
| Confirm email never seen arriving | High for launch (blocks every sign-up if broken) | Actions 1, 2 |
| No real-device QR test | High for launch (core flow) | Actions 10, 11 |
| Misleading launch claims | Medium | Action 15 |
| DMARC `p=none` | Medium | Action 3 |
| 6-hour restore window | Medium | Actions 5, 15m |
| Test accounts in production | Low | Action 6 |
| Low findings S5 to S13 | Low | Decisions 15 |
| Code fixes not deployed | Blocks the FIXED items going live | Approval to merge and deploy |
