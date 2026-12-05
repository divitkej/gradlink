import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
import { STUDENT_HOST } from "./lib/site";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Content Security Policy without nonces (see the Next.js CSP guide), so pages
 * stay statically rendered. Scripts, styles, fonts and API calls are all
 * same-origin; images may be https because company logos are external URLs.
 * The one outside script is Cloudflare Web Analytics, which Cloudflare injects
 * at the edge and which reports back to this site's own /cdn-cgi/rum.
 * Dev adds 'unsafe-eval' and websockets for React debugging and hot reload.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "frame-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // The QR scanner needs the camera; nothing else needs device access.
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: {
    root: __dirname,
  },
  async headers() {
    // Uploaded files set their own headers in lib/server/files.ts: a page CSP
    // on a PDF response can stop the browser's built-in PDF viewer.
    return [{ source: "/:path((?!api/files/).*)", headers: securityHeaders }];
  },
  async redirects() {
    // One public address: www and the workers.dev address go to the domain.
    const toDomain = ["www.gradleap.online", "gradlink.divitkej.workers.dev"].map((host) => ({
      // (.*) also matches the empty path, so "/" lands on the home page. With
      // :path* an empty match left ":path*" in the redirect URL.
      source: "/:path(.*)",
      has: [{ type: "host" as const, value: host }],
      destination: "https://gradleap.online/:path",
      permanent: true,
    }));
    // The student address never offers the role picker or the company and
    // college forms, and spells its two pages / and /sign-in. Redirects run
    // on the requested path only, so the rewrites below do not loop back here.
    const onStudentHost = { has: [{ type: "host" as const, value: STUDENT_HOST }], permanent: false };
    const student = [
      { source: "/sign-up/:path(.*)", destination: "/", ...onStudentHost },
      { source: "/sign-up", destination: "/", ...onStudentHost },
      { source: "/students", destination: "/", ...onStudentHost },
      { source: "/students/sign-in", destination: "/sign-in", ...onStudentHost },
    ];
    // Browsers and crawlers still ask for /favicon.ico; the icon is app/icon.svg.
    const favicon = { source: "/favicon.ico", destination: "/icon.svg", permanent: true };
    return [...toDomain, ...student, favicon];
  },
  async rewrites() {
    // beforeFiles, so they win over the landing page and the main sign-in,
    // which exist at the same paths.
    const has = [{ type: "host" as const, value: STUDENT_HOST }];
    return {
      beforeFiles: [
        { source: "/", destination: "/students", has },
        { source: "/sign-in", destination: "/students/sign-in", has },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default nextConfig;

// Gives `next dev` the same bindings and secrets as the deployed Worker:
// the UPLOADS KV namespace (simulated locally) and the values in .dev.vars.
initOpenNextCloudflareForDev();
