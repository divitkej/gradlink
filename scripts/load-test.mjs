/**
 * Event-day load and security test: a whole careers fair arriving on one
 * campus Wi-Fi.
 *
 *   npm run test:load
 *
 * Simulates LOAD_STUDENTS students (default 3000) and LOAD_COMPANIES
 * recruiters (default 60) going through the event-day journey against a local
 * server, every request from ONE shared IP address, the way a venue's Wi-Fi
 * looks to the server:
 *
 *   students:  sign up, sign in (some type the wrong password first), join the
 *              event with its code (some mistype it first), open the dashboard
 *              (QR key and the unread counts), then the dashboard's background
 *              checks
 *   companies: sign up, sign in, join with the employer code, scan students
 *   organiser: the event dashboard's scan list, in full and as a refresh
 *
 * It reports who got through, every refusal by type, response times, the data
 * each request moved, and a projection of the event's Cloudflare and Neon usage
 * against the Free plan limits.
 *
 * The run is compressed: everyone arrives within a few minutes, so every per-IP
 * limit window sees the whole crowd at once. That is the worst case for the
 * rate limits, on purpose.
 *
 * Needs a production-mode server with no email provider, so new accounts are
 * confirmed at once (the confirmation email itself is covered by
 * `npm run test:e2e`), on an EMPTY test database, never production. The test
 * reads DATABASE_URL and AUTH_SECRET from .dev.vars only, ignoring anything
 * the shell exports, and the server must be started with the same file
 * (`next start` does not read .dev.vars by itself):
 *
 *   npm run build
 *   env $(grep -v '^#' .dev.vars | xargs) npx next start -p 3000 &
 *   npm run test:load
 *
 * ADMIN_EMAILS in .dev.vars must hold owner@gltest-admin.dev. It refuses to run
 * against anything but localhost, or against a database that holds accounts it
 * did not create. Every account it creates is on a gltest*.dev domain and is
 * deleted at the end.
 *
 * Settings (environment variables):
 *   LOAD_BASE_URL         default http://localhost:3000
 *   LOAD_STUDENTS         default 3000
 *   LOAD_COMPANIES        default 60
 *   LOAD_SCANS_PER_CO     default 40, scans each recruiter makes
 *   LOAD_CONCURRENCY      default 40, people mid-journey at once
 *   LOAD_TYPO_RATE        default 0.15, share who mistype a password, and separately a code
 *   LOAD_ONSITE_SIGNUPS   default 0.2, share of students who sign up at the venue; the rest
 *                         sign up before the day from their own network
 *   LOAD_VISIBLE_MINUTES  default 30, minutes each person keeps the app open on screen, for the projection
 *   LOAD_EVENT_HOURS      default 6, for the projection
 */
import { createHmac } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { loadDevVars } from "./load-env.mjs";

const BASE = process.env.LOAD_BASE_URL || "http://localhost:3000";
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) {
  console.error(`Refusing to run against ${BASE}. This test creates thousands of accounts; run it on localhost with a test database.`);
  process.exit(1);
}
// .dev.vars only: a DATABASE_URL exported in the shell (production, say) is ignored.
loadDevVars({ override: true });
const sql = neon(process.env.DATABASE_URL);
const AUTH_SECRET = process.env.AUTH_SECRET ?? "";

const num = (name, dflt) => {
  const v = Number(process.env[name] ?? dflt);
  if (!Number.isFinite(v) || v < 0) throw new Error(`${name} must be a number`);
  return v;
};
const STUDENTS = num("LOAD_STUDENTS", 3000);
const COMPANIES = num("LOAD_COMPANIES", 60);
const SCANS_PER_CO = num("LOAD_SCANS_PER_CO", 40);
const CONCURRENCY = Math.max(1, num("LOAD_CONCURRENCY", 40));
const TYPO_RATE = num("LOAD_TYPO_RATE", 0.15);
const ONSITE_SIGNUPS = num("LOAD_ONSITE_SIGNUPS", 0.2);
const VISIBLE_MINUTES = num("LOAD_VISIBLE_MINUTES", 30);
const EVENT_HOURS = num("LOAD_EVENT_HOURS", 6);

// Documentation-only addresses (RFC 5737): the venue Wi-Fi, and a separate
// office address for setting the event up.
const VENUE_IP = "203.0.113.10";
const OFFICE_IP = "198.51.100.20";
/** Each person's own network before the day, from the shared address range (RFC 6598). */
const homeIp = (i) => `100.64.${(i >> 8) & 255}.${i & 255}`;

const RUN = Date.now().toString(36);
const ADMIN = "owner@gltest-admin.dev";
const UNI = `gltest${RUN}.dev`;
const STUDENT_DOMAIN = `students.${UNI}`;
const PW = "Correct-Horse-9";

// Free plan limits this run is measured against (checked 2026-12-09).
const CF_REQUESTS_PER_DAY = 100_000;
const KV_WRITES_PER_DAY = 1_000;
const NEON_EGRESS_PER_MONTH = 5 * 1024 ** 3;
const RESEND_EMAILS_PER_DAY = 100;
// The app's own limits the security checks expect (lib/server/rate-limit.ts).
const LIMIT_SIGN_IN_FAILURES = 200;
const LIMIT_EVENT_CODE_FAILURES = 200;
/**
 * Worker requests one student makes over the day by opening pages (not the
 * sign-up journey or the background check). Measured in a browser on
 * 2026-12-09: opening the app on the dashboard costs 20 (19 data, 1 page),
 * tapping to another page 1 to 18. Assumed day: 5 opens and 6 taps, about
 * 150. See docs/checklists/event-capacity.md.
 */
const PAGE_VIEW_REQUESTS = num("LOAD_PAGE_VIEW_REQUESTS", 150);

/* ---------------- measurement ---------------- */

const stats = new Map(); // label -> { n, ms[], status{}, bytes }
function note(label, status, ms, bytes) {
  let s = stats.get(label);
  if (!s) stats.set(label, (s = { n: 0, ms: [], status: {}, bytes: 0 }));
  s.n++;
  s.ms.push(ms);
  s.status[status] = (s.status[status] ?? 0) + 1;
  s.bytes += bytes;
}
let workerRequests = 0;

/** One browser: keeps its own session cookie. */
class Client {
  constructor(ip) {
    this.ip = ip;
    this.cookie = "";
  }
  async req(label, path, { method = "POST", body } = {}) {
    const started = performance.now();
    let res;
    for (let attempt = 0; ; attempt++) {
      try {
        res = await fetch(BASE + path, {
          method,
          headers: {
            ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
            ...(this.cookie ? { Cookie: this.cookie } : {}),
            // Cloudflare sets this in production; locally nothing overwrites it.
            "cf-connecting-ip": this.ip,
            Origin: BASE,
          },
          body: body === undefined ? undefined : JSON.stringify(body),
          redirect: "manual",
        });
        break;
      } catch (err) {
        if (attempt >= 2) throw err;
        await new Promise((r) => setTimeout(r, 500));
      }
    }
    workerRequests++;
    this.requests = (this.requests ?? 0) + 1;
    const set = res.headers.get("set-cookie");
    if (set) {
      const m = set.match(/gl_session=([^;]*)/);
      if (m) this.cookie = m[1] ? `gl_session=${m[1]}` : "";
    }
    const text = await res.text();
    note(label, res.status, performance.now() - started, Buffer.byteLength(text));
    let data;
    try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data };
  }
  auth(action, body) {
    return this.req(`auth/${action}`, `/api/auth/${action}`, { body });
  }
  async rpc(op, ...args) {
    const r = await this.req(`rpc/${op}`, "/api/rpc", { body: { op, args } });
    return { status: r.status, data: r.data?.data, error: r.data?.error };
  }
  async ok(op, ...args) {
    const r = await this.rpc(op, ...args);
    if (r.status !== 200) throw new Error(`${op} -> ${r.status} ${r.error}`);
    return r.data;
  }
}

const b64url = (buf) => buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
/** Same derivation as scanKey() in lib/server/session.ts: what a student's QR code carries. */
const scanKeyFor = (id) => b64url(createHmac("sha256", AUTH_SECRET).update(`scan-key:v1:${id}`).digest()).slice(0, 16);

async function pool(items, size, fn) {
  let next = 0;
  const run = async () => {
    while (next < items.length) {
      const i = next++;
      await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, run));
}

/** Deterministic "random" per person, so two runs make the same mistakes. */
const roll = (i, salt) => ((Math.imul(i + 1, 2654435761) ^ Math.imul(salt, 40503)) >>> 0) / 2 ** 32;

const pct = (arr, p) => {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
};
const fmt = (n) => Math.round(n).toLocaleString("en-US");
const mb = (b) => `${(b / 1024 / 1024).toFixed(2)} MB`;

/* ---------------- preflight ---------------- */

// Every test address has a gltest*.dev domain or subdomain (owner@gltest-admin.dev,
// s1@students.gltestxyz.dev, hr0@gltest-co0-xyz.dev).
const TEST_EMAIL = "%@%gltest%.dev";
const others = await sql`select count(*)::int as n from profiles where email not ilike ${TEST_EMAIL}`;
if (others[0].n > 0) {
  console.error(`Refusing to run: this database holds ${others[0].n} accounts this test did not create. Point .dev.vars at an empty test database.`);
  process.exit(1);
}
if (!AUTH_SECRET) {
  console.error("AUTH_SECRET is missing from .dev.vars.");
  process.exit(1);
}

console.log(`\nGradLeap event load test, run ${RUN}, against ${BASE}`);
console.log(`${fmt(STUDENTS)} students and ${COMPANIES} recruiters on one venue IP, ${CONCURRENCY} at a time, ${Math.round(TYPO_RATE * 100)}% typos\n`);

const outcome = {
  homeSignedUp: 0, homeSignUpBlocked: 0, onsiteSignedUp: 0, onsiteSignUpBlocked: 0,
  typedWrongPassword: 0, signedIn: 0, signInBlocked: 0,
  typedWrongCode: 0, joined: 0, joinBlocked: 0,
  dashboard: 0, otherErrors: 0,
};
const errors = new Map();
const recordError = (where, err) => {
  outcome.otherErrors++;
  const key = `${where}: ${String(err.message ?? err).slice(0, 140)}`;
  errors.set(key, (errors.get(key) ?? 0) + 1);
};

const students = []; // { id, client, email }

/**
 * The limits must still stop an attacker now that a venue's typos are
 * forgiven. Each check runs from its own documentation-range address
 * (RFC 5737), away from the venue's, against accounts the run created.
 */
async function securityChecks(ev) {
  const out = [];
  const victims = students.map((st) => st.email);
  if (victims.length < 450) return [["skipped", "needs at least 450 students who got through"]];
  const wrong = { password: "Wrong-Guess-1" };
  // The limits count in fixed 15-minute windows. A check that runs across a
  // window boundary sees the count restart part way, so it is flagged and
  // should be run again rather than read as a failure.
  const windowNow = () => Math.floor(Date.now() / (15 * 60 * 1000));
  const timed = async (fn) => {
    const start = windowNow();
    const result = await fn();
    return windowNow() === start ? result : `${result} (crossed a 15-minute limit window: run again)`;
  };

  // 1. Guessing one account's password: it locks.
  const one = new Client("192.0.2.10");
  out.push(["one account: wrong passwords before it locks", await timed(async () => {
    let tries = 0;
    let last;
    while (tries < 15) {
      last = await one.auth("sign-in", { email: victims[0], ...wrong });
      if (last.status === 429) break;
      tries++;
    }
    return `${tries}, then ${last.status} (expected 10, then 429)`;
  })]);

  // 2. Spraying one guess across many accounts from one network: the network is stopped.
  const spray = async (client, from, to) => {
    for (let k = from; k < to; k++) {
      const r = await client.auth("sign-in", { email: victims[k], ...wrong });
      if (r.status === 429) return k - from;
    }
    return to - from;
  };
  const sprayer = new Client("192.0.2.20");
  out.push(["spraying: wrong passwords before the network is stopped", await timed(async () => `${await spray(sprayer, 1, 210)} (expected ${LIMIT_SIGN_IN_FAILURES})`)]);
  const stillOut = await sprayer.auth("sign-in", { email: victims[1], password: PW });
  out.push(["  a correct password from that network meanwhile", `${stillOut.status} (expected 429)`]);

  // 3. Gaming the typo forgiveness: fail on your own account, then sign in. It only
  //    takes back what the attacker added, so the total guesses stay the same.
  const cheat = new Client("192.0.2.30");
  const ownEmail = `x@gltest-attacker-${RUN}.dev`;
  await cheat.auth("sign-up", { role: "company", fullName: "Attacker", email: ownEmail, password: PW, organization: "Attacker Co" });
  cheat.cookie = "";
  out.push(["  with own-account typos forgiven in between", await timed(async () => {
    const firstRound = await spray(cheat, 210, 360);
    for (let k = 0; k < 9; k++) await cheat.auth("sign-in", { email: ownEmail, ...wrong });
    await cheat.auth("sign-in", { email: ownEmail, password: PW });
    const secondRound = await spray(cheat, 360, 420);
    return `${firstRound + secondRound} (expected ${LIMIT_SIGN_IN_FAILURES}, so nothing gained)`;
  })]);

  // 4. Guessing an event code from one account: the account is stopped.
  const guesser = new Client("192.0.2.40");
  await guesser.auth("sign-in", { email: ownEmail, password: PW });
  const me = (await guesser.req("auth/session", "/api/auth/session", { method: "GET" })).data?.user?.profileId;
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  out.push(["event code guessing: wrong codes before the account is stopped", await timed(async () => {
    let guesses = 0;
    while (guesses < 20) {
      let code = "";
      for (let k = 0; k < 6; k++) code += alphabet[Math.floor(Math.random() * alphabet.length)];
      if (code === ev.company_code || code === ev.student_code) continue;
      const r = await guesser.rpc("joinEventByCode", code, me);
      if (r.status === 429) break;
      guesses++;
    }
    return `${guesses} (expected 10)`;
  })]);
  guesser.ip = "192.0.2.41";
  const otherNet = await guesser.rpc("joinEventByCode", "ZZZZZZ", me);
  out.push(["  the same account from another network", `${otherNet.status} (expected 429)`]);

  // 5. Many accounts guessing codes from one network: the network is stopped.
  //    Each account stops at 10, so this takes the venue's own students' accounts.
  out.push(["event code guessing with many accounts: wrong codes before the network is stopped", await timed(async () => {
    let accepted = 0;
    for (const st of students.slice(-30)) {
      st.client.ip = "192.0.2.50";
      for (let k = 0; k < 10; k++) {
        const r = await st.client.rpc("joinEventByCode", `ZZZZZ${"ABCDEFGHJK"[k]}`, st.id);
        if (r.status === 429) {
          if (/network/.test(r.error ?? "")) return `${accepted} (expected ${LIMIT_EVENT_CODE_FAILURES})`;
          break; // this account's own limit; carry on with the next
        }
        accepted++;
      }
    }
    return `${accepted}, never stopped (expected ${LIMIT_EVENT_CODE_FAILURES})`;
  })]);
  return out;
}
const startedAt = Date.now();

try {
  /* ---------- 0. the college sets the event up from its office ---------- */
  const admin = new Client(OFFICE_IP);
  const college = new Client(OFFICE_IP);
  const signUp = async (c, body) => {
    const r = await c.auth("sign-up", body);
    if (r.status !== 200) throw new Error(`sign-up ${body.email} -> ${r.status} ${JSON.stringify(r.data)}`);
    if (r.data.verify) {
      throw new Error("The server asks for email confirmation. Run it in production mode with no email provider: npm run build && npx next start");
    }
    return r.data;
  };
  await signUp(admin, { role: "college", fullName: "Owner Test", email: ADMIN, password: PW, organization: "GL Owner", studentEmail: `a@students.gltest-admin${RUN}.dev` });
  await admin.auth("sign-in", { email: ADMIN, password: PW });
  await signUp(college, { role: "college", fullName: "Careers Office", email: `careers@${UNI}`, password: PW, organization: "GL Load University", studentEmail: `f2025@${STUDENT_DOMAIN}` });
  await college.auth("sign-in", { email: `careers@${UNI}`, password: PW });
  const approve = await admin.req("admin/college-domains", "/api/admin/college-domains", { body: { domain: STUDENT_DOMAIN, action: "approve" } });
  if (approve.status !== 200) throw new Error(`approving ${STUDENT_DOMAIN} -> ${approve.status}. Is ${ADMIN} in ADMIN_EMAILS?`);
  const me = await college.req("auth/session", "/api/auth/session", { method: "GET" });
  const created = await college.ok("createEvent", { title: `GL Load Fair ${RUN}`, createdBy: me.data.user.profileId, status: "live", timezone: "Asia/Kolkata" });
  if (!created.ok) throw new Error(`createEvent: ${JSON.stringify(created)}`);
  const ev = created.event;
  console.log(`Event ready: student code ${ev.student_code}, employer code ${ev.company_code}\n`);

  /* ---------- 1. students arrive on the venue Wi-Fi ---------- */
  console.log("Students arriving...");
  let done = 0;
  await pool(Array.from({ length: STUDENTS }, (_, i) => i), CONCURRENCY, async (i) => {
    const onSite = roll(i, 3) < ONSITE_SIGNUPS;
    const c = new Client(onSite ? VENUE_IP : homeIp(i));
    const email = `s${i}@${STUDENT_DOMAIN}`;
    try {
      // Sign up: most before the day from their own network, the rest at the venue.
      const up = await c.auth("sign-up", { role: "student", fullName: `Student ${i}`, email, password: PW, organization: "GL Load University" });
      if (up.status === 429) { if (onSite) outcome.onsiteSignUpBlocked++; else outcome.homeSignUpBlocked++; return; }
      if (up.status !== 200) throw new Error(`sign-up ${up.status} ${up.data?.error}`);
      if (onSite) outcome.onsiteSignedUp++; else outcome.homeSignedUp++;
      c.cookie = "";
      c.ip = VENUE_IP; // from here on: the event day, on the venue Wi-Fi

      // Sign in on the day, some with a typo first.
      if (roll(i, 1) < TYPO_RATE) {
        outcome.typedWrongPassword++;
        const bad = await c.auth("sign-in", { email, password: "Correct-Horse-8" });
        if (bad.status !== 401 && bad.status !== 429) throw new Error(`wrong password gave ${bad.status}`);
      }
      const inn = await c.auth("sign-in", { email, password: PW });
      if (inn.status === 429) { outcome.signInBlocked++; return; }
      if (inn.status !== 200) throw new Error(`sign-in ${inn.status} ${inn.data?.error}`);
      outcome.signedIn++;
      const session = await c.req("auth/session", "/api/auth/session", { method: "GET" });
      const id = session.data?.user?.profileId;
      if (!id) throw new Error("no session after sign-in");

      // Join with the event code, some mistyping it first.
      if (roll(i, 2) < TYPO_RATE) {
        outcome.typedWrongCode++;
        await c.rpc("joinEventByCode", "ZZZZZZ", id);
      }
      const join = await c.rpc("joinEventByCode", ev.student_code, id);
      if (join.status === 429 || (join.status === 200 && join.data?.ok === false && /Too many/.test(join.data?.error ?? ""))) { outcome.joinBlocked++; return; }
      if (join.status !== 200 || !join.data?.ok) throw new Error(`join ${join.status} ${join.error ?? join.data?.error}`);
      outcome.joined++;

      // Open the dashboard: the QR key and the unread badges.
      await c.ok("getMyScanKey");
      await c.ok("getUnreadCounts");
      outcome.dashboard++;
      students.push({ id, client: c, email });
    } catch (err) {
      recordError("student", err);
    } finally {
      done++;
      if (done % 250 === 0) console.log(`  ${fmt(done)} / ${fmt(STUDENTS)}`);
    }
  });
  const arrivalSeconds = (Date.now() - startedAt) / 1000;
  // Requests of the students who made it all the way, so refusals don't lower the average.
  const journeyPerStudent = students.length ? students.reduce((n, st) => n + st.client.requests, 0) / students.length : 0;

  /* ---------- 2. recruiters arrive and scan ---------- */
  console.log("\nRecruiters arriving and scanning...");
  const companies = [];
  await pool(Array.from({ length: COMPANIES }, (_, i) => i), Math.min(CONCURRENCY, 20), async (i) => {
    // Recruiters register from their own office before the day, then sign in at the venue.
    const c = new Client(homeIp(60_000 + i));
    const email = `hr${i}@gltest-co${i}-${RUN}.dev`;
    try {
      const up = await c.auth("sign-up", { role: "company", fullName: `Recruiter ${i}`, email, password: PW, organization: `Load Co ${i}` });
      if (up.status !== 200) throw new Error(`company sign-up ${up.status} ${up.data?.error}`);
      c.cookie = "";
      c.ip = VENUE_IP;
      const inn = await c.auth("sign-in", { email, password: PW });
      if (inn.status !== 200) throw new Error(`company sign-in ${inn.status} ${inn.data?.error}`);
      const id = (await c.req("auth/session", "/api/auth/session", { method: "GET" })).data.user.profileId;
      const join = await c.rpc("joinEventByCode", ev.company_code, id);
      if (!join.data?.ok) throw new Error(`company join ${join.status} ${join.error ?? join.data?.error}`);
      companies.push({ id, client: c });
    } catch (err) {
      recordError("company", err);
    }
  });
  let scans = 0;
  await pool(companies, Math.min(CONCURRENCY, companies.length || 1), async (co, ci) => {
    for (let k = 0; k < SCANS_PER_CO && students.length; k++) {
      const st = students[(ci * 7919 + k * 104729) % students.length];
      try {
        const ok = await co.client.ok("recordScan", { eventId: ev.id, scannerProfileId: co.id, scannedProfileId: st.id, scanKey: scanKeyFor(st.id) });
        if (ok) scans++;
      } catch (err) {
        recordError("scan", err);
      }
    }
  });

  /* ---------- 3. the organiser's event dashboard ---------- */
  const full = await college.ok("getScans", { eventId: ev.id });
  const fullBytes = stats.get("rpc/getScans").bytes;
  // A refresh from the newest scan must bring that scan back (the overlap) and
  // nothing older than five seconds before it; one from the future brings nothing.
  const newest = full[0]?.created_at;
  const fromNewest = newest ? await college.ok("getScans", { eventId: ev.id, since: newest }) : [];
  const fromFuture = await college.ok("getScans", { eventId: ev.id, since: new Date(Date.now() + 3_600_000).toISOString() });
  const incrementalWorks = !!newest && fromNewest.some((x) => x.id === full[0].id) && fromNewest.length <= full.length &&
    fromNewest.every((x) => Date.parse(x.created_at) >= Date.parse(newest) - 6_000) && fromFuture.length === 0;

  /* ---------- 4. one round of the dashboards' background checks ---------- */
  console.log("One round of background checks from every open dashboard...");
  await pool(students, CONCURRENCY, async (st) => {
    try {
      await st.client.ok("getUnreadCounts");
    } catch (err) {
      recordError("poll", err);
    }
  });
  const totalSeconds = (Date.now() - startedAt) / 1000;

  /* ---------- 5. security: an attacker on another network ---------- */
  console.log("Security checks from an attacker's network...");
  const sec = await securityChecks(ev);

  /* ---------------- report ---------------- */
  const line = (k, v) => console.log(`  ${k.padEnd(46)} ${v}`);
  console.log("\n================ RESULTS ================\n");
  console.log("Who got through (all on one venue IP)");
  line("students signed up before the day (own network)", fmt(outcome.homeSignedUp));
  line("  refused by the sign-up limit (429)", fmt(outcome.homeSignUpBlocked));
  line("students signed up at the venue", fmt(outcome.onsiteSignedUp));
  line("  refused by the sign-up limit (429)", fmt(outcome.onsiteSignUpBlocked));
  line("students who typed a wrong password first", fmt(outcome.typedWrongPassword));
  line("students signed in", fmt(outcome.signedIn));
  line("  refused by the sign-in limit (429)", fmt(outcome.signInBlocked));
  line("students who mistyped the event code first", fmt(outcome.typedWrongCode));
  line("students joined the event", fmt(outcome.joined));
  line("  refused by the event code limit", fmt(outcome.joinBlocked));
  line("students reached their dashboard", `${fmt(outcome.dashboard)} / ${fmt(STUDENTS)}`);
  line("recruiters ready", `${companies.length} / ${COMPANIES}`);
  line("scans recorded", fmt(scans));
  line("other errors", fmt(outcome.otherErrors));
  for (const [k, n] of errors) console.log(`    ${n} x ${k}`);

  console.log("\nResponse times by request (ms; this machine, not Cloudflare)");
  console.log(`  ${"request".padEnd(34)} ${"count".padStart(7)} ${"p50".padStart(6)} ${"p95".padStart(6)} ${"max".padStart(6)}  statuses`);
  for (const [label, s] of [...stats].sort((a, b) => b[1].n - a[1].n)) {
    const st = Object.entries(s.status).map(([k, v]) => `${k}:${v}`).join(" ");
    console.log(`  ${label.padEnd(34)} ${String(s.n).padStart(7)} ${fmt(pct(s.ms, 50)).padStart(6)} ${fmt(pct(s.ms, 95)).padStart(6)} ${fmt(pct(s.ms, 100)).padStart(6)}  ${st}`);
  }
  line("\n  total requests", `${fmt(workerRequests)} in ${totalSeconds.toFixed(0)} s (arrival wave ${arrivalSeconds.toFixed(0)} s)`);

  console.log("\nSecurity (attacker on a different network from the venue)");
  for (const [k, v] of sec) line(k, v);

  // Projection for the real event day.
  const pollRequests = STUDENTS * VISIBLE_MINUTES; // one request a minute while on screen
  const pageViews = STUDENTS * PAGE_VIEW_REQUESTS;
  const projected = Math.round(journeyPerStudent * STUDENTS + pollRequests + pageViews);
  const organiserPolls = (EVENT_HOURS * 3600) / 15;
  const rowBytes = full.length ? fullBytes / full.length : 0;
  // Full list every time, growing through the day (half the final size on average),
  // against only the scans of the last 15 seconds plus 5 seconds of overlap.
  const egressFull = organiserPolls * (fullBytes / 2);
  const scansPerSecond = full.length / (EVENT_HOURS * 3600);
  const egressIncremental = organiserPolls * (100 + rowBytes * scansPerSecond * 20);

  console.log("\nEvent-day projection against the Free plans");
  line("Worker requests: sign-up to dashboard", `${journeyPerStudent.toFixed(1)} per student`);
  line("Worker requests: background checks", `1 per minute on screen (${VISIBLE_MINUTES} min each)`);
  line("Worker requests: page views", `${PAGE_VIEW_REQUESTS} per student (measured in a browser)`);
  line("Worker requests for the day", `about ${fmt(projected)} of ${fmt(CF_REQUESTS_PER_DAY)} (${projected > CF_REQUESTS_PER_DAY ? "OVER" : "under"})`);
  line("organiser scan list, full download", `${mb(fullBytes)} for ${fmt(full.length)} scans`);
  line("organiser scan list, refresh", incrementalWorks ? "new scans only (checked)" : "FULL LIST EVERY TIME");
  const egress = incrementalWorks ? egressIncremental : egressFull;
  line("database transfer, one organiser tab", `about ${mb(egress)} over ${EVENT_HOURS} h of 5 GB a month (${egress > NEON_EGRESS_PER_MONTH ? "OVER" : "under"})`);
  line("confirmation emails if all sign up that day", `${fmt(STUDENTS)} of ${RESEND_EMAILS_PER_DAY} a day (${STUDENTS > RESEND_EMAILS_PER_DAY ? "OVER" : "under"})`);
  line("file storage writes if half upload a CV that day", `${fmt(STUDENTS / 2)} of ${fmt(KV_WRITES_PER_DAY)} a day (${STUDENTS / 2 > KV_WRITES_PER_DAY ? "OVER" : "under"})`);
  const size = await sql`select pg_size_pretty(pg_database_size(current_database())) as size`;
  line("database size after the run", size[0].size);
} finally {
  // Remove everything this run created, and the venue's rate limit counters.
  const people = await sql`select id from profiles where email ilike ${TEST_EMAIL}`;
  const list = people.map((p) => p.id);
  if (list.length) {
    await sql.transaction([
      sql`delete from events where created_by = any(${list}::text[])`,
      sql`delete from students where id = any(${list}::text[])`,
      sql`delete from companies where id = any(${list}::text[])`,
      sql`delete from colleges where id = any(${list}::text[])`,
      sql`delete from college_domains where domain like 'students.gltest%'`,
      sql`delete from profiles where id = any(${list}::text[])`,
    ]);
  }
  // The preflight proved this is a test database, so every counter here is this run's.
  await sql`delete from rate_limits`;
  console.log(`\nCleaned up ${fmt(list.length)} test accounts.`);
}
