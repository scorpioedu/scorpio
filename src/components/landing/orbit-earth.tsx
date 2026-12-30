import { useEffect, useRef } from "react";
import { useReducedMotion } from "./course-rotator";
import land from "./orbit-land.json";

// Natural Earth 1:110m land sampled in staggered rows from north to south.
// Fewer samples near the poles keep the spacing on the sphere roughly uniform.
const RAD = Math.PI / 180;
const TURN_MS = 60_000;
const TILT = 16 * RAD;
const RADIUS = 51;

function point(latitude: number, longitude: number) {
  const ring = Math.cos(latitude);
  return { x: ring * Math.sin(longitude), y: Math.sin(latitude), z: ring * Math.cos(longitude) };
}

const dots = land.flatMap((row, i) => {
  const latitude = Math.PI * (0.5 - (i + 0.5) / land.length);
  return Array.from(row).flatMap((cell, j) =>
    cell === "#" ? [point(latitude, 2 * Math.PI * ((j + (i % 2) / 2) / row.length - 0.5))] : [],
  );
});

// Sample meridians and parallels every six degrees.
const grid = [
  ...Array.from({ length: 12 }, (_, i) =>
    Array.from({ length: 31 }, (_, j) => point((j * 6 - 90) * RAD, i * 30 * RAD)),
  ),
  ...Array.from({ length: 5 }, (_, i) =>
    Array.from({ length: 61 }, (_, j) => point((i * 30 - 60) * RAD, j * 6 * RAD)),
  ),
];

const widths = [1, 1.5, 2.1, 2.65, 3.1];

function earthPaths(elapsed: number) {
  const angle = 87 * RAD + (2 * Math.PI * elapsed) / TURN_MS;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const up = Math.sin(TILT);
  const front = Math.cos(TILT);

  function project(p: ReturnType<typeof point>) {
    const depth = p.z * cos - p.x * sin;
    const z = depth * front + p.y * up;
    if (z <= 0) return null;
    const x = p.x * cos + p.z * sin;
    const y = depth * up - p.y * front;
    return { xy: `${Math.round(x * RADIUS * 10)} ${Math.round(y * RADIUS * 10)}`, x, y, z };
  }

  let lines = "";
  for (const line of grid) {
    let move = true;
    for (const sample of line) {
      const p = project(sample);
      if (p) lines += (move ? "M" : "L") + p.xy;
      move = !p;
    }
  }

  // Batch round dots by size. Smaller marks at the limb prevent a solid rim.
  const paths = widths.map(() => "");
  for (const sample of dots) {
    const p = project(sample);
    if (!p) continue;
    const light = Math.max(0, p.z * 0.55 - p.x * 0.55 - p.y * 0.62);
    const size = Math.min(widths.length - 1, Math.round((2 + 2 * light) * Math.min(1, p.z * 1.6)));
    paths[size] += `M${p.xy}h0`;
  }
  return [lines, ...paths];
}

const initial = earthPaths(0);

export function OrbitEarth() {
  const globe = useRef<SVGGElement>(null);
  const elapsed = useRef(0);
  const reduced = useReducedMotion();

  useEffect(() => {
    const group = globe.current;
    if (!group || reduced) return;
    let frame = 0;
    let last = 0;

    const tick = (now: number) => {
      if (now - last >= 1000 / 30 - 1) {
        if (last) elapsed.current = (elapsed.current + Math.min(100, now - last)) % TURN_MS;
        last = now;
        earthPaths(elapsed.current).forEach((d, i) => group.children[i].setAttribute("d", d));
      }
      frame = requestAnimationFrame(tick);
    };

    // Observe the stationary viewport. Several crossings can arrive in one frame during entry.
    const observer = new IntersectionObserver((entries) => {
      cancelAnimationFrame(frame);
      last = 0;
      if (entries.at(-1)?.isIntersecting) frame = requestAnimationFrame(tick);
    });
    observer.observe(group.ownerSVGElement ?? group);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [reduced]);

  return (
    <g
      ref={globe}
      data-earth=""
      transform="translate(200 103) rotate(14) scale(.1)"
      stroke="var(--foreground)"
    >
      <path strokeWidth="4" opacity=".1" d={initial[0]} />
      {widths.map((width, i) => (
        <path key={width} d={initial[i + 1]} strokeWidth={10 * width} />
      ))}
    </g>
  );
}
