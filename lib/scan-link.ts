/**
 * What a scanned QR code or a pasted link opens in the app.
 *
 * Only GradLeap profile codes count: /scan/student/<id> or /scan/company/<id>,
 * with their query (eventId and the scan key). The host is ignored, so a code
 * made on any GradLeap address (or a copied link) opens here, and a code that
 * names another site can only ever open a GradLeap path. Anything else (a
 * Wi-Fi code, a menu link, plain text) returns null so the scanner can say it
 * isn't a GradLeap code instead of navigating to it.
 */
const PROFILE_PATH = /^\/scan\/(student|company)\/[A-Za-z0-9-]{1,64}$/;

export function scanTarget(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value, "https://gradleap.invalid");
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (!PROFILE_PATH.test(url.pathname)) return null;
  return url.pathname + url.search;
}

/** A profile id typed or pasted on its own. */
export function isProfileId(value: string): boolean {
  return /^[A-Za-z0-9-]{1,64}$/.test(value.trim());
}
