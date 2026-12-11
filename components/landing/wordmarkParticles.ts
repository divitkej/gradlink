/**
 * Particle wordmark engine (framework free, canvas 2D).
 *
 * The opening screen draws "GradLeap" from a few thousand particles:
 *   1. the screen starts empty; particles fade in out of nothing and fly in
 *      through depth (from in front of the screen by default) to gather
 *      into the word
 *   2. once settled, the word turns solid (real text, no gaps)
 *   3. the cursor breaks a small patch of the word back into particles
 *   4. press and drag (mouse, pen or finger) to clear the particles right
 *      under it; the rest of the word stays put and they glide back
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
  /**
   * Where the particles fly in from during the intro: "front" starts them
   * close to the viewer (large, soft, past the screen edges) and pushes them
   * into the screen; "back" starts them far away and brings them forward.
   */
  introFrom?: "front" | "back";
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
  /** Intro flight: start point in 3D (offset from home) and progress 0..1. */
  ox: number;
  oy: number;
  oz: number;
  t: number;
  /** Frame the particle starts its flight (intro stagger). */
  start: number;
  /** Frames left where the spring is weak, after being dragged. */
  loose: number;
  /** Phase for the slight curve in each flight path. */
  phase: number;
  home: boolean;
};

const GAP = 3; // px between sample points
const DOT = 1.9; // particle size
// Spring and damping are tuned together to be close to critically damped, so a
// particle glides home without overshooting or wobbling.
const SPRING = 0.08;
const DAMPING = 0.61;
const POINTER_EASE = 0.3; // the force field follows the pointer this much per frame
const PRESS_IN = 0.14; // how fast the push builds up when a finger touches
const PRESS_OUT = 0.22; // and how fast it lets go on release
// Pointer reach is a share of the word size, so it stays local on phones too.
const HOVER_REACH = 0.42; // hover breaks a patch about this wide (x word size)
const HOVER_FORCE = 1.5;
const DRAG_REACH = 0.3; // a finger or pressed cursor clears a smaller, firmer patch
const DRAG_FORCE = 3.5;
const DRAG_CARRY = 0.1; // how much the drag direction carries particles along
const MAX_OFFSET = 0.55; // furthest a particle can be pushed from home (x word size)
const LOOSE_FRAMES = 10; // after a drag the spring eases back in over this long
const SOLID_FADE_FRAMES = 30;
// A particle nudged less than SHOW_FROM px still reads as part of the solid
// word; it fades fully into a separate dot by SHOW_FULL px. Without this, a
// light touch turns whole letters into a grid of dots in their own shape.
const SHOW_FROM = 0.8;
const SHOW_FULL = 4;

// Intro flight
const FOCAL = 600; // perspective focal length, px
const OPTICAL_SHIFT = 0.03; // share of the word's width to move it right (see build)
const EMPTY_FRAMES = 12; // the screen stays empty for a moment
const STAGGER_FRAMES = 50;
const FLIGHT_FRAMES = 96;
const MAX_SPRITE = 14; // px, biggest soft dot while close to the viewer

const GREY_STEPS = 12;

// Quadratic ease-out: gentle enough that the close-up part of the flight stays visible.
const easeOut = (t: number) => 1 - (1 - t) * (1 - t);
const smooth = (t: number) => t * t * (3 - 2 * t);

export function createParticleWordmark(opts: WordmarkOptions) {
  const { host, canvas, anchor } = opts;
  const ctx = canvas.getContext("2d");
  if (!ctx) return { destroy() {}, rebuild() {} };
  const c = ctx;
  const fromFront = opts.introFrom !== "back";

  let W = 0;
  let H = 0;
  let dpr = 1;
  let wordSize = 96;
  /** Vanishing point of the intro: the centre of the word. */
  let vpX = 0;
  let vpY = 0;
  let particles: Particle[] = [];
  /** Particles grouped by grey level so each frame sets fillStyle a few times. */
  let buckets: Particle[][] = [];
  /** One soft round dot per grey level, for particles still in flight. */
  let sprites: HTMLCanvasElement[] = [];
  let solidImage: HTMLCanvasElement | null = null;
  /**
   * For each particle, the patch of the solid word to clear while it is away
   * (x, y, w, h). It reaches into empty neighbouring cells too, because the
   * letter edges there hold pixels no particle was sampled from; without this
   * a faint outline of the letters stays behind when the particles move off.
   */
  let holes = new Float32Array(0);
  let frame = 0;
  let solidity = opts.intro === false ? 1 : 0;
  let solidFired = false;
  let raf = 0;
  let running = false;
  let visible = true;
  let destroyed = false;

  // x, y: where the pointer is. sx, sy: the eased point the forces push from.
  // presence and press ease between 0 and 1, so the push builds up gently
  // when the pointer arrives or a finger touches, and fades out on release.
  const pointer = {
    x: -9999, y: -9999, sx: -9999, sy: -9999, px: -9999, py: -9999,
    inside: false, down: false, id: -1, presence: 0, press: 0,
  };

  function makeSprites() {
    sprites = Array.from({ length: GREY_STEPS }, (_, level) => {
      const v = Math.round(((level + 0.5) / GREY_STEPS) * 255);
      const s = document.createElement("canvas");
      s.width = s.height = 32;
      const g = s.getContext("2d");
      if (g) {
        const r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
        r.addColorStop(0, `rgba(${v},${v},${v},1)`);
        r.addColorStop(0.45, `rgba(${v},${v},${v},0.55)`);
        r.addColorStop(1, `rgba(${v},${v},${v},0)`);
        g.fillStyle = r;
        g.fillRect(0, 0, 32, 32);
      }
      return s;
    });
  }

  /** A start point in 3D for one particle's flight, relative to its home. */
  function flightStart(): { ox: number; oy: number; oz: number } {
    const angle = Math.random() * Math.PI * 2;
    if (fromFront) {
      // Close to the viewer: magnified, so most begin past the screen edges.
      const spread = 0.15 + Math.random() * 0.45;
      return {
        ox: Math.cos(angle) * W * spread,
        oy: Math.sin(angle) * H * spread,
        oz: -FOCAL * (0.55 + Math.random() * 0.3),
      };
    }
    // Far away: shrunk towards the middle of the word.
    const spread = 0.4 + Math.random() * 1.2;
    return {
      ox: Math.cos(angle) * W * spread,
      oy: Math.sin(angle) * H * spread,
      oz: FOCAL * (2 + Math.random() * 3),
    };
  }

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
    vpX = cx;
    vpY = cy;

    // Draw the word into an offscreen canvas at 1x for sampling, and at dpr
    // for the solid render.
    const family = getComputedStyle(anchor).fontFamily || "system-ui, sans-serif";
    const size = typeof opts.fontSize === "function" ? opts.fontSize() : opts.fontSize;
    wordSize = size;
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
      // Optical centring: "Grad" is bright and "Leap" fades to grey, so the word's visual
      // weight sits left of its box. Nudge it right a little so it reads as centred.
      const x0 = cx - total / 2 + total * OPTICAL_SHIFT;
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
        let p: Particle;
        if (prev) {
          // Keep where it is; only its home moves. A flight in progress keeps going.
          p = { ...prev, hx: x, hy: y };
          if (prev.t >= 1) p.home = false;
        } else if (opts.intro === false) {
          p = { x, y, vx: 0, vy: 0, hx: x, hy: y, ox: 0, oy: 0, oz: 0, t: 1, start: 0, loose: 0, phase: 0, home: true };
        } else {
          p = {
            x,
            y,
            vx: 0,
            vy: 0,
            hx: x,
            hy: y,
            ...flightStart(),
            t: 0,
            start: frame + EMPTY_FRAMES + Math.random() * STAGGER_FRAMES,
            loose: 0,
            phase: Math.random() * Math.PI * 2,
            home: false,
          };
        }
        next.push(p);
        const level = Math.min(GREY_STEPS - 1, Math.floor((data[idx] / 256) * GREY_STEPS));
        buckets[level].push(p);
        i++;
      }
    }
    particles = next;

    const cols = Math.ceil(W / GAP);
    const rows = Math.ceil(H / GAP);
    const filled = new Uint8Array(cols * rows);
    for (const q of next) filled[(q.hy / GAP) * cols + q.hx / GAP] = 1;
    const empty = (c: number, r: number) => c < 0 || r < 0 || c >= cols || r >= rows || !filled[r * cols + c];
    holes = new Float32Array(next.length * 4);
    next.forEach((q, n) => {
      const c = q.hx / GAP;
      const r = q.hy / GAP;
      const left = empty(c - 1, r) ? GAP : 0.5;
      const right = empty(c + 1, r) ? GAP : 0.5;
      const up = empty(c, r - 1) ? GAP : 0.5;
      const down = empty(c, r + 1) ? GAP : 0.5;
      holes[n * 4] = q.hx - left;
      holes[n * 4 + 1] = q.hy - up;
      holes[n * 4 + 2] = GAP + left + right;
      holes[n * 4 + 3] = GAP + up + down;
    });
  }

  /* ---------- simulation ---------- */

  function step(): boolean {
    frame++;
    let moving = false;
    let homeCount = 0;

    const interactive = opts.interactive !== false;
    const ease = (from: number, to: number) => from + (to - from) * (to > from ? PRESS_IN : PRESS_OUT);
    pointer.presence = ease(pointer.presence, interactive && pointer.inside ? 1 : 0);
    pointer.press = ease(pointer.press, pointer.down ? 1 : 0);
    if (pointer.presence < 0.005) pointer.presence = 0;
    if (pointer.press < 0.005) pointer.press = 0;
    const hover = pointer.presence > 0;
    const presence = smooth(pointer.presence);
    const press = smooth(pointer.press);
    // Ease the force field toward the pointer, so a quick flick sweeps through
    // the word smoothly instead of jumping between pointer events.
    pointer.sx += (pointer.x - pointer.sx) * POINTER_EASE;
    pointer.sy += (pointer.y - pointer.sy) * POINTER_EASE;
    const dragVX = pointer.down ? pointer.sx - pointer.px : 0;
    const dragVY = pointer.down ? pointer.sy - pointer.py : 0;
    const dragging = pointer.down && (dragVX !== 0 || dragVY !== 0);
    const radius = wordSize * (HOVER_REACH + (DRAG_REACH - HOVER_REACH) * press);
    const r2 = radius * radius;
    const maxOff = wordSize * MAX_OFFSET;

    for (const p of particles) {
      // Intro flight: an eased path from its 3D start point to home.
      if (p.t < 1) {
        moving = true;
        if (frame >= p.start) {
          p.t = Math.min(1, (frame - p.start) / FLIGHT_FRAMES);
          if (p.t >= 1) {
            p.x = p.hx;
            p.y = p.hy;
            p.vx = p.vy = 0;
          }
        }
        continue;
      }

      let forced = false;
      // Pointer forces
      if (hover) {
        const dx = p.x - pointer.sx;
        const dy = p.y - pointer.sy;
        const d2 = dx * dx + dy * dy;
        if (d2 < r2) {
          const d = Math.sqrt(d2) || 1;
          // Soft edge: full strength in the middle, fading to nothing at the rim.
          const f = smooth(1 - d / radius) * presence;
          forced = true;
          // Push out from under the pointer, blending from the soft hover push
          // to the firmer drag push as the press builds up. Only a little carry
          // in the drag direction, so the rest of the word stays where it is.
          const push = HOVER_FORCE + (DRAG_FORCE - HOVER_FORCE) * press;
          // Turn each particle's push a little to one side (its own fixed
          // amount), so particles straight ahead of a moving finger scatter
          // instead of lining up into a streak along its path.
          const tw = Math.sin(p.phase) * 0.4;
          const ux = dx / d - (dy / d) * tw;
          const uy = dy / d + (dx / d) * tw;
          p.vx += ux * f * push + (dragging ? dragVX * DRAG_CARRY * f * press : 0);
          p.vy += uy * f * push + (dragging ? dragVY * DRAG_CARRY * f * press : 0);
          if (pointer.down) p.loose = LOOSE_FRAMES;
        }
      }

      // Spring home. Right after a drag it is weak and eases back to full,
      // so particles drift home instead of snapping back.
      let k = SPRING;
      if (p.loose > 0) {
        k *= 1 - 0.5 * smooth(p.loose / LOOSE_FRAMES);
        p.loose--;
      }
      p.vx += (p.hx - p.x) * k;
      p.vy += (p.hy - p.y) * k;
      p.vx *= DAMPING;
      p.vy *= DAMPING;
      p.x += p.vx;
      p.y += p.vy;

      // Never let a particle be swept far from its place in the word: past
      // the limit an extra pull eases it back rather than stopping it dead.
      const ex = p.x - p.hx;
      const ey = p.y - p.hy;
      const e2 = ex * ex + ey * ey;
      if (e2 > maxOff * maxOff) {
        const over = 1 - maxOff / Math.sqrt(e2);
        p.vx -= ex * over * 0.25;
        p.vy -= ey * over * 0.25;
      }

      const off = Math.abs(p.hx - p.x) + Math.abs(p.hy - p.y);
      const speed = Math.abs(p.vx) + Math.abs(p.vy);
      if (p.loose === 0 && speed < 0.06 && (off < 0.35 || (!forced && off < 0.8))) {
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
        if (speed > 0.03 || p.loose > 0) moving = true;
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

    pointer.px = pointer.sx;
    pointer.py = pointer.sy;
    const easing = Math.abs(pointer.x - pointer.sx) + Math.abs(pointer.y - pointer.sy) > 0.5;
    const ramping = pointer.presence > 0 && pointer.presence < 1 - 0.005;
    const pressing = pointer.press > 0 && pointer.press < 1 - 0.005;
    return moving || pointer.down || ramping || pressing || (hover && easing);
  }

  /** Draw one particle that is still flying in, with perspective. */
  function drawFlying(p: Particle, level: number) {
    if (frame < p.start) return; // not born yet: the screen stays empty
    const e = easeOut(p.t);
    const rest = 1 - e;
    // A slight curve so the paths don't look ruled.
    const curve = Math.sin(p.t * Math.PI) * 18;
    const wx = p.hx + p.ox * rest + Math.cos(p.phase) * curve;
    const wy = p.hy + p.oy * rest + Math.sin(p.phase) * curve;
    const wz = p.oz * rest;
    const scale = FOCAL / (FOCAL + wz);
    const sx = vpX + (wx - vpX) * scale;
    const sy = vpY + (wy - vpY) * scale;
    if (sx < -MAX_SPRITE || sy < -MAX_SPRITE || sx > W + MAX_SPRITE || sy > H + MAX_SPRITE) return;
    // Fade in out of nothing; dots very close to the viewer stay faint.
    let alpha = smooth(Math.min(1, p.t / 0.2));
    if (scale > 1) alpha *= Math.min(1, 1.8 / scale);
    const size = Math.min(MAX_SPRITE, Math.max(DOT, DOT * scale * 1.6));
    c.globalAlpha = alpha;
    if (size <= DOT * 1.2) {
      c.fillRect(sx, sy, DOT, DOT);
    } else {
      c.drawImage(sprites[level], sx - size / 2, sy - size / 2, size, size);
    }
  }

  /** How far a particle shows as its own dot rather than part of the word, 0..1. */
  function shown(p: Particle, full = SHOW_FULL) {
    const off = Math.abs(p.x - p.hx) + Math.abs(p.y - p.hy);
    if (off <= SHOW_FROM) return 0;
    if (off >= full) return 1;
    return smooth((off - SHOW_FROM) / (full - SHOW_FROM));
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
      for (let n = 0; n < particles.length; n++) {
        const p = particles[n];
        if (p.home) continue;
        // The word clears a little more slowly than the dot appears, so a
        // particle moving off never leaves a darker square behind it.
        const a = shown(p, SHOW_FULL * 1.6);
        if (a <= 0) continue;
        c.globalAlpha = a;
        const h = n * 4;
        c.fillRect(holes[h], holes[h + 1], holes[h + 2], holes[h + 3]);
      }
      c.globalAlpha = 1;
      c.globalCompositeOperation = "source-over";
    }

    // Particles: flying ones with depth, loose ones at full strength, settled
    // ones fade as the word turns solid.
    for (let level = 0; level < buckets.length; level++) {
      const bucket = buckets[level];
      if (!bucket.length) continue;
      const v = Math.round(((level + 0.5) / GREY_STEPS) * 255);
      c.fillStyle = `rgb(${v},${v},${v})`;
      for (const p of bucket) {
        if (p.t < 1) {
          drawFlying(p, level);
        } else if (!p.home) {
          const a = Math.max(shown(p), 1 - solidity);
          if (a <= 0) continue;
          c.globalAlpha = a;
          c.fillRect(p.x, p.y, DOT, DOT);
        } else if (solidity < 1) {
          c.globalAlpha = 1 - solidity;
          c.fillRect(p.x, p.y, DOT, DOT);
        }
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
    pointer.x = x;
    pointer.y = y;
    // Touch has no hover: only react while a finger is dragging.
    pointer.inside = pointer.down || (e.pointerType !== "touch" && x >= 0 && y >= 0 && x <= W && y <= H);
    // Coming in from outside, the forces start where the pointer is.
    if (pointer.inside && !was) {
      pointer.sx = pointer.px = x;
      pointer.sy = pointer.py = y;
    }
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
    if (!pointer.inside) {
      pointer.sx = pointer.px = x;
      pointer.sy = pointer.py = y;
    }
    pointer.x = x;
    pointer.y = y;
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
        p.t = 1;
        p.home = true;
      }
      solidity = 1;
      draw();
    }, 150);
  }

  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) wake();
  });

  makeSprites();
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
