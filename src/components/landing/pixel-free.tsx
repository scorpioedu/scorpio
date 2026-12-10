"use client";

import { useEffect, useRef } from "react";

/*
 * The word "free" drawn in big pixel letters. The top of each letter is solid primary; the bottom
 * fades through a dusk band into a night sky with twinkling stars. Every few seconds a ball is
 * thrown across the word on a real projectile arc (constant gravity), and it only shows where it
 * passes through a letter. Pauses off screen; one still frame for reduced motion.
 */

/* Glyphs on a unit grid, 14 rows tall. "#" is filled. Short letters sit on the baseline. */
const GLYPHS: string[][] = [
  [
    "...####",
    "..#####",
    "..##...",
    "..##...",
    "#######",
    "#######",
    "..##...",
    "..##...",
    "..##...",
    "..##...",
    "..##...",
    "..##...",
    "..##...",
    "..##...",
  ],
  [
    "##.####",
    "#######",
    "###....",
    "##.....",
    "##.....",
    "##.....",
    "##.....",
    "##.....",
    "##.....",
    "##.....",
  ],
  [
    ".#####.",
    "#######",
    "##...##",
    "##...##",
    "#######",
    "#######",
    "##.....",
    "##.....",
    "#######",
    ".######",
  ],
  [
    ".#####.",
    "#######",
    "##...##",
    "##...##",
    "#######",
    "#######",
    "##.....",
    "##.....",
    "#######",
    ".######",
  ],
];

const ROWS = 14;
const GAP = 2;
const SUB = 4; // canvas pixels per glyph unit
const COLS = GLYPHS.reduce((w, g) => w + g[0].length, 0) + GAP * (GLYPHS.length - 1);
const W = COLS * SUB;
const H = ROWS * SUB;

/* Where the colour bands start, in canvas rows. */
const DUSK = 30;
const NIGHT = 38;

function buildMask() {
  const mask = new Uint8Array(W * H);
  let x0 = 0;
  for (const g of GLYPHS) {
    const top = ROWS - g.length;
    g.forEach((row, r) => {
      [...row].forEach((ch, c) => {
        if (ch !== "#") return;
        for (let dy = 0; dy < SUB; dy++)
          for (let dx = 0; dx < SUB; dx++)
            mask[((top + r) * SUB + dy) * W + (x0 + c) * SUB + dx] = 1;
      });
    });
    x0 += g[0].length + GAP;
  }
  return mask;
}

/* A 4×4 ordered dither, so the band edges step like old pixel art instead of blending. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

function seeded(n: number) {
  let s = n;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

type Palette = { top: string; dusk: string; night: string; star: string; ball: string };

function readPalette(el: HTMLElement): Palette {
  const probe = document.createElement("span");
  el.appendChild(probe);
  const resolve = (css: string) => {
    probe.style.color = css;
    return getComputedStyle(probe).color;
  };
  const p = {
    top: resolve("var(--primary)"),
    dusk: resolve("color-mix(in oklab, var(--primary) 40%, white)"),
    // On a dark page a near-black night band disappears into the background, so dark mode
    // uses a deeper accent instead; the stars still read against it.
    night: resolve(
      document.documentElement.classList.contains("dark")
        ? "color-mix(in oklab, var(--primary) 62%, #0b0620)"
        : "color-mix(in oklab, var(--primary) 30%, #05031a)",
    ),
    star: resolve("#fff6c8"),
    ball: resolve("#ffffff"),
  };
  probe.remove();
  return p;
}

export function PixelFree({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const mask = buildMask();
    const rand = seeded(7);
    const stars = Array.from({ length: 70 }, () => ({
      x: Math.floor(rand() * W),
      y: NIGHT + 1 + Math.floor(rand() * (H - NIGHT - 1)),
      phase: rand() * Math.PI * 2,
      speed: 1.2 + rand() * 2.4,
    })).filter((s) => mask[s.y * W + s.x]);

    let palette = readPalette(canvas.parentElement ?? document.body);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    /* The throw: launched from below the left edge, apex near the top of the "f", lands past the
       right edge. y(t) = y0 - vy·t + ½·g·t², so the path is a true parabola. */
    const FLIGHT = 2.6; // seconds in the air
    const REST = 1.6; // seconds between throws
    const x0 = -6;
    const x1 = W + 6;
    const y0 = H + 2;
    const apex = 4;
    const vy = (2 * (y0 - apex)) / (FLIGHT / 2);
    const g = vy / (FLIGHT / 2);
    const ballAt = (t: number) => ({
      x: x0 + ((x1 - x0) * t) / FLIGHT,
      y: y0 - vy * t + 0.5 * g * t * t,
    });

    const draw = (time: number) => {
      const s = time / 1000;
      ctx.clearRect(0, 0, W, H);

      // Letters, banded from top to bottom with a dithered step between bands.
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          if (!mask[y * W + x]) continue;
          const b = BAYER[(y % 4) * 4 + (x % 4)];
          let fill: string;
          if (y < DUSK - 3) fill = palette.top;
          else if (y < DUSK + 1) fill = (DUSK + 1 - y) / 4 > b ? palette.top : palette.dusk;
          else if (y < NIGHT - 2) fill = palette.dusk;
          else if (y < NIGHT + 2) fill = (NIGHT + 2 - y) / 4 > b ? palette.dusk : palette.night;
          else fill = palette.night;
          ctx.fillStyle = fill;
          ctx.fillRect(x, y, 1, 1);
        }
      }

      // Stars that blink on their own rhythm.
      ctx.fillStyle = palette.star;
      for (const st of stars) {
        const v = Math.sin(st.phase + s * st.speed);
        if (v > 0.35) ctx.fillRect(st.x, st.y, 1, 1);
        if (v > 0.92) {
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = st.x + dx;
            const ny = st.y + dy;
            if (mask[ny * W + nx]) ctx.fillRect(nx, ny, 1, 1);
          }
        }
      }

      // The throw, with a short fading trail, clipped to the letters.
      const t = reduced ? FLIGHT * 0.42 : s % (FLIGHT + REST);
      if (t <= FLIGHT) {
        const TRAIL = 14;
        for (let i = TRAIL; i >= 0; i--) {
          const tt = t - i * 0.022;
          if (tt < 0) continue;
          const p = ballAt(tt);
          const size = i === 0 ? 2 : 1;
          ctx.globalAlpha = i === 0 ? 1 : 0.75 * (1 - i / TRAIL);
          ctx.fillStyle = palette.ball;
          for (let dy = 0; dy < size; dy++)
            for (let dx = 0; dx < size; dx++) {
              const px = Math.round(p.x) + dx;
              const py = Math.round(p.y) + dy;
              if (px >= 0 && px < W && py >= 0 && py < H && mask[py * W + px])
                ctx.fillRect(px, py, 1, 1);
            }
        }
        ctx.globalAlpha = 1;
      }
    };

    let raf = 0;
    let visible = false;
    const loop = (time: number) => {
      draw(time);
      if (visible) raf = requestAnimationFrame(loop);
    };

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && !reduced;
      cancelAnimationFrame(raf);
      if (visible) raf = requestAnimationFrame(loop);
    });
    io.observe(canvas);

    // Repaint with the new colours when the theme or accent changes.
    const mo = new MutationObserver(() => {
      palette = readPalette(canvas.parentElement ?? document.body);
      draw(performance.now());
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style", "data-accent"] });

    draw(performance.now());
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      mo.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={ref}
      width={W}
      height={H}
      aria-hidden="true"
      className={`block h-auto w-full [image-rendering:pixelated] ${className}`}
      style={{ aspectRatio: `${W} / ${H}` }}
    />
  );
}
