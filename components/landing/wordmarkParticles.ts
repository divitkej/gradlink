/**
 * Particle wordmark engine (framework free, canvas 2D).
 *
 * The opening screen draws "GradLeap" from a few thousand particles:
 *   1. particles drift in from across the screen and gather into the word
 *   2. once settled, the word turns solid (real text, no gaps)
 *   3. the cursor breaks a small patch of the word back into particles
 *   4. press and drag (mouse, pen or finger) to push particles around;
 *      they spring back on their own
 *
 * The canvas covers its section and ignores pointer events, so buttons and
 * links under it keep working. The engine listens on the section instead.
 * The loop sleeps once everything is settled, and pauses off screen.
 */

export type WordmarkOptions = {
  /** Element the canvas covers. Pointer input is read from here. */
  host: HTMLElement;
  canvas: HTMLCanvasElement;
  /** Box the word is centred in. Its computed font family is used. */
  anchor: HTMLElement;
  /** Word size in px. A function is read again on every resize. */
  fontSize: number | (() => number);
  /** Play the gather animation. False draws the solid word at once. */
  intro?: boolean;
  /** Turn hover and drag on. Off under reduced motion. */
  interactive?: boolean;
  /** Called once when the word has turned solid. */
  onSolid?: () => void;
};

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hx: number;
  hy: number;
  /** Frames left where the spring is weak, after being dragged. */
  loose: number;
  /** Frame the particle starts heading home (intro stagger). */
  start: number;
  /** Phase for the idle drift during the intro. */
  phase: number;
  home: boolean;
};

const GAP = 3; // px between sample points
const DOT = 1.9; // particle size
const SPRING = 0.055;
const DAMPING = 0.84;
const HOVER_RADIUS = 46;
const HOVER_FORCE = 1.1;
const DRAG_RADIUS = 80;
const DRAG_GAIN = 0.55;
const FLOAT_FRAMES = 30; // drift before gathering
const STAGGER_FRAMES = 40;
const LOOSE_FRAMES = 40;
const SOLID_FADE_FRAMES = 30;

const GREY_STEPS = 12;

export function createParticleWordmark(opts: WordmarkOptions) {
  const { host, canvas, anchor } = opts;
  const ctx = canvas.getContext("2d");
  if (!ctx) return { destroy() {}, rebuild() {} };
  const c = ctx;

  let W = 0;
  let H = 0;
  let dpr = 1;
  let particles: Particle[] = [];
  /** Particles grouped by grey level so each frame sets fillStyle a few times. */
  let buckets: Particle[][] = [];
  let solidImage: HTMLCanvasElement | null = null;
  let frame = 0;
  let solidity = opts.intro === false ? 1 : 0;
  let solidFired = false;
  let raf = 0;
  let running = false;
  let visible = true;
  let destroyed = false;

  const pointer = { x: -9999, y: -9999, px: -9999, py: -9999, inside: false, down: false, id: -1 };

  /* ---------- layout and sampling ---------- */

  function build(keepPositions: boolean) {
    const rect = host.getBoundingClientRect();
    W = Math.max(1, Math.round(rect.width));
    H = Math.max(1, Math.round(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 700 ? 1.5 : 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;

    const a = anchor.getBoundingClientRect();
    const cx = a.left - rect.left + a.width / 2;
    const cy = a.top - rect.top + a.height / 2;

    // Draw the word into an offscreen canvas at 1x for sampling, and at dpr
    // for the solid render.
    const family = getComputedStyle(anchor).fontFamily || "system-ui, sans-serif";
    const size = typeof opts.fontSize === "function" ? opts.fontSize() : opts.fontSize;
    const font = `700 ${size}px ${family}`;

    const paint = (scale: number) => {
      const off = document.createElement("canvas");
      off.width = Math.round(W * scale);
      off.height = Math.round(H * scale);
      const o = off.getContext("2d");
      if (!o) return off;
      o.scale(scale, scale);
      o.font = font;
      if ("letterSpacing" in o) (o as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${-0.02 * size}px`;
      o.textBaseline = "alphabetic";
      o.textAlign = "left";
      const grad = o.measureText("Grad");
      const leap = o.measureText("Leap");
      const total = grad.width + leap.width;
      const asc = grad.actualBoundingBoxAscent;
      const desc = Math.max(grad.actualBoundingBoxDescent, leap.actualBoundingBoxDescent);
      const x0 = cx - total / 2;
      const y = cy + (asc - desc) / 2;
      o.fillStyle = "#F5F5F5";
      o.fillText("Grad", x0, y);
      const lx = x0 + grad.width;
      // Same monochrome gradient as .text-gradient on the site.
      const g = o.createLinearGradient(lx, y - asc, lx + leap.width, y + desc);
      g.addColorStop(0, "#F5F5F5");
      g.addColorStop(1, "#8C8C8C");
      o.fillStyle = g;
      o.fillText("Leap", lx, y);
      return off;
    };

    const sample = paint(1);
    solidImage = paint(dpr);
    const sctx = sample.getContext("2d");
    if (!sctx) return;
    const data = sctx.getImageData(0, 0, W, H).data;

    const old = particles;
    const next: Particle[] = [];
    buckets = Array.from({ length: GREY_STEPS }, () => []);
    let i = 0;
    for (let y = 0; y < H; y += GAP) {
      for (let x = 0; x < W; x += GAP) {
        const idx = (y * W + x) * 4;
        if (data[idx + 3] < 140) continue;
        const prev = keepPositions ? old[i] : undefined;
        const p: Particle = prev
          ? { ...prev, hx: x, hy: y }
          : {
              x: Math.random() * W,
              y: Math.random() * H,
              vx: (Math.random() - 0.5) * 1.2,
              vy: (Math.random() - 0.5) * 1.2,
              hx: x,
              hy: y,
              loose: 0,
              start: FLOAT_FRAMES + Math.random() * STAGGER_FRAMES,
              phase: Math.random() * Math.PI * 2,
              home: false,
            };
        if (opts.intro === false && !prev) {
          p.x = x;
          p.y = y;
          p.vx = 0;
          p.vy = 0;
          p.home = true;
        }
        next.push(p);
        const level = Math.min(GREY_STEPS - 1, Math.floor((data[idx] / 256) * GREY_STEPS));
        buckets[level].push(p);
        i++;
      }
    }
    particles = next;
  }

  /* ---------- simulation ---------- */

  function step(): boolean {
    frame++;
    let moving = false;
    let homeCount = 0;
    const intro = solidity < 1;

    const hover = opts.interactive !== false && pointer.inside;
    const dragVX = pointer.down ? pointer.x - pointer.px : 0;
    const dragVY = pointer.down ? pointer.y - pointer.py : 0;
    const dragging = pointer.down && (dragVX !== 0 || dragVY !== 0);
    const radius = pointer.down ? DRAG_RADIUS : HOVER_RADIUS;
    const r2 = radius * radius;

    for (const p of particles) {
      let forced = false;
      // Pointer forces
      if (hover) {
        const dx = p.x - pointer.x;
        const dy = p.y - pointer.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < r2) {
          const d = Math.sqrt(d2) || 1;
          const f = 1 - d / radius;
          forced = true;
          if (dragging) {
            p.vx += dragVX * DRAG_GAIN * f + (dx / d) * f * 0.6;
            p.vy += dragVY * DRAG_GAIN * f + (dy / d) * f * 0.6;
            p.loose = LOOSE_FRAMES;
          } else {
            p.vx += (dx / d) * f * HOVER_FORCE;
            p.vy += (dy / d) * f * HOVER_FORCE;
          }
        }
      }

      // Spring home (ramps in during the intro, weak while loose)
      let k = SPRING;
      if (frame < p.start) {
        k = 0;
        p.vx += Math.cos(frame * 0.05 + p.phase) * 0.03;
        p.vy += Math.sin(frame * 0.04 + p.phase) * 0.03;
      } else if (intro) {
        k = SPRING * Math.min(1, (frame - p.start) / 45);
      }
      if (p.loose > 0) {
        k *= 0.12;
        p.loose--;
      }
      p.vx += (p.hx - p.x) * k;
      p.vy += (p.hy - p.y) * k;
      p.vx *= DAMPING;
      p.vy *= DAMPING;
      p.x += p.vx;
      p.y += p.vy;

      const off = Math.abs(p.hx - p.x) + Math.abs(p.hy - p.y);
      const speed = Math.abs(p.vx) + Math.abs(p.vy);
      if (p.loose === 0 && speed < 0.06 && (off < 0.35 || (!forced && off < 1.5))) {
        p.x = p.hx;
        p.y = p.hy;
        p.vx = 0;
        p.vy = 0;
        p.home = true;
        homeCount++;
      } else {
        p.home = false;
        // A particle held still by a parked cursor is not "moving": the loop
        // may sleep and the frame stays as drawn.
        if (speed > 0.03 || p.loose > 0 || frame < p.start) moving = true;
      }
    }

    // Turn solid once nearly every particle has arrived.
    if (solidity < 1) {
      moving = true;
      if (homeCount > particles.length * 0.85) solidity = Math.min(1, solidity + 1 / SOLID_FADE_FRAMES);
    }
    if (solidity >= 1 && !solidFired) {
      solidFired = true;
      opts.onSolid?.();
    }

    pointer.px = pointer.x;
    pointer.py = pointer.y;
    return moving || pointer.down;
  }

  function draw() {
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);

    // Solid word, with a hole wherever a particle has left home.
    if (solidity > 0 && solidImage) {
      c.save();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = solidity;
      c.drawImage(solidImage, 0, 0);
      c.restore();
      c.globalCompositeOperation = "destination-out";
      for (const p of particles) if (!p.home) c.fillRect(p.hx - 0.5, p.hy - 0.5, GAP + 1, GAP + 1);
      c.globalCompositeOperation = "source-over";
    }

    // Particles: loose ones at full strength, settled ones fade as the word
    // turns solid.
    for (let level = 0; level < buckets.length; level++) {
      const bucket = buckets[level];
      if (!bucket.length) continue;
      const v = Math.round(((level + 0.5) / GREY_STEPS) * 255);
      c.fillStyle = `rgb(${v},${v},${v})`;
      c.globalAlpha = 1;
      for (const p of bucket) if (!p.home) c.fillRect(p.x, p.y, DOT, DOT);
      if (solidity < 1) {
        c.globalAlpha = 1 - solidity;
        for (const p of bucket) if (p.home) c.fillRect(p.x, p.y, DOT, DOT);
      }
    }
    c.globalAlpha = 1;
  }

  function loop() {
    if (destroyed) return;
    const active = step();
    draw();
    if (active && visible) raf = requestAnimationFrame(loop);
    else running = false;
  }

  function wake() {
    if (running || destroyed || !visible) return;
    running = true;
    raf = requestAnimationFrame(loop);
  }

  /* ---------- input ---------- */

  const local = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const isControl = (t: EventTarget | null) =>
    t instanceof Element && !!t.closest("a, button, input, select, textarea, [role='button']");

  function onMove(e: PointerEvent) {
    if (pointer.down && e.pointerId !== pointer.id) return;
    const { x, y } = local(e);
    const was = pointer.inside;
    if (pointer.x < -9000) {
      pointer.px = x;
      pointer.py = y;
    }
    pointer.x = x;
    pointer.y = y;
    // Touch has no hover: only react while a finger is dragging.
    pointer.inside = pointer.down || (e.pointerType !== "touch" && x >= 0 && y >= 0 && x <= W && y <= H);
    if (pointer.inside || was) wake();
  }

  function onDown(e: PointerEvent) {
    if (isControl(e.target)) return;
    // On touch, only the word itself grabs the finger, so the page still scrolls.
    if (e.pointerType === "touch" && !(e.target instanceof Node && anchor.contains(e.target))) return;
    if (e.pointerType === "mouse") e.preventDefault(); // no text selection while dragging
    pointer.down = true;
    pointer.id = e.pointerId;
    const { x, y } = local(e);
    pointer.x = pointer.px = x;
    pointer.y = pointer.py = y;
    pointer.inside = true;
    wake();
  }

  function onUp(e: PointerEvent) {
    if (e.pointerId !== pointer.id) return;
    pointer.down = false;
    pointer.id = -1;
    if (e.pointerType === "touch") pointer.inside = false;
    wake();
  }

  function onLeave() {
    if (!pointer.down) pointer.inside = false;
    wake();
  }

  /* ---------- lifecycle ---------- */

  let resizeTimer = 0;
  function onResize() {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      // Phones fire resize when the address bar slides; skip it if the
      // section itself kept its size.
      const r = host.getBoundingClientRect();
      if (Math.round(r.width) === W && Math.round(r.height) === H) return;
      build(false);
      // A resize never replays the intro.
      for (const p of particles) {
        p.x = p.hx;
        p.y = p.hy;
        p.vx = p.vy = 0;
        p.home = true;
        p.start = 0;
      }
      solidity = 1;
      draw();
    }, 150);
  }

  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) wake();
  });

  build(false);
  draw();
  if (opts.intro === false) {
    solidFired = true;
    opts.onSolid?.();
  } else {
    wake();
  }

  io.observe(host);
  window.addEventListener("resize", onResize);
  if (opts.interactive !== false) {
    window.addEventListener("pointermove", onMove, { passive: true });
    host.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    host.addEventListener("pointerleave", onLeave);
  }

  return {
    /** Re-sample the word, for example after the web font loads. */
    rebuild() {
      build(true);
      draw();
      wake();
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(resizeTimer);
      io.disconnect();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      host.removeEventListener("pointerleave", onLeave);
    },
  };
}
