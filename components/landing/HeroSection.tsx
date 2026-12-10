"use client";

import { useRef } from "react";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import AnimatedTextCycle from "../anim/AnimatedTextCycle";
import HeroDashboard from "./HeroDashboard";
import { Button } from "../ui/primitives";
import { gsap, useGSAP, MOTION_OK } from "../anim/scroll";

const EASE = [0.22, 1, 0.36, 1] as const;

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  show: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.7, ease: EASE, delay: 0.25 + i * 0.12 },
  }),
};

export default function HeroSection() {
  const section = useRef<HTMLElement>(null);
  const dash = useRef<HTMLDivElement>(null);

  // On wide screens the dashboard drifts up a little slower than the copy as
  // the hero scrolls away, for a touch of depth. Off on phones (it sits under
  // the copy there) and with reduced motion.
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(`(min-width: 981px) and ${MOTION_OK}`, () => {
        gsap.to(dash.current, {
          y: -70,
          ease: "none",
          scrollTrigger: { trigger: section.current, start: "top top", end: "bottom top", scrub: 0.6 },
        });
      });
      return () => mm.revert();
    },
    { scope: section }
  );

  return (
    <section
      ref={section}
      id="hero"
      style={{
        position: "relative",
        paddingTop: 120,
        paddingBottom: 96,
        paddingLeft: 24,
        paddingRight: 24,
        overflow: "hidden",
        background: "transparent",
      }}
    >
      <div
        className="hero-grid"
        style={{
          maxWidth: 1240,
          margin: "0 auto",
          position: "relative",
          display: "grid",
          gridTemplateColumns: "1.05fr 1fr",
          gap: 56,
          alignItems: "center",
        }}
      >
        {/* Left copy */}
        <div className="hero-copy">
          <motion.div custom={0} variants={fadeUp} initial="hidden" animate="show">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--accent)" }}>
              <span className="pulse-dot" style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--accent)" }} />
              Career Event Intelligence · UAE
            </span>
          </motion.div>

          <motion.h1
            custom={1}
            variants={fadeUp}
            initial="hidden"
            animate="show"
            style={{
              fontSize: "clamp(34px, 5vw, 60px)",
              fontWeight: 700,
              lineHeight: 1.06,
              color: "var(--text)",
              margin: "22px 0 18px",
              maxWidth: 620,
            }}
          >
            Career fairs are broken{" "}
            <span className="text-gradient">after check-in.</span>
          </motion.h1>

          {/* Animated cycle line */}
          <motion.div
            custom={2}
            variants={fadeUp}
            initial="hidden"
            animate="show"
            style={{
              fontFamily: "var(--font-display)",
              fontSize: "clamp(18px, 2.4vw, 26px)",
              fontWeight: 500,
              color: "var(--text-2)",
              marginBottom: 22,
              display: "flex",
              flexWrap: "wrap",
              alignItems: "baseline",
              gap: 8,
            }}
            className="hero-cycle"
          >
            <span>GradLeap helps colleges</span>
            <AnimatedTextCycle
              phrases={["Prepare students.", "Connect employers.", "Track outcomes.", "Prove career impact."]}
            />
          </motion.div>

          <motion.p
            custom={3}
            variants={fadeUp}
            initial="hidden"
            animate="show"
            style={{ fontSize: 17, lineHeight: 1.7, color: "var(--text-2)", maxWidth: 480, marginBottom: 14 }}
          >
            GradLeap turns campus career fairs, workshops, recruiter scans, and follow-ups into measurable
            placement outcomes.
          </motion.p>

          <motion.p
            custom={4}
            variants={fadeUp}
            initial="hidden"
            animate="show"
            style={{ fontSize: 14, color: "var(--text-muted)", maxWidth: 460, marginBottom: 30, fontStyle: "italic" }}
          >
            From check-in to offer, every student interaction becomes useful career data.
          </motion.p>

          <motion.div
            custom={5}
            variants={fadeUp}
            initial="hidden"
            animate="show"
            style={{ display: "flex", gap: 12, flexWrap: "wrap" }}
            className="hero-ctas"
          >
            <Button href="/sign-up" variant="primary" icon={<ArrowRight size={17} />}>
              Get Started
            </Button>
            <Button href="#platform" variant="secondary">Explore Platform</Button>
          </motion.div>

        </div>

        {/* Right dashboard */}
        <div style={{ position: "relative", display: "flex", justifyContent: "flex-end" }} className="hero-dash-wrap">
          <div ref={dash} style={{ position: "relative" }}>
            <HeroDashboard />
          </div>
        </div>
      </div>

      <style>{`
        @media (max-width: 980px) {
          .hero-grid { grid-template-columns: minmax(0, 1fr) !important; gap: 48px !important; }
          .hero-dash-wrap { justify-content: center !important; }
          .hero-copy { text-align: center; }
          .hero-copy h1, .hero-copy p { margin-left: auto !important; margin-right: auto !important; }
          .hero-cycle, .hero-ctas { justify-content: center; }
        }
      `}</style>
    </section>
  );
}
