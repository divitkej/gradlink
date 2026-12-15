# Organiser access checklist

Scope: how colleges, students and employers get into an event, the plan choice for colleges, and the owner dashboard at `/admin`. Covers `lib/server/rpc.ts`, `db/schema.sql`, `components/events/`, `components/dashboard/DashboardShell.tsx`, `components/dashboard/PlanPicker.tsx`, `components/dashboard/AttendeesCard.tsx`, `components/admin/`.

Update this file in the same commit as the fix. Tick the box, set the status, and note the commit.

"Harness check" means the real `lib/server/rpc.ts` ops run against Postgres 16 with `db/schema.sql` applied. "Browser check" means the real app driven in Chromium against that database.

## Progress: 10 / 11 done, 1 needs the owner

## Built

- [x] **Separate codes for students and employers.** Every event has a student code and a different employer code, stored in `event_codes` (the code is the primary key, so no two codes are ever the same). Each only works for its own account type, and using the wrong one says which code to ask for. College accounts cannot join with a code. Existing events keep their old code as the student code and get a new employer code when the migration runs. Harness and browser check.
  Done in "Add separate student and employer codes, plan choice and owner dashboard"
- [x] **Organiser can replace a code.** "New code" on each code makes a fresh one; the old one stops working at once and people already in the event stay in. Owner only. Harness check.
  Done in "Add separate student and employer codes, plan choice and owner dashboard"
- [x] **Students and employers need a code before using the dashboard.** Every dashboard page shows the join form until they have joined an event, except the events page, which is where they enter it. Browser check: the profile page is gated, a wrong code is refused, the right one opens it.
  Done in "Add separate student and employer codes, plan choice and owner dashboard"
- [x] **Organiser sees who joined.** The event dashboard has an Attendees table: name, student or employer, university or company, degree and year or sector and booth, email and when they joined, with filters and search. Owner only. Harness and browser check.
  Done in "Add separate student and employer codes, plan choice and owner dashboard"
- [x] **Colleges choose a plan after signing in.** The first time a college account opens its dashboard it must pick Starter or Placement Pro. Pro goes to Stripe Checkout; choosing Pro does not unlock anything until Stripe confirms payment. A college that already pays is not asked. Harness and browser check.
  Done in "Add separate student and employer codes, plan choice and owner dashboard"
- [x] **Owner dashboard at `/admin`.** Site health (database response time, server errors in the last hour and day, scans in the last hour), events happening now with scans in the last 15 minutes and a warning when a live event goes quiet for 20 minutes, totals, and every college with its plan and every event's dates, location, both codes and activity. Refreshes every 30 seconds while visible. Anyone not listed in `ADMIN_EMAILS` sees "Page not found". Server errors (500s) are now saved to `app_errors` for this page. Harness and browser check.
  Done in "Add separate student and employer codes, plan choice and owner dashboard"
- [x] **Signing in from pricing or the owner pages lost the way back.** Upgrade on `/pricing` sent a signed-out college to sign-up with no way back, the `/admin` and `/admin/colleges` sign-in links went to the dashboard after signing in, and the Back link on the sign-up forms dropped `?next=` (so a QR-scanned profile was lost). All now return to where the person started.
  `components/PricingSection.tsx`, `components/admin/AdminDashboard.tsx`, `components/admin/CollegeApprovals.tsx`, `components/gradleap/AuthShell.tsx` · Browser check · Done in "Keep the way back through sign-up, pricing and admin sign-in, and show Pro as the current plan"
- [x] **Pricing offered Pro to a college already on it.** A college on Placement Pro saw "Upgrade to Pro", and checkout then refused it. The Pro card now says "Your current plan".
  `components/PricingSection.tsx` · Browser check · Done in "Keep the way back through sign-up, pricing and admin sign-in, and show Pro as the current plan"

## Owner actions before deploying

- [x] **Run the migration before deploying this code.** `npm run db:migrate` creates `event_codes`, gives every existing event its codes, adds the plan columns and creates `app_errors`. The new code needs these tables; it is safe to run more than once.
  Checked on production Neon on 2026-10-12: `event_codes`, `app_errors` and the `colleges.plan_choice` and `plan_selected_at` columns exist, and no event is missing its codes. No commit (database change)
- [x] **Set `ADMIN_EMAILS`, then sign up with that email straight away.** `npx wrangler secret put ADMIN_EMAILS` with your email. Emails in `ADMIN_EMAILS` skip the sign-up email rules (since "Allow any email domain at sign-up for every account type" those refuse only throwaway inboxes and reserved test domains). Sign up right after setting it, so nobody else can register that address and see the owner pages. Checked on 2026-10-29: `ADMIN_EMAILS` is set on the Worker. Account email is on now, so any other address added to `ADMIN_EMAILS` later has to confirm its email before it can sign in. Set on 2026-12-10 to the owner's two addresses, both of which already had confirmed accounts in the production database; from "Lock /admin to the owner on the server and cap uploads per account" on, `/admin` answers 404 to every other account. Done on 2026-12-10, no commit (Cloudflare secret)
- [x] **Starter promised one live event but nothing enforced it.** Decided to change the wording rather than add a limit: Starter now lists "Unlimited events", and "Unlimited events" is no longer sold as a Pro feature on the pricing page, the plan picker, the outcome report upsell or the pricing page description.
  `lib/billing.ts`, `components/dashboard/OutcomeReportCard.tsx`, `app/pricing/page.tsx` · Done in "Say Starter includes unlimited events"

Existing college accounts will see the plan choice once, the next time they open their dashboard.
