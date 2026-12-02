// Short confetti bursts for first-time moments (a first class, a first assignment). Drawn on a
// canvas added to the page, not a React component, so a burst keeps falling when the action that
// started it moves to another page.

const COLORS = ["#7c3aed", "#a78bfa", "#c4b5fd", "#8b5cf6", "#ddd6fe", "#6d28d9", "#f0abfc"];
const FRAMES = 170;

type Piece = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  rot: number;
  vr: number;
  color: string;
};

const reduced = () =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * One burst of confetti: from the middle of `from` (the button that was pressed) when it is on
 * screen, otherwise from both bottom corners. Nothing happens with reduced motion. Returns a
 * function that clears it early.
 */
export function confetti(from?: Element | null): () => void {
  const none = () => {};
  if (typeof document === "undefined" || reduced()) return none;
  const width = window.innerWidth;
  const height = window.innerHeight;
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText =
    "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:300";
  const ctx = canvas.getContext("2d");
  if (!ctx) return none;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  ctx.scale(dpr, dpr);
  document.body.appendChild(canvas);

  const pieces: Piece[] = [];
  const burst = (x: number, y: number, spread: number, lean: number, count: number) => {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + lean + (Math.random() - 0.5) * spread;
      const speed = 7 + Math.random() * 9;
      pieces.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        w: 5 + Math.random() * 5,
        h: 3 + Math.random() * 4,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.4,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
      });
    }
  };

  const box = from?.getBoundingClientRect();
  if (box && box.width > 0 && box.bottom > 0 && box.top < height) {
    burst(box.left + box.width / 2, box.top + box.height / 2, Math.PI * 0.9, 0, 110);
  } else {
    burst(width * 0.1, height * 0.85, 1.2, 0.45, 70);
    burst(width * 0.9, height * 0.85, 1.2, -0.45, 70);
  }

  let frame = 0;
  let raf = 0;
  const tick = () => {
    frame++;
    ctx.clearRect(0, 0, width, height);
    for (const p of pieces) {
      p.vy += 0.28;
      p.vx *= 0.985;
      p.vy *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.max(0, Math.min(1, 1 - (frame - 110) / 60));
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
    if (frame < FRAMES) raf = requestAnimationFrame(tick);
    else canvas.remove();
  };
  raf = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(raf);
    canvas.remove();
  };
}

/** Confetti the first time `key` happens on this device; later calls do nothing. */
export function celebrateOnce(key: string, from?: Element | null) {
  const storageKey = `scorpio-celebrated:${key}`;
  try {
    if (localStorage.getItem(storageKey)) return;
    localStorage.setItem(storageKey, "1");
  } catch {
    // Storage blocked: celebrate anyway; at worst it happens again on another first.
  }
  void confetti(from);
}

/** The element the person just pressed, to start a burst from. Read it before any await. */
export const pressed = (): Element | null =>
  typeof document === "undefined" ? null : document.activeElement;

const ARRIVAL_KEY = "scorpio-confetti-on-arrival";

/** Confetti on the next page, for an action that ends in a full page load. */
export function confettiOnArrival() {
  try {
    sessionStorage.setItem(ARRIVAL_KEY, "1");
  } catch {
    // Storage blocked: the next page simply has no confetti.
  }
}

/** Plays a burst asked for by confettiOnArrival. Called once as the app starts. */
export function playArrivalConfetti() {
  try {
    if (!sessionStorage.getItem(ARRIVAL_KEY)) return;
    sessionStorage.removeItem(ARRIVAL_KEY);
  } catch {
    return;
  }
  setTimeout(() => void confetti(), 600);
}
