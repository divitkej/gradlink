/* ============================================================
   Incremental refresh of an event's scan list.

   The organiser's scan monitor refreshes every 15 seconds. Downloading
   the whole list each time grows with the event (thousands of scans at
   a big fair) and every byte counts against the database's monthly
   transfer allowance, so a refresh asks only for scans since the newest
   one it already has, and merges them in.
   ============================================================ */

interface Scan {
  id: string;
  created_at: string;
}

/**
 * The `since` for the next refresh: the newest scan's time, or undefined
 * (a full download) when there are none yet. The server goes a few
 * seconds further back than this, so a scan saved just as the last
 * refresh ran is never missed; the overlap is removed by `mergeScans`.
 */
export function newestScanTime(scans: readonly Scan[]): string | undefined {
  let newest: Scan | undefined;
  for (const s of scans) if (!newest || Date.parse(s.created_at) > Date.parse(newest.created_at)) newest = s;
  return newest?.created_at;
}

/** Adds the new scans to the list once each, newest first, as the server orders them. */
export function mergeScans<T extends Scan>(current: readonly T[], incoming: readonly T[]): T[] {
  if (!incoming.length) return current as T[];
  const seen = new Set(current.map((s) => s.id));
  const added = incoming.filter((s) => !seen.has(s.id));
  if (!added.length) return current as T[];
  return [...added, ...current].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
}
