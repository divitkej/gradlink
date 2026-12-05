"use client";

import { useLenis } from "lenis/react";
import Logo from "../Logo";

// Every link goes to a page or home-page section that exists today.
// Planned links that have no destination yet are tracked in
// docs/checklists/features-to-build.md instead of shipping as dead links.
const columns: Record<string, { label: string; href: string }[]> = {
  Product: [
    { label: "How it works", href: "/#journey" },
    { label: "Platform", href: "/#platform" },
    { label: "Live events", href: "/#live" },
    { label: "Pricing", href: "/pricing" },
  ],
  Students: [
    { label: "Career readiness", href: "/#readiness" },
    { label: "Create a student account", href: "/sign-up/student" },
  ],
  Employers: [
    { label: "Employer tools", href: "/#employers" },
    { label: "Create a company account", href: "/sign-up/company" },
  ],
  Colleges: [
    { label: "Outcome analytics", href: "/#analytics" },
    { label: "Create a college account", href: "/sign-up/college" },
    { label: "Sign in", href: "/sign-in" },
  ],
};

export default function Footer() {
  const lenis = useLenis();
  const toTop = () => {
    if (lenis) lenis.scrollTo(0);
    else window.scrollTo({ top: 0 });
  };

  return (
    <footer style={{ background: "transparent", borderTop: "1px solid var(--border)", paddingTop: 64, overflow: "hidden" }}>
      <div style={{ maxWidth: 1240, margin: "0 auto", padding: "0 24px" }}>
        <div className="footer-grid" style={{ display: "grid", gridTemplateColumns: "2fr repeat(4, 1fr)", gap: 40, marginBottom: 48 }}>
          <div>
            <div style={{ marginBottom: 16 }}><Logo size={22} /></div>
            <p style={{ fontSize: 14, lineHeight: 1.7, color: "var(--text-muted)", maxWidth: 260 }}>
              Prepare students. Connect employers. Track outcomes.
            </p>
          </div>

          {Object.entries(columns).map(([title, links]) => (
            <nav key={title} aria-label={title}>
              <div style={{ fontFamily: "var(--font-display)", fontSize: 12, fontWeight: 600, color: "var(--text)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 16 }}>{title}</div>
              <ul style={{ listStyle: "none", display: "flex", flexDirection: "column", gap: 10 }}>
                {links.map((l) => (
                  <li key={l.label}>
                    <a href={l.href} className="footer-link" style={{ fontSize: 13, color: "var(--text-muted)", textDecoration: "none", transition: "color 0.18s" }}>{l.label}</a>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div style={{ borderTop: "1px solid var(--border)", paddingTop: 24, paddingBottom: 32, display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>© {new Date().getFullYear()} GradLeap. All rights reserved.</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "center" }}>
            <a href="/privacy" className="footer-link" style={{ fontSize: 12, color: "var(--text-muted)", textDecoration: "none" }}>Privacy Policy</a>
            <a href="/terms" className="footer-link" style={{ fontSize: 12, color: "var(--text-muted)", textDecoration: "none" }}>Terms and Conditions</a>
            <button type="button" onClick={toTop} className="footer-link footer-top">Back to top ↑</button>
          </div>
        </div>
      </div>


      <style>{`
        .footer-link:hover { color: var(--text) !important; }
        .footer-top { font: inherit; font-size: 12px; color: var(--text-muted); background: none; border: none; padding: 0; cursor: pointer; }
        @media (max-width: 900px) { .footer-grid { grid-template-columns: 1fr 1fr !important; } }
        @media (max-width: 520px) { .footer-grid { grid-template-columns: minmax(0, 1fr) !important; } }
      `}</style>
    </footer>
  );
}
