"use client";

import { useRef } from "react";
import { gsap, useGSAP, MOTION_OK } from "../anim/scroll";

/**
 * A quiet full-bleed band: a deliberate breathing moment that links the
 * sections around it. The headline reads itself as you scroll: each word
 * starts dim and brightens in turn, tied to the scroll position, so it goes
 * at the reader's pace and runs back if they scroll up. With reduced motion
 * the words are simply shown.
 */
export default function StatementBand({
  text,
  eyebrow,
}: {
  text: string;
  eyebrow?: string;
}) {
  const heading = useRef<HTMLHeadingElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        gsap.fromTo(
          ".band-word",
          { opacity: 0.15 },
          {
            opacity: 1,
            ease: "none",
            stagger: 0.5,
            scrollTrigger: { trigger: heading.current, start: "top 85%", end: "bottom 45%", scrub: 0.6 },
          }
        );
      });
      return () => mm.revert();
    },
    { scope: heading }
  );

  return (
    <section
      style={{
        padding: "clamp(72px, 12vw, 140px) 24px",
        textAlign: "center",
        position: "relative",
      }}
    >
      <div style={{ maxWidth: 1000, margin: "0 auto" }}>
        {eyebrow && (
          <div
            style={{
              fontSize: 12,
              fontWeight: 600,
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              color: "var(--text-muted)",
              marginBottom: 24,
            }}
          >
            {eyebrow}
          </div>
        )}
        <h2
          ref={heading}
          style={{
            fontSize: "clamp(28px, 5vw, 60px)",
            fontWeight: 700,
            lineHeight: 1.1,
            letterSpacing: "-0.02em",
            color: "var(--text)",
          }}
        >
          {text.split(" ").map((word, i) => (
            <span key={i}>
              {i > 0 && " "}
              <span className="band-word">{word}</span>
            </span>
          ))}
        </h2>
      </div>
    </section>
  );
}
