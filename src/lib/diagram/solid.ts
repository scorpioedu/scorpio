// Screen-space details for the same physical objects in a setup and a free-body diagram.
// Keep the silhouette and all contact points fixed, including when rotated onto an incline.
import { ink } from "./ink";
import { f1, line, poly, type P } from "./svg";

const PAPER = "var(--dg-bg,#fff)";
export const BODY_LABEL = ` paint-order="stroke" stroke="${PAPER}" stroke-width="3"`;

function circle([x, y]: P, r: number, fill: string, stroke = 1.5) {
  return `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="${fill}" stroke-width="${stroke}"/>`;
}

/** Rim and axle. The scene's separate pin marks the centre of a pulley. */
export function wheel(c: P, r: number, axle = false): string {
  let body = circle(c, r, PAPER, 0) + circle(c, r, ink("dense"));
  if (r >= 6) body += circle(c, r * 0.68, PAPER, 1);
  if (axle && r >= 5) body += circle(c, r * 0.23, "currentColor", 0);
  return body;
}

/** A crescent of denser dots on the lower edge also reads well in monochrome. */
export function ball(c: P, r: number): string {
  const [x, y] = c;
  const body = circle(c, r, PAPER, 0) + circle(c, r, ink("light"));
  if (r < 5) return body;
  const shade = `M${f1(x + r)} ${f1(y)} A${f1(r)} ${f1(r)} 0 0 1 ${f1(x - r)} ${f1(y)} Q${f1(x + r * 0.45)} ${f1(y + r * 1.12)} ${f1(x + r)} ${f1(y)}Z`;
  return body + `<path d="${shade}" fill="${ink("dense")}" stroke="none"/>`;
}

/** Corners in local order: bottom left, bottom right, top right, top left.
 * A cart's bottom edge is the line of contact between the wheels and the track. */
export function block(corners: P[], cart = false): string {
  const [bl, br, tr, tl] = corners;
  const w = Math.hypot(br[0] - bl[0], br[1] - bl[1]);
  const h = Math.hypot(tl[0] - bl[0], tl[1] - bl[1]);
  const at = (u: number, v: number): P => [
    bl[0] + u * (br[0] - bl[0]) + v * (tl[0] - bl[0]),
    bl[1] + u * (br[1] - bl[1]) + v * (tl[1] - bl[1]),
  ];
  const radius = cart ? Math.min(0.115 * w, 0.2 * h) : 0;
  const base = h > 0 ? (1.55 * radius) / h : 0;
  const face = [at(0, base), at(1, base), tr, tl];
  let body = poly(face, true, ` fill="${PAPER}" stroke="none"`);
  body += poly(face, true, ` fill="${ink("light")}"`);
  if (Math.min(w, h) >= 14) {
    // Both shaded edges stay inside the outline so adjacent blocks still touch exactly.
    const dx = Math.min(0.09, 5 / w);
    const dy = Math.min(0.11, 5 / h);
    const inset = at(1 - dx, base + dy);
    body += poly(
      [face[0], face[1], tr, at(1 - dx, 1), inset, at(0, base + dy)],
      true,
      ` fill="${ink("medium")}" stroke="none"`,
    );
    if (cart) {
      body += line(at(0, base + dy), at(1, base + dy), ' stroke-width="1"');
      body += line(at(0, 1 - dy), at(1, 1 - dy), ' stroke-width="1"');
    }
  }
  if (cart && radius > 0) {
    for (const u of [0.21, 0.79]) body += wheel(at(u, radius / h), radius, true);
  }
  return body;
}
