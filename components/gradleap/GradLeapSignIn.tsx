"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Mail, Lock, ArrowRight, AlertCircle, CheckCircle2 } from "lucide-react";
import AuthShell from "./AuthShell";
import Logo from "@/components/Logo";
import { Button } from "@/components/ui/primitives";
import { signIn, sendReset, resendVerification } from "@/lib/auth";
import { setSession, useSession, type AppRole } from "@/lib/session";
import { returnPath } from "@/lib/return-path";
import CarryNextLink from "./CarryNextLink";

function roleHome(role: AppRole) {
  return role === "event_manager" ? "/dashboard/event-manager" : `/dashboard/${role}`;
}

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
          id={id} type={type} placeholder={placeholder} value={value} autoComplete={autoComplete}
          onChange={(e) => onChange(e.target.value)} className="gl-input"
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

/**
 * `studentOnly` is the sign-in page at /students/sign-in: its "Create an
 * account" link goes back to the student sign-up at /students, never the
 * role picker, and the page has no way back to the main site.
 */
export default function GradLeapSignIn({ studentOnly = false }: { studentOnly?: boolean }) {
  const router = useRouter();
  const { session, ready } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetMsg, setResetMsg] = useState<string | null>(null);
  const [resetBusy, setResetBusy] = useState(false);
  // True after a correct password on an account whose email isn't confirmed.
  const [unverified, setUnverified] = useState(false);
  const [resendBusy, setResendBusy] = useState(false);

  // Anyone already signed in, or who just signed in below, goes back to the
  // page that sent them here, or else to their dashboard.
  useEffect(() => {
    if (ready && session) router.replace(returnPath() ?? roleHome(session.role));
  }, [ready, session, router]);

  async function handleResend() {
    setResendBusy(true);
    const res = await resendVerification(email);
    setResendBusy(false);
    if (!res.ok) setError(res.error ?? "Couldn't send the confirmation email.");
    else {
      setError(null);
      setUnverified(false);
      setResetMsg(`We've sent a new confirmation link to ${email.trim()}. Check your inbox and spam folder.`);
    }
  }

  async function handleForgot() {
    setError(null);
    setResetMsg(null);
    if (!email.trim()) {
      setError('Enter your email above first, then tap "Forgot password?".');
      return;
    }
    setResetBusy(true);
    const res = await sendReset(email);
    setResetBusy(false);
    if (!res.ok) setError(res.error ?? "Couldn't send the reset email.");
    else setResetMsg(`We've sent a password reset link to ${email.trim()}. Check your inbox.`);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setUnverified(false);
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setBusy(true);
    const res = await signIn(email, password);
    if (!res.ok || !res.profile) {
      setBusy(false);
      setError(res.error ?? "Incorrect email or password.");
      setUnverified(Boolean(res.unverified));
      return;
    }

    // Sign-in returns the profile directly: the account id IS the profile id.
    const profile = res.profile;
    setSession({
      role: profile.role,
      profileId: profile.profileId,
      name: profile.name || email.split("@")[0],
      org: profile.org,
      activeEventId: null,
    });
    setBusy(false);
  }

  return (
    <AuthShell locked={studentOnly}>
      <div
        style={{
          width: "100%", maxWidth: 420,
          background: "var(--glass)", backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)",
          border: "1px solid var(--border-strong)", borderRadius: "var(--r-xl)",
          boxShadow: "0 30px 90px rgba(0,0,0,0.55), 0 0 0 1px rgba(255,255,255,0.08)",
          padding: "clamp(26px, 4vw, 38px)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 20 }}><Logo size={26} /></div>
        <h1 style={{ fontFamily: "var(--font-display)", fontSize: 26, fontWeight: 700, letterSpacing: "-0.02em", color: "var(--text)", textAlign: "center", marginBottom: 6 }}>
          Welcome back
        </h1>
        <p style={{ fontSize: 14, color: "var(--text-muted)", textAlign: "center", marginBottom: 26 }}>
          Sign in to your career command center.
        </p>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Field id="email" label="Email" type="email" placeholder="you@university.ac.ae" icon={<Mail size={16} />} value={email} onChange={setEmail} autoComplete="email" />
          <Field id="password" label="Password" type="password" placeholder="••••••••" icon={<Lock size={16} />} value={password} onChange={setPassword} autoComplete="current-password" />

          <div style={{ textAlign: "right", marginTop: -4 }}>
            <button type="button" onClick={handleForgot} className="gl-link" style={{ fontSize: 12.5, color: "var(--text-muted)", background: "none", border: "none", padding: 0, cursor: "pointer" }}>
              {resetBusy ? "Sending…" : "Forgot password?"}
            </button>
          </div>

          {resetMsg && (
            <div style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 12.5, color: "var(--accent-2)", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.25)", borderRadius: "var(--r-sm)", padding: "10px 12px" }}>
              <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{resetMsg}</span>
            </div>
          )}

          {error && (
            <div style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 12.5, color: "var(--danger)", background: "rgba(255,107,107,0.08)", border: "1px solid rgba(255,107,107,0.25)", borderRadius: "var(--r-sm)", padding: "10px 12px" }}>
              <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>
                {error}
                {unverified && (
                  <>
                    {" "}
                    <button type="button" onClick={handleResend} disabled={resendBusy} className="gl-link"
                      style={{ font: "inherit", fontWeight: 600, color: "var(--text)", background: "none", border: "none", padding: 0, cursor: "pointer", textDecoration: "underline" }}>
                      {resendBusy ? "Sending…" : "Resend the link"}
                    </button>
                  </>
                )}
              </span>
            </div>
          )}

          <Button variant="primary" icon={<ArrowRight size={16} />} ariaLabel="Sign in">
            {busy ? "Signing in…" : "Sign in"}
          </Button>
        </form>

        <p style={{ fontSize: 12, lineHeight: 1.6, color: "var(--text-muted)", textAlign: "center", marginTop: 18, paddingTop: 16, borderTop: "1px solid var(--border)" }}>
          {studentOnly ? (
            <>Use your <span style={{ color: "var(--text-2)" }}>university email</span>.</>
          ) : (
            <>
              Companies: use your <span style={{ color: "var(--text-2)" }}>company email</span>. Students: use your{" "}
              <span style={{ color: "var(--text-2)" }}>university email</span>.
            </>
          )}
        </p>

        <p style={{ fontSize: 13.5, color: "var(--text-2)", textAlign: "center", marginTop: 16 }}>
          New to GradLeap?{" "}
          <CarryNextLink href={studentOnly ? "/students" : "/sign-up"} className="gl-link" style={{ color: "var(--accent)", fontWeight: 600, textDecoration: "none" }}>Create an account</CarryNextLink>
        </p>

        <style>{`
          .gl-input::placeholder { color: var(--text-muted); opacity: 0.7; }
          .gl-input:focus { border-color: var(--border-strong) !important; box-shadow: 0 0 0 3px rgba(255,255,255,0.12) !important; }
          .gl-link:hover { color: var(--accent) !important; text-decoration: underline; }
        `}</style>
      </div>
    </AuthShell>
  );
}
