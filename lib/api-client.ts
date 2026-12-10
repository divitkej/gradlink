"use client";

/* ============================================================
   Browser → Worker transport.

   lib/db.ts, lib/events.ts and lib/billing.ts call the Worker through
   this, and the Worker talks to Neon. The session is an HttpOnly cookie, so nothing here handles a
   token — `credentials: "same-origin"` is all it takes.
   ============================================================ */

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

export async function api<T>(path: string, body?: unknown, init?: RequestInit): Promise<T> {
  // Anything that may change data (a write, an upload, signing in or out)
  // makes the shared reads below stale, so they are dropped first.
  if (body !== undefined || (init?.method && init.method !== "GET")) forgetSharedReads();
  return send<T>(path, body, init);
}

async function send<T>(path: string, body?: unknown, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    credentials: "same-origin",
    headers: body === undefined || body instanceof FormData ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string; code?: string };
  if (res.status === 401 && !path.startsWith("/api/auth/")) {
    // The server session is gone (expired, signed out elsewhere, or a profile
    // cached from before the move to Neon). Drop the local copy so the
    // dashboards send the user to sign in instead of showing empty data.
    import("./session").then((m) => m.clearSession());
  }
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Request failed (${res.status})`, data.code);
  return data;
}

/* ------------------------------------------------------------
   Shared reads.

   A dashboard is built from many components that each load what they
   need, so one page view used to ask for the same data several times
   at once (measured: 30 requests for one open of the student
   dashboard). Every request counts against the Workers Free plan's
   100,000 a day, which a large event can use up.

   So identical reads (operations named get… or list…, which only read)
   made within a few seconds share one request. Each caller gets its own
   copy, so a component that sorts or edits its data never changes
   another's. Any write clears them (see `api`), so a page never shows
   data from before the user's own change.
   ------------------------------------------------------------ */

const SHARE_MS = 3_000;
const shared = new Map<string, { at: number; promise: Promise<unknown> }>();

function forgetSharedReads() {
  shared.clear();
}

const isRead = (op: string) => /^(get|list)[A-Z]/.test(op);

/** Call a data operation in lib/server/rpc.ts by name. */
export async function rpc<T>(op: string, ...args: unknown[]): Promise<T> {
  if (!isRead(op)) {
    const { data } = await api<{ data: T }>("/api/rpc", { op, args });
    return data;
  }
  const key = `${op}:${JSON.stringify(args)}`;
  const now = Date.now();
  let entry = shared.get(key);
  if (!entry || now - entry.at > SHARE_MS) {
    // Drop expired answers so a long session doesn't keep them.
    for (const [k, e] of shared) if (now - e.at > SHARE_MS) shared.delete(k);
    const promise = send<{ data: T }>("/api/rpc", { op, args }).then((r) => r.data);
    entry = { at: now, promise };
    shared.set(key, entry);
    // A failed read is not shared: the next caller tries again.
    promise.catch(() => { if (shared.get(key)?.promise === promise) shared.delete(key); });
  }
  return structuredClone(await (entry.promise as Promise<T>));
}
