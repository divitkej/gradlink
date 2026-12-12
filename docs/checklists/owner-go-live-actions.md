# Owner go-live actions

Fifteen things only the owner can do before GradLeap goes live, in the order to do them. Prepared on 2026-12-05. Each says why, where, the steps, what you should see, how to check it, the risks, and whether Claude can check it afterwards.

Nothing here has been done yet. Each action that changes production (4, 6, 7, 8, and the test data in 2 and 10) is yours to approve and run. When you finish one, tell Claude which, so it can run the follow-up check where one is listed.

These actions also close open items in `launch.md` and `security.md`; tick those there when done. Findings behind each action: `pre-launch-audit-report.md` and `security-remediation.md`.

**Never paste a password, key or connection string into the chat.** Every command below either prompts for the value or reads it from a pipe, so it is not shown on screen or saved in shell history.

## Order at a glance

| # | Action | Changes production? | Claude can check after? |
|---|---|---|---|
| 1 | Reconnect Gmail (and the right Resend account) | No | Yes, by reading the connectors |
| 2 | Verify the confirm email arrives | Creates one test account | Yes, with Gmail connected |
| 3 | Verify the reset email arrives, then tighten DMARC | Writes a reset token; DNS change | Yes (inbox and DNS) |
| 4 | Switch the database to `gradlink_app` | Worker secret | Yes |
| 5 | Create a Neon backup branch | New branch only | Yes |
| 6 | Run the test-account cleanup | Deletes 20 rows | Yes |
| 7 | Revoke the 21st.dev key | External account | No (owner confirms) |
| 8 | Rotate `AUTH_SECRET` (recommended) | Worker secret, signs everyone out | Partly |
| 9 | Verify admin access | No | Partly |
| 10 | Two-phone test | Creates one test event | Yes, the data it leaves |
| 11 | QR scanner test on a phone | Uses action 10's event | Partly |
| 12 | Low-end Android test | No | No |
| 13 | WhatsApp preview | No | No |
| 14 | LinkedIn preview | No | No |
| 15 | Product and marketing decisions | Copy changes after approval | Yes, once decided |

The numbering follows the go-live brief. In practice, do 4, 5 and 6 first (role, backup, cleanup), then 8, then 2 and 3, then 9 to 14. Action 6 expects exactly the two real accounts to remain, so run it before the action 2 test account exists.

Deploying the code changes on branch `claude/gracious-curie-ncb7n8` (scanner fix, canonical URLs, `/favicon.ico`, square labels, admin header, tests) needs your approval and a merge to `main`. Do it before actions 9 to 14, so they test the code that will go live.

---

## 1. Reconnect Gmail (and the right Resend account)

- **Why.** Claude's Gmail connector needs signing in again, so it cannot check that GradLeap's emails reach an inbox. The Resend connector in this session belongs to a different Resend account (its only domain is not `gradleap.online` and it has sent nothing), so Claude cannot read GradLeap's delivery logs.
- **Where.** claude.ai, Settings, Connectors.
- **Steps.**
  1. Open Gmail in the connector list and sign in again with the inbox you will use for the test sign-up in action 2.
  2. Optional: disconnect Resend and connect it again, signing in to the Resend account that owns the `gradleap.online` domain.
- **Expected.** Both show as connected with no warning.
- **Verify.** Ask Claude to search the inbox for mail from `contact@gradleap.online` and to list Resend domains: `gradleap.online` should be listed as verified.
- **Risks.** None to production. The Gmail connector can read that mailbox; connect the inbox you are happy for Claude to search.
- **Claude can verify.** Yes.

## 2. Verify the confirm email arrives

- **Why.** Sign-in waits for the confirm link, so if this email does not arrive nobody can use GradLeap. The reset email reached the owner's Gmail inbox on 2026-11-12; the confirm email has never been checked live.
- **Where.** `https://gradleap.online/sign-up` on a phone or computer, and the inbox.
- **Steps.**
  1. Sign up as a student with an address on the approved `dubai.bits-pilani.ac.in` domain that you can read and that has no GradLeap account yet. Use the full name "Go-live Test" so the account is easy to find and delete later.
  2. Try to sign in before confirming: it should say to confirm your email first.
  3. Open the email. Check: sender `GradLeap <contact@gradleap.online>`, it is in the inbox (not spam or promotions), the link starts with `https://gradleap.online/verify-email?token=` (or `https://students.gradleap.online/` if you signed up there), and it is readable on a phone.
  4. Tap the link, then sign in.
  5. In Gmail, open the message's menu, "Show original": SPF, DKIM and DMARC should all say PASS.
- **Expected.** Email within a minute, in the inbox, link works once, sign-in works after it.
- **Verify.** Claude reads the message headers through the Gmail connector (action 1) and checks the account in the database is confirmed (read-only).
- **Risks.** Creates one real account in production. Keep it for actions 3, 10 and 11, then delete it (Claude will prepare a delete script for that account's id, same pattern as action 6).
- **Claude can verify.** Yes, with Gmail connected.

## 3. Verify the reset email arrives, then tighten DMARC

- **Why.** Re-checks reset delivery on today's build, and protects the domain from forged "reset your password" emails.
- **Where.** `https://gradleap.online/sign-in`, "Forgot password", and Cloudflare, `gradleap.online` zone, DNS.
- **Steps.**
  1. Request a reset for the test account from action 2. Check sender, inbox placement, a `https://gradleap.online/reset-password?token=` link, and SPF, DKIM and DMARC PASS in "Show original".
  2. Set a new password, sign in with it, and check the old one is refused.
  3. Open the same reset link again: it should be refused.
  4. Only if both emails passed DKIM: edit the TXT record `_dmarc` to `v=DMARC1; p=none; rua=mailto:<an address on gradleap.online you read>`. Keep it a week and read the reports.
  5. If the reports show only Resend and Hostinger passing, change it to `v=DMARC1; p=quarantine; rua=mailto:<same address>`.
- **Expected.** Reset email in the inbox, new password works, old one and the reused link do not. DNS shows the new DMARC record.
- **Verify.** Claude checks the DNS record and reads the email headers (with Gmail connected).
- **Risks.** `p=quarantine` sends any legitimate mail that fails DMARC to spam, for example if Hostinger's DKIM breaks again (see `security.md`, DKIM). That is why `rua` and a week of reports come first.
- **Claude can verify.** Yes.

## 4. Switch the database to `gradlink_app`

- **Status.** Done by Claude on 2026-12-11 (`security-remediation.md`, S1). The steps below are kept for a future password change.
- **Why.** The live site connects as `neondb_owner`, which can drop tables and create roles (`security-remediation.md`, S1). `gradlink_app` can only read and write rows. The whole app passed all 68 journeys with only `gradlink_app`'s privileges on the test branch.
- **Where.** Neon console, project `Gradlink`, branch `production`; a terminal in the repository with Wrangler signed in to the `divitkej` Cloudflare account.
- **Steps.**
  1. `gradlink_app` was created with SQL, so it may not appear in the Connect dialog and its password may not be known. Make a new one on your own computer:

     ```bash
     node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"
     ```

  2. In the Neon SQL Editor on `production`, run, pasting that value in place of the placeholder:

     ```sql
     alter role gradlink_app with login password '<the value from step 1>';
     ```

  3. In Neon, Connect, choose branch `production`, database `neondb`, role `neondb_owner`, "Connection pooling" on, and copy the string. In a text editor, replace `neondb_owner` with `gradlink_app` and the password between `:` and `@` with the step 1 value. Keep `-pooler` in the host and `?sslmode=require` at the end.
  4. Set the Worker secret. Wrangler asks for the value and does not show it:

     ```bash
     npx wrangler secret put DATABASE_URL
     ```

  5. Open `https://gradleap.online/api/health` and sign in once.
- **Expected.** Health answers `{"ok":true,"database":"connected"}` and sign-in works. The secret takes effect in seconds; no deploy is needed.
- **Verify.** Tell Claude. After you load a page, Claude runs, read-only, `select usename, application_name, count(*) from pg_stat_activity where datname = current_database() group by 1, 2;` and expects the pooler's connection (`pgbouncer`) to be `gradlink_app`, then checks health. Claude's own query shows up as `neondb_owner`; only the pooler's row counts.
- **Risks.** A wrong string takes the site down until fixed. Rollback: run step 4 again with the `neondb_owner` pooled string from Neon's Connect dialog. The deploy workflow's `NEON_MIGRATE_URL` stays on the owner role, so migrations still work.
- **Claude can verify.** Yes.

## 5. Create a Neon backup branch

- **Why.** Needed before action 6, and the Free plan keeps only 6 hours of history (`history_retention_seconds` 21600), so a mistake noticed the next day cannot be undone from history.
- **Where.** Neon console, project `Gradlink`, Branches.
- **Steps.**
  1. Create branch, parent `production`, "Current data", name `backup-before-go-live-2026-12`.
  2. Optional, for a copy outside Neon, on your own computer (Postgres client 18; this container cannot reach port 5432). Use the direct (not pooled) `neondb_owner` string from Connect, kept in a file so it is not typed on the command line:

     ```bash
     pg_dump "$(cat ~/.gradleap-direct-url)" --format=custom --no-owner --file "gradleap-$(date +%F).dump"
     ```

  3. Keep the dump somewhere private: it holds personal data covered by the Privacy Policy.
- **Expected.** The branch appears with the same size as `production` (about 35 MB logical).
- **Verify.** Claude lists the branches and compares row counts of `profiles`, `students`, `companies`, `colleges` and `college_domains` between `production` and the backup (read-only).
- **Restore, if ever needed.**
  - Within 6 hours: Neon, Branches, `production`, Restore, to a time before the mistake.
  - From the backup branch: restore `production` from `backup-before-go-live-2026-12` in the same screen (Neon keeps the replaced state as a branch, so this can itself be undone).
  - From a dump into an empty branch: `pg_restore --no-owner --no-acl --dbname "<target direct url>" gradleap-YYYY-MM-DD.dump`, then compare the row counts above before pointing anything at it.
  - Limits: Free plan branch count and storage; archived branches take a moment to wake; a dump is only as recent as when it was taken.
- **Risks.** None to production.
- **Claude can verify.** Yes.

## 6. Run the test-account cleanup

- **Status.** The four accounts were deleted by Claude on 2026-12-10. The script below now refuses, because it expects them to exist. The eight orphaned rows remain (`security-remediation.md`, S14).
- **Why.** 4 of the 6 production accounts are `example.com` test accounts from October, and 8 more `example.com` role rows have no account. 20 rows in all: 4 profiles, 4 credentials, 4 role rows, 8 orphans. None of them registered for an event, scanned, messaged, requested a domain or paid. The two real accounts are not touched.
- **Where.** Neon SQL Editor, project `Gradlink`, branch `production`.
- **Steps.**
  1. Do action 5 first.
  2. Paste the script below and run it as it is. The last line is `rollback;`, so this is a dry run: the pre-count shows 6 and 4, the notice says "All checks passed." and the final table lists the two real accounts.
  3. If it raised an error, stop and tell Claude: nothing was saved.
  4. Change the last line to `commit;` and run it again.
- **Expected.** Second run: same output, then committed. 2 profiles left.
- **Verify.** Claude checks, read-only: 2 profiles, no `example.com` rows in `profiles`, `students`, `companies` or `colleges`, no orphaned role rows.
- **Risks.** Deleting is permanent once committed; the backup branch is the way back. Every id is listed by hand and checked against its email before anything is deleted, and the script refuses if the test accounts gained activity or a profile appeared or vanished. Tested on 2026-12-05 on the test branch (a copy of production): the dry run left all 6 profiles, the real run left the 2 real ones, and a second run refused with "expected 4 test profiles, found 0".
- **Rollback.** Before `commit;`, nothing to do. After, restore from `backup-before-go-live-2026-12` (action 5).
- **Claude can verify.** Yes.

```sql
-- GradLeap: remove the four example.com test accounts and eight orphaned
-- example.com role rows from production. Reviewed list, explicit ids only.
-- Run in the Neon SQL Editor on the production branch (it connects as
-- neondb_owner), AFTER a backup branch exists. First run it as it is: the
-- last line is ROLLBACK, so nothing is saved. If every check passed, change
-- the last line to COMMIT and run it again. Any failed check raises an error
-- and the whole transaction is undone.
begin;

-- 1. Pre-counts (expected: 6 profiles in total, 4 test profiles,
--    4 credentials, 4 role rows, 8 orphans, 0 activity rows).
select
  (select count(*) from profiles) as profiles_total,
  (select count(*) from profiles where id in (
     '1bd7c941-7b02-470f-ba62-b714c46534b2','d0fefd4f-db61-4e07-8f6a-407056580709',
     '79121270-5a67-4848-aabf-13566fe7512b','76d7c610-fac8-4ca6-baad-85d38a14e063')) as test_profiles;

do $$
declare
  ids text[] := array['1bd7c941-7b02-470f-ba62-b714c46534b2','d0fefd4f-db61-4e07-8f6a-407056580709',
                      '79121270-5a67-4848-aabf-13566fe7512b','76d7c610-fac8-4ca6-baad-85d38a14e063'];
  orphans text[] := array['9fd10241-b60d-430f-82ca-3885cdb0fcc5','161ea562-bca1-47eb-8943-3d90ab800ac5',
                          '5ffd15ad-fc93-48cc-8cf7-9a1604597521','5f4f46d8-c603-4bd2-9d7f-292d1a3128f3',
                          'c64d6b1a-733f-4475-8f08-cabb57e07df2','cdc71e11-16e9-4c7b-8b0a-e26558be102e',
                          '4dff1857-85ed-46a2-acad-3cfb1e9351ec','bd89486f-a7bd-459b-93ad-07ba4a56f4ba'];
  n bigint;
begin
  -- The four accounts are exactly the example.com test accounts.
  select count(*) into n from profiles where id = any(ids) and email in
    ('admin1@example.com','student1@example.com','college1@example.com','employer1@example.com');
  if n <> 4 then raise exception 'expected 4 test profiles, found %', n; end if;

  -- The eight orphans are example.com rows with no profile.
  select (select count(*) from students  where id = any(orphans) and email ilike '%@example.com' and profile_id is null and not exists (select 1 from profiles p where p.id = students.id))
       + (select count(*) from companies where id = any(orphans) and email ilike '%@example.com' and profile_id is null and not exists (select 1 from profiles p where p.id = companies.id))
       + (select count(*) from colleges  where id = any(orphans) and email ilike '%@example.com' and profile_id is null and not exists (select 1 from profiles p where p.id = colleges.id))
    into n;
  if n <> 8 then raise exception 'expected 8 orphan role rows, found %', n; end if;

  -- None of the test accounts did anything at an event. If any did, stop and look.
  select (select count(*) from event_registrations where profile_id = any(ids))
       + (select count(*) from events where created_by = any(ids))
       + (select count(*) from scans where scanner_profile_id = any(ids) or scanned_profile_id = any(ids))
       + (select count(*) from messages where sender_profile_id = any(ids) or receiver_profile_id = any(ids))
       + (select count(*) from college_domains where requested_by = any(ids))
       + (select count(*) from subscriptions where profile_id = any(ids))
       + (select count(*) from orders where profile_id = any(ids))
    into n;
  if n <> 0 then raise exception 'test accounts have % activity rows; review before deleting', n; end if;
end $$;

-- 2. Delete dependants explicitly, then the role rows, then the profiles.
--    (Rows that cascade anyway are deleted by hand so the counts show them.)
delete from email_verification_tokens where profile_id in ('1bd7c941-7b02-470f-ba62-b714c46534b2','d0fefd4f-db61-4e07-8f6a-407056580709','79121270-5a67-4848-aabf-13566fe7512b','76d7c610-fac8-4ca6-baad-85d38a14e063');
delete from password_reset_tokens     where profile_id in ('1bd7c941-7b02-470f-ba62-b714c46534b2','d0fefd4f-db61-4e07-8f6a-407056580709','79121270-5a67-4848-aabf-13566fe7512b','76d7c610-fac8-4ca6-baad-85d38a14e063');
delete from notifications             where profile_id in ('1bd7c941-7b02-470f-ba62-b714c46534b2','d0fefd4f-db61-4e07-8f6a-407056580709','79121270-5a67-4848-aabf-13566fe7512b','76d7c610-fac8-4ca6-baad-85d38a14e063');
delete from checklist_progress        where profile_id in ('1bd7c941-7b02-470f-ba62-b714c46534b2','d0fefd4f-db61-4e07-8f6a-407056580709','79121270-5a67-4848-aabf-13566fe7512b','76d7c610-fac8-4ca6-baad-85d38a14e063');
delete from auth_credentials          where profile_id in ('1bd7c941-7b02-470f-ba62-b714c46534b2','d0fefd4f-db61-4e07-8f6a-407056580709','79121270-5a67-4848-aabf-13566fe7512b','76d7c610-fac8-4ca6-baad-85d38a14e063');

delete from students where id in ('d0fefd4f-db61-4e07-8f6a-407056580709','4dff1857-85ed-46a2-acad-3cfb1e9351ec','bd89486f-a7bd-459b-93ad-07ba4a56f4ba');
delete from companies where id in ('76d7c610-fac8-4ca6-baad-85d38a14e063','cdc71e11-16e9-4c7b-8b0a-e26558be102e');
delete from colleges where id in ('1bd7c941-7b02-470f-ba62-b714c46534b2','79121270-5a67-4848-aabf-13566fe7512b',
  '9fd10241-b60d-430f-82ca-3885cdb0fcc5','161ea562-bca1-47eb-8943-3d90ab800ac5','5ffd15ad-fc93-48cc-8cf7-9a1604597521',
  '5f4f46d8-c603-4bd2-9d7f-292d1a3128f3','c64d6b1a-733f-4475-8f08-cabb57e07df2');

delete from profiles where id in ('1bd7c941-7b02-470f-ba62-b714c46534b2','d0fefd4f-db61-4e07-8f6a-407056580709','79121270-5a67-4848-aabf-13566fe7512b','76d7c610-fac8-4ca6-baad-85d38a14e063');

-- 3. Post-verification. Expected: 2 profiles left (the two real accounts),
--    0 example.com rows anywhere, 0 orphaned role rows, 0 credentials without a profile.
do $$
declare n bigint;
begin
  select count(*) into n from profiles;
  if n <> 2 then raise exception 'expected 2 profiles left, found %', n; end if;
  select (select count(*) from profiles  where email ilike '%@example.com')
       + (select count(*) from students  where email ilike '%@example.com')
       + (select count(*) from companies where email ilike '%@example.com')
       + (select count(*) from colleges  where email ilike '%@example.com')
    into n;
  if n <> 0 then raise exception '% example.com rows remain', n; end if;
  select (select count(*) from students  s where not exists (select 1 from profiles p where p.id = s.id))
       + (select count(*) from companies s where not exists (select 1 from profiles p where p.id = s.id))
       + (select count(*) from colleges  s where not exists (select 1 from profiles p where p.id = s.id))
       + (select count(*) from auth_credentials c where not exists (select 1 from profiles p where p.id = c.profile_id))
    into n;
  if n <> 0 then raise exception '% orphaned rows remain', n; end if;
  raise notice 'All checks passed.';
end $$;

select id, role, split_part(email, '@', 2) as domain, created_at from profiles order by created_at;

rollback;  -- dry run. Change to commit; for the real run.
```

If you run this after the action 2 test account exists, the post-check finds 3 profiles instead of 2 and the whole run is undone. Run action 6 before action 2, or ask Claude to update the expected count first.

## 7. Revoke the 21st.dev key

- **Why.** A 21st.dev API key is in this public repository's history (`security-remediation.md`, S2). Removing it from the file did not make it secret again.
- **Where.** The 21st.dev account that issued it (it was committed by the previous owner, so this may need them), API keys page.
- **Steps.**
  1. Revoke the old key.
  2. Only if you still use the `magic` MCP server: create a new key and set it as `TWENTY_FIRST_API_KEY` in your own environment. Do not write it into `.mcp.json`.
- **Expected.** The old key shows as revoked.
- **Verify.** The 21st.dev dashboard shows it revoked. Claude has no access to that account.
- **Risks.** Anything still using the old key stops working (only the `magic` MCP server used it; GradLeap itself does not).
- **Claude can verify.** No.

## 8. Rotate `AUTH_SECRET` (recommended before launch)

- **Why.** Whether the production value matches a copy on someone's machine cannot be checked. It signs sessions and QR scan keys, so a leaked copy lets someone sign in as anyone. With no real users or printed QR codes yet, now is the cheapest time.
- **Where.** A terminal in the repository with Wrangler signed in to the `divitkej` account.
- **Steps.** This makes a value and hands it straight to Wrangler, so it is never shown:

  ```bash
  node -e "process.stdout.write(require('crypto').randomBytes(32).toString('base64url'))" | npx wrangler secret put AUTH_SECRET
  ```

- **Expected.** Wrangler reports the secret uploaded. Everyone is signed out, unused confirm and reset links stop working, and every QR scan key changes (QR codes on screen refresh by themselves; printed ones would need reprinting).
- **Verify.** Your browser session has ended, signing in again works, and a scan from the new QR records in action 10. Claude can confirm health and that the scan was stored; it never sees a session cookie.
- **Risks.** As in "Expected". Do it before action 10 and before printing any QR codes.
- **Claude can verify.** Partly (health and sign-in pages only).

## 9. Verify admin access

- **Why.** The owner pages run on the `ADMIN_EMAILS` secret, which Claude cannot read.
- **Where.** `https://gradleap.online/sign-in`, then `/admin` and `/admin/colleges`.
- **Steps.**
  1. Sign in with the address in `ADMIN_EMAILS`.
  2. Open `/admin`: the overview loads with account counts.
  3. Open `/admin/colleges`: `dubai.bits-pilani.ac.in` is listed as approved.
  4. Sign in as the action 2 test student and open `/admin`: you should see the "page not found" screen.
- **Expected.** As above.
- **Verify.** Already checked live on 2026-12-05 while signed out: `/api/admin/college-domains` answers 404 and the data API answers 401. The signed-in parts need you.
- **Risks.** None.
- **Claude can verify.** Partly (signed-out behaviour only).

## 10. Two-phone test

- **Why.** The core loop (QR, check-in, attendance, passport, score) passed every API and browser check, but never on two real phones. Production has no events yet, so this creates one test event.
- **Where.** Phone A: the action 2 test student. Phone B: the real college account on `dubai.bits-pilani.ac.in`.
- **Steps.**
  1. Phone B: create an event titled "Go-live test, delete after", status live. Note the student code.
  2. Phone B: add a session with capacity 1, starting within the hour.
  3. Phone A: join with the student code, book the session, open the scanner, and show "My QR".
  4. Phone B: open the scanner and scan phone A's QR (check-in).
  5. Phone B: mark phone A's booking as attended.
  6. Phone A: open Passport. Expect check-in 10 and attended session 6, a score of 16.
  7. Phone B: scan phone A again. The score stays 16.
  8. Both: sign out and back in; the data is still there.
- **Expected.** As in the steps.
- **Verify.** Tell Claude; it reads the event's registrations, scans and bookings (read-only) and recomputes the score.
- **Risks.** Creates one event, a session, a booking and scans in production. Claude prepares a delete script for exactly that event and test account afterwards, run the same way as action 6. If you have a company-domain address, add a company test to cover booth scans.
- **Claude can verify.** Yes, the stored data.

## 11. QR scanner test on a phone

- **Why.** The camera path cannot be tested in a headless browser.
- **Where.** Phone A from action 10, in the phone's normal browser (Safari on iPhone, Chrome on Android).
- **Steps.**
  1. Open `/scan`, tap Camera, deny permission: you should see "Couldn't access the camera. Allow camera permission, or paste the QR link below."
  2. Allow camera permission in the browser settings, tap Camera again: the rear camera opens.
  3. Scan phone B's QR from the screen, then printed on paper.
  4. Scan a Wi-Fi QR or any shop QR: it should stay on the scanner with "That isn't a GradLeap QR code." (needs the approved deploy).
  5. Turn on airplane mode, scan again, then turn it off: note what you see.
- **Expected.** Steps 1 to 4 as written. Step 5 has no designed offline screen; note what you see.
- **Verify.** Your notes, with screenshots if anything looks wrong.
- **Risks.** None beyond action 10's data. Camera switching is not applicable: the scanner always asks for the rear camera and has no switch.
- **Claude can verify.** Partly (the scans it records).

## 12. Low-end Android test

- **Why.** The landing page animates sections and a background; emulation cannot show heat or dropped frames.
- **Where.** The cheapest Android phone you can borrow, Chrome, `https://gradleap.online`.
- **Steps.** Scroll the whole home page top to bottom three times, open the menu, open `/pricing` and `/sign-up`. Hold the phone for two minutes on the home page.
- **Expected.** Smooth enough to read, no long freezes, the phone does not get noticeably warm.
- **Verify.** Your judgement; note the phone model.
- **Risks.** None.
- **Claude can verify.** No.

## 13. WhatsApp preview

- **Why.** Share cards are how most students will first see the link. The tags and the 1200 x 630 image are live and correct; only WhatsApp's rendering is unknown.
- **Steps.** Send `https://gradleap.online` to yourself in WhatsApp. Also send `https://gradleap.online/pricing`.
- **Expected.** The graduation-cap image, title "GradLeap · Prepare students. Connect employers. Track outcomes." and the description.
- **Verify.** Your screenshot. WhatsApp caches previews: if an old one shows, add `?v=2` to the link.
- **Risks.** None.
- **Claude can verify.** No.

## 14. LinkedIn preview

- **Steps.** Paste `https://gradleap.online` into `https://www.linkedin.com/post-inspector/` and into a draft post (do not publish).
- **Expected.** Same image, title and description as action 13; the inspector shows no errors.
- **Verify.** Your screenshot.
- **Risks.** None.
- **Claude can verify.** No.

## 15. Product and marketing decisions

Each needs a yes or no from you. Claude changes nothing here until you decide.

| # | Decision | Recommendation |
|---|---|---|
| a | CTA chip "Setup in 48 hours" (`components/landing/CTASection.tsx`): a college waits for your manual domain approval, with no deadline in the app | Change to "Set up your first event in minutes once approved", or keep only if you commit to approving within 48 hours |
| b | CTA chip "No contract lock-in": the Terms bill Placement Pro a year in advance, renewing, with no refund | Change to "Start free, upgrade when you need reports" |
| c | CTA chip "Dedicated onboarding" | Keep only if you will personally onboard each college; else "Personal help getting started" or remove |
| d | Plan feature "Priority support" (`lib/billing.ts`) | "Email support from the GradLeap team" |
| e | Plan feature "Live scan monitor": the college dashboard loads once and does not refresh | "Scan monitor for every event" |
| f | "A real-time layer for career fairs" and "visible to the career centre in real time" | "A live layer for career fairs", "visible to the career centre on its dashboard" |
| g | "A verified career identity for every student" | "One career profile for every student, with verified certificates and coding scores" |
| h | Sample metric "Avg response 1.8 days" (`AnalyticsSection.tsx`): the product never computes it | Replace with "Interviews booked: 19" (the product counts these) |
| i | "Engagement Leaderboard" (with a pulsing "Live" badge) and "Recent Recruiter Scans" cards have no sample-data label (`LiveEventSection.tsx`) | Add the existing "Product preview · sample data" label and drop the pulse |
| j | Privacy Policy says the site uses Cloudflare Web Analytics; the live site loads no beacon | Either switch it on (Cloudflare, `gradleap.online`, Analytics, Web Analytics) or remove the sentence |
| k | `OPERATOR.email` in `lib/site.ts` is a personal Gmail; the domain now has `contact@gradleap.online` | Switch to `contact@gradleap.online` (shown on Privacy, Terms and the checkout fallback) |
| l | Placement Pro is enforced in the browser only (`security-remediation.md`, S10) | Move the check to the server before Stripe goes live |
| m | Backups: 6 hours of history on the Free plan | Accept 6 hours plus a monthly `pg_dump` (action 5), or move to a paid Neon plan later |
| n | Unused `event_passes` table (0 rows, no code uses it) | Drop it in a reviewed migration after launch |
| o | Sign-out leaves the 30-day token valid (S5) | Bump `session_version` on sign-out; it also signs out other devices |
| p | Neon test branch `go-live-e2e-test-2026-12-05` with login role `e2e_app` | Delete it once these tests are done (Claude asks before deleting) |
