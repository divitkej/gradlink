"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import HeroBackground from "./HeroBackground";
import NetworkBackground from "./NetworkBackground";
import ParticleWordmark from "./ParticleWordmark";

const EASE = [0.22, 1, 0.36, 1] as const;

/** Soft dark patch that dims the hero lines behind a piece of text. */
function DimPatch({ inset }: { inset: string }) {
  return (
    <div
      aria-hidden
      style={{
        position: "absolute",
        inset,
        zIndex: -1,
        pointerEvents: "none",
        background: "radial-gradient(ellipse at center, rgba(0,0,0,0.6) 0%, rgba(0,0,0,0.4) 45%, transparent 75%)",
      }}
    />
  );
}

export default function OpeningHero() {
  const reduce = useReducedMotion();

  // The wordmark gathers from particles and turns solid; the network
  // background fades in after that and keeps moving. The tagline and scroll cue show from the
  // first frame so the screen is never empty while the word forms.
  const section = useRef<HTMLElement>(null);
  const [bgOn, setBgOn] = useState(false);

  // Word size follows the screen width (46px on small phones, 96px max).
  const [wordSize, setWordSize] = useState(84);
  useEffect(() => {
    const calc = () =>
      setWordSize(Math.max(46, Math.min(96, Math.round(window.innerWidth * 0.17))));
    const id = setTimeout(calc, 0);
    window.addEventListener("resize", calc);
    return () => {
      clearTimeout(id);
      window.removeEventListener("resize", calc);
    };
  }, []);

  const boxH = Math.round(wordSize * 1.5);

  return (
    <section
      ref={section}
      id="top"
      style={{
        position: "relative",
        height: "100svh",
        minHeight: 560,
        width: "100%",
        overflow: "hidden",
        background: "transparent",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {/* Hero background stack · bottom-masked to dissolve into the global bg. */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 0,
          maskImage: "linear-gradient(to bottom, black 78%, transparent 100%)",
          WebkitMaskImage: "linear-gradient(to bottom, black 78%, transparent 100%)",
        }}
      >
        <HeroBackground />
        {bgOn && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 2.2, ease: EASE }}
            style={{ position: "absolute", inset: 0 }}
          >
            <NetworkBackground />
          </motion.div>
        )}
      </div>

      {/* Legibility overlay */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 1,
          pointerEvents: "none",
          background:
            "radial-gradient(ellipse 85% 75% at 50% 46%, transparent 40%, rgba(0,0,0,0.5) 78%, rgba(0,0,0,0.35) 100%)",
        }}
      />

      {/* Content */}
      <div
        style={{
          position: "relative",
          zIndex: 2,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          padding: "0 24px",
        }}
      >
        {/* Wordmark: particles fly in out of nothing, gather into the word, then it turns solid.
            Hover breaks a patch into particles; drag pushes them around. */}
        <div style={{ position: "relative", width: "min(640px, 92vw)", marginBottom: 30 }}>
          <DimPatch inset="-24px -48px" />
          <ParticleWordmark hostRef={section} fontSize={wordSize} height={boxH} onSolid={() => setBgOn(true)} />
        </div>

        {/* Tagline · two lines, readable from the first frame */}
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: EASE, delay: 0.15 }}
          style={{
            fontFamily: "var(--font-display)",
            fontSize: "clamp(16px, 2.3vw, 23px)",
            fontWeight: 700,
            letterSpacing: "0.01em",
            color: "#FFFFFF",
            textShadow: "0 1px 12px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,0.9)",
            lineHeight: 1.55,
            position: "relative",
          }}
        >
          <DimPatch inset="-28px -72px" />
          <div>Prepare students. Connect employers.</div>
          <div style={{ marginTop: 4 }}>
            <span>Track outcomes.</span>
          </div>
        </motion.div>
      </div>

      {/* Scroll cue */}
      <motion.a
        href="#hero"
        aria-label="Scroll to explore"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.6, delay: reduce ? 0 : 0.3 }}
        style={{
          position: "absolute",
          bottom: 32,
          left: "50%",
          transform: "translateX(-50%)",
          zIndex: 2,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 8,
          color: "var(--text-2)",
          textDecoration: "none",
        }}
      >
        <span style={{ fontSize: 11, letterSpacing: "0.16em", textTransform: "uppercase" }}>Scroll</span>
        <motion.span
          animate={reduce ? {} : { y: [0, 6, 0] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
          style={{ display: "inline-flex" }}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
            <path d="M9 3v11M4 9l5 5 5-5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </motion.span>
      </motion.a>
    </section>
  );
}
