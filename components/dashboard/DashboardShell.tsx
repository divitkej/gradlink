"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard, QrCode, UserCircle, ListChecks, CalendarDays, Building2, Compass,
  MessageSquare, BarChart3, Users, Briefcase, ScanLine, HeartHandshake,
  Bell, Menu, X, BookOpen, Network, LogOut, History, Gauge, CalendarClock, Stamp, CalendarRange,
} from "lucide-react";
import Logo from "@/components/Logo";
import { useSession, ROLE_LABEL, type AppRole } from "@/lib/session";
import { useActiveEvent } from "@/lib/use-active-event";
import { studentPath } from "@/lib/site";
import { useUnreadMessages } from "@/lib/notifications";
import { getPlanChoice } from "@/lib/billing";
import EventGate from "@/components/events/EventGate";
import { Avatar, LoadingBlock } from "./cards";
import PlanPicker from "./PlanPicker";

export type DashRole = AppRole;

type NavItem = { label: string; href: string; icon: React.ComponentType<{ size?: number }> };

const ALL_EVENTS = "/dashboard/events";

/**
 * Nav depends on which event is open, so it is built per render.
 * "All events" is always there, so people can switch events or add another.
 * With no event open, "Event" would point at the same page, so it is dropped.
 */
function buildNav(eventId: string | null): Record<AppRole, NavItem[]> {
  const EV = eventId ? `/events/${eventId}` : ALL_EVENTS;
  const nav: Record<AppRole, NavItem[]> = {
  student: [
    { label: "Overview", href: "/dashboard/student", icon: LayoutDashboard },
    { label: "Event", href: EV, icon: CalendarDays },
    { label: "My QR", href: "/dashboard/student#qr", icon: QrCode },
    { label: "Scanner", href: "/scan", icon: ScanLine },
    { label: "Scan History", href: "/dashboard/scans", icon: History },
    { label: "Readiness", href: "/dashboard/student#readiness", icon: Gauge },
    { label: "Schedule", href: "/dashboard/student/schedule", icon: CalendarClock },
    { label: "Passport", href: "/dashboard/student/passport", icon: Stamp },
    { label: "Companies", href: "/dashboard/student#companies", icon: Building2 },
    { label: "Opportunities", href: "/dashboard/student/opportunities", icon: Compass },
    { label: "Applications", href: "/dashboard/student/applications", icon: Briefcase },
    { label: "Checklist", href: "/dashboard/student#checklist", icon: ListChecks },
    { label: "Career Profile", href: "/dashboard/profile", icon: UserCircle },
    { label: "Messages", href: "/dashboard/messages", icon: MessageSquare },
    { label: "Manual", href: "/dashboard/student#manual", icon: BookOpen },
  ],
  company: [
    { label: "Overview", href: "/dashboard/company", icon: LayoutDashboard },
    { label: "Event", href: EV, icon: CalendarDays },
    { label: "Company QR", href: "/dashboard/company#qr", icon: QrCode },
    { label: "Company Profile", href: "/dashboard/profile", icon: UserCircle },
    { label: "Scanner", href: "/scan", icon: ScanLine },
    { label: "Scan History", href: "/dashboard/scans", icon: History },
    { label: "Candidates", href: "/dashboard/company#students", icon: Users },
    { label: "Pre-shortlist", href: eventId ? `${EV}?tab=people` : ALL_EVENTS, icon: ListChecks },
    { label: "Pipeline", href: "/dashboard/company#pipeline", icon: Network },
    { label: "Messages", href: "/dashboard/messages", icon: MessageSquare },
    { label: "Manual", href: "/dashboard/company#manual", icon: BookOpen },
  ],
  event_manager: [
    { label: "Overview", href: "/dashboard/event-manager", icon: LayoutDashboard },
    { label: "Event", href: EV, icon: CalendarDays },
    { label: "Scanner", href: "/scan", icon: ScanLine },
    { label: "Scan History", href: "/dashboard/scans", icon: History },
    { label: "Students", href: "/dashboard/event-manager#students", icon: Users },
    { label: "Employers", href: "/dashboard/event-manager#employers", icon: Briefcase },
    { label: "Analytics", href: "/dashboard/event-manager#analytics", icon: BarChart3 },
    { label: "Scan Monitor", href: "/dashboard/event-manager#scans", icon: History },
    { label: "Messages", href: "/dashboard/messages", icon: MessageSquare },
    { label: "Manual", href: "/dashboard/event-manager#manual", icon: BookOpen },
  ],
  alumni: [
    { label: "Overview", href: "/dashboard/alumni", icon: LayoutDashboard },
    { label: "Event", href: EV, icon: CalendarDays },
    { label: "Mentoring sessions", href: eventId ? `${EV}?tab=sessions` : ALL_EVENTS, icon: HeartHandshake },
    { label: "Students", href: eventId ? `${EV}?tab=people` : ALL_EVENTS, icon: Users },
    { label: "Mentor Profile", href: "/dashboard/profile", icon: UserCircle },
    { label: "Messages", href: "/dashboard/messages", icon: MessageSquare },
    { label: "Manual", href: "/dashboard/alumni#manual", icon: BookOpen },
  ],
  };
  const all: NavItem = { label: "All events", href: ALL_EVENTS, icon: CalendarRange };
  for (const role of Object.keys(nav) as AppRole[]) {
    const items = nav[role].filter((i) => eventId || i.label !== "Event");
    const after = items.findIndex((i) => i.label === (eventId ? "Event" : "Overview"));
    items.splice(after + 1, 0, all);
    nav[role] = items;
  }
  return nav;
}

/**
 * Whether this college still has to pick a plan. Remembered per account for
 * the life of the tab, so moving between pages doesn't ask the server again.
 */
const planChecked = new Map<string, boolean>();

function usePlanRequired(profileId: string | undefined, isManager: boolean) {
  // Bumped whenever planChecked changes, so the derived value re-reads it.
  const [, setVersion] = useState(0);
  const needed = isManager && !!profileId;
  const known = needed ? planChecked.get(profileId!) : false;

  useEffect(() => {
    if (!needed || planChecked.has(profileId!)) return;
    let cancelled = false;
    getPlanChoice().then(({ required }) => {
      planChecked.set(profileId!, required);
      if (!cancelled) setVersion((v) => v + 1);
    });
    return () => { cancelled = true; };
  }, [needed, profileId]);

  const done = () => {
    if (profileId) planChecked.set(profileId, false);
    setVersion((v) => v + 1);
  };
  return { required: known ?? null, done };
}

/**
 * Brings the section a sidebar link names (`/dashboard/student#readiness`)
 * into view once it exists. Next tries the hash scroll once, before the
 * dashboard's data has loaded and the section rendered, so it landed at the
 * top. This keeps the section just under the sticky header while content
 * loads, and stops as soon as the person scrolls, types or clicks, or after 8 seconds.
 * Returns a function that stops it early.
 */
const HEADER_HEIGHT = 64;
function followSection(id: string): () => void {
  if (!id) return () => {};
  let done = false;
  const align = () => {
    const el = document.getElementById(id);
    if (!el || done) return;
    const off = el.getBoundingClientRect().top - HEADER_HEIGHT - 12;
    if (Math.abs(off) > 2) window.scrollBy({ top: off });
  };
  const observer = new MutationObserver(align);
  const userEvents = ["wheel", "touchmove", "keydown", "pointerdown"] as const;
  const stop = () => {
    done = true;
    observer.disconnect();
    window.clearTimeout(timer);
    for (const e of userEvents) window.removeEventListener(e, stop);
  };
  const timer = window.setTimeout(stop, 8000);
  for (const e of userEvents) window.addEventListener(e, stop, { passive: true });
  observer.observe(document.body, { childList: true, subtree: true });
  align();
  return stop;
}

function roleHome(role: AppRole) {
  return role === "event_manager" ? "/dashboard/event-manager" : `/dashboard/${role}`;
}

export default function DashboardShell({
  role,
  title,
  children,
}: {
  role?: DashRole;
  title: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { session, ready, signOut } = useSession();
  const { eventId } = useActiveEvent();
  const [open, setOpen] = useState(false);
  const stopFollowing = useRef<() => void>(() => {});
  // Each dashboard page mounts its own shell, so this runs after arriving
  // from another page; a link to a section on this same page starts it on click.
  useEffect(() => {
    stopFollowing.current = followSection(decodeURIComponent(window.location.hash.slice(1)));
    return () => stopFollowing.current();
  }, []);
  const { count: unread, alerts } = useUnreadMessages(session?.profileId);
  const bellCount = unread + alerts;
  const plan = usePlanRequired(session?.profileId, session?.role === "event_manager");

  // Role of whoever was signed in here, so signing out (or an expired session)
  // sends a student to the student-only sign-in, whose sign-up link never
  // offers company or college accounts.
  const lastRole = useRef<string | null>(null);

  // Auth gate + role lock: must be signed in, and can only view your own role's pages.
  useEffect(() => {
    if (!ready) return;
    if (!session) { router.replace(lastRole.current === "student" ? studentPath("/students/sign-in") : "/sign-in"); return; }
    lastRole.current = session.role;
    if (role && session.role !== role) { router.replace(roleHome(session.role)); }
  }, [ready, session, role, router]);

  if (!ready || !session || (role && session.role !== role)) {
    return (
      <div style={{ minHeight: "100svh", display: "flex", alignItems: "center", justifyContent: "center", position: "relative", zIndex: 1 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, color: "var(--text-muted)" }}>
          <Logo size={22} />
          <span style={{ fontSize: 14 }}>Loading workspace…</span>
        </div>
      </div>
    );
  }

  const activeRole: AppRole = session.role;

  /**
   * Colleges pick a plan before anything else. Students and employers must
   * join an event with their code before any page opens, except the events
   * page, which is where they enter it.
   */
  function content() {
    if (activeRole === "event_manager") {
      if (plan.required === null) return <LoadingBlock label="Loading your account…" />;
      if (plan.required) return <PlanPicker onChosen={plan.done} />;
      return children;
    }
    if (pathname === "/dashboard/events") return children;
    return <EventGate>{() => children}</EventGate>;
  }
  const nav = buildNav(eventId)[activeRole];
  const displayName = session.name || "Your account";
  const displayOrg = session.org || "";

  const Sidebar = (
    <nav style={{ display: "flex", flexDirection: "column", gap: 4, padding: "8px 12px" }} aria-label="Dashboard">
      {nav.map((item) => {
        const Icon = item.icon;
        const on = item.href === pathname || (item.label === "Overview" && pathname === roleHome(activeRole));
        const showBadge = item.href === "/dashboard/messages" && unread > 0;
        return (
          <Link
            key={item.label}
            href={item.href}
            // No prefetch: this menu is drawn twice (sidebar and phone drawer) and
            // prefetching made every dashboard load fetch each linked page twice,
            // about 25 Worker requests, all counting toward the Free plan's 100,000
            // a day. A page is now fetched only when it is opened.
            prefetch={false}
            onClick={() => {
              setOpen(false);
              const hash = item.href.split("#")[1];
              if (hash && item.href.split("#")[0] === pathname) {
                stopFollowing.current();
                stopFollowing.current = followSection(hash);
              }
            }}
            className="dash-nav"
            style={{
              display: "flex", alignItems: "center", gap: 11, padding: "9px 12px",
              borderRadius: "var(--r-md)", fontSize: 13.5, fontWeight: 500, textDecoration: "none",
              color: on ? "var(--text)" : "var(--text-2)",
              background: on ? "rgba(255,255,255,0.10)" : "transparent",
              border: `1px solid ${on ? "var(--border-strong)" : "transparent"}`,
              transition: "all 0.15s",
            }}
          >
            <Icon size={17} />
            <span style={{ flex: 1 }}>{item.label}</span>
            {showBadge && (
              <span
                aria-label={`${unread} unread message${unread === 1 ? "" : "s"}`}
                style={{
                  minWidth: 18, height: 18, padding: "0 5px", borderRadius: "var(--r-full)",
                  background: "var(--amber)", color: "#1a1206", fontSize: 11, fontWeight: 700,
                  display: "inline-flex", alignItems: "center", justifyContent: "center",
                  boxShadow: "0 0 8px rgba(247,201,72,0.5)",
                }}
              >
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  const Footer = (
    <div style={{ padding: 14, borderTop: "1px solid var(--border)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 6px" }}>
        <Avatar name={displayName} size={34} />
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{displayName}</div>
          <div style={{ fontSize: 11, color: "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{ROLE_LABEL[activeRole]}{displayOrg ? ` · ${displayOrg}` : ""}</div>
        </div>
        <button
          // Clearing the session runs the auth gate above, which picks the sign-in page.
          onClick={signOut}
          aria-label="Sign out"
          title="Sign out"
          style={{ background: "var(--glass)", border: "1px solid var(--border)", borderRadius: "var(--r-sm)", color: "var(--text-2)", width: 32, height: 32, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}
        >
          <LogOut size={15} />
        </button>
      </div>
    </div>
  );

  return (
    <div style={{ minHeight: "100svh", position: "relative", zIndex: 1 }}>
      <aside
        className="dash-sidebar"
        style={{
          position: "fixed", top: 0, left: 0, bottom: 0, width: 248, zIndex: 40,
          background: "rgba(7,18,32,0.72)", backdropFilter: "blur(16px)",
          borderRight: "1px solid var(--border)", display: "flex", flexDirection: "column",
        }}
      >
        <div style={{ padding: "20px 20px 14px", borderBottom: "1px solid var(--border)" }}>
          <Link prefetch={false} href="/" style={{ textDecoration: "none" }}><Logo size={20} /></Link>
        </div>
        <div style={{ flex: 1, overflowY: "auto" }}>{Sidebar}</div>
        {Footer}
      </aside>

      <div className="dash-main" style={{ marginLeft: 248, display: "flex", flexDirection: "column", minHeight: "100svh" }}>
        <header
          style={{
            position: "sticky", top: 0, zIndex: 30, height: 64,
            display: "flex", alignItems: "center", gap: 14, padding: "0 20px",
            background: "rgba(10,10,10,0.6)", backdropFilter: "blur(16px)", borderBottom: "1px solid var(--border)",
          }}
        >
          <button className="dash-burger" onClick={() => setOpen(true)} aria-label="Open menu"
            style={{ display: "none", background: "var(--glass)", border: "1px solid var(--border)", borderRadius: "var(--r-sm)", color: "var(--text)", width: 40, height: 40, alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
            <Menu size={18} />
          </button>
          <h1 style={{ fontFamily: "var(--font-display)", fontSize: 16, fontWeight: 600, color: "var(--text)" }}>{title}</h1>
          <span className="dash-rolechip" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, fontWeight: 600, color: "var(--accent)", background: "rgba(255,255,255,0.08)", border: "1px solid var(--border-strong)", borderRadius: "var(--r-sm)", padding: "3px 10px" }}>
            {ROLE_LABEL[activeRole]}
          </span>
          <div style={{ flex: 1 }} />
          <button
            onClick={() => router.push("/dashboard/notifications")}
            aria-label={bellCount > 0 ? `Notifications, ${bellCount} unread` : "Notifications"}
            title={bellCount > 0 ? `${bellCount} unread` : "Notifications"}
            style={{ position: "relative", background: "var(--glass)", border: "1px solid var(--border)", borderRadius: "var(--r-md)", color: "var(--text-2)", width: 40, height: 40, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
          >
            <Bell size={17} />
            {bellCount > 0 && (
              <span style={{ position: "absolute", top: 8, right: 9, width: 7, height: 7, borderRadius: "50%", background: "var(--amber)", boxShadow: "0 0 6px var(--amber)" }} />
            )}
          </button>
          <Avatar name={displayName} size={38} />
        </header>

        <main style={{ flex: 1, padding: "clamp(16px, 3vw, 32px)", maxWidth: 1280, width: "100%", margin: "0 auto" }}>
          {content()}
        </main>
      </div>

      {open && (
        <>
          <div onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 50, background: "rgba(0,0,0,0.6)", backdropFilter: "blur(4px)" }} />
          <aside style={{ position: "fixed", top: 0, left: 0, bottom: 0, width: "min(82vw, 300px)", zIndex: 60, background: "var(--bg-2)", borderRight: "1px solid var(--border)", display: "flex", flexDirection: "column" }}>
            <div style={{ padding: "18px 20px", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <Logo size={20} />
              <button onClick={() => setOpen(false)} aria-label="Close menu" style={{ background: "none", border: "none", color: "var(--text-2)", cursor: "pointer" }}><X size={20} /></button>
            </div>
            <div style={{ flex: 1, overflowY: "auto" }}>{Sidebar}</div>
            {Footer}
          </aside>
        </>
      )}

      <style>{`
        .dash-nav:hover { color: var(--text) !important; background: rgba(255,255,255,0.04); }
        @media (max-width: 920px) {
          .dash-sidebar { display: none !important; }
          .dash-main { margin-left: 0 !important; }
          .dash-burger { display: flex !important; }
        }
        @media (max-width: 560px) { .dash-rolechip { display: none !important; } }
      `}</style>
    </div>
  );
}
