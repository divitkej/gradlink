# Go-live test results

Test-by-test results of the go-live run on 2026-12-05. Companion to `pre-launch-audit-report.md` (findings), `production-readiness.md` (launch status) and `owner-go-live-actions.md` (what only the owner can do).

## Where each test ran

Statuses follow the go-live brief: **PASS** (verified in the stated environment), **FAIL**, **FIXED** (corrected and re-verified), **BLOCKED**, **REQUIRES MY ACTION** (needs the owner's inbox, phone, account or approval), **NOT APPLICABLE**.

The environment column matters. A test that passed locally is not a production test.

| Environment | What it is |
|---|---|
| Live | `https://gradleap.online`, read-only requests (no accounts created, nothing written) |
| Production DB (read-only) | Neon project `Gradlink` (`plain-tooth-17985241`), branch `production`, SELECT queries only |
| Test branch | Neon branch `go-live-e2e-test-2026-12-05` (`br-dry-paper-az2irvn7`), copied from production on 2026-12-05. The app connected as `e2e_app`, a login role that only inherits `gradlink_app`'s privileges, so every local run also tests the restricted role |
| Local | `next dev` on `localhost:3000` against the test branch, with email links read from the dev console instead of being sent |
| Local build | `opennextjs-cloudflare build` and `wrangler deploy --dry-run` (nothing uploaded) |

## Commands and totals

| Command | Result | Environment |
|---|---|---|
| `npm run typecheck` | PASS, 0 errors | Local |
| `npm run lint` | PASS, 0 errors, 2 warnings that were already on `main` (`launch-board/generate.mjs` lines 520 and 521, unused variables) | Local |
| `npm test` (new, `node --test`, no new dependency) | PASS, 28 / 28 | Local |
| `npm run test:e2e` (new, `scripts/e2e-api.mjs`) with `BASE=http://localhost:3000 E2E_MAIL_LOG=<dev log>` | PASS, 68 / 68, then removed its 8 test accounts | Local + test branch |
| UI sweep (Playwright, not committed: a session scratch script) | PASS, see the Responsive section | Local + test branch |
| `npx opennextjs-cloudflare build` | PASS | Local build |
| `npx wrangler deploy --dry-run` | PASS, 9,008.60 KiB, **1,892.76 KiB gzip** of the Free plan's 3,072 KiB (62%) | Local build |
| Cleanup script for the production test accounts | PASS on the test branch: dry run, real run, then a second run that refuses | Test branch |

`npm run check` now runs typecheck, lint and the unit tests, and the deploy workflow already calls it, so the unit tests run before every deploy. CI uses Node `22`, which runs the `.ts` tests directly, as the local Node 22.23.5 did.

## Unit tests (`tests/unit/`, 28)

| File | What it proves | Result |
|---|---|---|
| `crypto.test.ts` | Passwords verify only against their own hash; salts differ; malformed or missing hashes never verify; tokens are URL-safe and unique; session tokens round-trip and are refused when signed with another secret, edited, expired or garbage | PASS |
| `rules.test.ts` | Engagement score: 0 with no activity; check-in 10, booth 4, recruiter scan 6, attended session 6 (26 together), shortlist 8, booked session 2, follow-up 4; every line capped and the total never above 100. Leaderboard shows first name and last initial. Sign-up email rules (blocked, throwaway and reserved domains, subdomains, shared suffixes like `ac.ae`). Placement Pro entitlement (active, past-due grace, cancelled, expired). Which QR codes the scanner may open | PASS |
| `return-path.test.ts` | `?next=` after sign-in stays on the site: `//evil`, tab, backslash, dot-segment and encoded tricks refused | PASS |

## End-to-end API journeys (68, local + test branch)

Every check below passed on 2026-12-05.

**Registration and email confirmation**
1. Rejects a personal email for a student
2. Rejects an invalid email
3. Rejects a password under 8 characters
4. Rejects a student whose university is not on GradLeap
5. Rejects an unknown account type
6. Refuses a cross-site sign-up (Origin check)
7. Refuses a non-JSON (form) post
8. Owner signs up, cannot sign in before confirming, then confirms
9. A confirmation link cannot be used twice
10. An expired confirmation link is refused
11. A made-up confirmation token is refused
12. College signs up and confirms
13. Duplicate email is refused (409)

**Sign-in and sessions**
14. Wrong password and unknown email give the same 401 message
15. Correct sign-in creates a session that persists across requests
16. A tampered session cookie is rejected

**Domains and the owner**
17. A student domain waits for approval, so students can't sign up yet
18. College cannot create an event before its domain is approved
19. Non-owner gets 404 from the owner endpoints
20. Owner sees the overview and approves the domain

**Password reset**
21. Request, open, set new password, old one stops working
22. Reset request for an unknown email answers like a real one
23. An expired reset link is refused

**Profiles**
24. Company, second company and three students sign up and confirm
25. A student cannot sign up as a company with a university email
26. Student saves a profile; cannot set their own résumé score
27. A profile link must be http(s)
28. One student cannot edit another's profile

**Events and codes**
29. College creates a live event and alone receives its codes
30. A college cannot create an event in another account's name
31. Student can't join with the employer code; joins with the student code
32. Company joins with the employer code; second company stays out
33. An outsider can't read the event or its people
34. A wrong code is refused
35. Only the owner sees attendees; students and companies can't
36. Students see fellow students without email; company sees no email before a scan

**Sessions, booking and waitlist**
37. College creates a 1-place session; students cannot
38. Two students book the last place at once: exactly one gets it
39. Booking twice returns the same booking
40. Cancelling promotes the waitlisted student and notifies them
41. An outsider cannot book an event's session

**QR scans, attendance, passport and score**
42. A scan without the QR key records nothing
43. A scan with a wrong key records nothing
44. A scan cannot be recorded in someone else's name
45. An outsider company cannot record a scan at the event
46. A real QR scan (with key) is recorded, and unlocks the email for that company
47. The student scans the company's QR (booth visit)
48. College checks the student in by scanning their QR
49. Students cannot mark attendance; the organiser can, and repeating changes nothing
50. Attendance cannot be marked for someone with no booking
51. Passport shows the attended stop and the server score adds up (26: check-in 10, booth 4, recruiter scan 6, attended session 6), the same for the student and the college
52. A duplicate scan does not inflate the score
53. Companies never see scores or analytics
54. One student cannot read another's analytics
55. Un-marking attendance puts the booking back

**Company workflows**
56. Company shortlists and messages a student it scanned
57. An outsider cannot message people at the event
58. A company cannot read someone else's messages
59. Bulk message only reaches students the company met
60. Interview invite: send, accept a proposed time, lands in applications
61. Offer is recorded and visible to the college
62. A company cannot record an offer for a student it never met
63. Student joins the queue, company calls them, student is notified

**Files, sign-out and persistence**
64. Résumé upload: the owner and a company at the event can open it, a fellow student cannot
65. An HTML file can't be uploaded as a résumé
66. Signed-out and anonymous requests get 401 from the data API
67. Signing back in shows the same saved data
68. Change password needs a recent sign-in and signs out other devices

What these do **not** prove: that real email arrives (links were read from the dev console), that the Workers runtime behaves the same as `next dev` (an earlier run on `wrangler dev` passed 144 checks, see `launch.md`), or anything about a real phone camera.

## Browser checks (Playwright, local + test branch)

| Test | Result |
|---|---|
| UI sign-in through the real form lands on the right dashboard: student `/dashboard/student`, company `/dashboard/company`, college `/dashboard/event-manager` | PASS |
| 162 page loads across public, student, company, college and owner pages: no uncaught JavaScript errors. The 320 to 375 px re-run of 10 pages also logged no console errors | PASS |
| Scanner: a Wi-Fi QR payload stays on `/scan` with "That isn't a GradLeap QR code" | FIXED (before the fix it was passed to the router) |
| Scanner: `//evil.example/phish` stays on `/scan` with the message | FIXED |
| Scanner: `https://evil.example/login` stays on `/scan` with the message | FIXED |
| Scanner: `../admin` stays on `/scan` with the message | FIXED |
| Scanner: a real company link opens `/scan/company/<id>` | PASS |
| Scanner: camera denied (headless browser has no camera) shows "Couldn't access the camera. Allow camera permission, or paste the QR link below." | PASS (simulated, not a real phone) |

## Responsive (Playwright viewport emulation, not real devices)

Widths 320, 360 and 375 px on `/`, student applications, `/scan` (all three roles), student dashboard and passport, company dashboard, `/admin` and the college console. Earlier in the run: 375, 390, 768 and 1440 px on every public and signed-in page.

| Finding | Width | Result |
|---|---|---|
| `/admin` header pushed the Refresh button off the screen | 375, 390 | FIXED in "Let the owner dashboard header wrap on narrow phones", re-checked at 320 to 375: no overflow |
| Every page listed above | 360, 375, 390, 768, 1440 | PASS, no horizontal scroll |
| `/` (hero dashboard preview), 26 px too wide | 320 only | FAIL, Low (see audit report) |
| Student applications: "Add application" button, 14 px | 320 only | FAIL, Low |
| `/scan` header role chip, 27 to 36 px for all roles | 320 only | FAIL, Low |
| Company dashboard cards, 17 px | 320 only | FAIL, Low |

320 px is the original iPhone SE class. Fixing these means reflowing headers and cards, which the brief rules out as a redesign, so they are recorded and left.

## Live site (read-only)

| Test | Result |
|---|---|
| `/`, `/sign-in`, `/sign-up`, `/students`, `/pricing`, `/privacy`, `/terms`, `/reset-password`, `/verify-email`, `/dashboard`, `/admin`, `/scan` answer 200 | PASS |
| Unknown path and `/events` answer the branded 404 | PASS |
| `/api/health` answers 200 with the database connected | PASS |
| `/robots.txt`, `/sitemap.xml`, `/opengraph-image.png`, `/twitter-image.png`, `/icon.svg`, `/apple-icon.png` answer 200 | PASS |
| `/favicon.ico` | FAIL live (404), FIXED locally (redirects to `/icon.svg`), not deployed |
| Canonical link on public pages | FAIL live (none), FIXED locally, not deployed |
| Title, description, Open Graph and Twitter tags with a 1200 x 630 image on `/` | PASS |
| Security headers: CSP, HSTS 2 years with subdomains, `X-Frame-Options: DENY`, nosniff, Referrer-Policy, Permissions-Policy (camera self only), COOP | PASS |
| `www.gradleap.online` and `gradlink.divitkej.workers.dev` redirect 308 to `https://gradleap.online/` | PASS |
| `students.gradleap.online` answers 200 | PASS |
| Cloudflare Web Analytics beacon in the live HTML | FAIL: none found, though the Privacy Policy says it is used |
| WhatsApp and LinkedIn link previews | REQUIRES MY ACTION |

## Email

| Test | Result |
|---|---|
| Confirm and reset links are built from `APP_URL` (`https://gradleap.online` in `wrangler.jsonc`), or the student host when the request came from it, never localhost | PASS (code) |
| Sender `GradLeap <contact@gradleap.online>` (`EMAIL_FROM` in `wrangler.jsonc`) | PASS (config) |
| DNS: Resend DKIM `resend._domainkey`, `send` subdomain SPF and MX present | PASS |
| DNS: DMARC is `v=DMARC1; p=none` with no report address | FAIL, Medium (spoofing is not refused) |
| Resend delivery logs | BLOCKED: the Resend connector in this session belongs to another Resend account (its only domain is not `gradleap.online`, and it has sent no emails) |
| Real inbox delivery of a confirm email | REQUIRES MY ACTION (Gmail connector needs signing in again; also needs a production sign-up, which needs approval) |
| Real inbox delivery of a reset email | PASS on 2026-11-12 (owner's Gmail inbox, see `launch.md`); not re-run today |

## Production database (read-only)

| Test | Result |
|---|---|
| `gradlink_app` has SELECT, INSERT, UPDATE and DELETE on every public table, no TRUNCATE, no CREATE in the schema, no create-role or create-database, and default privileges cover tables `neondb_owner` creates later | PASS |
| The app works with only `gradlink_app`'s privileges | PASS on the test branch (every local run above) |
| The live site connects as `gradlink_app` | FAIL: the only application connection was `neondb_owner` through the pooler |
| No profile without credentials, no credential/profile email mismatch, no duplicate emails, no role row with the wrong role, no booking over capacity, no waitlisted booking with room | PASS |
| Orphaned role rows | FAIL: 8 (5 colleges, 1 company, 2 students, all `example.com`, from September and October testing) |
| Test accounts | FAIL: 4 of the 6 profiles are `example.com` test accounts; cleanup script ready |
| Events, scans, sessions, bookings, messages | 0 rows: nothing to test against in production yet |
| `event_passes` table | 0 rows and no code uses it (dead since the tiered pricing was removed) |
| Restore window | 6 hours (`history_retention_seconds` 21600, the Free plan maximum) |

## Not tested here (needs a person or a device)

| Test | Status |
|---|---|
| Two-phone QR scan (student scans booth, college checks student in) on real phones | REQUIRES MY ACTION |
| Camera permission granted, switching cameras, scanning a printed QR | REQUIRES MY ACTION |
| Landing page smoothness and heat on a low-end Android phone | REQUIRES MY ACTION |
| Confirm email arrives in a real inbox (not spam) and its link works | REQUIRES MY ACTION |
| Lighthouse or real-user LCP and CLS | NOT run: no Lighthouse in this environment and the brief allows no new tool; bundle size is the measured proxy |
