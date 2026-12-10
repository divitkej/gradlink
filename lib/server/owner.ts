import { cache } from "react";
import { cookies } from "next/headers";
import { SESSION_COOKIE, userFromSessionToken } from "./session";
import { isAdminEmail } from "./college-domains";

/**
 * Whether this page request comes from the site owner (an address in
 * ADMIN_EMAILS), for the server-rendered pages under /admin. Checked once per
 * request and shared by the layout and the page titles. Any failure (database
 * down, bad cookie) answers false, so the owner pages never fail open. The
 * owner API routes check again on every call (requireAdmin).
 */
export const isOwnerRequest = cache(async (): Promise<boolean> => {
  // Outside the try: cookies() is what tells Next.js these pages are rendered
  // per request, and it signals that by throwing during the build.
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return false;
  try {
    const user = await userFromSessionToken(token);
    return isAdminEmail(user?.email);
  } catch (err) {
    console.error("[admin] owner check failed", err);
    return false;
  }
});
