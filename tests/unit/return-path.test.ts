import { test } from "node:test";
import assert from "node:assert/strict";
import { returnPath, carryNext } from "../../lib/return-path.ts";

/** returnPath reads the browser's address; give it one. */
function at(search: string) {
  (globalThis as unknown as { window: unknown }).window = { location: { search, origin: "https://gradleap.online" } };
}

test("a same-site path is returned as is", () => {
  at("?next=%2Fscan%2Fstudent%2Fabc%3FeventId%3De1");
  assert.equal(returnPath(), "/scan/student/abc?eventId=e1");
});

test("no next, or one that is not a path, gives null", () => {
  at("");
  assert.equal(returnPath(), null);
  at("?next=https%3A%2F%2Fevil.example");
  assert.equal(returnPath(), null);
  at("?next=javascript%3Aalert(1)");
  assert.equal(returnPath(), null);
});

test("tricks that resolve to another site are refused", () => {
  for (const next of ["//evil.example", "/\t/evil.example", "/\\evil.example", "/.//evil.example", "/%2F%2Fevil.example"]) {
    at(`?next=${encodeURIComponent(next)}`);
    const out = returnPath();
    assert.ok(out === null || (out.startsWith("/") && !out.startsWith("//")), `${JSON.stringify(next)} -> ${out}`);
    if (out) assert.equal(new URL(out, "https://gradleap.online").origin, "https://gradleap.online");
  }
});

test("carryNext keeps a valid next on the link", () => {
  at("?next=%2Fpricing");
  assert.equal(carryNext("/sign-up"), "/sign-up?next=%2Fpricing");
  assert.equal(carryNext("/sign-in?x=1"), "/sign-in?x=1&next=%2Fpricing");
  at("?next=%2F%2Fevil.example");
  assert.equal(carryNext("/sign-up"), "/sign-up");
});
