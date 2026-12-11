/**
 * networkField · the moving network behind the opening hero.
 *
 * Framework-free Canvas 2D engine, wrapped by NetworkBackground.tsx.
 *  - Small dots stand for students, ringed nodes for employers. Both drift
 *    slowly and link up with a thin line whenever two come close.
 *  - Now and then a light travels along a link into a ringed node, and the
 *    ring brightens when it arrives: one connection made at a time.
 *  - An oval around the wordmark and tagline stays quiet (nodes and lines
 *    fade there) so the word stays the focus.
 *  - The pointer gently gathers nearby nodes and brightens their lines.
 *  - Monochrome only, in the site's greys.
 * The loop pauses off screen and when the tab is hidden. With reduced motion
 * it draws one still frame and never animates.
 */

export type NetworkField = { destroy: () => void };

type Node = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Small offset toward the pointer, eased so nodes never jump. */
  ox: number;
  oy: number;
  r: number;
  hub: boolean;
  /** 0 to 1: how bright a ring is after a light arrives; fades on its own. */
  flash: number;
};

type Pulse = { from: number; to: number; t: number; dur: number };

const DOT = "245,245,245"; // --text
const LINE = "163,163,163"; // --text-2
const RING = "140,140,140"; // end of the Leap gradient

const HUB_SHARE = 0.12;
const MAX_PULSES = 3;
const POINTER_REACH = 170;
const POINTER_PULL = 0.18; // share of the gap closed, at most, before easing
const OFFSET_EASE = 0.06;
const LINE_BUCKETS = 8;

/** Seeded random so the still frame and recordings come out the same each time. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

export function createNetworkField(
  canvas: HTMLCanvasElement,
  opts: { reduceMotion?: boolean; seed?: number } = {},
): NetworkField {
  const ctx = canvas.getContext("2d");
  if (!ctx) return { destroy: () => {} };
  const reduce = !!opts.reduceMotion;
  const rand = seeded(opts.seed ?? 7);

  let w = 0;
  let h = 0;
  let dpr = 1;
  let link = 150;
  let nodes: Node[] = [];
  let pulses: Pulse[] = [];
  let nextPulse = 0.6;
  let elapsed = 0;

  const pointer = { x: 0, y: 0, inside: false, presence: 0 };

  const makeNode = (x: number, y: number): Node => {
    const hub = rand() < HUB_SHARE;
    const speed = (hub ? 4 : 7) + rand() * 5; // px per second
    const a = rand() * Math.PI * 2;
    return {
      x,
      y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      ox: 0,
      oy: 0,
      r: hub ? 4 : 1.1 + rand() * 1,
      hub,
      flash: 0,
    };
  };

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const nw = Math.max(1, Math.round(rect.width));
    const nh = Math.max(1, Math.round(rect.height));
    const phone = nw < 768;
    dpr = Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 2);
    canvas.width = Math.round(nw * dpr);
    canvas.height = Math.round(nh * dpr);
    link = Math.max(120, Math.min(190, nw * 0.135));

    // About one node per 5,000 square px on a laptop (~185), a little denser
    // on a phone (~75) so the narrow screen still reads as a network.
    const want = Math.max(50, Math.min(200, Math.round((nw * nh) / (phone ? 4500 : 5000))));
    if (nodes.length && w && h) {
      const sx = nw / w;
      const sy = nh / h;
      for (const n of nodes) {
        n.x *= sx;
        n.y *= sy;
      }
    }
    while (nodes.length < want) nodes.push(makeNode(rand() * nw, rand() * nh));
    if (nodes.length > want) nodes.length = want;
    // Every screen keeps at least two ringed nodes for the lights to reach.
    let hubs = nodes.filter((n) => n.hub).length;
    for (let i = 0; hubs < 2 && i < nodes.length; i += 5) {
      if (!nodes[i].hub) {
        nodes[i].hub = true;
        nodes[i].r = 4;
        hubs++;
      }
    }
    pulses = pulses.filter((p) => p.from < nodes.length && p.to < nodes.length);
    w = nw;
    h = nh;
  };

  /** 0.16 inside the oval around the word and tagline, 1 well outside it. */
  const quiet = (x: number, y: number) => {
    const rx = Math.min(480, w * 0.46);
    const ry = Math.min(230, h * 0.3);
    const dx = (x - w / 2) / rx;
    const dy = (y - h * 0.47) / ry;
    return 0.16 + 0.84 * smooth(0.7, 1.35, Math.sqrt(dx * dx + dy * dy));
  };

  const spawnPulse = () => {
    if (pulses.length >= MAX_PULSES) return;
    // Pick a ringed node away from the word, then a linked dot to start from.
    const start = Math.floor(rand() * nodes.length);
    for (let k = 0; k < nodes.length; k++) {
      const hi = (start + k) % nodes.length;
      const hub = nodes[hi];
      if (!hub.hub || quiet(hub.x, hub.y) < 0.6) continue;
      let best = -1;
      let bestD = Infinity;
      for (let j = 0; j < nodes.length; j++) {
        if (j === hi || nodes[j].hub) continue;
        const d = Math.hypot(nodes[j].x - hub.x, nodes[j].y - hub.y);
        if (d < link * 0.95 && d > link * 0.3 && d < bestD && !pulses.some((p) => p.from === j)) {
          best = j;
          bestD = d;
        }
      }
      if (best >= 0) {
        pulses.push({ from: best, to: hi, t: 0, dur: 0.9 + bestD / 220 });
        return;
      }
    }
  };

  const step = (dt: number) => {
    elapsed += dt;
    pointer.presence += ((pointer.inside ? 1 : 0) - pointer.presence) * Math.min(1, dt * 4);
    const margin = 40;
    for (const n of nodes) {
      n.x += n.vx * dt;
      n.y += n.vy * dt;
      // Wrap round the edges, out of sight, so nothing bounces.
      if (n.x < -margin) n.x += w + margin * 2;
      else if (n.x > w + margin) n.x -= w + margin * 2;
      if (n.y < -margin) n.y += h + margin * 2;
      else if (n.y > h + margin) n.y -= h + margin * 2;

      let tx = 0;
      let ty = 0;
      if (pointer.presence > 0.01) {
        const dx = pointer.x - n.x;
        const dy = pointer.y - n.y;
        const d = Math.hypot(dx, dy);
        if (d < POINTER_REACH) {
          const k = smooth(0, 1, 1 - d / POINTER_REACH) * POINTER_PULL * pointer.presence;
          tx = dx * k;
          ty = dy * k;
        }
      }
      const ease = 1 - Math.pow(1 - OFFSET_EASE, dt * 60);
      n.ox += (tx - n.ox) * ease;
      n.oy += (ty - n.oy) * ease;
      n.flash = Math.max(0, n.flash - dt * 0.9);
    }

    nextPulse -= dt;
    if (nextPulse <= 0) {
      spawnPulse();
      nextPulse = 1.1 + rand() * 1.4;
    }
    for (const p of pulses) {
      p.t += dt / p.dur;
      if (p.t >= 1) nodes[p.to].flash = 1;
    }
    pulses = pulses.filter((p) => p.t < 1);
  };

  const paths: Path2D[] = [];
  const draw = () => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const px = (n: Node) => n.x + n.ox;
    const py = (n: Node) => n.y + n.oy;
    const fade = nodes.map((n) => quiet(px(n), py(n)));

    // Lines, grouped by brightness so each group is one stroke call.
    for (let b = 0; b < LINE_BUCKETS; b++) paths[b] = new Path2D();
    const near = POINTER_REACH * 1.1;
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      const ax = px(a);
      const ay = py(a);
      for (let j = i + 1; j < nodes.length; j++) {
        const c = nodes[j];
        const cx = px(c);
        const cy = py(c);
        const dx = ax - cx;
        const dy = ay - cy;
        if (dx > link || dx < -link || dy > link || dy < -link) continue;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d >= link) continue;
        let alpha = Math.pow(1 - d / link, 1.4) * Math.min(fade[i], fade[j]);
        if (pointer.presence > 0.01) {
          const pd = Math.hypot((ax + cx) / 2 - pointer.x, (ay + cy) / 2 - pointer.y);
          if (pd < near) alpha *= 1 + 1.3 * pointer.presence * smooth(0, 1, 1 - pd / near);
        }
        const bucket = Math.min(LINE_BUCKETS - 1, Math.floor(alpha * LINE_BUCKETS));
        if (bucket <= 0 && alpha < 0.04) continue;
        paths[bucket].moveTo(ax, ay);
        paths[bucket].lineTo(cx, cy);
      }
    }
    ctx.lineWidth = 1;
    for (let b = 0; b < LINE_BUCKETS; b++) {
      ctx.strokeStyle = `rgba(${LINE},${(0.11 + (b / LINE_BUCKETS) * 0.52).toFixed(3)})`;
      ctx.stroke(paths[b]);
    }

    // Lights travelling along a link, with a short tail behind them.
    for (const p of pulses) {
      const a = nodes[p.from];
      const c = nodes[p.to];
      const ax = px(a);
      const ay = py(a);
      const cx = px(c);
      const cy = py(c);
      const e = p.t < 0.5 ? 2 * p.t * p.t : 1 - Math.pow(-2 * p.t + 2, 2) / 2;
      const x = ax + (cx - ax) * e;
      const y = ay + (cy - ay) * e;
      const tail = Math.max(0, e - 0.16);
      const tx = ax + (cx - ax) * tail;
      const ty = ay + (cy - ay) * tail;
      const f = Math.min(fade[p.from], fade[p.to]);
      const grad = ctx.createLinearGradient(tx, ty, x, y);
      grad.addColorStop(0, `rgba(${DOT},0)`);
      grad.addColorStop(1, `rgba(${DOT},${(0.55 * f).toFixed(3)})`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.fillStyle = `rgba(${DOT},${(0.9 * f).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Student dots in one fill per brightness step; employer rings on their own.
    ctx.lineWidth = 1;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const x = px(n);
      const y = py(n);
      const f = fade[i];
      if (n.hub) {
        const glow = n.flash * n.flash;
        ctx.strokeStyle = `rgba(${RING},${((0.82 + 0.18 * glow) * f).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, n.r + glow * 1.5, 0, Math.PI * 2);
        ctx.stroke();
        if (glow > 0.01) {
          ctx.strokeStyle = `rgba(${DOT},${(0.22 * glow * f).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(x, y, n.r + 3 + (1 - n.flash) * 6, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = `rgba(${DOT},${(0.95 * f).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, 1.1, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(${DOT},${(0.9 * f).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, n.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  // Loop: runs only while on screen and the tab is visible.
  let raf = 0;
  let last = 0;
  let onScreen = true;
  const frame = (now: number) => {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    step(dt);
    draw();
    raf = requestAnimationFrame(frame);
  };
  const sync = () => {
    const run = !reduce && onScreen && document.visibilityState === "visible";
    if (run && !raf) {
      last = 0;
      raf = requestAnimationFrame(frame);
    } else if (!run && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };

  const onMove = (e: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    pointer.inside = x >= 0 && y >= 0 && x <= rect.width && y <= rect.height;
    pointer.x = x;
    pointer.y = y;
  };
  const onLeave = () => {
    pointer.inside = false;
  };
  // A lifted finger leaves the network, so nodes drift back on their own.
  const onUp = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") pointer.inside = false;
  };

  resize();
  if (reduce) {
    // A still frame: the network as it looks a few seconds in, no lights.
    for (let i = 0; i < 180; i++) step(1 / 60);
    pulses = [];
    for (const n of nodes) n.flash = 0;
    draw();
  }

  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => {
    resize();
    if (reduce || !raf) draw();
  }) : null;
  ro?.observe(canvas);
  const io = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    sync();
  }) : null;
  io?.observe(canvas);
  document.addEventListener("visibilitychange", sync);
  if (!reduce) {
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onMove, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });
    window.addEventListener("pointercancel", onUp, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    window.addEventListener("blur", onLeave);
  }
  sync();

  return {
    destroy: () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      ro?.disconnect();
      io?.disconnect();
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      document.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("blur", onLeave);
    },
  };
}
