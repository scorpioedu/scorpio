"use client";

import { useEffect, useRef } from "react";

/**
 * The auth pages' field lines on one canvas. The lines are drawn once (and again only on
 * resize, theme switch, or active pointer deflection), so idle frames paint just the soft
 * pulses running along them. Pauses when hidden or off screen; reduced motion gets still lines.
 */

const VIEW_W = 540;
const VIEW_H = 800;
const COUNT = 44;
const SAMPLES = 160;
const FADE_IN_MS = 1400;
const STAGGER_MS = 18;
// Smooth Gaussian radial-ripple parameters (C^∞ everywhere, zero singularity at r = 0).
const RIPPLE_SIGMA = 72;
const RIPPLE_CUTOFF = 210;
const RIPPLE_AMP = 0.22; // peak displacement ≈ 0.6065 * 72 * 0.22 ≈ 9.6px

type Pt = [number, number];

function bezier(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return [
    a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0],
    a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1],
  ];
}

/** Points spaced evenly by length, so a pulse moves at a steady speed along its line. */
function evenPoints(p0: Pt, p1: Pt, p2: Pt, p3: Pt): Pt[] {
  const raw: Pt[] = [];
  const lengths = [0];
  for (let i = 0; i <= 400; i++) {
    raw.push(bezier(p0, p1, p2, p3, i / 400));
    if (i > 0) {
      const [x0, y0] = raw[i - 1];
      const [x1, y1] = raw[i];
      lengths.push(lengths[i - 1] + Math.hypot(x1 - x0, y1 - y0));
    }
  }
  const total = lengths[lengths.length - 1];
  const out: Pt[] = [];
  let j = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const target = (i / (SAMPLES - 1)) * total;
    while (j < lengths.length - 2 && lengths[j + 1] < target) j++;
    const span = lengths[j + 1] - lengths[j] || 1;
    const f = (target - lengths[j]) / span;
    out.push([
      raw[j][0] + (raw[j + 1][0] - raw[j][0]) * f,
      raw[j][1] + (raw[j + 1][1] - raw[j][1]) * f,
    ]);
  }
  return out;
}

const LINES = Array.from({ length: COUNT }, (_, i) => {
  const t = i / (COUNT - 1);
  const y0 = 420 + t * 150;
  const bend = 60 + t * 170;
  return {
    points: evenPoints(
      [-20, y0 - 190 + t * 40],
      [180, y0 - 150 - bend * 0.2],
      [360, y0 - 70],
      [560, y0 + bend],
    ),
    // Brightest near the focal line, fading out the far ones.
    alpha: 0.14 + (1 - Math.abs(t - 0.35)) * 0.5,
  };
});

// A few lines carry a pulse; fixed timings so it looks the same on every visit.
const PULSES = LINES.filter((_, i) => i % 7 === 3).map((line, k) => ({
  points: line.points,
  duration: 6500 + ((k * 3) % 4) * 1100,
  delay: 500 + k * 1300,
}));

const PULSE_LENGTH = 0.22; // share of the line a pulse covers
const PULSE_POINTS = 24;

/** The colour as "r, g, b", so it can take any alpha in a gradient stop. */
function rgbOf(color: string): string {
  const probe = document.createElement("canvas").getContext("2d");
  if (!probe) return "139, 92, 246";
  probe.fillStyle = color;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
  return `${r}, ${g}, ${b}`;
}

export function FieldLines({ flip }: { flip: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let color = getComputedStyle(canvas).color;
    let rgb = rgbOf(color);
    const base = document.createElement("canvas");
    const baseCtx = base.getContext("2d");
    if (!baseCtx) return;

    let w = 0;
    let h = 0;
    let dpr = 1;
    let toScreen: (p: Pt) => Pt = (p) => p;
    let frame = 0;
    let visible = true;
    const start = performance.now();
    let prevNow = start;

    // Pointer state for smooth ripple deflection (CSS pixels in canvas space).
    const pointer = {
      x: 0,
      y: 0,
      targetX: 0,
      targetY: 0,
      strength: 0,
      targetStrength: 0,
    };

    const twoSigmaSq = 2 * RIPPLE_SIGMA * RIPPLE_SIGMA;
    const cutoffSq = RIPPLE_CUTOFF * RIPPLE_CUTOFF;

    const deflect = ([x, y]: Pt, now: number): Pt => {
      if (pointer.strength <= 0.0005) return [x, y];
      const dx = x - pointer.x;
      const dy = y - pointer.y;
      const rSq = dx * dx + dy * dy;
      if (rSq >= cutoffSq) return [x, y];
      const env = Math.exp(-rSq / twoSigmaSq);
      const wave = 1 + 0.16 * Math.sin(Math.sqrt(rSq) * 0.038 - now * 0.0032);
      const s = pointer.strength * RIPPLE_AMP * env * wave;
      return [x + dx * s, y + dy * s];
    };

    const drawLines = (target: CanvasRenderingContext2D, now: number) => {
      target.clearRect(0, 0, w, h);
      target.strokeStyle = color;
      target.lineWidth = 0.8 * Math.max(w / VIEW_W, h / VIEW_H);
      LINES.forEach((line, i) => {
        const appear = still
          ? 1
          : Math.min(1, Math.max(0, (now - start - i * STAGGER_MS) / FADE_IN_MS));
        if (appear <= 0) return;
        // Ease out so lines settle in rather than snap.
        target.globalAlpha = line.alpha * (1 - (1 - appear) ** 3);
        target.beginPath();
        line.points.forEach((p, j) => {
          const [x, y] = deflect(toScreen(p), now);
          if (j === 0) target.moveTo(x, y);
          else target.lineTo(x, y);
        });
        target.stroke();
      });
      target.globalAlpha = 1;
    };

    const pointAt = (points: Pt[], at: number, now: number): Pt => {
      const f = Math.min(1, Math.max(0, at)) * (points.length - 1);
      const i = Math.floor(f);
      const a = points[i];
      const b = points[Math.min(i + 1, points.length - 1)];
      return deflect(
        toScreen([a[0] + (b[0] - a[0]) * (f - i), a[1] + (b[1] - a[1]) * (f - i)]),
        now,
      );
    };

    const drawPulses = (now: number) => {
      const scale = Math.max(w / VIEW_W, h / VIEW_H);
      ctx.lineCap = "butt";
      ctx.lineJoin = "round";
      for (const pulse of PULSES) {
        const elapsed = now - start - pulse.delay;
        if (elapsed < 0) continue;
        const progress = (elapsed % pulse.duration) / pulse.duration;
        // The pulse's centre runs from just before the line to just past it.
        const centre = -PULSE_LENGTH / 2 + progress * (1 + PULSE_LENGTH);
        // Fade in where it enters the line and out where it leaves.
        const ends = Math.min(1, progress / 0.2, (1 - progress) / 0.25);
        if (ends <= 0) continue;
        const tail = centre - PULSE_LENGTH / 2;
        // One continuous stroke per layer: no overlapping pieces, so no bright dots.
        const pts: Pt[] = [];
        for (let s = 0; s <= PULSE_POINTS; s++) {
          pts.push(pointAt(pulse.points, tail + (s / PULSE_POINTS) * PULSE_LENGTH, now));
        }
        const [tx, ty] = pts[0];
        const [hx, hy] = pts[pts.length - 1];
        const mid = pts[Math.floor(pts.length / 2)];
        const nearBoost =
          pointer.strength > 0.005
            ? Math.max(
                0,
                1 - Math.hypot(mid[0] - pointer.x, mid[1] - pointer.y) / (RIPPLE_SIGMA * 1.8),
              ) *
              0.24 *
              pointer.strength
            : 0;
        const layer = (alpha: number, width: number) => {
          const g = ctx.createLinearGradient(tx, ty, hx, hy);
          g.addColorStop(0, `rgba(${rgb}, 0)`);
          g.addColorStop(0.6, `rgba(${rgb}, ${Math.min(1, (alpha + nearBoost) * ends)})`);
          g.addColorStop(1, `rgba(${rgb}, 0)`);
          ctx.strokeStyle = g;
          ctx.lineWidth = width * scale;
          ctx.beginPath();
          pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
          ctx.stroke();
        };
        layer(0.12, 4);
        layer(0.75, 1.2);
      }
    };

    let linesSettled = false;
    const tick = (now: number) => {
      frame = 0;
      if (!w || !h) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - prevNow) / 1000));
      prevNow = now;

      if (!still) {
        const posLerp = 1 - Math.exp(-9 * dt);
        const strLerp = 1 - Math.exp(-(pointer.targetStrength > pointer.strength ? 8 : 4.5) * dt);
        pointer.x += (pointer.targetX - pointer.x) * posLerp;
        pointer.y += (pointer.targetY - pointer.y) * posLerp;
        const prevStrength = pointer.strength;
        pointer.strength += (pointer.targetStrength - pointer.strength) * strLerp;
        if (pointer.strength < 0.0005 && pointer.targetStrength === 0) pointer.strength = 0;
        if (pointer.strength > 0.0005 || prevStrength > 0.0005) linesSettled = false;
      }

      const fading = !still && now - start < FADE_IN_MS + COUNT * STAGGER_MS;
      if (fading || !linesSettled) {
        drawLines(baseCtx, now);
        if (!fading && pointer.strength === 0) linesSettled = true;
      }
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(base, 0, 0, w, h);
      if (still) return;
      drawPulses(now);
      if (visible && !document.hidden) frame = requestAnimationFrame(tick);
    };
    const resume = () => {
      if (!frame && visible && !document.hidden) {
        prevNow = performance.now();
        frame = requestAnimationFrame(tick);
      }
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      w = Math.round(rect.width);
      h = Math.round(rect.height);
      if (!w || !h) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      for (const c of [canvas, base]) {
        c.width = w * dpr;
        c.height = h * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      baseCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const scale = Math.max(w / VIEW_W, h / VIEW_H);
      const ox = (w - VIEW_W * scale) / 2;
      const oy = (h - VIEW_H * scale) / 2;
      toScreen = ([x, y]) => [flip ? w - (ox + x * scale) : ox + x * scale, oy + y * scale];
      linesSettled = false;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      tick(performance.now());
      resume();
    };

    const panel = canvas.parentElement;
    const onPointerMove = (e: PointerEvent) => {
      if (still) return;
      const rect = canvas.getBoundingClientRect();
      pointer.targetX = e.clientX - rect.left;
      pointer.targetY = e.clientY - rect.top;
      if (pointer.strength === 0) {
        pointer.x = pointer.targetX;
        pointer.y = pointer.targetY;
      }
      pointer.targetStrength = 1;
      resume();
    };
    const onPointerLeave = () => {
      pointer.targetStrength = 0;
    };
    if (panel) {
      panel.addEventListener("pointermove", onPointerMove, { passive: true });
      panel.addEventListener("pointerleave", onPointerLeave, { passive: true });
    }

    const themeObserver = new MutationObserver(() => {
      color = getComputedStyle(canvas).color;
      rgb = rgbOf(color);
      linesSettled = false;
      if (still) tick(performance.now());
      else resume();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    const sizeObserver = new ResizeObserver(resize);
    sizeObserver.observe(canvas);
    const viewObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      resume();
    });
    viewObserver.observe(canvas);
    document.addEventListener("visibilitychange", resume);

    return () => {
      cancelAnimationFrame(frame);
      if (panel) {
        panel.removeEventListener("pointermove", onPointerMove);
        panel.removeEventListener("pointerleave", onPointerLeave);
      }
      themeObserver.disconnect();
      sizeObserver.disconnect();
      viewObserver.disconnect();
      document.removeEventListener("visibilitychange", resume);
    };
  }, [flip]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="absolute inset-0 h-full w-full text-primary [mask-image:linear-gradient(to_bottom,transparent,black_35%)]"
    />
  );
}
