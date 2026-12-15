/**
 * End-to-end API test of every journey: sign-up, email confirmation, sign-in,
 * password reset, college domain approval, events and join codes, sessions,
 * bookings and the waitlist, QR scans, attendance, the passport score and the
 * access rules between roles.
 *
 *   npm run test:e2e
 *
 * Needs `npm run dev` running against a NON-production database (a Neon test
 * branch in .dev.vars), with its output written to a file so the emailed
 * links can be read:
 *
 *   npx next dev -p 3000 > /tmp/gradleap-dev.log 2>&1 &
 *   E2E_MAIL_LOG=/tmp/gradleap-dev.log npm run test:e2e
 *
 * DATABASE_URL comes from .dev.vars only: one exported in the shell is
 * ignored, so a shell that points at production can't send this test there.
 *
 * In development no email is sent: the server prints each message, link
 * included, and this script reads the link from that log. ADMIN_EMAILS in
 * .dev.vars must hold owner@gltest-admin.dev. Every account it creates is on a
 * gltest-*.dev domain, or is a gltest-<run>-... address on a personal domain
 * (gmail.com, outlook.com, yahoo.com), and is deleted at the end.
 *
 * It refuses to run against anything but localhost.
 */
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { loadDevVars } from "./load-env.mjs";

const BASE = process.env.E2E_BASE_URL || "http://localhost:3000";
const MAIL_LOG = process.env.E2E_MAIL_LOG;
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) {
  console.error(`Refusing to run against ${BASE}. This test creates accounts; run it on localhost with a test database.`);
  process.exit(1);
}
if (!MAIL_LOG) {
  console.error("Set E2E_MAIL_LOG to the file the dev server writes its output to.");
  process.exit(1);
}
// .dev.vars only: a DATABASE_URL exported in the shell (production, say) is ignored.
loadDevVars({ override: true });
const sql = neon(process.env.DATABASE_URL);

const RUN = Date.now().toString(36);
const ADMIN = "owner@gltest-admin.dev";
const UNI = `gltest${RUN}.dev`;
const STUDENT_DOMAIN = `students.${UNI}`;
const PW = "Correct-Horse-9";

let passed = 0;
const failures = [];
async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failures.push(name);
    console.log(`  FAIL  ${name}\n        ${err.message}`);
  }
}
/** Same hash as lib/server/crypto.ts sha256: how rate_limits stores who it counts. */
const sha256 = (text) => createHash("sha256").update(text).digest("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}

/** One browser: keeps its own session cookie. */
class Client {
  constructor(label) {
    this.label = label;
    this.cookie = "";
  }
  async req(path, { method = "POST", body, headers = {}, raw } = {}) {
    const res = await fetch(BASE + path, {
      method,
      headers: {
        ...(body !== undefined && !raw ? { "Content-Type": "application/json" } : {}),
        ...(this.cookie ? { Cookie: this.cookie } : {}),
        ...headers,
      },
      body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
      redirect: "manual",
    });
    const set = res.headers.get("set-cookie");
    if (set) {
      const m = set.match(/gl_session=([^;]*)/);
      if (m) this.cookie = m[1] ? `gl_session=${m[1]}` : "";
    }
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data, headers: res.headers };
  }
  auth(action, body) { return this.req(`/api/auth/${action}`, { body }); }
  async rpc(op, ...args) {
    const r = await this.req("/api/rpc", { body: { op, args } });
    return { status: r.status, data: r.data?.data, error: r.data?.error };
  }
  async ok(op, ...args) {
    const r = await this.rpc(op, ...args);
    if (r.status !== 200) throw new Error(`${this.label} ${op} -> ${r.status} ${r.error}`);
    return r.data;
  }
}

/** The newest link of this kind emailed to `email`, read from the dev server's output. */
async function mailedToken(email, kind) {
  for (let i = 0; i < 20; i++) {
    const log = readFileSync(MAIL_LOG, "utf8");
    const at = log.lastIndexOf(`to=${email} `);
    if (at >= 0) {
      const m = log.slice(at).match(new RegExp(`/${kind}\\?token=([A-Za-z0-9_%-]+)`));
      if (m) return decodeURIComponent(m[1]);
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`no ${kind} email found for ${email}`);
}

async function signUpAndVerify(c, body) {
  const r = await c.auth("sign-up", body);
  expect(r.status === 200 && r.data.verify === true, `sign-up ${body.email} -> ${r.status} ${JSON.stringify(r.data)}`);
  const token = await mailedToken(body.email, "verify-email");
  const v = await c.auth("verify-email", { token });
  expect(v.status === 200 && v.data.profile?.profileId, `verify ${body.email} -> ${v.status} ${JSON.stringify(v.data)}`);
  return { id: v.data.profile.profileId, token };
}

const admin = new Client("admin");
const college = new Client("college");
const company = new Client("company");
const company2 = new Client("company2");
const s1 = new Client("student1");
const s2 = new Client("student2");
const s3 = new Client("student3");
const anon = new Client("anon");
const ids = {};
const emails = {
  admin: ADMIN,
  college: `careers@${UNI}`,
  company: `recruiter@gltest-co${RUN}.dev`,
  company2: `hr@gltest-other${RUN}.dev`,
  s1: `s1@${STUDENT_DOMAIN}`,
  s2: `s2@${STUDENT_DOMAIN}`,
  s3: `s3@${STUDENT_DOMAIN}`,
};

console.log(`\nGradLeap API end-to-end test, run ${RUN}, against ${BASE}\n`);

try {
  console.log("Registration and validation");
  await check("rejects a throwaway inbox and a reserved test domain", async () => {
    for (const email of [`x${RUN}@mailinator.com`, `x${RUN}@example.com`]) {
      const r = await anon.auth("sign-up", { role: "student", fullName: "X", email, password: PW, organization: "U" });
      expect(r.status === 400, `${email} got ${r.status}`);
    }
  });
  await check("rejects an invalid email", async () => {
    const r = await anon.auth("sign-up", { role: "company", fullName: "X", email: "not-an-email", password: PW, organization: "C" });
    expect(r.status === 400, `got ${r.status}`);
  });
  await check("rejects a password under 8 characters", async () => {
    const r = await anon.auth("sign-up", { role: "company", fullName: "X", email: `x@gltest-co${RUN}.dev`, password: "short", organization: "C" });
    expect(r.status === 400, `got ${r.status}`);
  });
  await check("rejects malformed emails for every account type", async () => {
    for (const role of ["student", "company", "college", "alumni"]) {
      for (const email of ["user@gmail", "@gmail.com", "user gmail.com", "user@@gmail.com"]) {
        const r = await anon.auth("sign-up", { role, fullName: "X", email, password: PW, organization: "U" });
        expect(r.status === 400, `${role} ${email} got ${r.status}`);
      }
    }
  });
  await check("rejects an unknown account type", async () => {
    const r = await anon.auth("sign-up", { role: "admin", fullName: "X", email: `x@gltest-co${RUN}.dev`, password: PW });
    expect(r.status === 400, `got ${r.status}`);
  });
  await check("refuses a cross-site sign-up (Origin check)", async () => {
    const r = await anon.req("/api/auth/sign-up", { body: { role: "company" }, headers: { Origin: "https://evil.example" } });
    expect(r.status === 403, `got ${r.status}`);
  });
  await check("refuses a non-JSON (form) post", async () => {
    const r = await anon.req("/api/auth/sign-in", { raw: "email=a&password=b", headers: { "Content-Type": "application/x-www-form-urlencoded" } });
    expect(r.status === 415, `got ${r.status}`);
  });

  console.log("\nEmail confirmation and sign-in");
  await check("owner signs up, cannot sign in before confirming, then confirms", async () => {
    const r = await admin.auth("sign-up", { role: "college", fullName: "Owner Test", email: ADMIN, password: PW, organization: "GL Owner", studentEmail: `a@students.gltest-admin${RUN}.dev` });
    expect(r.status === 200 && r.data.verify, `sign-up ${r.status} ${JSON.stringify(r.data)}`);
    expect(!admin.cookie, "signed in before confirming");
    const early = await admin.auth("sign-in", { email: ADMIN, password: PW });
    expect(early.status === 403 && early.data.code === "unverified", `early sign-in ${early.status}`);
    const token = await mailedToken(ADMIN, "verify-email");
    const v = await admin.auth("verify-email", { token });
    expect(v.status === 200, `verify ${v.status}`);
    ids.admin = v.data.profile.profileId;
    ids.adminVerifyToken = token;
  });
  await check("a confirmation link cannot be used twice", async () => {
    const r = await anon.auth("verify-email", { token: ids.adminVerifyToken });
    expect(r.status === 400, `got ${r.status}`);
  });
  await check("an expired confirmation link is refused", async () => {
    const c = new Client("expiry");
    const email = `expiry@gltest-co${RUN}.dev`;
    const r = await c.auth("sign-up", { role: "company", fullName: "Expiry Test", email, password: PW, organization: "E" });
    expect(r.status === 200, `sign-up ${r.status}`);
    const token = await mailedToken(email, "verify-email");
    await sql`update email_verification_tokens set expires_at = now() - interval '1 minute'
              where profile_id = (select profile_id from auth_credentials where email_lower = ${email})`;
    const v = await c.auth("verify-email", { token });
    expect(v.status === 400, `got ${v.status}`);
  });
  await check("a made-up confirmation token is refused", async () => {
    const r = await anon.auth("verify-email", { token: "not-a-real-token" });
    expect(r.status === 400, `got ${r.status}`);
  });
  await check("college signs up and confirms", async () => {
    ids.college = (await signUpAndVerify(college, { role: "college", fullName: "Careers Office", email: emails.college, password: PW, organization: "GL Test University", studentEmail: `f2025@${STUDENT_DOMAIN}` })).id;
  });
  await check("duplicate email is refused (409)", async () => {
    const r = await anon.auth("sign-up", { role: "college", fullName: "Dup", email: emails.college.toUpperCase(), password: PW, organization: "X", studentEmail: `f@${STUDENT_DOMAIN}` });
    expect(r.status === 409, `got ${r.status}`);
  });
  await check("wrong password and unknown email give the same 401 message", async () => {
    const a = await anon.auth("sign-in", { email: emails.college, password: "Wrong-Password-1" });
    const b = await anon.auth("sign-in", { email: `nobody@${UNI}`, password: "Wrong-Password-1" });
    expect(a.status === 401 && b.status === 401 && a.data.error === b.data.error, `${a.status}/${b.status} ${a.data.error} | ${b.data.error}`);
  });
  await check("correct sign-in creates a session that persists across requests", async () => {
    const c = new Client("college-2nd-browser");
    const r = await c.auth("sign-in", { email: emails.college, password: PW });
    expect(r.status === 200 && c.cookie, `sign-in ${r.status}`);
    const cookie = r.headers.get("set-cookie") ?? "";
    expect(/HttpOnly/i.test(cookie) && /SameSite=Lax/i.test(cookie), `cookie flags: ${cookie}`);
    const s = await c.req("/api/auth/session", { method: "GET" });
    expect(s.data.user?.profileId === ids.college && s.data.user.role === "event_manager", JSON.stringify(s.data));
  });
  await check("a tampered session cookie is rejected", async () => {
    const c = new Client("tamper");
    c.cookie = college.cookie.slice(0, -3) + "abc";
    const s = await c.req("/api/auth/session", { method: "GET" });
    expect(s.data.user === null, JSON.stringify(s.data));
    const r = await c.rpc("listEventsForManager", ids.college);
    expect(r.status === 401, `rpc ${r.status}`);
  });

  console.log("\nOwner pages and college domain approval");
  await check("a student can sign up before their college's domain is approved", async () => {
    const r = await anon.auth("sign-up", { role: "student", fullName: "Early", email: `early@${STUDENT_DOMAIN}`, password: PW, organization: "U" });
    expect(r.status === 200 && r.data.verify === true, `got ${r.status} ${JSON.stringify(r.data)}`);
  });
  await check("college cannot create an event before its domain is approved", async () => {
    const r = await college.ok("createEvent", { title: "Too early", createdBy: ids.college });
    expect(r.ok === false, JSON.stringify(r));
  });
  await check("non-owner gets 404 from the owner endpoints", async () => {
    const a = await college.req("/api/admin/college-domains", { method: "GET" });
    const b = await college.rpc("adminOverview");
    const c = await anon.req("/api/admin/college-domains", { method: "GET" });
    expect(a.status === 404 && b.status === 404 && c.status === 404, `${a.status}/${b.status}/${c.status}`);
  });
  await check("the /admin pages answer 404 to everyone but the owner, decided on the server", async () => {
    const page = (c, path) => fetch(BASE + path, { headers: c.cookie ? { Cookie: c.cookie } : {}, redirect: "manual" });
    for (const path of ["/admin", "/admin/colleges"]) {
      const asAnon = await page(anon, path);
      const asCollege = await page(college, path);
      const asOwner = await page(admin, path);
      expect(asAnon.status === 404, `${path} signed out ${asAnon.status}`);
      expect(asCollege.status === 404, `${path} non-owner ${asCollege.status}`);
      expect(asOwner.status === 200, `${path} owner ${asOwner.status}`);
      // The 404 is the real not-found page, not the owner page hiding itself in the browser.
      const html = await asCollege.text();
      expect(!/Owner Dashboard|College approvals/.test(html), `${path} owner page sent to a non-owner`);
    }
    // A forged cookie is refused too.
    const forged = await fetch(BASE + "/admin", { headers: { Cookie: "gl_session=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.forged" } });
    expect(forged.status === 404, `forged cookie ${forged.status}`);
  });
  await check("owner sees the overview and approves the domain", async () => {
    expect((await admin.ok("isAdmin")) === true, "isAdmin false");
    const o = await admin.ok("adminOverview");
    expect(o.totals && typeof o.totals.students === "number", "no totals");
    const r = await admin.req("/api/admin/college-domains", { body: { domain: STUDENT_DOMAIN, action: "approve" } });
    expect(r.status === 200, `approve ${r.status} ${JSON.stringify(r.data)}`);
    const d = r.data.domains.find((x) => x.domain === STUDENT_DOMAIN);
    expect(d?.status === "approved", JSON.stringify(d));
  });

  console.log("\nPassword reset");
  await check("reset: request, open, set new password, old one stops working", async () => {
    const r = await anon.auth("reset-request", { email: emails.college });
    expect(r.status === 200, `request ${r.status}`);
    const token = await mailedToken(emails.college, "reset-password");
    const v = await anon.auth("reset-verify", { token });
    expect(v.status === 200 && v.data.email === emails.college, `verify ${v.status}`);
    const before = college.cookie;
    const c = await anon.auth("reset-confirm", { token, password: "New-Password-42" });
    expect(c.status === 200, `confirm ${c.status}`);
    const reuse = await anon.auth("reset-confirm", { token, password: "Another-Pass-77" });
    expect(reuse.status === 400, `reuse ${reuse.status}`);
    const old = await anon.auth("sign-in", { email: emails.college, password: PW });
    expect(old.status === 401, `old password ${old.status}`);
    const stale = new Client("stale");
    stale.cookie = before;
    const s = await stale.req("/api/auth/session", { method: "GET" });
    expect(s.data.user === null, "session from before the reset still works");
    const fresh = await college.auth("sign-in", { email: emails.college, password: "New-Password-42" });
    expect(fresh.status === 200, `new password ${fresh.status}`);
  });
  await check("reset request for an unknown email answers like a real one", async () => {
    const r = await anon.auth("reset-request", { email: `ghost@${UNI}` });
    expect(r.status === 200, `got ${r.status}`);
  });
  await check("an expired reset link is refused", async () => {
    await anon.auth("reset-request", { email: ADMIN });
    const token = await mailedToken(ADMIN, "reset-password");
    await sql`update password_reset_tokens set expires_at = now() - interval '1 minute'
              where profile_id = ${ids.admin} and used_at is null`;
    const r = await anon.auth("reset-confirm", { token, password: "Whatever-123" });
    expect(r.status === 400, `got ${r.status}`);
  });

  console.log("\nAccounts for the event");
  await check("company, second company and three students sign up and confirm", async () => {
    ids.company = (await signUpAndVerify(company, { role: "company", fullName: "Rita Recruiter", email: emails.company, password: PW, organization: "GL Test Co" })).id;
    ids.company2 = (await signUpAndVerify(company2, { role: "company", fullName: "Other HR", email: emails.company2, password: PW, organization: "Other Co" })).id;
    ids.s1 = (await signUpAndVerify(s1, { role: "student", fullName: "Sara Student", email: emails.s1, password: PW, organization: "GL Test University" })).id;
    ids.s2 = (await signUpAndVerify(s2, { role: "student", fullName: "Omar Student", email: emails.s2, password: PW, organization: "GL Test University" })).id;
    ids.s3 = (await signUpAndVerify(s3, { role: "student", fullName: "Lina Student", email: emails.s3, password: PW, organization: "GL Test University" })).id;
  });
  await check("an employer can sign up with a university email", async () => {
    const r = await anon.auth("sign-up", { role: "company", fullName: "X", email: `x@${STUDENT_DOMAIN}`, password: PW, organization: "X" });
    expect(r.status === 200 && r.data.verify === true, `got ${r.status} ${JSON.stringify(r.data)}`);
  });
  await check("student saves a profile; cannot set their own résumé score", async () => {
    await s1.ok("updateStudentProfile", ids.s1, { degree: "BE Computer Science", graduation_year: 2026, skills: ["Python", "SQL"], resume_score: 100, bio: "Hi" });
    const me = await s1.ok("getStudentByProfile", ids.s1);
    expect(me.degree === "BE Computer Science" && me.resume_score === null, JSON.stringify(me));
  });
  await check("a profile link must be http(s)", async () => {
    const r = await s1.rpc("updateStudentProfile", ids.s1, { linkedin_url: "javascript:alert(1)" });
    expect(r.status === 400, `got ${r.status}`);
  });
  await check("one student cannot edit another's profile", async () => {
    const r = await s2.rpc("updateStudentProfile", ids.s1, { bio: "hacked" });
    expect(r.status === 403, `got ${r.status}`);
  });

  console.log("\nEvents and join codes");
  let ev;
  await check("college creates a live event and alone receives its codes", async () => {
    const r = await college.ok("createEvent", { title: `GL E2E Fair ${RUN}`, createdBy: ids.college, status: "live", timezone: "Asia/Dubai" });
    expect(r.ok && r.event.student_code && r.event.company_code, JSON.stringify(r));
    ev = r.event;
  });
  await check("a college cannot create an event in another account's name", async () => {
    const r = await college.rpc("createEvent", { title: "Spoof", createdBy: ids.admin });
    expect(r.status === 403, `got ${r.status}`);
  });
  await check("student can't join with the employer code; joins with the student code", async () => {
    const wrong = await s1.ok("joinEventByCode", ev.company_code, ids.s1);
    expect(wrong.ok === false, "joined with employer code");
    for (const [c, id] of [[s1, ids.s1], [s2, ids.s2], [s3, ids.s3]]) {
      const r = await c.ok("joinEventByCode", ev.student_code.toLowerCase(), id);
      expect(r.ok && r.event.student_code === undefined, `join ${JSON.stringify(r)}`);
    }
  });
  await check("company joins with the employer code; second company stays out", async () => {
    const r = await company.ok("joinEventByCode", ev.company_code, ids.company);
    expect(r.ok, JSON.stringify(r));
  });
  await check("an outsider can't read the event or its people", async () => {
    expect((await company2.ok("getEvent", ev.id)) === null, "outsider read the event");
    const r = await company2.rpc("getRegisteredStudents", ev.id);
    expect(r.status === 403, `got ${r.status}`);
  });
  await check("a wrong code is refused", async () => {
    const r = await s1.ok("joinEventByCode", "ZZZZZZ", ids.s1);
    expect(r.ok === false, JSON.stringify(r));
  });
  await check("only the owner sees attendees; students and companies can't", async () => {
    const list = await college.ok("listAttendees", ev.id);
    expect(list.length === 4, `attendees ${list.length}`);
    expect((await s1.rpc("listAttendees", ev.id)).status === 403, "student read attendees");
    expect((await company.rpc("listAttendees", ev.id)).status === 403, "company read attendees");
  });
  await check("students see fellow students without email; company sees no email before a scan", async () => {
    const peers = await s1.ok("getRegisteredStudents", ev.id);
    expect(peers.every((p) => p.email == null), "student saw a peer's email");
    const forCompany = await company.ok("getRegisteredStudents", ev.id);
    expect(forCompany.length === 3 && forCompany.every((p) => p.email == null && p.resume_score == null), "company saw email or score");
  });

  console.log("\nSessions, bookings and the waitlist");
  let sess;
  await check("college creates a 1-place session; students cannot", async () => {
    const r = await college.ok("createSession", { eventId: ev.id, kind: "workshop", title: "CV clinic", startsAt: new Date(Date.now() + 3600e3).toISOString(), capacity: 1 });
    expect(r.ok, JSON.stringify(r));
    sess = r.session;
    const bad = await s1.rpc("createSession", { eventId: ev.id, kind: "workshop", title: "Mine", startsAt: new Date(Date.now() + 3600e3).toISOString() });
    expect(bad.status === 403, `student createSession ${bad.status}`);
  });
  await check("two students book the last place at once: exactly one gets it", async () => {
    const [a, b] = await Promise.all([s1.ok("bookSession", sess.id), s2.ok("bookSession", sess.id)]);
    const statuses = [a.status, b.status].sort();
    expect(statuses[0] === "booked" && statuses[1] === "waitlisted", JSON.stringify([a, b]));
    ids.booked = a.status === "booked" ? "s1" : "s2";
  });
  await check("booking twice returns the same booking", async () => {
    const c = ids.booked === "s1" ? s1 : s2;
    const r = await c.ok("bookSession", sess.id);
    expect(r.ok && r.status === "booked", JSON.stringify(r));
    const rows = await sql`select count(*)::int as n from session_bookings where session_id = ${sess.id}`;
    expect(rows[0].n === 2, `rows ${rows[0].n}`);
  });
  await check("cancelling promotes the waitlisted student and notifies them", async () => {
    const [first, second] = ids.booked === "s1" ? [s1, s2] : [s2, s1];
    expect(await first.ok("cancelBooking", sess.id), "cancel failed");
    const mine = (await second.ok("listSessions", ev.id)).find((x) => x.id === sess.id);
    expect(mine.my_status === "booked", `status ${mine.my_status}`);
    const notes = await second.ok("listNotifications");
    expect(notes.some((n) => n.kind === "waitlist_promoted"), "no notification");
    ids.attendee = ids.booked === "s1" ? "s2" : "s1";
  });
  await check("an outsider cannot book an event's session", async () => {
    const r = await company2.ok("bookSession", sess.id);
    expect(r.ok === false, JSON.stringify(r));
  });

  console.log("\nQR scans, attendance, passport and score");
  const att = ids.attendee === "s1" ? s1 : s2;
  const attId = ids[ids.attendee];
  let key;
  await check("a scan without the QR key records nothing", async () => {
    const r = await company.ok("recordScan", { eventId: ev.id, scannerProfileId: ids.company, scannedProfileId: attId });
    expect(r === false, `recorded: ${r}`);
  });
  await check("a scan with a wrong key records nothing", async () => {
    const r = await company.ok("recordScan", { eventId: ev.id, scannerProfileId: ids.company, scannedProfileId: attId, scanKey: "AAAAAAAAAAAAAAAA" });
    expect(r === false, `recorded: ${r}`);
  });
  await check("a scan cannot be recorded in someone else's name", async () => {
    key = await att.ok("getMyScanKey");
    const r = await s3.rpc("recordScan", { eventId: ev.id, scannerProfileId: ids.company, scannedProfileId: attId, scanKey: key });
    expect(r.status === 403, `got ${r.status}`);
  });
  await check("an outsider company cannot record a scan at the event", async () => {
    const r = await company2.rpc("recordScan", { eventId: ev.id, scannerProfileId: ids.company2, scannedProfileId: attId, scanKey: key });
    expect(r.status === 403, `got ${r.status}`);
  });
  await check("a real QR scan (with key) is recorded, and unlocks the email for that company", async () => {
    const r = await company.ok("recordScan", { eventId: ev.id, scannerProfileId: ids.company, scannedProfileId: attId, scanKey: key, scannerRole: "event_manager" });
    expect(r === true, `recorded: ${r}`);
    const row = await sql`select scanner_role from scans where event_id = ${ev.id} and scanner_profile_id = ${ids.company}`;
    expect(row[0].scanner_role === "company", `role from browser was trusted: ${row[0].scanner_role}`);
    const p = await company.ok("getStudentByProfile", attId);
    expect(p.email === emails[ids.attendee], `email ${p.email}`);
  });
  await check("the student scans the company's QR (booth visit)", async () => {
    const ck = await company.ok("getMyScanKey");
    const r = await att.ok("recordScan", { eventId: ev.id, scannerProfileId: attId, scannedProfileId: ids.company, scanKey: ck });
    expect(r === true, `recorded: ${r}`);
  });
  await check("college checks the student in by scanning their QR", async () => {
    const r = await college.ok("recordScan", { eventId: ev.id, scannerProfileId: ids.college, scannedProfileId: attId, scanKey: key });
    expect(r === true, `recorded: ${r}`);
  });
  await check("students cannot mark attendance; the organiser can, and repeating changes nothing", async () => {
    const r = await s3.rpc("markAttendance", sess.id, attId, true);
    expect(r.status === 403, `student markAttendance ${r.status}`);
    expect(await college.ok("markAttendance", sess.id, attId, true), "mark failed");
    expect(await college.ok("markAttendance", sess.id, attId, true), "second mark failed");
    const rows = await sql`select status from session_bookings where session_id = ${sess.id} and profile_id = ${attId}`;
    expect(rows.length === 1 && rows[0].status === "attended", JSON.stringify(rows));
  });
  await check("attendance cannot be marked for someone with no booking", async () => {
    const r = await college.ok("markAttendance", sess.id, ids.s3, true);
    expect(r === false, `marked: ${r}`);
  });
  await check("passport shows the attended stop and the server score adds up", async () => {
    const mine = (await att.ok("listSessions", ev.id)).find((x) => x.id === sess.id);
    expect(mine.my_status === "attended", `status ${mine.my_status}`);
    const ins = await att.ok("getStudentEventInsights", ev.id);
    const c = ins.me.counts;
    expect(c.checked_in && c.booths_visited === 1 && c.recruiter_scans === 1 && c.sessions_attended === 1, JSON.stringify(c));
    // 10 check-in + 4 booth + 6 recruiter scan + 6 session = 26
    expect(ins.me.score === 26, `score ${ins.me.score}`);
    const a = await college.ok("getAnalytics", attId, ev.id);
    expect(a.engagement_score === 26, `college sees ${a.engagement_score}`);
  });
  await check("a duplicate scan does not inflate the score", async () => {
    await company.ok("recordScan", { eventId: ev.id, scannerProfileId: ids.company, scannedProfileId: attId, scanKey: key });
    const ins = await att.ok("getStudentEventInsights", ev.id);
    expect(ins.me.score === 26, `score ${ins.me.score}`);
  });
  await check("companies never see scores or analytics", async () => {
    expect((await company.rpc("getAnalytics", attId, ev.id)).status === 403, "company read analytics");
    expect((await company.rpc("listAnalytics", ev.id)).status === 403, "company read all analytics");
    expect((await company.rpc("getStudentEventInsights", ev.id)).status === 403, "company read leaderboard");
  });
  await check("one student cannot read another's analytics", async () => {
    const r = await s3.rpc("getAnalytics", attId, ev.id);
    expect(r.status === 403, `got ${r.status}`);
  });
  await check("un-marking attendance puts the booking back", async () => {
    expect(await college.ok("markAttendance", sess.id, attId, false), "unmark failed");
    const rows = await sql`select status from session_bookings where session_id = ${sess.id} and profile_id = ${attId}`;
    expect(rows[0].status === "booked", rows[0].status);
    await college.ok("markAttendance", sess.id, attId, true);
  });

  console.log("\nShortlists, messages, invites and offers");
  await check("company shortlists and messages a student it scanned", async () => {
    await company.ok("upsertShortlist", { eventId: ev.id, companyId: ids.company, studentId: attId, status: "priority", notes: "strong" });
    expect(await company.ok("sendMessage", { eventId: ev.id, senderProfileId: ids.company, receiverProfileId: attId, message: "Hello" }), "message failed");
    const sl = await att.ok("listShortlistsForStudent", attId, ev.id);
    expect(sl.length === 1 && sl[0].notes === null, "student saw private notes");
  });
  await check("an outsider cannot message people at the event", async () => {
    const r = await company2.rpc("sendMessage", { eventId: ev.id, senderProfileId: ids.company2, receiverProfileId: attId, message: "spam" });
    expect(r.status === 403, `got ${r.status}`);
  });
  await check("a company cannot read someone else's messages", async () => {
    const r = await company2.rpc("listMessagesForProfile", attId, ev.id);
    expect(r.status === 403, `got ${r.status}`);
  });
  await check("bulk message only reaches students the company met", async () => {
    const r = await company.ok("sendBulkMessage", ev.id, [attId, ids.s3], "Follow-up");
    expect(r.ok && r.sent === 1 && r.skipped === 1, JSON.stringify(r));
  });
  await check("interview invite: send, accept a proposed time, lands in applications", async () => {
    const t = new Date(Date.now() + 2 * 86400e3).toISOString();
    const r = await company.ok("sendInterviewInvite", { eventId: ev.id, studentId: attId, roleTitle: "Analyst", proposedTimes: [t] });
    expect(r.ok, JSON.stringify(r));
    const a = await att.ok("respondInterviewInvite", r.invite.id, true, t);
    expect(a.ok && a.application.status === "interviewing", JSON.stringify(a));
  });
  await check("offer is recorded and visible to the college", async () => {
    const r = await company.ok("recordOffer", { eventId: ev.id, studentId: attId, roleTitle: "Analyst" });
    expect(r.ok, JSON.stringify(r));
    const offers = await college.ok("listOffers", ev.id);
    expect(offers.length === 1, `offers ${offers.length}`);
  });
  await check("a company cannot record an offer for a student it never met", async () => {
    const r = await company.ok("recordOffer", { eventId: ev.id, studentId: ids.s3, roleTitle: "Analyst" });
    expect(r.ok === false, JSON.stringify(r));
  });

  console.log("\nBooth queue");
  await check("student joins the queue, company calls them, student is notified", async () => {
    const j = await s3.ok("joinQueue", ev.id, ids.company);
    expect(j.ok, JSON.stringify(j));
    const called = await company.ok("callNextInQueue", ev.id);
    expect(called === ids.s3, `called ${called}`);
    const n = await s3.ok("listNotifications");
    expect(n.some((x) => x.kind === "queue_called"), "no notification");
  });

  console.log("\nFiles");
  await check("résumé upload: owner and company at the event can open it, a fellow student cannot", async () => {
    const form = new FormData();
    form.append("folder", "resumes");
    form.append("file", new Blob(["%PDF-1.4\n%test\n"], { type: "application/pdf" }), "cv.pdf");
    const up = await fetch(BASE + "/api/files", { method: "POST", headers: { Cookie: att.cookie }, body: form });
    const { url } = await up.json();
    expect(up.status === 200 && url, `upload ${up.status}`);
    const path = new URL(url).pathname;
    const get = (c) => fetch(BASE + path, { headers: c.cookie ? { Cookie: c.cookie } : {} }).then((r) => r.status);
    expect((await get(att)) === 200, "owner can't open");
    expect((await get(company)) === 200, "company at the event can't open");
    expect((await get(s3)) === 404, "fellow student opened a résumé");
    expect((await get(company2)) === 404, "outsider opened a résumé");
    expect((await get(anon)) === 401, "anonymous opened a résumé");
  });
  await check("an HTML file can't be uploaded as a résumé", async () => {
    const form = new FormData();
    form.append("folder", "resumes");
    form.append("file", new Blob(["<script>alert(1)</script>"], { type: "text/html" }), "cv.html");
    const up = await fetch(BASE + "/api/files", { method: "POST", headers: { Cookie: att.cookie }, body: form });
    expect(up.status === 415, `got ${up.status}`);
  });

  await check("one account stores at most 10 files a day, and is told why the 11th is refused", async () => {
    // att stored one file above; the refused HTML file never counted.
    const upload = (i) => {
      const form = new FormData();
      form.append("folder", "resumes");
      form.append("file", new Blob([`%PDF-1.4\n%${i}\n`], { type: "application/pdf" }), `cv${i}.pdf`);
      return fetch(BASE + "/api/files", { method: "POST", headers: { Cookie: att.cookie }, body: form });
    };
    for (let i = 2; i <= 10; i++) {
      const r = await upload(i);
      expect(r.status === 200, `upload ${i} got ${r.status}`);
    }
    const over = await upload(11);
    const body = await over.json();
    expect(over.status === 429, `11th got ${over.status}`);
    expect(/10 files today/.test(body.error ?? ""), `message: ${body.error}`);
    const o = await admin.ok("adminOverview");
    expect(o.health.uploadsToday >= 10, `owner dashboard shows ${o.health.uploadsToday} uploads today`);
  });

  console.log("\nEvent code limits");
  // Last before sign-out: a student joining here would change the attendee counts checked above.
  // Made-up addresses of our own, so the shared local address isn't blocked
  // for the rest of the run. Cloudflare overwrites this header in production.
  const netA = { "cf-connecting-ip": `198.51.100.1-${RUN}` };
  const netB = { "cf-connecting-ip": `198.51.100.2-${RUN}` };
  const joinFrom = (c, id, code, headers) => c.req("/api/rpc", { body: { op: "joinEventByCode", args: [code, id] }, headers });
  await check("guessing codes from one account is stopped after 10 wrong tries, on any network", async () => {
    const g = new Client("guesser");
    const id = (await signUpAndVerify(g, { role: "student", fullName: "Gus Guesser", email: `guesser@${STUDENT_DOMAIN}`, password: PW, organization: "GL Test University" })).id;
    for (let i = 0; i < 10; i++) {
      const r = await joinFrom(g, id, `ZZZZZ${"ABCDEFGHJK"[i]}`, netA);
      expect(r.status === 200 && r.data?.data?.ok === false, `try ${i + 1}: ${r.status}`);
    }
    const blocked = await joinFrom(g, id, "ZZZZZZ", netA);
    expect(blocked.status === 429, `11th wrong code got ${blocked.status}`);
    const right = await joinFrom(g, id, ev.student_code, netB);
    expect(right.status === 429, `the same account from another network got ${right.status}`);
    // Someone else on that network is not held up by it.
    const other = await joinFrom(s1, ids.s1, ev.student_code, netA);
    expect(other.status === 200 && other.data?.data?.ok, `another account on the network got ${other.status}`);
  });
  await check("a mistyped code followed by the right one is forgiven on the network", async () => {
    const t = new Client("typo");
    const id = (await signUpAndVerify(t, { role: "student", fullName: "Tia Typo", email: `typo@${STUDENT_DOMAIN}`, password: PW, organization: "GL Test University" })).id;
    for (const code of ["ZZZZZA", "ZZZZZB", "ZZZZZC"]) await joinFrom(t, id, code, netB);
    const hits = async () => (await sql`select coalesce(sum(hits), 0)::int as n from rate_limits
      where bucket = 'event-code-fail' and ip_hash = ${sha256(netB["cf-connecting-ip"])}`)[0].n;
    const before = await hits();
    expect(before >= 3, `network counted ${before} wrong codes`);
    const r = await joinFrom(t, id, ev.student_code, netB);
    expect(r.status === 200 && r.data?.data?.ok, `right code ${r.status}`);
    const after = await hits();
    expect(after === before - 3, `network count ${before} -> ${after}, expected the 3 typos taken back`);
  });
  console.log("\nSign-out and protected data");
  await check("signed-out and anonymous requests get 401 from the data API", async () => {
    const r = await anon.rpc("listNotifications");
    expect(r.status === 401, `got ${r.status}`);
    const c = new Client("signout");
    await c.auth("sign-in", { email: emails.s3, password: PW });
    await c.auth("sign-out", {});
    expect(!c.cookie, "cookie not cleared");
    expect((await c.rpc("listNotifications")).status === 401, "still signed in after sign-out");
  });
  await check("signing back in shows the same saved data", async () => {
    const c = new Client("relogin");
    await c.auth("sign-in", { email: emails[ids.attendee], password: PW });
    const mine = (await c.ok("listSessions", ev.id)).find((x) => x.id === sess.id);
    const me = await c.ok("getStudentByProfile", attId);
    // Which student attended depends on who won the booking race above; only s1 saved a degree.
    const degree = ids.attendee === "s1" ? "BE Computer Science" : null;
    expect(mine.my_status === "attended" && me.degree === degree, `${mine.my_status} ${me.degree} (expected ${degree})`);
  });
  await check("change password needs a recent sign-in and signs out other devices", async () => {
    const other = new Client("other-device");
    await other.auth("sign-in", { email: emails.s3, password: PW });
    const me = new Client("this-device");
    await me.auth("sign-in", { email: emails.s3, password: PW });
    const r = await me.auth("change-password", { password: "Changed-Pass-55" });
    expect(r.status === 200, `change ${r.status}`);
    expect((await other.rpc("listNotifications")).status === 401, "other device still signed in");
    expect((await me.rpc("listNotifications")).status === 200, "this device signed out");
  });

  console.log("\nAny email domain, for every account type");
  // Personal mailboxes are named gltest-<run>-... so the clean-up below finds them.
  const personal = (who, domain) => `gltest-${RUN}-${who}@${domain}`;
  /** Sign up, confirm, then sign in from a fresh browser and read the role the session carries. */
  async function joinsWith(body, wantRole) {
    const c = new Client(body.email);
    const r = await c.auth("sign-up", body);
    expect(r.status === 200 && r.data.verify === true, `sign-up ${body.email} -> ${r.status} ${JSON.stringify(r.data)}`);
    expect(!c.cookie, `${body.email} signed in before confirming`);
    const early = await c.auth("sign-in", { email: body.email, password: PW });
    expect(early.status === 403 && early.data.code === "unverified", `${body.email} early sign-in ${early.status}`);
    const v = await c.auth("verify-email", { token: await mailedToken(body.email, "verify-email") });
    expect(v.status === 200 && v.data.profile?.role === wantRole, `verify ${body.email} -> ${v.status} ${JSON.stringify(v.data)}`);
    const fresh = new Client(`${body.email} again`);
    const s = await fresh.auth("sign-in", { email: body.email, password: PW });
    expect(s.status === 200 && fresh.cookie, `sign-in ${body.email} -> ${s.status}`);
    const me = await fresh.req("/api/auth/session", { method: "GET" });
    expect(me.data.user?.role === wantRole, `${body.email} session role ${JSON.stringify(me.data)}`);
    return { client: fresh, id: me.data.user.profileId };
  }
  const generic = {};
  for (const [label, domain] of [["Gmail", "gmail.com"], ["Outlook", "outlook.com"], ["Yahoo", "yahoo.com"]]) {
    await check(`${label}: student, employer and college sign up, confirm and sign in with the right role`, async () => {
      generic[`s-${domain}`] = await joinsWith({ role: "student", fullName: `${label} Student`, email: personal("student", domain), password: PW, organization: "Any University" }, "student");
      generic[`c-${domain}`] = await joinsWith({ role: "company", fullName: `${label} Recruiter`, email: personal("company", domain), password: PW, organization: "Any Co" }, "company");
      generic[`e-${domain}`] = await joinsWith({ role: "college", fullName: `${label} Careers`, email: personal("college", domain), password: PW, organization: "Any College", studentEmail: `f1@students.gltest-gen${RUN}.dev` }, "event_manager");
    });
    await check(`${label}: alumni mentor signs up with the alumni code, confirms and signs in`, async () => {
      expect(ev?.alumni_code, "no alumni code from the event");
      await joinsWith({ role: "alumni", fullName: `${label} Mentor`, email: personal("alumni", domain), password: PW, organization: "Any Co", alumniCode: ev.alumni_code }, "alumni");
    });
  }
  await check("college email: student, employer and college sign up, confirm and sign in", async () => {
    await joinsWith({ role: "student", fullName: "Uni Student", email: `uni-student@${STUDENT_DOMAIN}`, password: PW, organization: "GL Test University" }, "student");
    await joinsWith({ role: "company", fullName: "Uni Employer", email: `uni-company@${STUDENT_DOMAIN}`, password: PW, organization: "Campus Co" }, "company");
    await joinsWith({ role: "college", fullName: "Uni Careers", email: `uni-careers@${UNI}`, password: PW, organization: "GL Test University", studentEmail: `f2@${STUDENT_DOMAIN}` }, "event_manager");
  });
  await check("corporate email: student, employer and college sign up, confirm and sign in", async () => {
    await joinsWith({ role: "student", fullName: "Corp Student", email: `student@gltest-corp${RUN}.dev`, password: PW, organization: "Any University" }, "student");
    await joinsWith({ role: "company", fullName: "Corp Recruiter", email: `talent@gltest-corp${RUN}.dev`, password: PW, organization: "Corp" }, "company");
    await joinsWith({ role: "college", fullName: "Corp Host", email: `events@gltest-corp${RUN}.dev`, password: PW, organization: "Corp Events", studentEmail: `f3@students.gltest-corpuni${RUN}.dev` }, "event_manager");
  });
  await check("a Gmail account gets no extra access: no owner pages, and a Gmail college still waits for approval", async () => {
    const st = generic["s-gmail.com"];
    expect((await st.client.rpc("adminOverview")).status === 404, "student reached the owner overview");
    expect((await st.client.req("/api/admin/college-domains", { method: "GET" })).status === 404, "student reached college approvals");
    const r = await st.client.rpc("createEvent", { title: "Not mine", createdBy: st.id });
    expect(r.status === 403, `student createEvent ${r.status}`);
    const col = generic["e-gmail.com"];
    const e = await col.client.ok("createEvent", { title: "Before approval", createdBy: col.id });
    expect(e.ok === false, `unapproved Gmail college created an event: ${JSON.stringify(e)}`);
  });
  await check("the same Gmail address can't be registered twice, in any letter case", async () => {
    const r = await anon.auth("sign-up", { role: "company", fullName: "Dup", email: personal("student", "gmail.com").toUpperCase(), password: PW, organization: "X" });
    expect(r.status === 409, `got ${r.status}`);
  });
} finally {
  // Remove everything this run created. Role rows and events are keyed by the
  // profile id but use ON DELETE SET NULL, so they go first.
  const domains = ["%@gltest-%.dev", `%@%${UNI}`, `gltest-${RUN}-%`];
  const people = await sql`select id from profiles where email ilike ${domains[0]} or email ilike ${domains[1]} or email ilike ${domains[2]} or email = ${ADMIN}`;
  const list = people.map((p) => p.id);
  if (list.length) {
    await sql.transaction([
      sql`delete from events where created_by = any(${list}::text[])`,
      sql`delete from students where id = any(${list}::text[])`,
      sql`delete from companies where id = any(${list}::text[])`,
      sql`delete from colleges where id = any(${list}::text[])`,
      sql`delete from college_domains where domain like ${"%" + UNI} or domain like 'students.gltest-%'`,
      sql`delete from profiles where id = any(${list}::text[])`,
    ]);
  }
  const left = await sql`select count(*)::int as n from profiles where email ilike ${domains[0]} or email ilike ${domains[2]} or email = ${ADMIN}`;
  console.log(`\nCleaned up ${list.length} test accounts (${left[0].n} left).`);
}

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
  console.log("Failed:\n" + failures.map((f) => `  - ${f}`).join("\n"));
  process.exitCode = 1;
}
