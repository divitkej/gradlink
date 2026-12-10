"use client";

import { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import StudentScanView from "@/components/scan/StudentScanView";
import { useActiveEvent } from "@/lib/use-active-event";
import { LoadingBlock } from "@/components/dashboard/cards";
import { useSession } from "@/lib/session";

const Loading = () => <div style={{ minHeight: "100svh", display: "flex", alignItems: "center", justifyContent: "center" }}><LoadingBlock /></div>;

function Inner() {
  const params = useParams();
  const sp = useSearchParams();
  const studentId = String(params.studentId);
  const { session, ready } = useSession();
  const { eventId: activeEventId, status } = useActiveEvent();
  // A scanned QR always carries its event id; hand-typed URLs fall back
  // to whichever event the viewer currently has open. Wait for that rather
  // than load with no event, which the server refuses. Signed-out visitors
  // don't wait: they have no open event and the view asks them to sign in.
  const fromLink = sp.get("eventId");
  if (!fromLink && (!ready || (session && status === "loading"))) return <Loading />;
  const eventId = fromLink || activeEventId || "";
  // `k` is the student's scan key, only present when their QR was scanned.
  return <StudentScanView studentProfileId={studentId} eventId={eventId} scanKey={sp.get("k")} />;
}

export default function StudentScanPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Inner />
    </Suspense>
  );
}
