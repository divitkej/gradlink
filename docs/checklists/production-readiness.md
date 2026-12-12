# Production readiness

Production configuration and the launch verdict as of 2026-12-05. Update this file as owner actions are completed (`owner-go-live-actions.md`), and change the verdict only when every critical row is PASS.

## Verdict: not ready for go-live

The code is in good shape. All 68 end-to-end journeys pass with the restricted database role, the 28 unit tests pass, the build fits the Free plan, and there are no Critical security findings. Launch is still blocked by:

1. ~~The live site runs as the database owner role~~ Fixed on 2026-12-11 (owner action 4).
2. **No confirm email has been seen arriving** in a real inbox. If it fails, nobody can sign up. Owner actions 1 and 2.
3. **The core QR flow has never run on real phones.** Owner actions 10 and 11.
4. **Launch claims that over-promise** ("No contract lock-in" contradicts the Terms). Owner decision 15.
5. **This run's fixes are not deployed**: the scanner fix, canonical URLs, `/favicon.ico`, square labels and the admin header. They need approval to merge and deploy.
6. **The exposed 21st.dev key is not revoked** (owner action 7) and **the test accounts are not cleaned up** (action 6).

## Production configuration

| Item | Value | Checked |
|---|---|---|
| Domain | `https://gradleap.online`; `www` and `gradlink.divitkej.workers.dev` redirect to it; `students.gradleap.online` serves student sign-up | Live, 2026-12-05 |
| Hosting | Cloudflare Worker `gradlink`, account `divitkej`, Free plan, targeted placement in `aws:ap-southeast-1`, next to the database | `wrangler.jsonc` |
| Build | Next.js 16 with `@opennextjs/cloudflare`; Worker bundle 1,892.76 KiB gzip of 3,072 KiB | Dry run, 2026-12-05 |
| Deploys | GitHub Actions on `main` only: `npm run check` (typecheck, lint, unit tests), migrate with `NEON_MIGRATE_URL`, deploy, health check | `.github/workflows/deploy.yml` |
| Database | Neon project `Gradlink` (`plain-tooth-17985241`), Singapore, Postgres 18, branch `production`, database `neondb`, Free plan | Neon, 2026-12-05 |
| Database role used by the site | `gradlink_app` | PASS, switched on 2026-12-11 (action 4) |
| Restore window | 6 hours | Owner decision (action 15m) |
| File storage | KV namespace `UPLOADS` | `wrangler.jsonc` |
| Worker vars | `APP_URL=https://gradleap.online`, `EMAIL_FROM=GradLeap <contact@gradleap.online>` | `wrangler.jsonc` |
| Worker secrets (names only; values never read) | `DATABASE_URL`, `AUTH_SECRET`, `ADMIN_EMAILS`, `RESEND_API_KEY` (per `launch.md`). No Stripe secrets | Owner confirms with `npx wrangler secret list` |
| Email | Resend, DKIM `resend._domainkey`, `send` subdomain SPF and MX; Hostinger MX for incoming mail; DMARC `p=none` | DNS, 2026-12-05 |
| Payments | Off: checkout shows an email fallback, webhook answers 503 | Code and `security.md` |
| Rate limits | Per-IP limits in Postgres, Cloudflare rule on `POST /api/auth/*` | `security.md` |
| Security headers | CSP, HSTS, frame, nosniff, referrer, permissions, COOP | Live, 2026-12-05 |
| Owner pages | `/admin`, gated by `ADMIN_EMAILS` | Live signed-out 404; signed-in check is action 9 |
| Test branch | `go-live-e2e-test-2026-12-05` with login role `e2e_app` | To delete after testing (asks first) |

## Acceptance criteria

The go-live brief's criteria, unchanged. "Local" means the local server against the test branch, not production.

| Area | Required outcome | Status | Evidence or next step |
|---|---|---|---|
| Registration | New users can register | PASS (local) | e2e 1 to 13. Live sign-up: action 2 |
| Email verification | Confirm emails arrive and links work | REQUIRES MY ACTION | Link flow PASS locally; arrival: actions 1, 2 |
| Login | Verified users can sign in | PASS (local) | e2e 14 to 16 |
| Password reset | Reset emails arrive and passwords update | PASS (local flow; live arrival on 2026-11-12) | Re-check: action 3 |
| Authentication | Sessions and protected routes work | PASS | e2e 15, 16, 66, 68; live 401 and 404 |
| Database security | Production uses the restricted role | **FAIL** | Action 4; Claude verifies after |
| Database integrity | No confirmed critical integrity problems | PASS | 16 checks clean; 8 orphan rows are Low and covered by action 6 |
| Admin | Admin access works and is protected | PASS (local); live signed-out PASS | Signed-in live: action 9 |
| Student | Core student workflows work | PASS (local) | e2e journey A |
| Organiser | Core organiser workflows work | PASS (local) | e2e journey B |
| College | Advertised functionality works | PASS (local) | e2e; "Live scan monitor" wording: decision 15e |
| Company | Advertised functionality works | PASS (local) | e2e 56 to 65 |
| QR scanner | Real-device scan succeeds | REQUIRES MY ACTION | Actions 10, 11; invalid-code handling FIXED, not deployed |
| Attendance | Recorded correctly | PASS (local) | e2e 49, 50, 55; on phones: action 10 |
| Passport | Updates correctly | PASS (local) | e2e 51 |
| Scoring | Correct and server-controlled | PASS | Unit tests; e2e 26, 51, 52 |
| Security | No unresolved Critical or High | **FAIL** | S2 (High), owner action 7. S1 fixed on 2026-12-11 |
| Test accounts | Approved cleanup completed | PASS for the 4 accounts (2026-12-10); 8 orphaned rows remain | S14 |
| Secrets | No known exposed active credentials | **FAIL** until revoked | 21st.dev key: action 7 |
| Performance | No critical performance issue | PASS (bundle, response times); phone REQUIRES MY ACTION | Action 12 |
| Responsive design | Public and signed-in pages work on mobile | PASS from 360 px (emulated); 320 px Low issues; real devices REQUIRES MY ACTION | Actions 10 to 12 |
| Social previews | WhatsApp and LinkedIn verified | REQUIRES MY ACTION | Tags PASS live; actions 13, 14 |
| Marketing | No misleading launch claims | **FAIL** | Decision 15a to 15j |
| Backups | Recovery documented, owner decision recorded | Documented; decision REQUIRES MY ACTION | Actions 5, 15m |
| Deployment | Final approved code deployed and verified | REQUIRES MY ACTION | Approve merge of `claude/gracious-curie-ncb7n8`, then Claude re-checks the live site |

## What turns this into "ready"

In this order:

1. Approve and merge the branch; the deploy workflow ships it. Claude re-checks canonical links, `/favicon.ico` and the scanner on the live site.
2. Actions 4, 5, 6 and 8 (role, backup, cleanup, secret). Claude verifies 4, 5 and 6.
3. Actions 1, 2 and 3 (email). Claude verifies with Gmail connected.
4. Decision 15 on the claims; Claude makes the approved copy changes on a new branch.
5. Actions 9 to 14 on real devices.
6. Action 7 (21st.dev).
7. Update this table. Ready means every row above is PASS or an accepted, recorded owner decision.
