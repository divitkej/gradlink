// Public origin of the site, without a trailing slash. Builds that don't set
// NEXT_PUBLIC_SITE_URL (for example Cloudflare's GitHub builds) fall back to the
// custom domain, so share cards and the sitemap never point at localhost.
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://gradleap.online").replace(/\/+$/, "");

// Student-only address for other sites to link to. On this host "/" is the
// student sign-up (app/students) and "/sign-in" the student sign-in, and the
// role picker is not reachable (next.config.ts). The Worker answers on it
// through wrangler.jsonc.
export const STUDENT_HOST = "students.gradleap.online";

/**
 * `path` as it is spelled on the student address: /students becomes / and
 * /students/sign-in becomes /sign-in there. Unchanged everywhere else. Call it
 * in the browser only, at click or redirect time.
 */
export function studentPath(path: string): string {
  if (typeof window === "undefined" || window.location.hostname !== STUDENT_HOST) return path;
  if (path === "/students" || path.startsWith("/students?")) return "/" + path.slice("/students".length);
  if (path === "/students/sign-in" || path.startsWith("/students/sign-in?")) return path.slice("/students".length);
  return path;
}

// Who runs GradLeap and how to reach them, shown on the Privacy and Terms
// pages. Swap the email for an address on the custom domain once it exists.
export const OPERATOR = {
  name: "Divit Kejriwal",
  location: "Dubai, United Arab Emirates",
  email: "contact@gradleap.online",
} as const;
