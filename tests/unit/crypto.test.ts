import { test } from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verifyPassword, randomToken, sha256, sameString, signToken, verifyToken } from "../../lib/server/crypto.ts";

const SECRET = "x".repeat(40);

test("a password verifies against its own hash only", async () => {
  const hash = await hashPassword("Correct-Horse-9");
  assert.match(hash, /^pbkdf2_sha256\$100000\$[\w-]+\$[\w-]+$/);
  assert.equal(await verifyPassword("Correct-Horse-9", hash), true);
  assert.equal(await verifyPassword("correct-horse-9", hash), false);
  assert.equal(await verifyPassword("", hash), false);
});

test("two hashes of the same password differ (random salt)", async () => {
  assert.notEqual(await hashPassword("same-password"), await hashPassword("same-password"));
});

test("missing or malformed stored hashes never verify", async () => {
  assert.equal(await verifyPassword("anything", null), false);
  assert.equal(await verifyPassword("anything", ""), false);
  assert.equal(await verifyPassword("anything", "md5$1$abc$def"), false);
  assert.equal(await verifyPassword("anything", "pbkdf2_sha256$notanumber$abc$def"), false);
});

test("random tokens are URL-safe and unique", () => {
  const a = randomToken();
  assert.match(a, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(a, randomToken());
});

test("sha256 is stable, so stored token hashes can be looked up", async () => {
  assert.equal(await sha256("abc"), await sha256("abc"));
  assert.notEqual(await sha256("abc"), await sha256("abd"));
});

test("sameString compares exactly", () => {
  assert.equal(sameString("abc", "abc"), true);
  assert.equal(sameString("abc", "abd"), false);
  assert.equal(sameString("abc", "abcd"), false);
});

test("a signed session token round-trips", async () => {
  const exp = Math.floor(Date.now() / 1000) + 60;
  const token = await signToken({ sub: "p1", sv: 1, exp }, SECRET);
  assert.deepEqual(await verifyToken(token, SECRET), { sub: "p1", sv: 1, exp });
});

test("a token signed with another secret is rejected", async () => {
  const token = await signToken({ sub: "p1", exp: Math.floor(Date.now() / 1000) + 60 }, SECRET);
  assert.equal(await verifyToken(token, "y".repeat(40)), null);
});

test("a token whose payload was edited is rejected", async () => {
  const token = await signToken({ sub: "p1", exp: Math.floor(Date.now() / 1000) + 60 }, SECRET);
  const [h, , s] = token.split(".");
  const forged = Buffer.from(JSON.stringify({ sub: "admin", exp: 9999999999 })).toString("base64url");
  assert.equal(await verifyToken(`${h}.${forged}.${s}`, SECRET), null);
});

test("an expired token is rejected", async () => {
  const token = await signToken({ sub: "p1", exp: Math.floor(Date.now() / 1000) - 1 }, SECRET);
  assert.equal(await verifyToken(token, SECRET), null);
});

test("garbage is rejected, not thrown", async () => {
  assert.equal(await verifyToken("", SECRET), null);
  assert.equal(await verifyToken("a.b", SECRET), null);
  assert.equal(await verifyToken("a.b.c", SECRET), null);
});
