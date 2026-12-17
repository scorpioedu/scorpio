"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";
import intro from "./hero-intro.module.css";

/**
 * Branching Field Network for /signup.
 * Shares FieldLines' fine cubic-Bézier strokes, arc-length-uniform gradient pulses, and
 * offscreen base-layer caching while branching smoothly through 8 junction nodes from a
 * bundled left edge into Student (upper) and Teacher (lower) field pathways.
 */

const VIEW_W = 540;
const VIEW_H = 800;
const FADE_IN_MS = 1350;
const STAGGER_MS = 20;
const PULSE_LENGTH = 0.19;
const PULSE_POINTS = 26;

// Subtle Gaussian pointer ripple (C^∞ everywhere, zero singularity at r = 0).
const RIPPLE_SIGMA = 76;
const RIPPLE_CUTOFF = 215;
const RIPPLE_AMP = 0.085; // restrained ~3.9px peak so curves & nodes breathe together

type Role = "student" | "teacher";
type BranchRole = Role | "both";
type Pt = [number, number];

interface NetworkNode {
  id: string;
  x: number;
  y: number;
  role: BranchRole;
  tier: "root" | "hub" | "mid" | "terminal";
  label: string;
  desc: string;
}

const NODES: NetworkNode[] = [
  {
    id: "origin",
    x: 88,
    y: 446,
    role: "both",
    tier: "root",
    label: "Scorpio",
    desc: "AP Physics 1, 2, C: Mechanics & C: E&M",
  },
  {
    id: "student",
    x: 202,
    y: 364,
    role: "student",
    tier: "hub",
    label: "Student",
    desc: "Free lessons, practice & class assignments",
  },
  {
    id: "teacher",
    x: 208,
    y: 526,
    role: "teacher",
    tier: "hub",
    label: "Teacher",
    desc: "Free for every physics teacher with an access code",
  },
  {
    id: "problem-sets",
    x: 334,
    y: 298,
    role: "student",
    tier: "mid",
    label: "Problem sets",
    desc: "Numeric, symbolic & multi-part physics problems",
  },
  {
    id: "class-sync",
    x: 344,
    y: 444,
    role: "both",
    tier: "mid",
    label: "Class sections",
    desc: "Join with one class code — assignments stay synced",
  },
  {
    id: "unit-sets",
    x: 338,
    y: 590,
    role: "teacher",
    tier: "mid",
    label: "Unit sets",
    desc: "Ready-made AP units or write your own auto-marked questions",
  },
  {
    id: "live-feedback",
    x: 452,
    y: 356,
    role: "student",
    tier: "terminal",
    label: "Marked live",
    desc: "Immediate feedback as you work through steps",
  },
  {
    id: "class-insights",
    x: 454,
    y: 534,
    role: "teacher",
    tier: "terminal",
    label: "Insights & AI",
    desc: "See missed concepts; student AI stays off unless enabled",
  },
];

const NODE_MAP = new Map(NODES.map((n) => [n.id, n]));
const NODE_INDEX = new Map(NODES.map((n, i) => [n.id, i]));

const IDLE_SUMMARY: Record<Role, Record<1 | 2, { label: string; desc: string }>> = {
  student: {
    1: {
      label: "Student",
      desc: "Free AP Physics 1, 2 & C lessons, problem sets & live checks",
    },
    2: {
      label: "Student · Verify email",
      desc: "Unlock saved progress, live marking & class sections",
    },
  },
  teacher: {
    1: {
      label: "Teacher",
      desc: "Free AP unit sets, auto-marking & class misconception insights",
    },
    2: {
      label: "Teacher · Verify email",
      desc: "Activate class sections, unit builder & misconception insights",
    },
  },
};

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

function resamplePolyline(raw: Pt[], samples: number): { points: Pt[]; totalLength: number } {
  const lengths = [0];
  for (let i = 1; i < raw.length; i++) {
    const [x0, y0] = raw[i - 1];
    const [x1, y1] = raw[i];
    lengths.push(lengths[i - 1] + Math.hypot(x1 - x0, y1 - y0));
  }
  const totalLength = lengths[lengths.length - 1] || 1;
  const points: Pt[] = [];
  let j = 0;
  for (let i = 0; i < samples; i++) {
    const target = (i / (samples - 1)) * totalLength;
    while (j < lengths.length - 2 && lengths[j + 1] < target) j++;
    const span = lengths[j + 1] - lengths[j] || 1;
    const f = (target - lengths[j]) / span;
    points.push([
      raw[j][0] + (raw[j + 1][0] - raw[j][0]) * f,
      raw[j][1] + (raw[j + 1][1] - raw[j][1]) * f,
    ]);
  }
  return { points, totalLength };
}

/** Build a smooth cubic Bézier curve from endpoint positions and unit tangents. */
function tangentBezier(
  a: Pt,
  ta: Pt,
  b: Pt,
  tb: Pt,
  samples: number,
  h1Factor = 0.38,
  h2Factor = 0.38,
): { points: Pt[]; totalLength: number } {
  const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const p1: Pt = [a[0] + ta[0] * dist * h1Factor, a[1] + ta[1] * dist * h1Factor];
  const p2: Pt = [b[0] - tb[0] * dist * h2Factor, b[1] - tb[1] * dist * h2Factor];
  const raw: Pt[] = [];
  const steps = Math.max(80, samples * 3);
  for (let i = 0; i <= steps; i++) {
    raw.push(bezier(a, p1, p2, b, i / steps));
  }
  return resamplePolyline(raw, samples);
}

/** Build a multi-span smooth spline through waypoints using Catmull-Rom tangents. */
function smoothSpline(waypoints: Pt[], samples: number): Pt[] {
  const raw: Pt[] = [];
  const n = waypoints.length;
  for (let s = 0; s < n - 1; s++) {
    const pPrev = waypoints[Math.max(0, s - 1)];
    const p0 = waypoints[s];
    const p1 = waypoints[s + 1];
    const pNext = waypoints[Math.min(n - 1, s + 2)];
    const c1: Pt = [p0[0] + (p1[0] - pPrev[0]) / 6, p0[1] + (p1[1] - pPrev[1]) / 6];
    const c2: Pt = [p1[0] - (pNext[0] - p0[0]) / 6, p1[1] - (pNext[1] - p0[1]) / 6];
    const subSteps = 90;
    const startIdx = s === 0 ? 0 : 1;
    for (let i = startIdx; i <= subSteps; i++) {
      raw.push(bezier(p0, c1, c2, p1, i / subSteps));
    }
  }
  return resamplePolyline(raw, samples).points;
}

interface NetworkEdge {
  id: string;
  from: string | null; // null = left entry stream
  to: string | null; // null = right exit stream
  role: BranchRole;
  isTerminal?: boolean;
  points: Pt[];
  length: number;
}

function nodePt(id: string): Pt {
  const n = NODE_MAP.get(id)!;
  return [n.x, n.y];
}

function makeEdge(
  id: string,
  from: string | null,
  to: string | null,
  role: BranchRole,
  a: Pt,
  ta: Pt,
  b: Pt,
  tb: Pt,
  isTerminal = false,
): NetworkEdge {
  const { points, totalLength } = tangentBezier(a, ta, b, tb, 56);
  return { id, from, to, role, isTerminal, points, length: totalLength };
}

const EDGES: NetworkEdge[] = [
  // Bundled left entry streams converging smoothly into origin
  makeEdge(
    "entry-top",
    null,
    "origin",
    "student",
    [-36, 424],
    [0.99, 0.09],
    nodePt("origin"),
    [1, 0],
  ),
  makeEdge("entry-main", null, "origin", "both", [-36, 448], [1, 0], nodePt("origin"), [1, 0]),
  makeEdge(
    "entry-bot",
    null,
    "origin",
    "teacher",
    [-36, 472],
    [0.99, -0.09],
    nodePt("origin"),
    [1, 0],
  ),

  // Primary split: origin -> Student (upper) & Teacher (lower)
  makeEdge(
    "origin-student",
    "origin",
    "student",
    "student",
    nodePt("origin"),
    [0.99, -0.06],
    nodePt("student"),
    [0.96, -0.27],
  ),
  makeEdge(
    "origin-teacher",
    "origin",
    "teacher",
    "teacher",
    nodePt("origin"),
    [0.99, 0.06],
    nodePt("teacher"),
    [0.96, 0.27],
  ),

  // Second branching & central convergence at class-sync
  makeEdge(
    "student-problems",
    "student",
    "problem-sets",
    "student",
    nodePt("student"),
    [0.96, -0.27],
    nodePt("problem-sets"),
    [0.99, -0.05],
  ),
  makeEdge(
    "student-sync",
    "student",
    "class-sync",
    "student",
    nodePt("student"),
    [0.98, 0.06],
    nodePt("class-sync"),
    [0.99, 0.08],
  ),
  makeEdge(
    "teacher-units",
    "teacher",
    "unit-sets",
    "teacher",
    nodePt("teacher"),
    [0.96, 0.27],
    nodePt("unit-sets"),
    [0.99, 0.05],
  ),
  makeEdge(
    "teacher-sync",
    "teacher",
    "class-sync",
    "teacher",
    nodePt("teacher"),
    [0.98, -0.06],
    nodePt("class-sync"),
    [0.99, -0.08],
  ),

  // Re-convergence & gentle crossing into outer terminal nodes
  makeEdge(
    "problems-live",
    "problem-sets",
    "live-feedback",
    "student",
    nodePt("problem-sets"),
    [0.99, 0.05],
    nodePt("live-feedback"),
    [0.98, 0.14],
    true,
  ),
  makeEdge(
    "sync-live",
    "class-sync",
    "live-feedback",
    "student",
    nodePt("class-sync"),
    [0.99, -0.1],
    nodePt("live-feedback"),
    [0.98, -0.08],
    true,
  ),
  makeEdge(
    "units-insights",
    "unit-sets",
    "class-insights",
    "teacher",
    nodePt("unit-sets"),
    [0.99, -0.05],
    nodePt("class-insights"),
    [0.98, -0.14],
    true,
  ),
  makeEdge(
    "sync-insights",
    "class-sync",
    "class-insights",
    "teacher",
    nodePt("class-sync"),
    [0.99, 0.1],
    nodePt("class-insights"),
    [0.98, 0.08],
    true,
  ),

  // Right exit streams continuing past terminal nodes
  makeEdge(
    "exit-s-top",
    "live-feedback",
    null,
    "student",
    nodePt("live-feedback"),
    [0.98, -0.14],
    [576, 304],
    [0.98, -0.18],
    true,
  ),
  makeEdge(
    "exit-s-mid",
    "live-feedback",
    null,
    "student",
    nodePt("live-feedback"),
    [0.99, 0.14],
    [576, 404],
    [0.98, 0.16],
    true,
  ),
  makeEdge(
    "exit-t-mid",
    "class-insights",
    null,
    "teacher",
    nodePt("class-insights"),
    [0.99, -0.14],
    [576, 486],
    [0.98, -0.16],
    true,
  ),
  makeEdge(
    "exit-t-bot",
    "class-insights",
    null,
    "teacher",
    nodePt("class-insights"),
    [0.98, 0.14],
    [576, 588],
    [0.98, 0.18],
    true,
  ),
];

const EDGE_MAP = new Map(EDGES.map((e) => [e.id, e]));

/** Precompute upstream + downstream connected edges and nodes for each junction node. */
function buildConnectivity() {
  const upstreamByNode = new Map<string, NetworkEdge[]>();
  const downstreamByNode = new Map<string, NetworkEdge[]>();
  for (const edge of EDGES) {
    if (edge.to) {
      const list = upstreamByNode.get(edge.to) ?? [];
      list.push(edge);
      upstreamByNode.set(edge.to, list);
    }
    if (edge.from) {
      const list = downstreamByNode.get(edge.from) ?? [];
      list.push(edge);
      downstreamByNode.set(edge.from, list);
    }
  }

  const connectedEdges = new Map<string, Set<string>>();
  const connectedNodes = new Map<string, Set<string>>();

  for (const node of NODES) {
    const edgeIds = new Set<string>();
    const nodeIds = new Set<string>([node.id]);

    // Walk upstream
    const upQueue = [node.id];
    const upSeen = new Set<string>([node.id]);
    while (upQueue.length > 0) {
      const cur = upQueue.shift()!;
      for (const edge of upstreamByNode.get(cur) ?? []) {
        edgeIds.add(edge.id);
        if (edge.from && !upSeen.has(edge.from)) {
          upSeen.add(edge.from);
          nodeIds.add(edge.from);
          upQueue.push(edge.from);
        }
      }
    }

    // Walk downstream
    const dnQueue = [node.id];
    const dnSeen = new Set<string>([node.id]);
    while (dnQueue.length > 0) {
      const cur = dnQueue.shift()!;
      for (const edge of downstreamByNode.get(cur) ?? []) {
        edgeIds.add(edge.id);
        if (edge.to && !dnSeen.has(edge.to)) {
          dnSeen.add(edge.to);
          nodeIds.add(edge.to);
          dnQueue.push(edge.to);
        }
      }
    }

    connectedEdges.set(node.id, edgeIds);
    connectedNodes.set(node.id, nodeIds);
  }

  return { connectedEdges, connectedNodes };
}

const { connectedEdges: CONNECTED_EDGES, connectedNodes: CONNECTED_NODES } = buildConnectivity();

interface BgFilament {
  points: Pt[];
  role: BranchRole;
  baseAlpha: number;
}

/** 30 sweeping background filaments matching FieldLines' fine continuous DNA. */
const BG_FILAMENTS: BgFilament[] = (() => {
  const list: BgFilament[] = [];

  // 13 upper (Student) envelope filaments: bundled on left, fanning through upper arch, re-converging
  const upperCount = 13;
  for (let i = 0; i < upperCount; i++) {
    const u = i / (upperCount - 1);
    const wave = Math.sin(u * Math.PI);
    const crossBias = u < 0.25 ? (0.25 - u) * 72 : 0;
    const waypoints: Pt[] = [
      [-36, 438 - u * 46],
      [96, 428 - u * 54],
      [212, 376 - u * 84 - wave * 12],
      [338, 412 - u * 194 - wave * 10],
      [458, 398 - u * 138 + crossBias],
      [576, 424 - u * 176 + crossBias * 1.15],
    ];
    list.push({
      points: smoothSpline(waypoints, 140),
      role: "student",
      baseAlpha: 0.065 + (1 - Math.abs(u - 0.44)) * 0.18,
    });
  }

  // 13 lower (Teacher) envelope filaments: organically asymmetric lower counterpart
  const lowerCount = 13;
  for (let i = 0; i < lowerCount; i++) {
    const u = i / (lowerCount - 1);
    const wave = Math.sin(u * Math.PI);
    const crossBias = u < 0.25 ? (0.25 - u) * 68 : 0;
    const waypoints: Pt[] = [
      [-36, 456 + u * 48],
      [98, 464 + u * 52],
      [218, 514 + u * 84 + wave * 10],
      [342, 478 + u * 196 + wave * 10],
      [460, 492 + u * 134 - crossBias],
      [576, 466 + u * 176 - crossBias * 1.15],
    ];
    list.push({
      points: smoothSpline(waypoints, 140),
      role: "teacher",
      baseAlpha: 0.065 + (1 - Math.abs(u - 0.44)) * 0.18,
    });
  }

  // 4 delicate central crossing filaments tying both bundles through class-sync
  const centerOffsets: [number, number, number, number, number][] = [
    [440, 443, 414, 444, 468],
    [444, 448, 468, 446, 422],
    [448, 444, 426, 442, 456],
    [453, 450, 460, 448, 434],
  ];
  for (let k = 0; k < centerOffsets.length; k++) {
    const [y0, y1, y2, y3, y4] = centerOffsets[k];
    list.push({
      points: smoothSpline(
        [
          [-36, y0],
          [92, y1],
          [224, y2],
          [344, y3],
          [462, y4],
          [576, y4 + (k % 2 === 0 ? 14 : -14)],
        ],
        140,
      ),
      role: "both",
      baseAlpha: 0.11 + (k % 2) * 0.05,
    });
  }

  return list;
})();

interface PulseTrack {
  points: Pt[];
  role: BranchRole;
  edgeIds: string[];
  /** Junction node positions along this track (normalized 0..1) for subtle pass-through excitation. */
  nodeStops: { nodeIdx: number; t: number }[];
  duration: number;
  delay: number;
  weight: number;
  isPrimary: boolean;
}

function buildPrimaryTrack(
  edgeIds: string[],
  role: BranchRole,
  duration: number,
  delay: number,
  weight: number,
): PulseTrack {
  const raw: Pt[] = [];
  const cumAtNode: { nodeIdx: number; dist: number }[] = [];
  let runningDist = 0;

  for (let eIdx = 0; eIdx < edgeIds.length; eIdx++) {
    const edge = EDGE_MAP.get(edgeIds[eIdx])!;
    const startPoint = eIdx === 0 ? 0 : 1;
    for (let i = startPoint; i < edge.points.length; i++) {
      raw.push(edge.points[i]);
    }
    runningDist += edge.length;
    if (edge.to) {
      const idx = NODE_INDEX.get(edge.to);
      if (idx !== undefined) {
        cumAtNode.push({ nodeIdx: idx, dist: runningDist });
      }
    }
  }

  const { points, totalLength } = resamplePolyline(raw, 210);
  const nodeStops = cumAtNode.map((s) => ({
    nodeIdx: s.nodeIdx,
    t: Math.min(1, Math.max(0, s.dist / totalLength)),
  }));

  return {
    points,
    role,
    edgeIds,
    nodeStops,
    duration,
    delay,
    weight,
    isPrimary: true,
  };
}

const PULSE_TRACKS: PulseTrack[] = [
  // Primary Student pathways
  buildPrimaryTrack(
    ["entry-top", "origin-student", "student-problems", "problems-live", "exit-s-top"],
    "student",
    5800,
    250,
    1.0,
  ),
  buildPrimaryTrack(
    ["entry-main", "origin-student", "student-sync", "sync-live", "exit-s-mid"],
    "student",
    6600,
    2200,
    0.88,
  ),
  buildPrimaryTrack(
    ["entry-main", "origin-student", "student-sync", "sync-insights", "exit-t-mid"],
    "student",
    7400,
    4100,
    0.55,
  ),
  // Primary Teacher pathways
  buildPrimaryTrack(
    ["entry-bot", "origin-teacher", "teacher-units", "units-insights", "exit-t-bot"],
    "teacher",
    5900,
    450,
    1.0,
  ),
  buildPrimaryTrack(
    ["entry-main", "origin-teacher", "teacher-sync", "sync-insights", "exit-t-mid"],
    "teacher",
    6700,
    2550,
    0.88,
  ),
  buildPrimaryTrack(
    ["entry-main", "origin-teacher", "teacher-sync", "sync-live", "exit-s-mid"],
    "teacher",
    7500,
    4350,
    0.55,
  ),
  // Ambient background filament pulses for FieldLines depth
  {
    points: BG_FILAMENTS[4].points,
    role: "student",
    edgeIds: [],
    nodeStops: [],
    duration: 7800,
    delay: 1100,
    weight: 0.42,
    isPrimary: false,
  },
  {
    points: BG_FILAMENTS[9].points,
    role: "student",
    edgeIds: [],
    nodeStops: [],
    duration: 8600,
    delay: 3400,
    weight: 0.36,
    isPrimary: false,
  },
  {
    points: BG_FILAMENTS[17].points,
    role: "teacher",
    edgeIds: [],
    nodeStops: [],
    duration: 8000,
    delay: 1400,
    weight: 0.42,
    isPrimary: false,
  },
  {
    points: BG_FILAMENTS[22].points,
    role: "teacher",
    edgeIds: [],
    nodeStops: [],
    duration: 8800,
    delay: 3700,
    weight: 0.36,
    isPrimary: false,
  },
];

/** The colour as "r, g, b", so it can take any alpha in a gradient stop. */
function rgbOf(color: string): string {
  const probe = document.createElement("canvas").getContext("2d");
  if (!probe) return "139, 92, 246";
  probe.fillStyle = color;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
  return `${r}, ${g}, ${b}`;
}

const EDGE_FADE_MASK = [
  "linear-gradient(to bottom, transparent 0%, rgba(0, 0, 0, 0.42) 11%, black 25%, black 78%, rgba(0, 0, 0, 0.42) 91%, transparent 100%)",
  "linear-gradient(to right, transparent 0%, rgba(0, 0, 0, 0.42) 6%, black 15%, black 85%, rgba(0, 0, 0, 0.42) 94%, transparent 100%)",
].join(", ");

const EDGE_FADE_STYLE: CSSProperties = {
  maskImage: EDGE_FADE_MASK,
  maskComposite: "intersect",
  WebkitMaskImage: EDGE_FADE_MASK,
  WebkitMaskComposite: "source-in",
};

const EDGE_BLUR_MASK = "radial-gradient(ellipse 68% 60% at 50% 54%, transparent 56%, black 98%)";

const EDGE_BLUR_STYLE: CSSProperties = {
  maskImage: EDGE_BLUR_MASK,
  WebkitMaskImage: EDGE_BLUR_MASK,
};

export function BranchTree({
  activeRole = "student",
  step = 1,
}: {
  activeRole?: Role;
  step?: 1 | 2;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const roleRef = useRef<Role>(activeRole);
  const stepRef = useRef<1 | 2>(step);
  const hoveredRef = useRef<string | null>(null);
  const wakeRef = useRef<(() => void) | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  useEffect(() => {
    roleRef.current = activeRole;
    stepRef.current = step;
    wakeRef.current?.();
  }, [activeRole, step]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const base = document.createElement("canvas");
    const baseCtx = base.getContext("2d");
    if (!baseCtx) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let color = getComputedStyle(canvas).color;
    let rgb = rgbOf(color);

    let w = 0;
    let h = 0;
    let dpr = 1;
    let scale = 1;
    let ox = 0;
    let oy = 0;
    let frame = 0;
    let visible = true;
    let baseSettled = false;

    const start = performance.now();
    let prevNow = start;
    let pulseClock = 0;

    // Smoothly interpolated reactive weights
    let roleBlend = roleRef.current === "teacher" ? 1 : 0; // 0 = student, 1 = teacher
    let stepBlend = stepRef.current === 2 ? 1 : 0; // 0 = step 1, 1 = step 2
    const edgeHover = new Float32Array(EDGES.length);
    const nodeHover = new Float32Array(NODES.length);
    const nodePulseBoost = new Float32Array(NODES.length);

    // Smooth damped pointer state (CSS pixels in canvas space)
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

    const toScreen = ([x, y]: Pt): Pt => [ox + x * scale, oy + y * scale];

    const deflect = ([x, y]: Pt, now: number): Pt => {
      if (pointer.strength <= 0.0005) return [x, y];
      const dx = x - pointer.x;
      const dy = y - pointer.y;
      const rSq = dx * dx + dy * dy;
      if (rSq >= cutoffSq) return [x, y];
      const env = Math.exp(-rSq / twoSigmaSq);
      const wave = 1 + 0.14 * Math.sin(Math.sqrt(rSq) * 0.036 - now * 0.003);
      const s = pointer.strength * RIPPLE_AMP * env * wave;
      return [x + dx * s, y + dy * s];
    };

    const roleWeight = (role: BranchRole) => {
      if (role === "both") return 1;
      return role === "teacher" ? roleBlend : 1 - roleBlend;
    };

    const drawBaseLayer = (target: CanvasRenderingContext2D, now: number) => {
      target.clearRect(0, 0, w, h);
      target.lineCap = "round";
      target.lineJoin = "round";
      target.strokeStyle = color;

      // 1. Background field filaments (fine continuous FieldLines aesthetic)
      target.lineWidth = 0.78 * scale;
      for (let i = 0; i < BG_FILAMENTS.length; i++) {
        const fil = BG_FILAMENTS[i];
        const appear = still
          ? 1
          : Math.min(1, Math.max(0, (now - start - i * STAGGER_MS) / FADE_IN_MS));
        if (appear <= 0) continue;
        const ease = 1 - (1 - appear) ** 3;
        const rw = roleWeight(fil.role);
        const roleFactor = fil.role === "both" ? 0.95 : 0.42 + rw * 0.68;
        target.globalAlpha = fil.baseAlpha * roleFactor * ease;
        target.beginPath();
        for (let j = 0; j < fil.points.length; j++) {
          const [sx, sy] = deflect(toScreen(fil.points[j]), now);
          if (j === 0) target.moveTo(sx, sy);
          else target.lineTo(sx, sy);
        }
        target.stroke();
      }

      // 2. Primary network pathways connecting the 8 junction nodes
      for (let i = 0; i < EDGES.length; i++) {
        const edge = EDGES[i];
        const appear = still
          ? 1
          : Math.min(1, Math.max(0, (now - start - (i + 6) * STAGGER_MS) / FADE_IN_MS));
        if (appear <= 0) continue;
        const ease = 1 - (1 - appear) ** 3;
        const rw = roleWeight(edge.role);
        const hl = edgeHover[i];
        const terminalLift = edge.isTerminal ? 0.8 + stepBlend * 0.25 : 1;

        const alpha = Math.min(0.92, ((0.16 + rw * 0.38) * terminalLift + hl * 0.44) * ease);
        target.globalAlpha = alpha;
        target.lineWidth = (0.88 + rw * 0.18 + hl * 0.42) * scale;
        target.beginPath();
        for (let j = 0; j < edge.points.length; j++) {
          const [sx, sy] = deflect(toScreen(edge.points[j]), now);
          if (j === 0) target.moveTo(sx, sy);
          else target.lineTo(sx, sy);
        }
        target.stroke();
      }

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
      nodePulseBoost.fill(0);
      ctx.lineCap = "butt";
      ctx.lineJoin = "round";

      const hovered = hoveredRef.current;
      const hoveredEdges = hovered ? CONNECTED_EDGES.get(hovered) : null;

      for (const track of PULSE_TRACKS) {
        const rw = roleWeight(track.role);
        const trackHovered =
          hoveredEdges !== null &&
          hoveredEdges !== undefined &&
          track.edgeIds.some((id) => hoveredEdges.has(id));

        const roleEnergy = track.role === "both" ? 0.85 : 0.12 + rw * 0.88;
        const energy = Math.min(1, Math.max(roleEnergy, trackHovered ? 0.95 : 0)) * track.weight;
        if (energy < 0.08) continue;

        // Step 2 gently quickens cadence (via pulseClock) and extends reach through terminal nodes
        const elapsed = pulseClock - track.delay;
        if (elapsed < 0) continue;

        const progress = (elapsed % track.duration) / track.duration;
        const maxReach = track.isPrimary ? (trackHovered ? 1.0 : 0.68 + stepBlend * 0.32) : 1.0;

        const centre = -PULSE_LENGTH / 2 + progress * (maxReach + PULSE_LENGTH);
        const ends = Math.min(1, progress / 0.18, (1 - progress) / 0.24);
        if (ends <= 0) continue;

        // Excite junction nodes as the pulse glides across them
        if (track.isPrimary) {
          for (const stop of track.nodeStops) {
            const dist = Math.abs(centre - stop.t);
            if (dist < 0.085) {
              const boost = (1 - dist / 0.085) * energy * ends;
              if (boost > nodePulseBoost[stop.nodeIdx]) {
                nodePulseBoost[stop.nodeIdx] = boost;
              }
            }
          }
        }

        const tail = centre - PULSE_LENGTH / 2;
        const pts: Pt[] = [];
        for (let s = 0; s <= PULSE_POINTS; s++) {
          pts.push(pointAt(track.points, tail + (s / PULSE_POINTS) * PULSE_LENGTH, now));
        }

        const [tx, ty] = pts[0];
        const [hx, hy] = pts[pts.length - 1];
        const mid = pts[Math.floor(pts.length / 2)];
        const nearBoost =
          pointer.strength > 0.005
            ? Math.max(
                0,
                1 - Math.hypot(mid[0] - pointer.x, mid[1] - pointer.y) / (RIPPLE_SIGMA * 1.9),
              ) *
              0.22 *
              pointer.strength
            : 0;

        const drawLayer = (alpha: number, width: number) => {
          const g = ctx.createLinearGradient(tx, ty, hx, hy);
          g.addColorStop(0, `rgba(${rgb}, 0)`);
          g.addColorStop(0.6, `rgba(${rgb}, ${Math.min(1, (alpha * energy + nearBoost) * ends)})`);
          g.addColorStop(1, `rgba(${rgb}, 0)`);
          ctx.strokeStyle = g;
          ctx.lineWidth = width * scale;
          ctx.beginPath();
          for (let i = 0; i < pts.length; i++) {
            const [px, py] = pts[i];
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
        };

        drawLayer(0.14, 4.0);
        drawLayer(0.78, 1.2);
      }
    };

    const drawNodes = (now: number) => {
      const hovered = hoveredRef.current;

      for (let i = 0; i < NODES.length; i++) {
        const node = NODES[i];
        const appear = still
          ? 1
          : Math.min(1, Math.max(0, (now - start - (i + 10) * STAGGER_MS) / FADE_IN_MS));
        if (appear <= 0) continue;
        const ease = 1 - (1 - appear) ** 3;

        const [nx, ny] = deflect(toScreen([node.x, node.y]), now);
        const rw = roleWeight(node.role);
        const hl = nodeHover[i];
        const isDirectHover = hovered === node.id;
        const pulse = still ? 0 : nodePulseBoost[i];
        const isTerminal = node.tier === "terminal";

        // Step 2 activates the active role's outer terminal node with extra clarity & halo
        const terminalReady = isTerminal ? 0.55 + stepBlend * 0.45 : 1;
        const activeEnergy = Math.min(
          1,
          (0.2 + rw * 0.72) * terminalReady + hl * 0.55 + pulse * 0.35,
        );

        const baseRadius =
          node.tier === "root"
            ? 3.3
            : node.tier === "hub"
              ? 3.0
              : node.tier === "terminal"
                ? 2.8 + stepBlend * 0.45 * rw
                : 2.6;
        const r = (baseRadius + (isDirectHover ? 0.9 : hl * 0.35) + pulse * 0.35) * scale;

        // Soft outer halo on hovered, pulse-excited, or step-2 terminal nodes
        const haloAlpha =
          ((isDirectHover ? 0.24 : hl * 0.12) +
            pulse * 0.18 +
            (isTerminal ? stepBlend * rw * 0.15 : 0)) *
          ease;
        if (haloAlpha > 0.01) {
          ctx.beginPath();
          ctx.arc(nx, ny, r * (isDirectHover ? 3.2 : 2.55), 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${rgb}, ${Math.min(0.32, haloAlpha)})`;
          ctx.fill();
        }

        // Precision outer ring on hubs, root, terminals, or hovered nodes
        if (node.tier !== "mid" || hl > 0.05 || pulse > 0.12) {
          ctx.beginPath();
          ctx.arc(nx, ny, r * 1.75, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${rgb}, ${Math.min(0.72, (0.14 + activeEnergy * 0.36) * ease)})`;
          ctx.lineWidth = 0.85 * scale;
          ctx.stroke();
        }

        // Crisp core junction dot
        ctx.beginPath();
        ctx.arc(nx, ny, r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb}, ${Math.min(0.98, (0.24 + activeEnergy * 0.74) * ease)})`;
        ctx.fill();
      }
    };

    const tick = (now: number) => {
      frame = 0;
      if (!w || !h) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - prevNow) / 1000));
      prevNow = now;

      const targetRole = roleRef.current === "teacher" ? 1 : 0;
      const targetStep = stepRef.current === 2 ? 1 : 0;
      const hovered = hoveredRef.current;
      const activeEdgeSet = hovered ? CONNECTED_EDGES.get(hovered) : null;
      const activeNodeSet = hovered ? CONNECTED_NODES.get(hovered) : null;

      let stateChanging = false;

      if (still) {
        if (roleBlend !== targetRole) {
          roleBlend = targetRole;
          stateChanging = true;
        }
        if (stepBlend !== targetStep) {
          stepBlend = targetStep;
          stateChanging = true;
        }
        for (let i = 0; i < EDGES.length; i++) {
          const target = activeEdgeSet?.has(EDGES[i].id) ? 1 : 0;
          if (edgeHover[i] !== target) {
            edgeHover[i] = target;
            stateChanging = true;
          }
        }
        for (let i = 0; i < NODES.length; i++) {
          const target = activeNodeSet?.has(NODES[i].id) ? 1 : 0;
          if (nodeHover[i] !== target) {
            nodeHover[i] = target;
            stateChanging = true;
          }
        }
      } else {
        pulseClock += dt * 1000 * (1 + stepBlend * 0.14);
        const blendLerp = 1 - Math.exp(-7.5 * dt);
        const stepLerp = 1 - Math.exp(-5.5 * dt);
        const hoverLerp = 1 - Math.exp(-10 * dt);

        if (Math.abs(targetRole - roleBlend) > 0.0008) {
          roleBlend += (targetRole - roleBlend) * blendLerp;
          stateChanging = true;
        } else if (roleBlend !== targetRole) {
          roleBlend = targetRole;
          stateChanging = true;
        }

        if (Math.abs(targetStep - stepBlend) > 0.0008) {
          stepBlend += (targetStep - stepBlend) * stepLerp;
          stateChanging = true;
        } else if (stepBlend !== targetStep) {
          stepBlend = targetStep;
          stateChanging = true;
        }

        for (let i = 0; i < EDGES.length; i++) {
          const target = activeEdgeSet?.has(EDGES[i].id) ? 1 : 0;
          if (Math.abs(target - edgeHover[i]) > 0.001) {
            edgeHover[i] += (target - edgeHover[i]) * hoverLerp;
            stateChanging = true;
          } else if (edgeHover[i] !== target) {
            edgeHover[i] = target;
            stateChanging = true;
          }
        }

        for (let i = 0; i < NODES.length; i++) {
          const target = activeNodeSet?.has(NODES[i].id) ? 1 : 0;
          if (Math.abs(target - nodeHover[i]) > 0.001) {
            nodeHover[i] += (target - nodeHover[i]) * hoverLerp;
          } else {
            nodeHover[i] = target;
          }
        }

        const posLerp = 1 - Math.exp(-9 * dt);
        const strLerp = 1 - Math.exp(-(pointer.targetStrength > pointer.strength ? 8 : 4.5) * dt);
        pointer.x += (pointer.targetX - pointer.x) * posLerp;
        pointer.y += (pointer.targetY - pointer.y) * posLerp;
        const prevStrength = pointer.strength;
        pointer.strength += (pointer.targetStrength - pointer.strength) * strLerp;
        if (pointer.strength < 0.0005 && pointer.targetStrength === 0) pointer.strength = 0;
        if (pointer.strength > 0.0005 || prevStrength > 0.0005) stateChanging = true;
      }

      const fading = !still && now - start < FADE_IN_MS + (BG_FILAMENTS.length + 6) * STAGGER_MS;
      if (fading || stateChanging || !baseSettled) {
        drawBaseLayer(baseCtx, now);
        baseSettled = !fading && !stateChanging && pointer.strength === 0;
      }

      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(base, 0, 0, w, h);

      if (!still) {
        drawPulses(now);
      }
      drawNodes(now);

      if (!still && visible && !document.hidden) {
        frame = requestAnimationFrame(tick);
      }
    };

    const resume = () => {
      if (still) {
        baseSettled = false;
        tick(performance.now());
        return;
      }
      if (!frame && visible && !document.hidden) {
        prevNow = performance.now();
        frame = requestAnimationFrame(tick);
      }
    };

    wakeRef.current = () => {
      baseSettled = false;
      resume();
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

      // Slice (cover) framing identical to FieldLines
      scale = Math.max(w / VIEW_W, h / VIEW_H);
      ox = (w - VIEW_W * scale) / 2;
      oy = (h - VIEW_H * scale) / 2;

      baseSettled = false;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      tick(performance.now());
      if (!still) resume();
    };

    const panel = canvas.parentElement;
    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;

      if (!still) {
        pointer.targetX = px;
        pointer.targetY = py;
        if (pointer.strength === 0) {
          pointer.x = px;
          pointer.y = py;
        }
        pointer.targetStrength = 1;
      }

      let nearest: string | null = null;
      let bestDist = 42 * scale;
      for (const node of NODES) {
        const [nx, ny] = toScreen([node.x, node.y]);
        const d = Math.hypot(px - nx, py - ny);
        if (d < bestDist) {
          bestDist = d;
          nearest = node.id;
        }
      }

      if (hoveredRef.current !== nearest) {
        hoveredRef.current = nearest;
        setHoveredId(nearest);
        baseSettled = false;
        resume();
      } else if (!still) {
        resume();
      }
    };

    const onPointerLeave = () => {
      pointer.targetStrength = 0;
      if (hoveredRef.current !== null) {
        hoveredRef.current = null;
        setHoveredId(null);
        baseSettled = false;
        resume();
      }
    };

    if (panel) {
      panel.addEventListener("pointermove", onPointerMove, { passive: true });
      panel.addEventListener("pointerleave", onPointerLeave, { passive: true });
    }

    const themeObserver = new MutationObserver(() => {
      color = getComputedStyle(canvas).color;
      rgb = rgbOf(color);
      baseSettled = false;
      resume();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme"],
    });

    const sizeObserver = new ResizeObserver(resize);
    sizeObserver.observe(canvas);

    const viewObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!still) resume();
    });
    viewObserver.observe(canvas);

    const onVisibilityChange = () => {
      if (!still) resume();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      wakeRef.current = null;
      cancelAnimationFrame(frame);
      if (panel) {
        panel.removeEventListener("pointermove", onPointerMove);
        panel.removeEventListener("pointerleave", onPointerLeave);
      }
      themeObserver.disconnect();
      sizeObserver.disconnect();
      viewObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const hoveredNode = hoveredId ? NODE_MAP.get(hoveredId) : null;
  const readout = hoveredNode
    ? { label: hoveredNode.label, desc: hoveredNode.desc }
    : IDLE_SUMMARY[activeRole][step];

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        style={EDGE_FADE_STYLE}
        className="absolute inset-0 h-full w-full cursor-crosshair text-primary"
      />
      <div
        aria-hidden="true"
        style={EDGE_BLUR_STYLE}
        className="pointer-events-none absolute inset-0 backdrop-blur-[2px]"
      />
      <div
        style={{ "--d": 480 } as CSSProperties}
        className={`${intro.step} pointer-events-none absolute bottom-10 right-10 z-10 max-w-[60%] text-right`}
      >
        <p className="font-mono text-[11px] leading-5 text-muted-foreground">
          <span className="text-foreground/85">{readout.label}</span>
          {" — "}
          {readout.desc}
        </p>
      </div>
    </>
  );
}
