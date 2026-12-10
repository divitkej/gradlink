"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

// Registered once for the whole app. Scroll-linked landing animations import
// gsap, ScrollTrigger and useGSAP from here so the plugins are always in place.
gsap.registerPlugin(ScrollTrigger, useGSAP);

/** Media query for scroll-linked motion: skipped when the viewer asks for reduced motion. */
export const MOTION_OK = "(prefers-reduced-motion: no-preference)";

export { gsap, ScrollTrigger, useGSAP };
