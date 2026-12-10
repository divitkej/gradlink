"use client";

import { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import CompanyScanView from "@/components/scan/CompanyScanView";
import { useActiveEvent } from "@/lib/use-active-event";
import { LoadingBlock } from "@/components/dashboard/cards";
import { useSession } from "@/lib/session";

const Loading = () => <div style={{ minHeight: "100svh", display: "flex", alignItems: "center", justifyContent: "center" }}><LoadingBlock /></div>;

function Inner() {
  const params = useParams();
  const sp = useSearchParams();
  const companyId = String(params.companyId);
  const { session, ready } = useSession();
  const { eventId: activeEventId, status } = useActiveEvent();
  // A scanned QR always carries its event id; hand-typed URLs fall back
  // to whichever event the viewer currently has open. Wait for that rather
  // than load with no event, which the server refuses. Signed-out visitors
  // don't wait: they have no open event and the view asks them to sign in.
  const fromLink = sp.get("eventId");
  if (!fromLink && (!ready || (session && status === "loading"))) return <Loading />;
  const eventId = fromLink || activeEventId || "";
  // `k` is the company's scan key, only present when its QR was scanned.
  return <CompanyScanView companyProfileId={companyId} eventId={eventId} scanKey={sp.get("k")} />;
}

export default function CompanyScanPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Inner />
    </Suspense>
  );
}
