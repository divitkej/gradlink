"use client";

import { useRef } from "react";
import { Check } from "lucide-react";
import { Section } from "../ui/Section";
import { GlassCard, Badge } from "../ui/primitives";
import { SectionHeading, Reveal, RevealGroup, RevealItem } from "../anim/primitives";
import SampleDataLabel from "./SampleDataLabel";
import { gsap, useGSAP, MOTION_OK } from "../anim/scroll";

const passport = [
  { l: "Resume Workshop", t: "09:15", done: true },
  { l: "Mock interview · Fintech firm", t: "10:00", done: true },
  { l: "Fintech firm Booth", t: "10:45", done: true },
  { l: "Consulting booth", t: "11:30", done: true },
  { l: "Follow-up Sent", t: "12:10", done: true },
  { l: "Startup Networking", t: "14:00", done: false },
];

const leaderboard = [
  { r: 1, n: "Sara Al Rashidi", s: 92 },
  { r: 2, n: "Mohammed Al Mansoori", s: 88 },
  { r: 3, n: "Fatima Khalid", s: 84 },
  { r: 4, n: "Ahmed Nasser", s: 81 },
  { r: 5, n: "Aisha Al Zaabi", s: 77 },
];

const scans = [
  { s: "Sara Al Rashidi", c: "Fintech firm", t: "10:45", status: "Shortlisted" },
  { s: "M. Al Mansoori", c: "Consulting firm", t: "11:02", status: "Scanned" },
  { s: "Fatima Khalid", c: "AI startup", t: "11:18", status: "Shortlisted" },
  { s: "Ahmed Nasser", c: "Fintech firm", t: "11:34", status: "Scanned" },
];

/*
 * Sara's passport fills in as you scroll through it: a line runs down from
 * stop to stop and each completed stop lights up as the line reaches it,
 * tied to the scroll position so it reads at your pace and runs back when
 * you scroll up. The upcoming stop stays hollow. With reduced motion it is
 * shown filled.
 */
function Passport() {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        const tl = gsap.timeline({
          scrollTrigger: { trigger: root.current, start: "top 75%", end: "bottom 50%", scrub: 0.6 },
        });
        passport.forEach((p, i) => {
          if (!p.done) return;
          tl.fromTo(`.pp-dot-${i}`, { scale: 0.4, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.4, ease: "back.out(2)" })
            .fromTo(`.pp-text-${i}`, { opacity: 0.35 }, { opacity: 1, duration: 0.4 }, "<");
          if (i < passport.length - 1) tl.fromTo(`.pp-line-${i}`, { scaleY: 0 }, { scaleY: 1, duration: 1, ease: "none" });
        });
      });
      return () => mm.revert();
    },
    { scope: root }
  );

  return (
    <div ref={root} style={{ display: "flex", flexDirection: "column" }}>
      {passport.map((p, i) => (
        <div key={p.l} style={{ display: "flex", gap: 16 }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
            {p.done ? (
              <div style={{ position: "relative", width: 24, height: 24, borderRadius: "50%", border: "1px solid var(--border-strong)" }}>
                <div
                  className={`pp-dot-${i}`}
                  style={{ position: "absolute", inset: -1, borderRadius: "50%", background: "linear-gradient(135deg, var(--accent), var(--accent-2))", display: "flex", alignItems: "center", justifyContent: "center" }}
                >
                  <Check size={13} color="#0A0A0A" strokeWidth={3} />
                </div>
              </div>
            ) : (
              <div style={{ width: 24, height: 24, borderRadius: "50%", background: "var(--surface-elev)", border: "1px solid var(--border)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <span style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--text-muted)" }} />
              </div>
            )}
            {i < passport.length - 1 && (
              <div style={{ position: "relative", width: 2, flex: 1, minHeight: 26, background: "var(--border)" }}>
                {p.done && (
                  <div
                    className={`pp-line-${i}`}
                    style={{
                      position: "absolute",
                      inset: 0,
                      transformOrigin: "top center",
                      background: passport[i + 1].done ? "var(--accent-2)" : "linear-gradient(var(--accent-2), transparent)",
                    }}
                  />
                )}
              </div>
            )}
          </div>
          <div className={`pp-text-${i}`} style={{ paddingBottom: i < passport.length - 1 ? 18 : 0 }}>
            <div style={{ fontSize: 14, fontWeight: p.done ? 600 : 400, color: p.done ? "var(--text)" : "var(--text-2)" }}>{p.l}</div>
            <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 1 }}>{p.done ? p.t : "Upcoming"}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function LiveEventSection() {
  return (
    <Section id="live" bg="var(--bg-2)">
      <SectionHeading
        badge="Live Event Mode"
        title="Make every interaction trackable."
        subtitle="Every check-in, scan, session, waitlist, and recruiter conversation becomes structured career data."
      />

      <div className="live-grid" style={{ display: "grid", gridTemplateColumns: "5fr 4fr", gap: 32, marginTop: 56, alignItems: "start" }}>
        {/* Passport journey */}
        <Reveal>
          <GlassCard padding={28}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 22 }}>
              <span style={{ fontFamily: "var(--font-display)", fontSize: 15, fontWeight: 600, color: "var(--text)" }}>
                Sara&apos;s Digital Passport
              </span>
              <SampleDataLabel />
            </div>
            <Passport />
            <p style={{ marginTop: 22, paddingTop: 20, borderTop: "1px solid var(--border)", fontSize: 13.5, lineHeight: 1.7, color: "var(--text-2)" }}>
              A student attends a resume workshop, completes a mock interview, checks into Fintech firm, visits Consulting firm, and sends a
              follow-up. <strong style={{ color: "var(--text)" }}>GradLeap turns each action into a signal.</strong>
            </p>
          </GlassCard>
        </Reveal>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {/* Leaderboard */}
          <Reveal delay={0.1}>
            <GlassCard padding={0} style={{ overflow: "hidden" }}>
              <div style={{ padding: "14px 20px", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: 13.5, fontWeight: 600, color: "var(--text)" }}>Engagement Leaderboard</span>
                <SampleDataLabel />
              </div>
              <RevealGroup stagger={0.08} delay={0.25}>
                {leaderboard.map((s) => (
                  <RevealItem key={s.r} y={8} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 20px", borderBottom: "1px solid var(--border)", background: s.r === 1 ? "rgba(255,255,255,0.06)" : "transparent" }}>
                    <span style={{ fontFamily: "var(--font-display)", fontSize: 12, fontWeight: 700, color: s.r === 1 ? "var(--accent-2)" : "var(--text-muted)", width: 16 }}>{s.r}</span>
                    <span style={{ flex: 1, fontSize: 13, color: "var(--text)" }}>{s.n}</span>
                    <span style={{ fontSize: 13, fontWeight: 700, color: s.r === 1 ? "var(--accent-2)" : "var(--text-2)" }}>{s.s}</span>
                  </RevealItem>
                ))}
              </RevealGroup>
            </GlassCard>
          </Reveal>

          {/* Scan feed */}
          <Reveal delay={0.2}>
            <GlassCard padding={0} style={{ overflow: "hidden" }}>
              <div style={{ padding: "14px 20px", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <span style={{ fontSize: 13.5, fontWeight: 600, color: "var(--text)" }}>Recent Recruiter Scans</span>
                <SampleDataLabel />
              </div>
              <RevealGroup stagger={0.08} delay={0.35}>
                {scans.map((row, i) => (
                  <RevealItem key={i} y={8} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 20px", borderBottom: i < scans.length - 1 ? "1px solid var(--border)" : "none" }}>
                    <div>
                      <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text)" }}>{row.s}</div>
                      <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{row.c} · {row.t}</div>
                    </div>
                    <Badge tone={row.status === "Shortlisted" ? "teal" : "muted"}>{row.status}</Badge>
                  </RevealItem>
                ))}
              </RevealGroup>
            </GlassCard>
          </Reveal>
        </div>
      </div>

      <style>{`
        @media (max-width: 900px) { .live-grid { grid-template-columns: minmax(0, 1fr) !important; gap: 24px !important; } }
      `}</style>
    </Section>
  );
}
