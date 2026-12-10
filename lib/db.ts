"use client";

import { rpc, api, ApiError } from "./api-client";
import type { EngagementCounts } from "./engagement";

/* ============================================================
   GradLeap event-platform data access layer.

   Each function is a call to the Worker (/api/rpc → lib/server/rpc.ts),
   which runs the query against Neon Postgres and checks that the
   caller owns the row or belongs to the event it is about.

   Row field names are the Postgres column names (snake_case) and
   timestamps arrive as ISO strings.

   Every function is resilient: on error it logs and returns a safe
   empty value so the UI can show loading/empty/error states.
   ============================================================ */

export interface AIFeedback {
  strengths?: string[];
  improvements?: string[];
  summary?: string;
}

export interface StudentRow {
  id: string;
  profile_id: string | null;
  full_name: string;
  /** Null for a company that has not scanned this student yet. */
  email: string | null;
  university: string | null;
  degree: string | null;
  graduation_year: number | null;
  skills: string[] | null;
  resume_url: string | null;
  portfolio_url: string | null;
  linkedin_url: string | null;
  github_url: string | null;
  bio: string | null;
  resume_score: number | null;
  ai_feedback: AIFeedback | string | null;
  career_goal?: string | null;
  target_roles?: string[] | null;
  projects?: StudentProject[] | null;
}

export interface StudentProject {
  title: string;
  url?: string;
  description?: string;
}

export interface CompanyRow {
  id: string;
  profile_id: string | null;
  full_name: string;
  email: string;
  company: string | null;
  company_name: string | null;
  sector: string | null;
  industry: string | null;
  website: string | null;
  description: string | null;
  logo_url: string | null;
  hiring_roles: string[] | null;
  booth_number: string | null;
  skills_wanted: string[] | null;
  brochure_url: string | null;
}

export interface ScanRow {
  id: string;
  created_at: string;
  event_id: string | null;
  scanner_profile_id: string | null;
  scanned_profile_id: string | null;
  scanner_role: string | null;
  scanned_role: string | null;
  scan_context: string | null;
  notes: string | null;
}

/** How a scan happened, in words people read ("qr" is stored). */
export function scanLabel(context: string | null | undefined): string {
  if (!context || context === "qr") return "QR scan";
  return context.charAt(0).toUpperCase() + context.slice(1).replace(/_/g, " ");
}

export interface ShortlistRow {
  id: string;
  created_at: string;
  event_id: string | null;
  company_id: string | null;
  student_id: string | null;
  status: "shortlisted" | "maybe" | "rejected" | "priority";
  notes: string | null;
}

export interface MessageRow {
  id: string;
  created_at: string;
  event_id: string | null;
  sender_profile_id: string | null;
  receiver_profile_id: string | null;
  message: string;
  read_at: string | null;
}

export interface AnalyticsRow {
  id: string;
  event_id: string | null;
  student_id: string | null;
  profile_views: number;
  company_scans: number;
  shortlists: number;
  messages_received: number;
  resume_score: number;
  engagement_score: number;
}

export interface ChecklistItemRow {
  id: string;
  event_id: string | null;
  role: string;
  title: string;
  description: string | null;
  phase: "pre_event" | "during_event" | "post_event";
  order_index: number;
}

export interface ChecklistProgressRow {
  id: string;
  checklist_item_id: string;
  profile_id: string;
  completed: boolean;
  completed_at: string | null;
}

export type SessionKind = "workshop" | "mock_interview" | "company_session" | "recruiter_slot" | "networking" | "talk" | "mentoring";
export type BookingStatus = "booked" | "waitlisted" | "attended" | "cancelled";

export const SESSION_KIND_LABEL: Record<SessionKind, string> = {
  workshop: "Workshop",
  mock_interview: "Mock interview",
  company_session: "Company session",
  recruiter_slot: "1:1 recruiter slot",
  networking: "Networking",
  talk: "Talk",
  mentoring: "Alumni mentoring",
};

export interface SessionRow {
  id: string;
  created_at: string;
  event_id: string;
  host_profile_id: string | null;
  kind: SessionKind;
  title: string;
  description: string | null;
  location: string | null;
  starts_at: string;
  ends_at: string | null;
  capacity: number | null;
  host_name: string | null;
  host_org: string | null;
  host_role: string | null;
  /** Alumni mentors hosting a session: their current role, company and class year. */
  host_title?: string | null;
  host_company?: string | null;
  host_class?: number | null;
  booked_count: number;
  waitlist_count: number;
  /** The signed-in user's booking, if any (never "cancelled"). */
  my_status: BookingStatus | null;
  my_waitlist_position: number | null;
  /** The event's IANA time zone; times are shown in it. Null for older events. */
  event_timezone: string | null;
}

/** Who runs a session, as students see it: the company or college, or an alumni mentor with what they do now. */
export function sessionHost(s: SessionRow): string | null {
  if (s.host_role === "alumni") {
    const now = [s.host_title, s.host_company].filter(Boolean).join(" at ");
    return [`Alumni mentor ${s.host_name ?? ""}`.trim(), now, s.host_class ? `Class of ${s.host_class}` : null].filter(Boolean).join(", ");
  }
  return s.host_org || s.host_name;
}

export interface SessionBookingRow {
  profile_id: string;
  status: BookingStatus;
  created_at: string;
  full_name: string;
  university: string | null;
  degree: string | null;
}

export interface SavedCompanyRow {
  student_id: string;
  event_id: string;
  company_id: string;
  saved: boolean;
  interested: boolean;
  visited: boolean;
  follow_up: boolean;
  note: string | null;
  updated_at: string;
}

export type ApplicationStatus = "applied" | "interviewing" | "offer" | "accepted" | "rejected" | "withdrawn";

export const APPLICATION_STATUS_LABEL: Record<ApplicationStatus, string> = {
  applied: "Applied",
  interviewing: "Interviewing",
  offer: "Offer",
  accepted: "Accepted",
  rejected: "Not selected",
  withdrawn: "Withdrawn",
};

export interface ApplicationRow {
  id: string;
  created_at: string;
  updated_at: string;
  student_id: string;
  event_id: string | null;
  company_id: string | null;
  company_name: string;
  role_title: string;
  status: ApplicationStatus;
  interview_at: string | null;
  notes: string | null;
}

export interface StudentInsights {
  total: number;
  leaderboard: { rank: number; name: string; score: number; isMe: boolean }[];
  me: { rank: number; score: number; counts: EngagementCounts } | null;
}

type Result<K extends string, T> = { ok: true } & { [key in K]: T } | { ok: false; error: string };

function log(scope: string, error: unknown) {
  if (error) console.warn(`[gradleap/db] ${scope}:`, error);
}

/** Run an op, logging and falling back to `fallback` on any failure. */
async function safe<T>(scope: string, fallback: T, run: () => Promise<T>): Promise<T> {
  try {
    return (await run()) ?? fallback;
  } catch (e) {
    log(scope, e);
    return fallback;
  }
}

/* ---------------- Students ---------------- */
export function getStudentByProfile(profileId: string): Promise<StudentRow | null> {
  if (!profileId) return Promise.resolve(null);
  return safe("getStudentByProfile", null, () => rpc<StudentRow | null>("getStudentByProfile", profileId));
}

export function updateStudentProfile(profileId: string, fields: Partial<StudentRow>): Promise<boolean> {
  if (!profileId) return Promise.resolve(false);
  return safe("updateStudentProfile", false, () => rpc<boolean>("updateStudentProfile", profileId, fields));
}

export function getRegisteredStudents(eventId: string): Promise<StudentRow[]> {
  return safe("getRegisteredStudents", [], () => rpc<StudentRow[]>("getRegisteredStudents", eventId));
}

/* ---------------- Companies ---------------- */
export function getCompanyByProfile(profileId: string): Promise<CompanyRow | null> {
  if (!profileId) return Promise.resolve(null);
  return safe("getCompanyByProfile", null, () => rpc<CompanyRow | null>("getCompanyByProfile", profileId));
}

export function updateCompanyProfile(profileId: string, fields: Partial<CompanyRow>): Promise<boolean> {
  if (!profileId) return Promise.resolve(false);
  return safe("updateCompanyProfile", false, () => rpc<boolean>("updateCompanyProfile", profileId, fields));
}

export function getRegisteredCompanies(eventId: string): Promise<CompanyRow[]> {
  return safe("getRegisteredCompanies", [], () => rpc<CompanyRow[]>("getRegisteredCompanies", eventId));
}

/* ---------------- Analytics ---------------- */
export function getAnalytics(studentId: string, eventId: string): Promise<AnalyticsRow | null> {
  if (!studentId) return Promise.resolve(null);
  return safe("getAnalytics", null, () => rpc<AnalyticsRow | null>("getAnalytics", studentId, eventId));
}

export function listAnalytics(eventId: string): Promise<AnalyticsRow[]> {
  return safe("listAnalytics", [], () => rpc<AnalyticsRow[]>("listAnalytics", eventId));
}

/** How many students and employers are registered, for anyone in the event. */
export function getEventCounts(eventId: string): Promise<{ students: number; companies: number }> {
  return safe("getEventCounts", { students: 0, companies: 0 }, () => rpc<{ students: number; companies: number }>("getEventCounts", eventId));
}

/* ---------------- Scans ---------------- */
export function recordScan(input: {
  eventId: string;
  scannerProfileId: string;
  scannedProfileId: string;
  scannerRole: string;
  scannedRole: string;
  scanContext?: string;
  notes?: string;
  /** The `k` from the scanned QR. Without it nothing is recorded (a view, not a scan). */
  scanKey?: string | null;
}): Promise<boolean> {
  return safe("recordScan", false, () => rpc<boolean>("recordScan", input));
}

/** The key for the signed-in person's own QR code, or null if it can't be loaded. */
export function getMyScanKey(): Promise<string | null> {
  return safe("getMyScanKey", null, () => rpc<string>("getMyScanKey"));
}

export function getScans(filter: {
  eventId: string;
  scannerProfileId?: string;
  scannedProfileId?: string;
  /** Only scans from about this time on, for a refresh (lib/scan-merge.ts). */
  since?: string;
}): Promise<ScanRow[]> {
  return safe("getScans", [], () => rpc<ScanRow[]>("getScans", filter));
}

/* ---------------- Shortlists ---------------- */
export function upsertShortlist(input: {
  eventId: string;
  companyId: string;
  studentId: string;
  status: ShortlistRow["status"];
  notes?: string | null;
}): Promise<boolean> {
  return safe("upsertShortlist", false, () => rpc<boolean>("upsertShortlist", input));
}

export function getShortlist(companyId: string, studentId: string, eventId: string): Promise<ShortlistRow | null> {
  return safe("getShortlist", null, () => rpc<ShortlistRow | null>("getShortlist", companyId, studentId, eventId));
}

export function listShortlistsForCompany(companyId: string, eventId: string): Promise<ShortlistRow[]> {
  return safe("listShortlistsForCompany", [], () => rpc<ShortlistRow[]>("listShortlistsForCompany", companyId, eventId));
}

export function listShortlistsForStudent(studentId: string, eventId: string): Promise<ShortlistRow[]> {
  return safe("listShortlistsForStudent", [], () => rpc<ShortlistRow[]>("listShortlistsForStudent", studentId, eventId));
}

export function listShortlists(eventId: string): Promise<ShortlistRow[]> {
  return safe("listShortlists", [], () => rpc<ShortlistRow[]>("listShortlists", eventId));
}

export interface InterviewCounts {
  /** Interview invites companies sent at the event, not counting withdrawn ones. */
  invited: number;
  /** Invites where the student picked a time. */
  booked: number;
  /** Students with at least one invite that was not withdrawn. */
  students?: number;
}

/** Interview invite counts for an event's staff (the college). */
export function getInterviewCounts(eventId: string): Promise<InterviewCounts> {
  return safe("getInterviewCounts", { invited: 0, booked: 0 }, () => rpc<InterviewCounts>("getInterviewCounts", eventId));
}

/* ---------------- Messages ---------------- */
export function sendMessage(input: {
  eventId: string;
  senderProfileId: string;
  receiverProfileId: string;
  message: string;
}): Promise<boolean> {
  return safe("sendMessage", false, () => rpc<boolean>("sendMessage", input));
}

/** Send one follow-up to several scanned or shortlisted candidates (companies only). */
export function sendBulkMessage(eventId: string, studentIds: string[], message: string): Promise<{ ok: true; sent: number; skipped: number } | { ok: false; error: string }> {
  return safe("sendBulkMessage", { ok: false, error: "Couldn't send. Please try again." }, () => rpc("sendBulkMessage", eventId, studentIds, message));
}

export function listMessagesForProfile(profileId: string, eventId: string): Promise<MessageRow[]> {
  if (!profileId) return Promise.resolve([]);
  return safe("listMessagesForProfile", [], () => rpc<MessageRow[]>("listMessagesForProfile", profileId, eventId));
}

/** Count messages addressed to this profile that haven't been read yet. */
export interface UnreadByEvent { event_id: string; title: string; unread: number }

/** Unread messages per event (the header badge counts them all). */
export function getUnreadMessagesByEvent(): Promise<UnreadByEvent[]> {
  return safe("getUnreadMessagesByEvent", [], () => rpc<UnreadByEvent[]>("getUnreadMessagesByEvent"));
}

/** Unread messages and unread alerts for the header badges, in one request. */
export function getUnreadCounts(): Promise<{ messages: number; alerts: number }> {
  return safe("getUnreadCounts", { messages: 0, alerts: 0 }, () => rpc<{ messages: number; alerts: number }>("getUnreadCounts"));
}

/**
 * Mark messages addressed to this profile as read.
 * Pass `fromProfileId` to mark only one conversation read; omit to mark all.
 * Returns the number of rows that were newly marked read.
 */
export function markMessagesRead(profileId: string, fromProfileId?: string, eventId?: string): Promise<number> {
  if (!profileId) return Promise.resolve(0);
  return safe("markMessagesRead", 0, () => rpc<number>("markMessagesRead", profileId, fromProfileId, eventId));
}

/* ---------------- Checklist ---------------- */
export function getChecklistItems(role: string, eventId: string): Promise<ChecklistItemRow[]> {
  return safe("getChecklistItems", [], () => rpc<ChecklistItemRow[]>("getChecklistItems", role, eventId));
}

export function getChecklistProgress(profileId: string): Promise<Record<string, boolean>> {
  if (!profileId) return Promise.resolve({});
  return safe("getChecklistProgress", {}, () => rpc<Record<string, boolean>>("getChecklistProgress", profileId));
}

export function setChecklistProgress(itemId: string, profileId: string, completed: boolean): Promise<boolean> {
  if (!profileId || !itemId) return Promise.resolve(false);
  return safe("setChecklistProgress", false, () => rpc<boolean>("setChecklistProgress", itemId, profileId, completed));
}

/* ---------------- Sessions ---------------- */
export function listSessions(eventId: string): Promise<SessionRow[]> {
  return safe("listSessions", [], () => rpc<SessionRow[]>("listSessions", eventId));
}

export function createSession(input: {
  eventId: string;
  kind: SessionKind;
  title: string;
  description?: string;
  location?: string;
  startsAt: string;
  endsAt?: string | null;
  capacity?: number | null;
}): Promise<Result<"session", SessionRow>> {
  return safe("createSession", { ok: false, error: "Couldn't add the session. Please try again." }, () => rpc("createSession", input));
}

export function deleteSession(sessionId: string): Promise<boolean> {
  return safe("deleteSession", false, () => rpc<boolean>("deleteSession", sessionId));
}

export function bookSession(sessionId: string): Promise<Result<"status", BookingStatus>> {
  return safe("bookSession", { ok: false, error: "Couldn't book that session. Please try again." }, () => rpc("bookSession", sessionId));
}

export function cancelBooking(sessionId: string): Promise<boolean> {
  return safe("cancelBooking", false, () => rpc<boolean>("cancelBooking", sessionId));
}

export function listSessionBookings(sessionId: string): Promise<SessionBookingRow[]> {
  return safe("listSessionBookings", [], () => rpc<SessionBookingRow[]>("listSessionBookings", sessionId));
}

export function markAttendance(sessionId: string, profileId: string, attended: boolean): Promise<boolean> {
  return safe("markAttendance", false, () => rpc<boolean>("markAttendance", sessionId, profileId, attended));
}

/* ---------------- Saved companies ---------------- */
export function listSavedCompanies(eventId: string): Promise<SavedCompanyRow[]> {
  return safe("listSavedCompanies", [], () => rpc<SavedCompanyRow[]>("listSavedCompanies", eventId));
}

export interface StudentInterestRow {
  student_id: string;
  interested: boolean;
  follow_up: boolean;
  updated_at: string;
  full_name: string;
  degree: string | null;
  university: string | null;
}

/** Students who marked the signed-in company Interested or asked it for a follow-up. */
export function listStudentInterest(eventId: string): Promise<StudentInterestRow[]> {
  return safe("listStudentInterest", [], () => rpc<StudentInterestRow[]>("listStudentInterest", eventId));
}

export function saveCompany(
  eventId: string,
  companyId: string,
  fields: Partial<Pick<SavedCompanyRow, "saved" | "interested" | "visited" | "follow_up" | "note">>,
): Promise<Result<"saved", SavedCompanyRow>> {
  return safe("saveCompany", { ok: false, error: "Couldn't save that. Please try again." }, () => rpc("saveCompany", eventId, companyId, fields));
}

/* ---------------- Applications ---------------- */
export function listApplications(): Promise<ApplicationRow[]> {
  return safe("listApplications", [], () => rpc<ApplicationRow[]>("listApplications"));
}

export function saveApplication(input: {
  id?: string;
  eventId?: string | null;
  companyId?: string | null;
  companyName: string;
  roleTitle: string;
  status: ApplicationStatus;
  interviewAt?: string | null;
  notes?: string | null;
}): Promise<Result<"application", ApplicationRow>> {
  return safe("saveApplication", { ok: false, error: "Couldn't save the application. Please try again." }, () => rpc("saveApplication", input));
}

export function deleteApplication(id: string): Promise<boolean> {
  return safe("deleteApplication", false, () => rpc<boolean>("deleteApplication", id));
}

/* ---------------- Notifications ---------------- */
export interface NotificationRow {
  id: string;
  created_at: string;
  kind: string;
  title: string;
  body: string | null;
  href: string | null;
  read_at: string | null;
}

export function listNotifications(): Promise<NotificationRow[]> {
  return safe("listNotifications", [], () => rpc<NotificationRow[]>("listNotifications"));
}

export function markNotificationsRead(): Promise<number> {
  return safe("markNotificationsRead", 0, () => rpc<number>("markNotificationsRead"));
}

/* ---------------- Interview invites ---------------- */
export type InviteStatus = "pending" | "accepted" | "declined" | "cancelled";

export interface InterviewInviteRow {
  id: string;
  created_at: string;
  event_id: string | null;
  company_id: string;
  student_id: string;
  role_title: string;
  message: string | null;
  location: string | null;
  proposed_times: string[];
  status: InviteStatus;
  chosen_time: string | null;
  application_id: string | null;
  /** Present on the student's list. */
  company_name?: string;
  booth_number?: string | null;
  /** Present on the company's list. */
  student_name?: string;
}

export function sendInterviewInvite(input: {
  eventId: string;
  studentId: string;
  roleTitle: string;
  message?: string;
  location?: string;
  proposedTimes: string[];
}): Promise<Result<"invite", InterviewInviteRow>> {
  return safe("sendInterviewInvite", { ok: false, error: "Couldn't send the invite. Please try again." }, () => rpc("sendInterviewInvite", input));
}

export function listInterviewInvitesForStudent(): Promise<InterviewInviteRow[]> {
  return safe("listInterviewInvitesForStudent", [], () => rpc<InterviewInviteRow[]>("listInterviewInvitesForStudent"));
}

export function listInterviewInvitesForCompany(eventId: string): Promise<InterviewInviteRow[]> {
  return safe("listInterviewInvitesForCompany", [], () => rpc<InterviewInviteRow[]>("listInterviewInvitesForCompany", eventId));
}

export function respondInterviewInvite(inviteId: string, accept: boolean, chosenTime?: string | null): Promise<{ ok: true; application?: ApplicationRow } | { ok: false; error: string }> {
  return safe("respondInterviewInvite", { ok: false, error: "Couldn't send your reply. Please try again." }, () => rpc("respondInterviewInvite", inviteId, accept, chosenTime ?? null));
}

export function cancelInterviewInvite(inviteId: string): Promise<boolean> {
  return safe("cancelInterviewInvite", false, () => rpc<boolean>("cancelInterviewInvite", inviteId));
}

/* ---------------- Offers ---------------- */
/** An offer a company recorded for a student it met at an event. */
export interface OfferRow {
  id: string;
  created_at: string;
  event_id: string;
  company_id: string;
  student_id: string;
  role_title: string;
}

export function recordOffer(input: { eventId: string; studentId: string; roleTitle: string }): Promise<Result<"offer", OfferRow>> {
  return safe("recordOffer", { ok: false, error: "Couldn't record the offer. Please try again." }, () => rpc("recordOffer", input));
}

export function withdrawOffer(eventId: string, studentId: string): Promise<boolean> {
  return safe("withdrawOffer", false, () => rpc<boolean>("withdrawOffer", eventId, studentId));
}

/** The signed-in company's offers at an event, or null if they couldn't be loaded. */
export function listOffersForCompany(eventId: string): Promise<OfferRow[] | null> {
  return safe<OfferRow[] | null>("listOffersForCompany", null, () => rpc<OfferRow[]>("listOffersForCompany", eventId));
}

/** Every offer at an event, for its college. */
export function listOffers(eventId: string): Promise<OfferRow[]> {
  return safe("listOffers", [], () => rpc<OfferRow[]>("listOffers", eventId));
}

/** Ids of students the signed-in company messaged or sent an interview invite at an event. */
export function listContactedStudents(eventId: string): Promise<string[]> {
  return safe("listContactedStudents", [], () => rpc<string[]>("listContactedStudents", eventId));
}

/* ---------------- Booth queues ---------------- */
export interface MyQueueRow {
  company_id: string;
  status: "waiting" | "called";
  created_at: string;
  called_at: string | null;
  company_name: string;
  booth_number: string | null;
  position: number | null;
}

export interface BoothQueueRow {
  student_id: string;
  status: "waiting" | "called";
  created_at: string;
  called_at: string | null;
  full_name: string;
  degree: string | null;
  graduation_year: number | null;
  target_roles: string[] | null;
  skills: string[] | null;
}

export function joinQueue(eventId: string, companyId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  return safe("joinQueue", { ok: false, error: "Couldn't join the queue. Please try again." }, () => rpc("joinQueue", eventId, companyId));
}

export function leaveQueue(eventId: string, companyId: string): Promise<boolean> {
  return safe("leaveQueue", false, () => rpc<boolean>("leaveQueue", eventId, companyId));
}

export function listMyQueues(eventId: string): Promise<MyQueueRow[]> {
  return safe("listMyQueues", [], () => rpc<MyQueueRow[]>("listMyQueues", eventId));
}

/** Like listMyQueues, but null when the check failed, so a failed refresh can keep the queues already shown. */
export function refreshMyQueues(eventId: string): Promise<MyQueueRow[] | null> {
  return safe<MyQueueRow[] | null>("listMyQueues", null, () => rpc<MyQueueRow[]>("listMyQueues", eventId));
}

export function listBoothQueue(eventId: string): Promise<BoothQueueRow[]> {
  return safe("listBoothQueue", [], () => rpc<BoothQueueRow[]>("listBoothQueue", eventId));
}

export function callNextInQueue(eventId: string): Promise<string | null> {
  return safe("callNextInQueue", null, () => rpc<string | null>("callNextInQueue", eventId));
}

export function markQueueEntry(eventId: string, studentId: string, status: "seen" | "left"): Promise<boolean> {
  return safe("markQueueEntry", false, () => rpc<boolean>("markQueueEntry", eventId, studentId, status));
}

/* ---------------- Student history ---------------- */
export interface StudentHistory {
  events: {
    id: string; title: string; start_date: string | null; status: string; location: string | null;
    recruiter_scans: number; booths_visited: number; sessions_attended: number; shortlists: number;
  }[];
  connections: {
    company_id: string; name: string; sector: string | null; visited: boolean; scanned_you: boolean;
    messaged: boolean; shortlisted: boolean; interview: boolean; last_at: string;
  }[];
}

export function getStudentHistory(): Promise<StudentHistory | null> {
  return safe("getStudentHistory", null, () => rpc<StudentHistory>("getStudentHistory"));
}

/* ---------------- Online courses ---------------- */
export interface StudentCourseRow {
  id: string;
  created_at?: string;
  provider: "coursera";
  status: "certificate" | "in_progress";
  certificate_code: string | null;
  course_slug: string | null;
  course_name: string;
  partner_name: string | null;
  completed_at: string | null;
  skills: string[];
  /** Only on the student's own list. */
  visible_to_employers?: boolean;
}

/** Coursera's public page for a certificate, where anyone can check it. */
export const courseraVerifyUrl = (code: string) => `https://www.coursera.org/account/accomplishments/verify/${encodeURIComponent(code)}`;
export const courseraCourseUrl = (slug: string) => `https://www.coursera.org/learn/${encodeURIComponent(slug)}`;

export function addCourseraCertificate(link: string): Promise<{ ok: true; course: StudentCourseRow; newSkills: string[] } | { ok: false; error: string }> {
  return safe("addCourseraCertificate", { ok: false, error: "Couldn't check that certificate. Please try again." }, () => rpc("addCourseraCertificate", link));
}

export function addCourseraCourse(link: string): Promise<{ ok: true; course: StudentCourseRow } | { ok: false; error: string }> {
  return safe("addCourseraCourse", { ok: false, error: "Couldn't add that course. Please try again." }, () => rpc("addCourseraCourse", link));
}

export function listStudentCourses(studentId: string): Promise<StudentCourseRow[]> {
  if (!studentId) return Promise.resolve([]);
  return safe("listStudentCourses", [], () => rpc<StudentCourseRow[]>("listStudentCourses", studentId));
}

export function setStudentCourseVisible(id: string, visible: boolean): Promise<boolean> {
  return safe("setStudentCourseVisible", false, () => rpc<boolean>("setStudentCourseVisible", id, visible));
}

export function deleteStudentCourse(id: string): Promise<boolean> {
  return safe("deleteStudentCourse", false, () => rpc<boolean>("deleteStudentCourse", id));
}

/* ---------------- Coding profiles ---------------- */
export type CodingSite = "leetcode" | "codeforces";

export interface LeetCodeStats {
  solved: number; easy: number; medium: number; hard: number;
  contestRating: number | null; contestsAttended: number; topPercent: number | null;
}

export interface CodeforcesStats {
  rating: number | null; maxRating: number | null; rank: string | null; maxRank: string | null; contests: number;
}

export interface StudentScoreRow {
  id: string;
  kind: CodingSite;
  handle: string;
  verified_at: string | null;
  /** LeetCodeStats or CodeforcesStats for a verified profile, {} otherwise. */
  stats: Partial<LeetCodeStats & CodeforcesStats>;
  stats_at: string | null;
  /** Only on the student's own list. */
  verify_code?: string | null;
  verify_started_at?: string | null;
  visible_to_employers?: boolean;
}

export const codingProfileUrl = (site: CodingSite, handle: string) =>
  site === "leetcode" ? `https://leetcode.com/u/${encodeURIComponent(handle)}/` : `https://codeforces.com/profile/${encodeURIComponent(handle)}`;

type ScoreResult = { ok: true; score: StudentScoreRow } | { ok: false; error: string };

export function startCodingProfile(site: CodingSite, handle: string): Promise<ScoreResult> {
  return safe("startCodingProfile", { ok: false, error: "Couldn't check that profile. Please try again." }, () => rpc("startCodingProfile", site, handle));
}

export function verifyCodingProfile(site: CodingSite): Promise<ScoreResult> {
  return safe("verifyCodingProfile", { ok: false, error: "Couldn't check that profile. Please try again." }, () => rpc("verifyCodingProfile", site));
}

export function refreshCodingProfile(id: string): Promise<ScoreResult> {
  return safe("refreshCodingProfile", { ok: false, error: "Couldn't refresh that profile. Please try again." }, () => rpc("refreshCodingProfile", id));
}

export function listStudentScores(studentId: string): Promise<StudentScoreRow[]> {
  if (!studentId) return Promise.resolve([]);
  return safe("listStudentScores", [], () => rpc<StudentScoreRow[]>("listStudentScores", studentId));
}

export function setStudentScoreVisible(id: string, visible: boolean): Promise<boolean> {
  return safe("setStudentScoreVisible", false, () => rpc<boolean>("setStudentScoreVisible", id, visible));
}

export function deleteStudentScore(id: string): Promise<boolean> {
  return safe("deleteStudentScore", false, () => rpc<boolean>("deleteStudentScore", id));
}

/* ---------------- Certificates ---------------- */
export interface StudentCertificateRow {
  id: string;
  /** "credly" when verified with Credly; null when self-reported. */
  provider: "credly" | null;
  credential_id: string | null;
  name: string;
  issuer: string | null;
  /** YYYY-MM-DD */
  issued_on: string | null;
  expires_on: string | null;
  credential_url: string | null;
  verified_at: string | null;
  /** Only on the student's own list. */
  visible_to_employers?: boolean;
}

type CertificateResult = { ok: true; certificate: StudentCertificateRow } | { ok: false; error: string };

export function addCredlyBadge(link: string): Promise<CertificateResult> {
  return safe("addCredlyBadge", { ok: false, error: "Couldn't check that badge. Please try again." }, () => rpc("addCredlyBadge", link));
}

export function addCertificate(input: { name: string; issuer: string; issuedOn?: string; expiresOn?: string; credentialUrl?: string; credentialId?: string }): Promise<CertificateResult> {
  return safe("addCertificate", { ok: false, error: "Couldn't save that certificate. Please try again." }, () => rpc("addCertificate", input));
}

export function listStudentCertificates(studentId: string): Promise<StudentCertificateRow[]> {
  if (!studentId) return Promise.resolve([]);
  return safe("listStudentCertificates", [], () => rpc<StudentCertificateRow[]>("listStudentCertificates", studentId));
}

export function setStudentCertificateVisible(id: string, visible: boolean): Promise<boolean> {
  return safe("setStudentCertificateVisible", false, () => rpc<boolean>("setStudentCertificateVisible", id, visible));
}

export function deleteStudentCertificate(id: string): Promise<boolean> {
  return safe("deleteStudentCertificate", false, () => rpc<boolean>("deleteStudentCertificate", id));
}

/* ---------------- Engagement ---------------- */
export function getStudentEventInsights(eventId: string): Promise<StudentInsights | null> {
  return safe("getStudentEventInsights", null, () => rpc<StudentInsights>("getStudentEventInsights", eventId));
}

/* ---------------- Files ---------------- */

/**
 * Upload a résumé/brochure/logo to Workers KV (via /api/files) and return its
 * URL. Readable by any signed-in user.
 */
/**
 * Stores a file and returns its URL, or why it wasn't stored: the server's own
 * words when it refused the file (too big, wrong type, today's limit), and a
 * general retry message when something broke.
 */
export async function uploadPublicFile(folder: string, profileId: string, file: File): Promise<{ url: string } | { error: string }> {
  const retry = "Upload failed, try again";
  if (!profileId) return { error: retry };
  try {
    const form = new FormData();
    form.set("folder", folder);
    form.set("file", file);
    const { url } = await api<{ url: string }>("/api/files", form);
    return { url };
  } catch (e) {
    log("uploadPublicFile", e);
    const told = e instanceof ApiError && (e.status < 500 || e.status === 503) && e.message;
    return { error: told || retry };
  }
}

/** Resolve display names for a set of profile ids (for messages/scans). */
export function getProfileNames(ids: string[]): Promise<Record<string, { name: string; role: string; org: string }>> {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  if (!unique.length) return Promise.resolve({});
  return safe("getProfileNames", {}, () => rpc<Record<string, { name: string; role: string; org: string }>>("getProfileNames", unique));
}

/* ---------------- helpers ---------------- */
export function normalizeFeedback(fb: AIFeedback | string | null): AIFeedback | null {
  if (!fb) return null;
  if (typeof fb === "string") {
    try {
      return JSON.parse(fb) as AIFeedback;
    } catch {
      return { summary: fb };
    }
  }
  return fb;
}

/* Events moved to lib/events.ts; re-exported so existing imports keep resolving. */
export type { EventRow } from "./events";
export { getEvent } from "./events";

/* ---------------- Alumni mentors ---------------- */
export interface AlumniProfile {
  id: string;
  full_name: string | null;
  graduation_year: number | null;
  degree: string | null;
  current_title: string | null;
  current_company: string | null;
  linkedin_url: string | null;
  bio: string | null;
}

export function getAlumniProfile(profileId: string): Promise<AlumniProfile | null> {
  return safe("getAlumniProfile", null, () => rpc<AlumniProfile | null>("getAlumniProfile", profileId));
}

export function updateAlumniProfile(fields: Partial<Omit<AlumniProfile, "id" | "full_name">>): Promise<Result<"profile", AlumniProfile>> {
  return safe("updateAlumniProfile", { ok: false, error: "Couldn't save your profile. Please try again." }, () => rpc("updateAlumniProfile", fields));
}
