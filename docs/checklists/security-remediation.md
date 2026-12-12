# Security remediation

Security findings from the go-live review on 2026-12-05, with severity, impact, fix and how the fix was verified. Earlier fixes stay in `security.md`, which remains the checklist for the launch board; this file is the go-live record. Statuses as in `go-live-test-results.md`.

## Summary

| # | Finding | Severity | Status |
|---|---|---|---|
| S1 | The live site connects to the database as the owner role | High | FIXED on 2026-12-11 |
| S2 | A 21st.dev API key sits in the public git history | High until revoked | REQUIRES MY ACTION |
| S3 | The QR scanner opened any code or link it was given | Medium | FIXED (not deployed) |
| S4 | DMARC is `p=none`, so mail pretending to be `gradleap.online` is not refused | Medium | REQUIRES MY ACTION |
| S5 | Signing out does not end the session on the server | Low | Open, accepted for launch (recommendation below) |
| S6 | Sign-up says when an email already has an account | Low | Open, accepted |
| S7 | The lockout message shows that an account exists | Low | Open, accepted |
| S8 | A profile's QR scan key never changes | Low | Open, accepted |
| S9 | Joining an event by code has no per-IP limit | Low | Open, recommendation below |
| S10 | Placement Pro is enforced in the browser only | Low (revenue, not data) | Open, recommendation below |
| S11 | The Privacy Policy names Cloudflare Web Analytics, which the live site does not load | Low (accuracy) | REQUIRES MY ACTION (decision) |
| S12 | Production `AUTH_SECRET` cannot be shown to differ from local copies | Low | REQUIRES MY ACTION (optional rotation) |
| S13 | CSP allows inline scripts and styles | Low | Accepted (Next.js needs it) |
| S14 | Four test accounts and eight orphaned rows in production | Low (data hygiene) | Accounts deleted on 2026-12-10; the eight orphaned rows remain |

No Critical findings. One High finding remains, and it needs the owner (S2). S1 was fixed on 2026-12-11.

## Findings

### S1. The live site connects as the owner role (High)

- **Evidence.** Read-only query on production, 2026-12-05: the only application connection in `pg_stat_activity` was `neondb_owner` through the pooler. `neondb_owner` is in `neon_superuser`, can create roles and databases and bypasses row security.
- **Impact.** Any bug that lets a request reach SQL it should not (none is known: every query is parameterised) could drop tables, read every table or create roles.
- **Fix.** Switch the Worker's `DATABASE_URL` secret to the pooled `gradlink_app` connection string. `gradlink_app` already exists on `production` with only SELECT, INSERT, UPDATE and DELETE on all tables, no TRUNCATE, no CREATE, and default privileges for future tables.
- **Verified so far.** The whole app ran on the test branch as `e2e_app`, a role that only inherits `gradlink_app`, and passed all 68 journeys and the UI sweep: the app needs nothing the restricted role lacks. Migrations keep using `NEON_MIGRATE_URL` (owner) in the deploy workflow, so they are unaffected.
- **Fixed on 2026-12-11.** The Worker's `DATABASE_URL` secret was set to the pooled `gradlink_app` connection string with `npx wrangler secret put DATABASE_URL`, after checking that the role can log in, has the four row privileges on all 35 tables and is refused create and truncate. `/api/health` says the database is connected, a failed sign-in writes its rate-limit row, and `pg_stat_activity` shows no owner-role connection from the site. The site talks to Neon over HTTP, so its queries are too short to appear there; the Worker version from the secret change serving all traffic is the proof that it uses the new login.

### S2. 21st.dev API key in public git history (High until revoked)

- **Evidence.** The repository is public. The baseline commit's `.mcp.json` held the `magic` server's key. The file has read it from `TWENTY_FIRST_API_KEY` since "Remove the committed 21st.dev API key from .mcp.json", but the old value stays in history and in read-only pull-request refs on GitHub.
- **Impact.** Anyone can use the key against the holder's 21st.dev account (quota and billing). It gives no access to GradLeap, its users or its data.
- **Fix.** Revoke the key at 21st.dev and issue a new one, kept only in the developer's environment. Rewriting history would not remove it from GitHub's pull-request refs, so revocation is the fix.
- **Other secrets.** Every commit was scanned for Stripe live and test keys, Resend keys, Stripe webhook secrets, Neon passwords, Postgres URLs with passwords and `AUTH_SECRET` values: none found. `.env.example` and `.dev.vars.example` hold placeholders only, and `.dev.vars` and `.env*` are git-ignored. The baseline `.mcp.json` also names a Supabase project id (an id, not a credential; Supabase is no longer used).
- **Still to verify.** Owner action 7. Claude cannot see the 21st.dev account, so the owner confirms the old key shows as revoked.

### S3. The QR scanner opened any code or link (Medium, FIXED)

- **Evidence.** `components/scan/Scanner.tsx` passed any decoded QR value or pasted text containing `/scan/` to the router, and a bare id was put into a path unchecked. A QR sticker placed over a booth's code could send students to a look-alike sign-in page, and a Wi-Fi or text code produced a broken page.
- **Fix.** `lib/scan-link.ts` accepts only `/scan/student/<id>` and `/scan/company/<id>` with ids of letters, digits and dashes. A full URL on any host is reduced to that path, so a code can never leave the site. Anything else keeps the camera running and shows "That isn't a GradLeap QR code." Bare ids are checked the same way.
- **Verified.** Unit tests (Wi-Fi payload, `javascript:`, `data:`, `mailto:`, `//evil`, other paths, `../`, encoded slashes). Browser check: Wi-Fi, `//evil.example/phish`, `https://evil.example/login` and `../admin` all stayed on `/scan` with the message; a real company link opened. Commit "Open only GradLeap codes in the scanner, add canonical URLs and tests, square off pill labels". Live after the deploy is approved.

### S4. DMARC is `p=none` (Medium)

- **Evidence.** `_dmarc.gradleap.online` is `v=DMARC1; p=none` with no `rua`. SPF on the root allows Hostinger only (`~all`); Resend sends from `send.gradleap.online` with its own SPF and signs with `resend._domainkey`, so GradLeap's own mail passes DMARC through DKIM.
- **Impact.** Mail forged as `contact@gradleap.online` (for example a fake password reset) is not quarantined, and nobody gets reports.
- **Fix.** Add a report address now, watch reports for a week, then move to `p=quarantine`. Owner action 2 has the exact records. Do this only after a confirm email and a reset email are seen passing DKIM, so real mail is not quarantined.

### S5. Signing out does not end the session on the server (Low)

- **Evidence.** The session cookie is a signed token valid for 30 days. Sign-out clears the cookie in that browser; the token itself stays valid until it expires or the password changes (password change bumps `session_version`, which the e2e suite confirmed signs out other devices).
- **Impact.** A cookie copied from a shared computer before sign-out keeps working. The cookie is HttpOnly, so page scripts cannot read it.
- **Recommendation.** Bump `session_version` on sign-out (one UPDATE in the sign-out handler). That also signs the user out of their other devices, which is a product choice, so it is left for the owner.

### S6 and S7. Account enumeration (Low)

- Sign-up with an existing email answers 409 "already has an account", and after 10 wrong passwords the lockout message appears only for real accounts. Sign-in and reset requests do not reveal accounts (same message and timing, verified by the e2e suite). Sign-up has to tell people they already have an account, so this is accepted. Per-IP limits (50 sign-ups an hour) and the Cloudflare rule on `/api/auth/*` slow bulk probing.

### S8. A profile's QR scan key never changes (Low)

- The key is an HMAC of the profile id under `AUTH_SECRET`, so it is the same at every event and is never shown in the app except inside the QR. Someone who photographs a student's QR could record a scan of that student at an event both attend. Both people must be registered at the event, and a repeated scan adds a row but not points (the score counts distinct people, e2e check 52). Rotating `AUTH_SECRET` changes every key. Accepted for launch; a per-event key would be the next step.

### S9. No per-IP limit on joining an event by code (Low)

- Codes are 6 characters from a 31-letter alphabet (about 887 million values per event, three codes per event) and the caller must be signed in. The Cloudflare rate rule covers `/api/auth/*` only. Recommendation: apply the existing `lib/server/rate-limit.ts` limiter to `joinEventByCode` (for example 30 wrong codes per 15 minutes per IP). Not done here because it changes a core flow without a failing case to test against.

### S10. Placement Pro is enforced in the browser only (Low)

- `components/dashboard/OutcomeReportCard.tsx` checks the plan and builds the report and CSV in the browser from data a college can already read as event staff. A college that edits the page can get the report without paying. No one gets data they could not already see, so this is a revenue issue only. Recommendation: build the report on the server and check `isPro` there before Stripe goes live.

### S11. Privacy Policy names Cloudflare Web Analytics (Low, accuracy)

- `components/legal/PrivacyPolicy.tsx` (lines 62 and 170) says the site uses Cloudflare Web Analytics; the live home page has no analytics beacon (the CSP allows one). Either switch Web Analytics on for `gradleap.online` in the Cloudflare dashboard, or approve removing the sentence. Owner action 15.

### S12. `AUTH_SECRET` (Low, optional rotation)

- Production `AUTH_SECRET` passes the 32-character check, but whether it equals any local copy cannot be read back. Rotating it signs everyone out, makes outstanding confirm and reset links fail, and changes every QR scan key (printed QR codes stop recording scans). Today there are no real users or printed codes, so before launch is the cheapest time. Owner action 8.

### S13. CSP allows inline scripts and styles (Low, accepted)

- Next.js inlines its bootstrap script and the app uses inline styles. Everything else is locked to the site itself, `frame-ancestors 'none'`, `object-src 'none'`, `form-action 'self'`. No `dangerouslySetInnerHTML`, `innerHTML`, `eval` or `new Function` in the app code.

### S14. Test accounts and orphaned rows in production (Low)

- 4 `example.com` accounts (2 colleges, 1 student, 1 company, created 2026-10-06 in testing) with no event activity, plus 8 orphaned `example.com` role rows from September and October. 20 rows in all: 4 profiles, 4 credentials, 4 role rows, 8 orphans. The two real accounts are untouched by the script. Owner action 6 holds the script, which passed a dry run, a real run and a refused re-run on the test branch.
- **2026-12-10.** The four accounts, their four role rows and their logins were deleted in one transaction on production. Still open: the eight orphaned `example.com` role rows (2 students, 1 company, 5 colleges, none linked to an account). The action 6 script now refuses, because it expects the four accounts to be there; the orphans need their own delete.

## Already sound (re-checked today)

| Area | Evidence |
|---|---|
| Passwords | PBKDF2-SHA256, 100,000 iterations, random salt, constant-time compare (unit tests) |
| Session cookie | HttpOnly, SameSite=Lax, Secure on https, signed; tampered, re-signed and expired tokens refused (unit and e2e tests) |
| Email and reset tokens | Random, stored as SHA-256, single use, expire; reuse and expiry refused (e2e) |
| CSRF | Origin check and JSON-only bodies on the API (e2e: cross-site and form posts refused) |
| Authorisation | Ownership comes from the session, never the request; role, event membership and staff checks on every data operation (e2e checks 26 to 65) |
| SQL injection | Every query parameterised; dynamic columns from fixed allowlists |
| Uploads | Type from the extension, allowlisted per kind; HTML refused (e2e); files readable only by the owner and people at the same event, résumés not by fellow students |
| Redirects | `?next=` resolved and checked against the site's origin (unit tests); scanner now limited too (S3) |
| Admin | `/admin` data comes from `ADMIN_EMAILS` on the server; non-owners get 404 (e2e) |
| Headers | CSP, HSTS, frame, nosniff, referrer, permissions and COOP live on `gradleap.online` |
| Rate limits | Per-IP limits in Postgres plus the Cloudflare rule on `/api/auth/*` |
| Dependencies | No new dependency added in this work |
