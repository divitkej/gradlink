import type { Metadata } from "next";
import CollegeApprovals from "@/components/admin/CollegeApprovals";
import { isOwnerRequest } from "@/lib/server/owner";

/** Owner only, like the layout's title, so a 404 never names the page. */
export async function generateMetadata(): Promise<Metadata> {
  const robots = { index: false, follow: false };
  return (await isOwnerRequest()) ? { title: "College approvals · GradLeap", robots } : { robots };
}

export default function CollegeApprovalsPage() {
  return <CollegeApprovals />;
}
