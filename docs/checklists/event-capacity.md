# Event capacity checklist

Can GradLeap run a single event of about 3,000 attendees on the Cloudflare Workers Free plan and the Neon Free plan? Measured on 2026-12-09 with `npm run test:load` (`scripts/load-test.mjs`) and a real browser, against a separate Neon Free project (`gradlink-loadtest`, `old-wave-50445024`, Singapore), never production.

Update this file in the same commit as the fix.

## How it was tested

- `npm run test:load` plays the whole event against a local production build: 3,000 students (80% registered beforehand from their own networks, 20% signing up at the venue), 60 recruiters, 2,400 QR scans, the organiser's scan monitor, and one round of every dashboard's background check. Every event-day request comes from one IP address, the way a campus Wi-Fi looks to the server. 15% of students mistype their password and, separately, 15% mistype the event code.
- The run is compressed into a few minutes, so every 15-minute and hourly limit sees the whole crowd at once: the worst case for the rate limits.
- It then plays an attacker on other networks to prove the limits still stop guessing.
- A browser (Playwright, Chromium) opened each dashboard page as a student, a recruiter and an organiser and counted every request that reached the server.
- `npm run test:e2e` (70 journeys) passed on the same code.

## Results

| | Before | After |
|---|---|---|
| Students who reached their dashboard | 213 of 3,000 | 2,997 of 3,000 |
| Refused at sign-in (shared Wi-Fi) | 2,238 | 0 |
| Refused at sign-up at the venue | 549 of 599 | 0 of 599 |
| Recruiters who could join | 0 of 60 | 60 of 60 |
| Requests for one open of the student dashboard | 30 data + 26 page | 19 data + 1 page |
| Background check while a dashboard is on screen | 2 a minute | 1 a minute |
| Organiser scan monitor, each 15 s refresh | whole scan list | new scans only |

The 3 students who did not get through hit a connection reset between the test machine and Neon (4 of 24,970 requests, `ECONNRESET`); the person sees "Something went wrong. Please try again" and a retry works. Database load was small: the test project was awake about 78 minutes across all runs, moved 58 MB, and used at most 2.6 of its 100 CU-hours.

Security, from networks other than the venue's, all as designed: one account locks after 10 wrong passwords; one network is stopped after 200 wrong passwords across many accounts, even if it mixes in its own typos and a correct sign-in; one account is stopped after 10 wrong event codes on any network; one network is stopped after 200 wrong codes across many accounts.

## Fixed in code

- [x] **A campus Wi-Fi locked everyone out after 30 typos.** The per-IP sign-in limit counted every wrong password from the network, so about 30 typos among 3,000 students blocked every sign-in on the venue Wi-Fi for 15 minutes, correct passwords included. Now a wrong password followed by that account's correct one from the same network is taken back off the network's count, and the network limit is 200 unrecovered failures per 15 minutes. Each account still locks after 10 wrong passwords. `lib/server/rate-limit.ts`, `lib/server/auth-api.ts` · Done in "Make a 3,000 person event work: venue-safe limits, fewer requests, load test"
- [x] **The venue could register only 50 walk-ins an hour.** Sign-ups per IP rise from 50 to 1,000 an hour, reset and resend requests from 10 to 60 an hour (each account is still limited to 3 of each), and reset and confirmation link checks from 30 to 600 per 15 minutes (the links are 32 random bytes). `lib/server/rate-limit.ts` · Done in "Make a 3,000 person event work: venue-safe limits, fewer requests, load test"
- [x] **Mistyped event codes from 60 people blocked the venue.** Wrong codes now count per account (10 per 15 minutes, on any network) and per network (200 per 15 minutes), and a wrong code followed by a successful join from the same account and network is taken back. `lib/server/rate-limit.ts`, `lib/server/rpc.ts` · Done in "Make a 3,000 person event work: venue-safe limits, fewer requests, load test"
- [x] **The organiser scan monitor downloaded every scan every 15 seconds.** Over a 6 hour event that is about 1.5 to 2 GB per open tab against Neon's 5 GB a month. A refresh now asks only for scans since the newest one shown (with 5 seconds of overlap) and merges them in. `lib/scan-merge.ts`, `components/dashboard/EventManagerDashboard.tsx`, `lib/server/rpc.ts` (`getScans` `since`), `tests/unit/scan-merge.test.ts` · Done in "Make a 3,000 person event work: venue-safe limits, fewer requests, load test"
- [x] **Every dashboard made two requests a minute for its badges.** One request (`getUnreadCounts`) now returns both counts, and every badge on the page shares it, including the notifications page and a phone coming back to the tab. `lib/notifications.ts`, `lib/db.ts`, `lib/server/rpc.ts` · Done in "Make a 3,000 person event work: venue-safe limits, fewer requests, load test"
- [x] **One page view asked for the same data several times.** Identical reads (`get...` and `list...` operations) made within 3 seconds now share one request; each caller gets its own copy, and any write, upload or sign-in clears them. `lib/api-client.ts` · Done in "Make a 3,000 person event work: venue-safe limits, fewer requests, load test"
- [x] **Every dashboard load prefetched about 25 pages.** The menu is drawn twice (sidebar and phone drawer) and each link prefetched its page, each a Worker request. Links in the dashboard and scan screens no longer prefetch; a page is fetched when opened. `components/dashboard/`, `components/scan/`, `app/dashboard/company/page.tsx` · Done in "Make a 3,000 person event work: venue-safe limits, fewer requests, load test"
- [x] **The test scripts could reach production.** `scripts/load-env.mjs` let a `DATABASE_URL` exported in the shell win over `.dev.vars`, and this cloud session exports production's. The load test and the end-to-end test now read `.dev.vars` only, and the load test refuses any database holding accounts it did not create. `scripts/load-env.mjs`, `scripts/load-test.mjs`, `scripts/e2e-api.mjs` · Done in "Make a 3,000 person event work: venue-safe limits, fewer requests, load test"

## Still open (owner decisions)

- [ ] **Worker requests for the day: about 560,000 of the Free plan's 100,000.** Even after the fixes, a student opening the app is 20 requests (19 for the dashboard's data, 1 for the page) and tapping to another page 1 to 18. With 5 opens, 6 taps and 30 minutes on screen per student, 3,000 students make about 560,000. Past 100,000 the site returns errors until 00:00 UTC. Measured capacity on the Free plan is roughly 500 fully active attendees a day. Options: Workers Paid ($5 a month, 10 million requests a month included, no daily cap, 30 seconds of CPU per request instead of 10 ms), or a code change that loads each dashboard in one request (a larger change, and still likely above 100,000 for 3,000 people).
- [ ] **Confirmation emails: Resend's free plan sends 100 a day and 3,000 a month.** Each sign-up needs one before the account can sign in. Either open registration at least 30 days before the event and spread it out, or move Resend to a paid plan for that month.
- [ ] **File uploads: the Workers KV Free plan allows 1,000 writes a day for the whole site, resetting at 00:00 UTC, and 1 GB stored.** Each résumé, logo or brochure upload is one write. Workers Paid (the same $5 a month as the request limit) includes 1 million writes a month and 1 GB stored, then $0.50 per GB-month. On the Free plan, ask students to upload résumés in the days before the event, and watch "File uploads today" on `/admin` (amber from 800). Once 1,000 is reached, uploads answer "Uploads are full for today" until 00:00 UTC; everything else keeps working.
- [x] **One account could use up the whole day's uploads.** Uploads had no per-account limit, so one account could make the 1,000 Free plan writes (or fill the 1 GB with 10 MB files) and block every other résumé upload that day. Each account can now store 10 files a day (UTC), counted only once stored, and is told why the 11th is refused. When Cloudflare's own daily limit is reached, the person is told uploads are full until 00:00 UTC instead of "Upload failed". The upload screens now show the server's reason (too big, wrong type, daily limit). The owner dashboard shows today's uploads. End-to-end check: the 11th file in a day is refused with its reason and the dashboard counts the 10. `lib/server/rate-limit.ts`, `lib/server/files.ts`, `lib/db.ts`, `components/dashboard/StudentProfileEditor.tsx`, `components/dashboard/CompanyProfileEditor.tsx`, `components/admin/AdminDashboard.tsx` · Done in "Lock /admin to the owner on the server and cap uploads per account"
- [ ] **Check the Cloudflare WAF rule on `/api/auth/*`.** It blocks an IP after 30 POSTs in 10 seconds (`security.md`). That is 3 sign-ins a second from the venue Wi-Fi; a queue at the doors can pass it. Raise the threshold (the Free plan allows one rule with a 10 second period) or watch it on the day. This is a Cloudflare dashboard setting, not code, so the load test cannot check it.
- [ ] **CPU per sign-in on the Free plan.** Password hashing costs about 15 ms of CPU and the Free plan allows 10 ms per request, absorbed only when it happens now and then. A queue of sign-ins may get CPU limit errors. Local runs cannot show this; a burst of about 50 sign-ins against a test Worker (on a day without an event, since every Worker on the account shares the 100,000 daily requests) would. Workers Paid removes the question.
- [ ] **Delete or keep the load test database.** Neon project `gradlink-loadtest` (`old-wave-50445024`) holds only the schema. It costs nothing while idle and has its own 100 CU-hours a month; keep it to re-run `npm run test:load`, or delete it in the Neon console.
