"use client";

import { useCallback, useEffect, useState } from "react";
import { getUnreadCounts } from "./db";

/** Broadcast that the user has read messages, so badges refresh immediately. */
const MSG_READ_EVT = "gl-messages-read";

export function notifyMessagesRead() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(MSG_READ_EVT));
}

/** Same, for alerts (interview invites, queue calls, waitlist places). */
export const notifyAlertsRead = notifyMessagesRead;

const POLL_MS = 60_000;

type Counts = { messages: number; alerts: number };

/*
 * One answer shared by every badge on the page. The header and the
 * notifications page each use this hook, and a phone fires "focus" every
 * time the tab comes back, so without sharing one page could ask several
 * times a minute. Each Worker request counts against the Free plan's daily
 * limit, which a large event can reach.
 */
let inflight: { who: string; at: number; promise: Promise<Counts> } | null = null;
let last: { who: string; at: number; value: Counts } | null = null;

/**
 * `who`'s unread counts no older than `maxAgeMs`, reusing a request already
 * on its way. Keyed by account, so a different sign-in never sees them.
 */
function loadCounts(who: string, maxAgeMs: number): Promise<Counts> {
  const now = Date.now();
  if (inflight?.who === who && now - inflight.at <= maxAgeMs) return inflight.promise;
  if (last?.who === who && now - last.at <= maxAgeMs) return Promise.resolve(last.value);
  const promise = getUnreadCounts().then((value) => {
    if (!last || last.who !== who || last.at <= now) last = { who, at: now, value };
    return value;
  });
  inflight = { who, at: now, promise };
  void promise.finally(() => { if (inflight?.promise === promise) inflight = null; });
  return promise;
}

/**
 * Live unread-message and unread-alert counts for the given profile.
 * Refreshes on mount, on window focus, when messages are marked read
 * (via `notifyMessagesRead`), and on a light interval so new incoming
 * messages surface without a full reload.
 *
 * The interval skips hidden tabs: every poll is a database query, and a
 * background tab polling around the clock would stop Neon from ever scaling
 * to zero, burning the Free plan's compute hours for nobody.
 */
export function useUnreadMessages(profileId: string | null | undefined) {
  const [fetched, setFetched] = useState(0);
  const [alerts, setAlerts] = useState(0);

  const refresh = useCallback(async () => {
    if (!profileId) return;
    const c = await loadCounts(profileId, 1_000);
    setFetched(c.messages);
    setAlerts(c.alerts);
  }, [profileId]);

  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    const run = async (maxAgeMs: number) => {
      const c = await loadCounts(profileId, maxAgeMs);
      if (!cancelled) { setFetched(c.messages); setAlerts(c.alerts); }
    };
    void run(15_000);

    // Something was just read: ask again (sharing one request between badges).
    const onRead = () => void run(1_000);
    const onFocus = () => void run(15_000);
    window.addEventListener(MSG_READ_EVT, onRead);
    window.addEventListener("focus", onFocus);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void run(30_000);
    }, POLL_MS);

    return () => {
      cancelled = true;
      window.removeEventListener(MSG_READ_EVT, onRead);
      window.removeEventListener("focus", onFocus);
      window.clearInterval(interval);
    };
  }, [profileId]);

  // Signed out, or no profile yet: there is nothing unread by definition.
  return { count: profileId ? fetched : 0, alerts: profileId ? alerts : 0, refresh };
}
