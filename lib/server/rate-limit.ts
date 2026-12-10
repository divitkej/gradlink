import { db } from "./sql";
import { sha256 } from "./crypto";
import { HttpError } from "./http";

/* ============================================================
   Rate limits for the auth endpoints, event codes and file uploads.

   The Workers Free plan has no cron or Durable Objects, so the counters
   live in Postgres: one fixed-window row per (bucket, subject). The
   subject (an IP, an account, or an IP with an account) is stored only
   as a SHA-256 hash, in the ip_hash column.

   Built for a careers fair: thousands of people can share one campus
   Wi-Fi address, so a per-IP limit must never lock the whole venue out.
   Two things make that safe:

   - Per-IP failure limits only count failures nobody recovered from. A
     wrong password or event code that is followed by the right one,
     for the same account from the same network, is forgiven
     (`forgive`), so the venue's ordinary typos never add up. Guessing
     never succeeds, so it is never forgiven and still hits the limit.
   - Each account has its own limit too: auth_credentials locks an
     account after repeated wrong passwords, and `eventCodeFailuresAccount`
     caps code guesses per account on any network.
   ============================================================ */

export interface Limit {
  bucket: string;
  max: number;
  windowSeconds: number;
  /** What one counter covers: a network, an account on any network, or an account on one network. */
  scope: "ip" | "account" | "ip-account";
  /** What the person is told when over the limit, if the general wording doesn't fit. */
  message?: string;
}

const MINUTES_15 = 15 * 60;
const HOUR = 60 * 60;
const DAY = 24 * HOUR;

export const LIMITS = {
  /**
   * Wrong passwords from one network, across all accounts, that were not
   * followed by that account signing in from there. Each account also locks
   * after 10 wrong passwords (auth-api.ts), so this only has to stop one
   * network spraying guesses across many accounts.
   */
  signInFailures: { bucket: "sign-in-fail", max: 200, windowSeconds: MINUTES_15, scope: "ip" },
  /** Tally of one account's wrong passwords from one network, so a later correct sign-in can forgive them. */
  signInFailuresTally: { bucket: "sign-in-fail-tally", max: Infinity, windowSeconds: MINUTES_15, scope: "ip-account" },
  /**
   * New accounts from one network. A venue can register hundreds of
   * walk-ins in an hour; each new account still has to confirm its email
   * before it can sign in.
   */
  signUp: { bucket: "sign-up", max: 1000, windowSeconds: HOUR, scope: "ip" },
  /**
   * Password reset and confirmation-resend requests from one network. Each
   * account is also limited to 3 of each an hour (auth-api.ts), which is what
   * protects the mail provider's quota per person.
   */
  resetRequest: { bucket: "reset-request", max: 60, windowSeconds: HOUR, scope: "ip" },
  /**
   * Attempts at reset and email confirmation links from one network. The
   * tokens are 32 random bytes, so this is defence in depth, not what stops
   * guessing; it must allow a venue full of walk-ins confirming at once.
   */
  resetToken: { bucket: "reset-token", max: 600, windowSeconds: MINUTES_15, scope: "ip" },
  /**
   * Event codes that match no event, or belong to another account type, from
   * one network and not followed by a successful join from that account
   * there. With the per-account cap below, guessing a code (31^6, about 887
   * million) needs many confirmed accounts as well as many networks.
   */
  eventCodeFailures: { bucket: "event-code-fail", max: 200, windowSeconds: MINUTES_15, scope: "ip" },
  /** Wrong event codes from one account, on any network. */
  eventCodeFailuresAccount: { bucket: "event-code-fail-account", max: 10, windowSeconds: MINUTES_15, scope: "account" },
  /** Tally of one account's wrong codes from one network, so a later successful join can forgive them. */
  eventCodeFailuresTally: { bucket: "event-code-fail-tally", max: Infinity, windowSeconds: MINUTES_15, scope: "ip-account" },
  /**
   * Files one account stored today. Each upload is one Workers KV write, and
   * the Free plan allows 1,000 a day for the whole site, so without this one
   * account could use up everyone's uploads (or fill the 1 GB of storage with
   * 10 MB files). 10 covers a résumé, a photo, a logo and a brochure with
   * retries. Day windows start at 00:00 UTC, when KV's own count resets, so
   * the sum over all accounts is today's KV upload writes (see uploadsToday).
   */
  uploads: {
    bucket: "upload-account", max: 10, windowSeconds: DAY, scope: "account",
    message: "You've uploaded 10 files today, the daily limit. Your profile keeps the files already uploaded. Please try again after 00:00 UTC.",
  },
} satisfies Record<string, Limit>;

const TOO_MANY_NETWORK = "Too many attempts from this network. Please wait a few minutes and try again.";
const TOO_MANY_ACCOUNT = "Too many attempts. Please wait a few minutes and try again.";

/** Cloudflare sets cf-connecting-ip itself and overwrites any value a client sends. */
function clientIp(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
    "unknown"
  );
}

/** The plain-text subject a limit counts, before hashing. Exported for the unit tests. */
export function subjectFor(limit: Limit, ip: string, account?: string): string {
  if (limit.scope === "ip") return ip;
  if (!account) throw new Error(`${limit.bucket} needs an account`);
  return limit.scope === "account" ? `account:${account}` : `ip-account:${ip}:${account}`;
}

export function windowStartFor(limit: Limit, now = Date.now()): string {
  const windowMs = limit.windowSeconds * 1000;
  return new Date(Math.floor(now / windowMs) * windowMs).toISOString();
}

async function keyFor(request: Request, limit: Limit, account?: string) {
  return { subject: await sha256(subjectFor(limit, clientIp(request), account)), windowStart: windowStartFor(limit) };
}

function tooMany(limit: Limit): HttpError {
  return new HttpError(429, limit.message ?? (limit.scope === "account" ? TOO_MANY_ACCOUNT : TOO_MANY_NETWORK));
}

/**
 * The table comes from db/schema.sql. Until `npm run db:migrate` has created
 * it, limits are skipped (and logged) rather than blocking every sign-in.
 */
function missingTable(err: unknown) {
  if ((err as { code?: string }).code !== "42P01") return false;
  console.error("[rate-limit] rate_limits table is missing; run npm run db:migrate");
  return true;
}

/** Counts this request and throws 429 once the subject is over the limit. */
export async function takeHit(request: Request, limit: Limit, account?: string): Promise<void> {
  if ((await recordHit(request, limit, account)) > limit.max) throw tooMany(limit);
}

/** Throws 429 if the subject is already over the limit, without counting this request. */
export async function assertUnderLimit(request: Request, limit: Limit, account?: string): Promise<void> {
  const { subject, windowStart } = await keyFor(request, limit, account);
  try {
    const rows = await db()`
      select hits from rate_limits where bucket = ${limit.bucket} and ip_hash = ${subject} and window_start = ${windowStart}
    `;
    if (((rows[0]?.hits as number) ?? 0) >= limit.max) throw tooMany(limit);
  } catch (err) {
    if (!missingTable(err)) throw err;
  }
}

/** Counts this request and returns the subject's total for the current window. */
export async function recordHit(request: Request, limit: Limit, account?: string): Promise<number> {
  const { subject, windowStart } = await keyFor(request, limit, account);
  const sql = db();
  try {
    const rows = await sql`
      insert into rate_limits (bucket, ip_hash, window_start, hits) values (${limit.bucket}, ${subject}, ${windowStart}, 1)
      on conflict (bucket, ip_hash, window_start) do update set hits = rate_limits.hits + 1
      returning hits
    `;
    // No cron on the Free plan, so expired windows are swept now and then.
    if (Math.random() < 0.02) await sql`delete from rate_limits where window_start < now() - interval '1 day'`;
    return rows[0].hits as number;
  } catch (err) {
    if (missingTable(err)) return 0;
    throw err;
  }
}

/**
 * The account just succeeded from this network: take its earlier failures
 * here (counted in `tally`) back off the network's counter (`limit`), and
 * clear the tally so they can't be forgiven twice. Only failures in the
 * network's current window are taken back; older ones no longer count anyway.
 *
 * Forgiving only failures this account made here means nobody gains by it:
 * an attacker who fails on their own account and then signs in only takes
 * back the failures they added themselves. One query.
 */
export async function forgive(request: Request, limit: Limit, tally: Limit, account: string): Promise<void> {
  if (limit.scope !== "ip" || tally.scope !== "ip-account" || limit.windowSeconds !== tally.windowSeconds) {
    throw new Error(`can't forgive ${limit.bucket} from ${tally.bucket}`);
  }
  const network = await keyFor(request, limit);
  const pair = await keyFor(request, tally, account);
  try {
    await db()`
      with gone as (
        delete from rate_limits where bucket = ${tally.bucket} and ip_hash = ${pair.subject} returning hits, window_start
      )
      update rate_limits
      set hits = greatest(hits - (select coalesce(sum(hits), 0) from gone where window_start = ${network.windowStart}), 0)
      where bucket = ${limit.bucket} and ip_hash = ${network.subject} and window_start = ${network.windowStart}
    `;
  } catch (err) {
    if (!missingTable(err)) throw err;
  }
}

/**
 * Files stored since 00:00 UTC across every account: the Workers KV writes
 * uploads made today. For the owner dashboard.
 */
export async function uploadsToday(): Promise<number> {
  try {
    const rows = await db()`
      select coalesce(sum(hits), 0)::int as n from rate_limits
      where bucket = ${LIMITS.uploads.bucket} and window_start = ${windowStartFor(LIMITS.uploads)}
    `;
    return (rows[0]?.n as number) ?? 0;
  } catch (err) {
    if (missingTable(err)) return 0;
    throw err;
  }
}
