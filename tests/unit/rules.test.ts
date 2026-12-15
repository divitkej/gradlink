import { test } from "node:test";
import assert from "node:assert/strict";
import { engagementBreakdown, engagementScore, shortName, type EngagementCounts } from "../../lib/engagement.ts";
import { domainWithin, emailDomain, isBlockedDomain, isSharedSuffix, isThrowawayDomain, sameOrganisation } from "../../lib/server/email-domains.ts";
import { isPro } from "../../lib/entitlement.ts";
import { isProfileId, scanTarget } from "../../lib/scan-link.ts";

const none: EngagementCounts = {
  checked_in: false, booths_visited: 0, recruiter_scans: 0, shortlists: 0, sessions_attended: 0, sessions_booked: 0, follow_ups: 0,
};

/* ---------------- engagement score (passport) ---------------- */

test("no activity scores 0", () => {
  assert.equal(engagementScore(none), 0);
});

test("each activity earns its documented points", () => {
  // Check-in 10, one booth 4, one recruiter scan 6, one attended session 6.
  assert.equal(engagementScore({ ...none, checked_in: true, booths_visited: 1, recruiter_scans: 1, sessions_attended: 1 }), 26);
  assert.equal(engagementScore({ ...none, shortlists: 1 }), 8);
  assert.equal(engagementScore({ ...none, sessions_booked: 1 }), 2);
  assert.equal(engagementScore({ ...none, follow_ups: 1 }), 4);
});

test("every activity is capped and the total never passes 100", () => {
  const max: EngagementCounts = {
    checked_in: true, booths_visited: 999, recruiter_scans: 999, shortlists: 999, sessions_attended: 999, sessions_booked: 999, follow_ups: 999,
  };
  assert.equal(engagementScore(max), 100);
  for (const line of engagementBreakdown(max)) assert.equal(line.earned, line.max, line.key);
  assert.equal(engagementBreakdown(none).reduce((s, l) => s + l.max, 0), 100);
});

test("the leaderboard shows first name and last initial only", () => {
  assert.equal(shortName("Sara Al Rashidi"), "Sara R.");
  assert.equal(shortName("Omar"), "Omar");
  assert.equal(shortName("  "), "Student");
});

/* ---------------- sign-up email rules ---------------- */

test("email domains are read case-insensitively", () => {
  assert.equal(emailDomain("F2025@Dubai.BITS-Pilani.ac.in"), "dubai.bits-pilani.ac.in");
  assert.equal(emailDomain("no-at-sign"), "");
});

test("sign-up accepts personal, university and company domains for every account type", () => {
  // isThrowawayDomain is the only domain rule sign-up applies (checkSignUpEmail).
  for (const email of [
    "user@gmail.com", "user@outlook.com", "user@hotmail.com", "user@yahoo.com", "user@icloud.com",
    "user@proton.me", "user@yahoo.co.in", "f20250409@dubai.bits-pilani.ac.in", "recruiter@acme-corp.com",
  ]) {
    assert.equal(isThrowawayDomain(emailDomain(email)), false, email);
  }
});

test("sign-up still refuses throwaway inboxes and reserved test domains, with subdomains", () => {
  for (const email of ["x@mailinator.com", "x@yopmail.com", "x@example.com", "x@mail.example.org", "x@localhost", "no-at-sign"]) {
    assert.equal(isThrowawayDomain(emailDomain(email)), true, email);
  }
});

test("a college's students' domain must be an institution's own, not personal or throwaway", () => {
  assert.equal(isBlockedDomain("gmail.com"), true);
  assert.equal(isBlockedDomain("example.com"), true);
  assert.equal(isBlockedDomain("mail.example.com"), true);
  assert.equal(isBlockedDomain(""), true);
  assert.equal(isBlockedDomain("dubai.bits-pilani.ac.in"), false);
});

test("a student domain covers its subdomains only", () => {
  assert.equal(domainWithin("dubai.bits-pilani.ac.in", "bits-pilani.ac.in"), true);
  assert.equal(domainWithin("bits-pilani.ac.in", "bits-pilani.ac.in"), true);
  assert.equal(domainWithin("evilbits-pilani.ac.in", "bits-pilani.ac.in"), false);
});

test("shared suffixes like ac.ae can never be approved as one institution", () => {
  assert.equal(isSharedSuffix("ac.ae"), true);
  assert.equal(isSharedSuffix("edu"), true);
  assert.equal(isSharedSuffix("ku.ac.ae"), false);
  assert.equal(sameOrganisation("bits-pilani.ac.in", "dubai.bits-pilani.ac.in"), true);
  assert.equal(sameOrganisation("ku.ac.ae", "zu.ac.ae"), false);
});

/* ---------------- Placement Pro entitlement ---------------- */

test("Pro is active, past-due grace, or nothing", () => {
  const future = new Date(Date.now() + 86400e3).toISOString();
  const past = new Date(Date.now() - 86400e3).toISOString();
  assert.equal(isPro(null), false);
  assert.equal(isPro({ plan: "pro", status: "active", current_period_end: future }), true);
  assert.equal(isPro({ plan: "pro", status: "past_due", current_period_end: future }), true);
  assert.equal(isPro({ plan: "pro", status: "canceled", current_period_end: future }), false);
  assert.equal(isPro({ plan: "pro", status: "active", current_period_end: past }), false);
  assert.equal(isPro({ plan: "free", status: "active" }), false);
});

/* ---------------- QR codes the scanner will open ---------------- */

test("GradLeap profile codes open, with their event and key, on any GradLeap host", () => {
  assert.equal(scanTarget("https://gradleap.online/scan/student/0329c685-af7f?eventId=e1&k=abc"), "/scan/student/0329c685-af7f?eventId=e1&k=abc");
  assert.equal(scanTarget("https://students.gradleap.online/scan/company/abc-123"), "/scan/company/abc-123");
  assert.equal(scanTarget("/scan/student/abc?eventId=e1"), "/scan/student/abc?eventId=e1");
  assert.equal(scanTarget("  http://localhost:3000/scan/student/abc  "), "/scan/student/abc");
});

test("a code naming another site can only open a GradLeap path", () => {
  assert.equal(scanTarget("https://evil.example/scan/student/abc"), "/scan/student/abc");
  assert.equal(scanTarget("//evil.example/phish"), null);
  assert.equal(scanTarget("https://evil.example/login"), null);
});

test("anything that isn't a GradLeap profile code is refused", () => {
  for (const raw of [
    "", "hello", "WIFI:S:CampusNet;T:WPA;P:secret;;", "javascript:alert(1)", "data:text/html,hi",
    "mailto:a@b.c", "/dashboard", "/scan/admin/abc", "/scan/student/", "/scan/student/../../admin",
    "/scan/student/abc/extra", "/scan/student/a%2Fb",
  ]) {
    assert.equal(scanTarget(raw), null, raw);
  }
});

test("GradLeap's own printed links (sign-up poster, alumni invite) open too", () => {
  assert.equal(scanTarget("https://gradleap.online/sign-up"), "/sign-up");
  assert.equal(scanTarget("https://gradleap.online/sign-up/alumni?code=ABC234"), "/sign-up/alumni?code=ABC234");
  assert.equal(scanTarget("https://www.gradleap.online/pricing"), "/pricing");
  assert.equal(scanTarget("https://gradleap.online/"), "/");
  // The student address serves sign-up at / and sign-in at /sign-in.
  assert.equal(scanTarget("https://students.gradleap.online/"), "/students");
  assert.equal(scanTarget("https://students.gradleap.online/sign-in"), "/students/sign-in");
  // A link made on the page's own host (a preview or local copy) opens as well.
  assert.equal(scanTarget("http://localhost:3000/sign-up", "localhost"), "/sign-up");
});

test("public links only open from GradLeap hosts and only for public pages", () => {
  for (const raw of [
    "https://evil.example/sign-up", "https://gradleap.online.evil.example/sign-up", "https://evilgradleap.online/sign-up",
    "https://gradleap.online/dashboard", "https://gradleap.online/admin", "https://gradleap.online/api/rpc",
    "https://gradleap.online/sign-up/admin", "https://gradleap.online//evil.example", "/sign-up",
  ]) {
    assert.equal(scanTarget(raw), null, raw);
  }
  assert.equal(scanTarget("http://localhost:3000/sign-up"), null, "another host is not trusted without `here`");
});

test("a bare id is letters, digits and dashes only", () => {
  assert.equal(isProfileId("0329c685-af7f-41eb"), true);
  assert.equal(isProfileId("../admin"), false);
  assert.equal(isProfileId(""), false);
});
