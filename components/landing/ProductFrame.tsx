"use client";

import { useRef, type ReactNode } from "react";
import { gsap, useGSAP, MOTION_OK } from "../anim/scroll";

/**
 * ProductFrame · centred title above a framed product card.
 * Transparent (shares the global GradLeapBackground). The card rises and
 * grows to full size in step with the scroll as it comes up the screen, and
 * runs back if you scroll up. Only position and scale move: fading the card
 * would switch off its backdrop blur until the fade ends.
 */
export function ProductFrame({
  titleComponent,
  children,
}: {
  titleComponent: ReactNode;
  children: ReactNode;
}) {
  const card = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        gsap.fromTo(
          card.current,
          { y: 80, scale: 0.92 },
          { y: 0, scale: 1, ease: "none", scrollTrigger: { trigger: card.current, start: "top bottom", end: "top 40%", scrub: 0.6 } }
        );
      });
      return () => mm.revert();
    },
    { scope: card }
  );

  return (
    <div
      style={{
        position: "relative",
        padding: "40px 20px 0",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
      }}
    >
      <div style={{ maxWidth: 900, textAlign: "center", marginBottom: 28 }}>{titleComponent}</div>

      <div ref={card} style={{ width: "100%", maxWidth: 1100, transformOrigin: "center top" }}>
        <div
          style={{
            borderRadius: "var(--r-xl)",
            border: "1px solid var(--border-strong)",
            background: "linear-gradient(160deg, rgba(30,30,30,0.82), rgba(22,22,22,0.72))",
            backdropFilter: "blur(18px)",
            WebkitBackdropFilter: "blur(18px)",
            boxShadow:
              "0 40px 120px rgba(0,0,0,0.55), 0 0 0 1px rgba(255,255,255,0.12)",
            padding: "clamp(16px, 2.4vw, 28px)",
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
