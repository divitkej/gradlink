"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Mail, Lock, User, Building2, GraduationCap, Briefcase, ArrowRight, CheckCircle2, AlertCircle, HeartHandshake, Ticket, Calendar } from "lucide-react";
import type { ComponentType } from "react";
import Logo from "@/components/Logo";
import { Button } from "@/components/ui/primitives";
import PasswordChecklist, { passwordIsStrong } from "./PasswordChecklist";
import { signUpUser, resendVerification, type Role } from "@/lib/auth";
import { setSession, type AppRole } from "@/lib/session";
import { returnPath } from "@/lib/return-path";
import CarryNextLink from "./CarryNextLink";

function roleHome(role: AppRole) {
  return role === "event_manager" ? "/dashboard/event-manager" : `/dashboard/${role}`;
}

const ROLE_CONFIG: Record<Role, {
  badge: string; icon: ComponentType<{ size?: number }>; accent: string;
  orgLabel: string; orgPlaceholder: string; orgIcon: ComponentType<{ size?: number }>;
  emailPlaceholder: string; emailNote: string; subtitle: string; label: string;
}> = {
  student: {
    badge: "Student account", icon: GraduationCap, accent: "var(--accent)",
    orgLabel: "University name", orgPlaceholder: "Your university", orgIcon: GraduationCap,
    emailPlaceholder: "you@example.com", emailNote: "Any email you use works, including a personal one like Gmail or Outlook. Temporary inboxes are not accepted.",
    subtitle: "Get fair-ready and tracked from check-in to offer.", label: "student",
  },
  company: {
    badge: "Company account", icon: Building2, accent: "var(--accent-2)",
    orgLabel: "Company name", orgPlaceholder: "Your company", orgIcon: Building2,
    emailPlaceholder: "you@company.com", emailNote: "Your work email or a personal one like Gmail or Outlook. Temporary inboxes are not accepted.",
    subtitle: "Scan once, shortlist smarter, follow up faster.", label: "company",
  },
  college: {
    badge: "College / Event host", icon: Briefcase, accent: "var(--amber)",
    orgLabel: "Institution / Organization name", orgPlaceholder: "Your career centre or organisation", orgIcon: Building2,
    emailPlaceholder: "you@institution.ac.ae", emailNote: "Your institution email or a personal one like Gmail or Outlook. Temporary inboxes are not accepted.",
    subtitle: "Run events, track engagement, and prove outcomes.", label: "college / event host",
  },
  alumni: {
    badge: "Alumni mentor", icon: HeartHandshake, accent: "var(--accent-2)",
    orgLabel: "Company you work at (optional)", orgPlaceholder: "Where you work now", orgIcon: Building2,
    emailPlaceholder: "you@example.com", emailNote: "Any email you use today works, including a personal one. Temporary inboxes are not accepted.",
    subtitle: "Mentor students from your college at its events.", label: "alumni mentor",
  },
};

function Field({
  id, label, type, placeholder, icon, value, onChange, autoComplete,
}: {
  id: string; label: string; type: string; placeholder: string;
  icon: React.ReactNode; value: string; onChange: (v: string) => void; autoComplete?: string;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
      <label htmlFor={id} style={{ fontSize: 12.5, fontWeight: 500, color: "var(--text-2)" }}>{label}</label>
      <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
        <span style={{ position: "absolute", left: 14, color: "var(--text-muted)", display: "inline-flex" }}>{icon}</span>
        <input
          id={id}
          type={type}
          placeholder={placeholder}
          value={value}
          autoComplete={autoComplete}
          onChange={(e) => onChange(e.target.value)}
          className="gl-input"
          style={{
            width: "100%", height: 46, padding: "0 14px 0 42px", fontSize: 14.5, color: "var(--text)",
            background: "rgba(255,255,255,0.04)", border: "1px solid var(--border)", borderRadius: "var(--r-md)",
            outline: "none", transition: "border-color 0.18s, box-shadow 0.18s",
          }}
        />
      </div>
    </div>
  );
}

/** `signInHref` is /students/sign-in on the student-only pages, so their Sign in link stays there. */
export default function SignUpForm({ role, alumniCode = "", signInHref = "/sign-in" }: { role: Role; alumniCode?: string; signInHref?: string }) {
  const router = useRouter();
  const c = ROLE_CONFIG[role];
  const appRole: AppRole = role === "college" ? "event_manager" : role;
  const BadgeIcon = c.icon;
  const OrgIcon = c.orgIcon;
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [org, setOrg] = useState("");
  // Colleges only: what one of their students' emails looks like.
  const [studentEmail, setStudentEmail] = useState("");
  const isCollege = role === "college";
  // Alumni only: the invite code from their college, their class year and current role.
  const isAlumni = role === "alumni";
  const [code, setCode] = useState(alumniCode);
  const [gradYear, setGradYear] = useState("");
  const [title, setTitle] = useState("");
  const at = studentEmail.lastIndexOf("@");
  const studentDomain = at > 0 ? studentEmail.slice(at + 1).trim().toLowerCase() : "";
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  // Set when the account needs its email confirmed: the address it was sent to.
  const [checkEmail, setCheckEmail] = useState<{ email: string; sent: boolean } | null>(null);
  const [resend, setResend] = useState<{ busy: boolean; msg: string | null; error: boolean }>({ busy: false, msg: null, error: false });

  async function handleResend() {
    if (!checkEmail) return;
    setResend({ busy: true, msg: null, error: false });
    const res = await resendVerification(checkEmail.email);
    setResend(res.ok
      ? { busy: false, msg: `A new link is on its way to ${checkEmail.email}.`, error: false }
      : { busy: false, msg: res.error ?? "Couldn't send the email. Please try again.", error: true });
  }

  const canSubmit = fullName.trim() && email.trim() && (isAlumni ? code.trim() : org.trim()) && (!isCollege || studentDomain.includes(".")) && passwordIsStrong(password) && !submitting;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!canSubmit) {
      setError("Please complete all fields and meet the password requirements.");
      return;
    }
    setSubmitting(true);
    const res = await signUpUser({
      role, fullName, email, password, organization: org,
      ...(isCollege ? { studentEmail } : {}),
      ...(isAlumni ? { alumniCode: code.trim(), graduationYear: gradYear ? Number(gradYear) : null, currentTitle: title } : {}),
    });
    if (res.ok && res.verify) {
      setSubmitting(false);
      setCheckEmail({ email: email.trim(), sent: Boolean(res.sent) });
    } else if (res.ok) {
      // Continue into the user's OWN connected workspace (real profile, empty to start).
      setSession({
        role: appRole,
        profileId: res.profileId!,
        name: fullName,
        org,
        // Brand new account — they pick or create an event next.
        activeEventId: null,
      });
      setDone(true);
      // Back to the page that sent them here (e.g. a scanned QR), else the dashboard.
      router.push(returnPath() ?? roleHome(appRole));
    } else {
      setSubmitting(false);
      setError(res.error || "Something went wrong. Please try again.");
    }
  }

  if (checkEmail) {
    return (
      <Card>
        <div style={{ textAlign: "center" }}>
          <Mail size={44} color="var(--accent-2)" style={{ margin: "0 auto 16px" }} />
          <h1 style={{ fontFamily: "var(--font-display)", fontSize: 24, fontWeight: 700, color: "var(--text)", marginBottom: 8 }}>
            Check your email
          </h1>
          <p style={{ fontSize: 14, color: "var(--text-2)", marginBottom: 8, lineHeight: 1.6 }}>
            {checkEmail.sent
              ? `We sent a confirmation link to ${checkEmail.email}. Open it to finish creating your ${c.label} account.`
              : `Your account is created, but we couldn't send the confirmation email to ${checkEmail.email} just now. Tap below to try again.`}
          </p>
          <p style={{ fontSize: 12.5, color: "var(--text-muted)", marginBottom: 22, lineHeight: 1.6 }}>
            The link expires in 24 hours. If you can&apos;t find it, check your spam folder.
          </p>
          {resend.msg && (
            <p role="status" style={{ fontSize: 12.5, color: resend.error ? "var(--danger)" : "var(--accent-2)", marginBottom: 14 }}>{resend.msg}</p>
          )}
          <button type="button" onClick={handleResend} disabled={resend.busy} className="gl-link"
            style={{ fontSize: 13.5, fontWeight: 600, color: "var(--accent)", background: "none", border: "none", padding: 0, cursor: "pointer" }}>
            {resend.busy ? "Sending…" : "Resend confirmation email"}
          </button>
          <p style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 18 }}>
            Already confirmed?{" "}
            <CarryNextLink href={signInHref} className="gl-link" style={{ color: "var(--accent)", fontWeight: 600, textDecoration: "none" }}>Sign in</CarryNextLink>
          </p>
          <style>{`.gl-link:hover { text-decoration: underline; }`}</style>
        </div>
      </Card>
    );
  }

  if (done) {
    return (
      <Card>
        <div style={{ textAlign: "center" }}>
          <CheckCircle2 size={48} color="var(--accent-2)" style={{ margin: "0 auto 16px" }} />
          <h1 style={{ fontFamily: "var(--font-display)", fontSize: 24, fontWeight: 700, color: "var(--text)", marginBottom: 8 }}>
            You&apos;re in!
          </h1>
          <p style={{ fontSize: 14, color: "var(--text-muted)", marginBottom: 24, lineHeight: 1.6 }}>
            Your {c.label} account has been created. Taking you to your dashboard…
          </p>
          <Button href={roleHome(appRole)} variant="primary" icon={<ArrowRight size={16} />}>Go to dashboard</Button>
        </div>
      </Card>
    );
  }

  return (
    <Card>
      <div style={{ display: "flex", justifyContent: "center", marginBottom: 18 }}><Logo size={24} /></div>

      <div style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "4px 12px", borderRadius: "var(--r-sm)", border: "1px solid var(--border-strong)", background: "rgba(255,255,255,0.08)", margin: "0 auto 14px", color: c.accent, fontSize: 12, fontWeight: 600 }}>
        <BadgeIcon size={14} />
        {c.badge}
      </div>

      <h1 style={{ fontFamily: "var(--font-display)", fontSize: 25, fontWeight: 700, letterSpacing: "-0.02em", color: "var(--text)", textAlign: "center", marginBottom: 4 }}>
        Create your account
      </h1>
      <p style={{ fontSize: 13.5, color: "var(--text-muted)", textAlign: "center", marginBottom: 24 }}>
        {c.subtitle}
      </p>

      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {isAlumni && (
          <div>
            <Field id="alumniCode" label="Alumni invite code" type="text" placeholder="From your college's invite" icon={<Ticket size={16} />} value={code} onChange={(v) => setCode(v.toUpperCase())} />
            <p style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 7 }}>
              Alumni accounts are by invitation. The link your college sent fills this in; it also adds you to that event.
            </p>
          </div>
        )}
        <Field id="name" label="Full name" type="text" placeholder="Your name" icon={<User size={16} />} value={fullName} onChange={setFullName} autoComplete="name" />
        {isAlumni && (
          <>
            <Field id="gradYear" label="Year you graduated" type="number" placeholder="2019" icon={<Calendar size={16} />} value={gradYear} onChange={setGradYear} />
            <Field id="title" label="Current role (optional)" type="text" placeholder="Software Engineer" icon={<Briefcase size={16} />} value={title} onChange={setTitle} autoComplete="organization-title" />
          </>
        )}
        <Field id="org" label={c.orgLabel} type="text" placeholder={c.orgPlaceholder} icon={<OrgIcon size={16} />} value={org} onChange={setOrg} autoComplete="organization" />
        <div>
          <Field id="email" label="Email" type="email" placeholder={c.emailPlaceholder} icon={<Mail size={16} />} value={email} onChange={setEmail} autoComplete="email" />
          <p style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 7 }}>
            {c.emailNote}
          </p>
        </div>
        {isCollege && (
          <div>
            <Field id="studentEmail" label="Student email example" type="email" placeholder="f20250409@dubai.bits-pilani.ac.in" icon={<GraduationCap size={16} />} value={studentEmail} onChange={setStudentEmail} autoComplete="off" />
            <p style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 7 }}>
              {studentDomain.includes(".")
                ? `GradLeap reviews @${studentDomain} before your college can create events.`
                : "What one of your students' email addresses looks like. It can be made up; we only use the part after the @."}
            </p>
          </div>
        )}
        <div>
          <Field id="password" label="Password" type="password" placeholder="Create a strong password" icon={<Lock size={16} />} value={password} onChange={setPassword} autoComplete="new-password" />
          <PasswordChecklist value={password} />
        </div>

        {error && (
          <div style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 12.5, color: "var(--danger)", background: "rgba(255,107,107,0.08)", border: "1px solid rgba(255,107,107,0.25)", borderRadius: "var(--r-sm)", padding: "10px 12px" }}>
            <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{error}</span>
          </div>
        )}

        <Button variant="primary" icon={<ArrowRight size={16} />} ariaLabel="Create account">
          {submitting ? "Creating account…" : "Create account"}
        </Button>
      </form>

      <p style={{ fontSize: 13.5, color: "var(--text-2)", textAlign: "center", marginTop: 18 }}>
        Already have an account?{" "}
        <CarryNextLink href={signInHref} className="gl-link" style={{ color: "var(--accent)", fontWeight: 600, textDecoration: "none" }}>Sign in</CarryNextLink>
      </p>

      <style>{`
        .gl-input::placeholder { color: var(--text-muted); opacity: 0.7; }
        .gl-input:focus { border-color: var(--border-strong) !important; box-shadow: 0 0 0 3px rgba(255,255,255,0.12) !important; }
        .gl-link:hover { text-decoration: underline; }
      `}</style>
    </Card>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        width: "100%", maxWidth: 440,
        background: "var(--glass)", backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)",
        border: "1px solid var(--border-strong)", borderRadius: "var(--r-xl)",
        boxShadow: "0 30px 90px rgba(0,0,0,0.55), 0 0 0 1px rgba(255,255,255,0.08)",
        padding: "clamp(26px, 4vw, 38px)", display: "flex", flexDirection: "column",
      }}
    >
      {children}
    </div>
  );
}
