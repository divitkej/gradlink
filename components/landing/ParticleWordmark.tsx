"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { createParticleWordmark } from "./wordmarkParticles";

/**
 * ParticleWordmark · the "GradLeap" word on the opening screen.
 *
 * The screen starts empty; particles fade in out of nothing and fly in
 * through depth (from in front of the screen unless `introFrom` says
 * "back") to gather into the word, which then turns solid.
 * Hovering breaks a small patch back into particles; pressing and dragging
 * pushes them around (a finger on the word does the same on phones).
 * With reduced motion the solid word shows at once and does not react.
 *
 * Renders the box the word sits in, and puts the canvas over the whole
 * `host` section so particles can travel across it. The canvas ignores
 * pointer events, so buttons and links underneath still work.
 */
export default function ParticleWordmark({
  hostRef,
  fontSize,
  height,
  introFrom = "front",
  onSolid,
}: {
  hostRef: RefObject<HTMLElement | null>;
  fontSize: number;
  height: number;
  /** Where the intro particles fly in from: near the viewer, or far behind the screen. */
  introFrom?: "front" | "back";
  /** Called once the word has turned solid (or at once with reduced motion). */
  onSolid?: () => void;
}) {
  const anchor = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const engineRef = useRef<ReturnType<typeof createParticleWordmark> | null>(null);

  // Latest values for the engine without restarting it (a restart replays the intro).
  const sizeRef = useRef(fontSize);
  const solidRef = useRef(onSolid);
  const fromRef = useRef(introFrom);
  useEffect(() => {
    sizeRef.current = fontSize;
    solidRef.current = onSolid;
    fromRef.current = introFrom;
  });

  useEffect(() => {
    const id = setTimeout(() => setHost(hostRef.current), 0);
    return () => clearTimeout(id);
  }, [hostRef]);

  useEffect(() => {
    if (!host || !canvas.current || !anchor.current) return;
    const a = anchor.current;
    const c = canvas.current;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let cancelled = false;

    // Sample the word in the real brand font, but never wait long for it.
    const family = getComputedStyle(a).fontFamily;
    const fontReady = document.fonts
      ? Promise.race([
          document.fonts.load(`700 ${sizeRef.current}px ${family}`),
          new Promise((r) => setTimeout(r, 1200)),
        ]).catch(() => undefined)
      : Promise.resolve();

    fontReady.then(() => {
      if (cancelled) return;
      const engine = createParticleWordmark({
        host,
        canvas: c,
        anchor: a,
        fontSize: () => sizeRef.current,
        intro: !reduce,
        introFrom: fromRef.current,
        interactive: !reduce,
        onSolid: () => solidRef.current?.(),
      });
      engineRef.current = engine;
      // If the font arrived after the timeout, redraw the word in it.
      document.fonts?.ready.then(() => !cancelled && engine.rebuild());
    });

    return () => {
      cancelled = true;
      engineRef.current?.destroy();
      engineRef.current = null;
    };
  }, [host]);

  // A new size moves the particles' homes without replaying the intro.
  useEffect(() => {
    engineRef.current?.rebuild();
  }, [fontSize, height]);

  return (
    <>
      <div
        ref={anchor}
        style={{
          position: "relative",
          width: "100%",
          height,
          fontFamily: "var(--font-display)",
          // A finger on the word drags particles instead of scrolling the page.
          touchAction: "none",
          cursor: "grab",
        }}
      >
        <span className="sr-only">GradLeap</span>
      </div>
      {host &&
        createPortal(
          <canvas
            ref={canvas}
            aria-hidden
            style={{ position: "absolute", inset: 0, zIndex: 3, pointerEvents: "none", display: "block" }}
          />,
          host
        )}
    </>
  );
}
