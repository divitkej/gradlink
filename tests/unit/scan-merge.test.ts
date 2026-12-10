import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeScans, newestScanTime } from "../../lib/scan-merge.ts";

const scan = (id: string, at: string) => ({ id, created_at: at });

test("the next refresh starts from the newest scan, or downloads everything when there is none", () => {
  assert.equal(newestScanTime([]), undefined);
  assert.equal(
    newestScanTime([scan("a", "2026-12-09T10:00:00.000Z"), scan("c", "2026-12-09T10:02:00.000Z"), scan("b", "2026-12-09T10:01:00.000Z")]),
    "2026-12-09T10:02:00.000Z",
  );
});

test("new scans are added once each, newest first", () => {
  const current = [scan("b", "2026-12-09T10:01:00.000Z"), scan("a", "2026-12-09T10:00:00.000Z")];
  // The server repeats the last few seconds, so "b" comes back again.
  const incoming = [scan("d", "2026-12-09T10:03:00.000Z"), scan("c", "2026-12-09T10:02:00.000Z"), scan("b", "2026-12-09T10:01:00.000Z")];
  assert.deepEqual(mergeScans(current, incoming).map((s) => s.id), ["d", "c", "b", "a"]);
});

test("a refresh that finds nothing, or fails and answers [], keeps the list as it is", () => {
  const current = [scan("a", "2026-12-09T10:00:00.000Z")];
  assert.equal(mergeScans(current, []), current);
  assert.equal(mergeScans(current, [scan("a", "2026-12-09T10:00:00.000Z")]), current);
});
