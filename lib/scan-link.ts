/**
 * What a scanned QR code or a pasted link opens in the app.
 *
 * Two kinds of code open:
 *
 * 1. GradLeap profile codes, /scan/student/<id> or /scan/company/<id>, with
 *    their query (eventId and the scan key). The host is ignored, so a code
 *    made on any GradLeap address (or a copied link) opens here, and a code
 *    that names another site can only ever open a GradLeap path.
 * 2. GradLeap's own public links, printed on posters and invites: the sign-up
 *    QR on the home page, a college's alumni invite link, sign-in and pricing.
 *    These open only when the link is on a GradLeap address, and only these
 *    paths, so a look-alike site cannot use them.
 *
 * Anything else (a Wi-Fi code, a menu link, plain text, another site) returns
 * null so the scanner can say it isn't a GradLeap code instead of navigating.
 */
const PROFILE_PATH = /^\/scan\/(student|company)\/[A-Za-z0-9-]{1,64}$/;

/** Hosts that serve GradLeap. `here` (the page's own host) is added at call time. */
const GRADLEAP_HOSTS = new Set(["gradleap.online", "www.gradleap.online", "students.gradleap.online"]);
const STUDENT_HOST = "students.gradleap.online";

/** Public pages a printed GradLeap link may open. Query strings (e.g. an alumni ?code=) are kept. */
const PUBLIC_PATH = /^\/(?:sign-up(?:\/(?:student|company|college|alumni))?|sign-in|students(?:\/sign-in)?|pricing)?$/;

export function scanTarget(raw: string, here?: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value, "https://gradleap.invalid");
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (PROFILE_PATH.test(url.pathname)) return url.pathname + url.search;

  const host = url.hostname.toLowerCase();
  const onGradLeap = GRADLEAP_HOSTS.has(host) || (!!here && host === here.toLowerCase());
  if (!onGradLeap || !PUBLIC_PATH.test(url.pathname)) return null;
  // The student address serves its sign-up at "/" and sign-in at "/sign-in";
  // spell them as the main site does, which works on both hosts.
  let path = url.pathname;
  if (host === STUDENT_HOST && path === "/") path = "/students";
  else if (host === STUDENT_HOST && path === "/sign-in") path = "/students/sign-in";
  return path + url.search;
}

/** A profile id typed or pasted on its own. */
export function isProfileId(value: string): boolean {
  return /^[A-Za-z0-9-]{1,64}$/.test(value.trim());
}
