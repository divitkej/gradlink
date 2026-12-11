"use client";

import { useEffect, useRef } from "react";
import { createNetworkField } from "./networkField";

/**
 * NetworkBackground · the moving network of students and employers behind
 * the opening hero (see networkField.ts). Decorative only: aria-hidden and
 * pointer-events none, so it never blocks the word or the links above it.
 */
export default function NetworkBackground() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!canvas.current) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const field = createNetworkField(canvas.current, { reduceMotion });
    return () => field.destroy();
  }, []);

  return (
    <canvas
      ref={canvas}
      aria-hidden
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
    />
  );
}
