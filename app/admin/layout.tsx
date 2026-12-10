import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isOwnerRequest } from "@/lib/server/owner";

/**
 * The title is only given to the owner: a 404 sent to anyone else must not
 * carry it, or it would tell them the page exists. Never indexed either way.
 */
export async function generateMetadata(): Promise<Metadata> {
  const robots = { index: false, follow: false };
  return (await isOwnerRequest()) ? { title: "Owner Dashboard · GradLeap", robots } : { robots };
}

/**
 * Every page under /admin is decided on the server, per request: anyone who
 * is not signed in as an address in ADMIN_EMAILS gets the 404 page with a 404
 * status, and the owner pages are never rendered for them.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!(await isOwnerRequest())) notFound();
  return children;
}
