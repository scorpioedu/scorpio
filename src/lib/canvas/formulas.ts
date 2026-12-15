// Executable physics formulas aligned with src/app/student/vault/page.tsx, plus a safe
// multi-variable expression evaluator with physics constants from scientific-calculator.tsx.

import { PHYSICS_CONSTANTS } from "@/components/calculator/scientific-calculator";

export interface FormulaVariable {
  key: string;
  label: string;
  unit: string;
  defaultValue: number;
  step?: number;
}

export interface CanvasFormula {
  id: string;
  name: string;
  category: "kinematics" | "dynamics" | "energy" | "thermo" | "optics" | "electricity" | "nuclear";
  latex: string;
  description: string;
  outputKey: string;
  outputLabel: string;
  outputUnit: string;
  inputs: FormulaVariable[];
  compute: (v: Record<string, number>) => number;
}

export const FORMULA_CATEGORIES = [
  { id: "all", name: "All" },
  { id: "kinematics", name: "Kinematics" },
  { id: "dynamics", name: "Dynamics" },
  { id: "energy", name: "Energy & Momentum" },
  { id: "thermo", name: "Thermodynamics" },
  { id: "optics", name: "Waves & Optics" },
  { id: "electricity", name: "Electricity" },
  { id: "nuclear", name: "Nuclear & Atomic" },
] as const;

export const CANVAS_FORMULAS: CanvasFormula[] = [
  // Kinematics
  {
    id: "k1",
    name: "Final Velocity",
    category: "kinematics",
    latex: "v = u + at",
    description: "Final velocity under constant acceleration.",
    outputKey: "v",
    outputLabel: "Final Velocity",
    outputUnit: "m/s",
    inputs: [
      { key: "u", label: "Initial Velocity", unit: "m/s", defaultValue: 0, step: 0.5 },
      { key: "a", label: "Acceleration", unit: "m/s²", defaultValue: 2, step: 0.5 },
      { key: "t", label: "Time", unit: "s", defaultValue: 5, step: 0.5 },
    ],
    compute: (v) => v.u + v.a * v.t,
  },
  {
    id: "k2",
    name: "Displacement",
    category: "kinematics",
    latex: "s = ut + \\frac{1}{2}at^2",
    description: "Displacement over time with constant acceleration.",
    outputKey: "s",
    outputLabel: "Displacement",
    outputUnit: "m",
    inputs: [
      { key: "u", label: "Initial Velocity", unit: "m/s", defaultValue: 4, step: 0.5 },
      { key: "a", label: "Acceleration", unit: "m/s²", defaultValue: 2, step: 0.5 },
      { key: "t", label: "Time", unit: "s", defaultValue: 3, step: 0.5 },
    ],
    compute: (v) => v.u * v.t + 0.5 * v.a * v.t * v.t,
  },
  {
    id: "k3",
    name: "Velocity Squared",
    category: "kinematics",
    latex: "v = \\sqrt{u^2 + 2as}",
    description: "Final speed from acceleration and displacement.",
    outputKey: "v",
    outputLabel: "Final Speed",
    outputUnit: "m/s",
    inputs: [
      { key: "u", label: "Initial Velocity", unit: "m/s", defaultValue: 0, step: 0.5 },
      { key: "a", label: "Acceleration", unit: "m/s²", defaultValue: 9.81, step: 0.5 },
      { key: "s", label: "Displacement", unit: "m", defaultValue: 10, step: 1 },
    ],
    compute: (v) => Math.sqrt(Math.max(0, v.u * v.u + 2 * v.a * v.s)),
  },
  {
    id: "k4",
    name: "Average Velocity",
    category: "kinematics",
    latex: "v_{\\text{avg}} = \\frac{u + v}{2}",
    description: "Mean velocity during constant acceleration.",
    outputKey: "v_avg",
    outputLabel: "Average Velocity",
    outputUnit: "m/s",
    inputs: [
      { key: "u", label: "Initial Velocity", unit: "m/s", defaultValue: 2, step: 0.5 },
      { key: "v", label: "Final Velocity", unit: "m/s", defaultValue: 10, step: 0.5 },
    ],
    compute: (v) => (v.u + v.v) / 2,
  },
  // Dynamics
  {
    id: "d1",
    name: "Newton's Second Law",
    category: "dynamics",
    latex: "F = ma",
    description: "Net force equals mass times acceleration.",
    outputKey: "F",
    outputLabel: "Net Force",
    outputUnit: "N",
    inputs: [
      { key: "m", label: "Mass", unit: "kg", defaultValue: 5, step: 0.5 },
      { key: "a", label: "Acceleration", unit: "m/s²", defaultValue: 3, step: 0.5 },
    ],
    compute: (v) => v.m * v.a,
  },
  {
    id: "d1_acc",
    name: "Acceleration from Net Force",
    category: "dynamics",
    latex: "a = \\frac{F_{\\text{net}}}{m}",
    description: "Acceleration produced by a net force on a mass.",
    outputKey: "a",
    outputLabel: "Acceleration",
    outputUnit: "m/s²",
    inputs: [
      { key: "F", label: "Net Force", unit: "N", defaultValue: 20, step: 1 },
      { key: "m", label: "Mass", unit: "kg", defaultValue: 4, step: 0.5 },
    ],
    compute: (v) => (v.m !== 0 ? v.F / v.m : Number.NaN),
  },
  {
    id: "d2",
    name: "Friction Force",
    category: "dynamics",
    latex: "f = \\mu N",
    description: "Kinetic or maximum static friction force.",
    outputKey: "f",
    outputLabel: "Friction Force",
    outputUnit: "N",
    inputs: [
      { key: "mu", label: "Coefficient μ", unit: "", defaultValue: 0.3, step: 0.05 },
      { key: "N", label: "Normal Force", unit: "N", defaultValue: 50, step: 1 },
    ],
    compute: (v) => v.mu * v.N,
  },
  {
    id: "d3",
    name: "Centripetal Force",
    category: "dynamics",
    latex: "F_c = \\frac{mv^2}{r}",
    description: "Force keeping a mass in circular motion.",
    outputKey: "F_c",
    outputLabel: "Centripetal Force",
    outputUnit: "N",
    inputs: [
      { key: "m", label: "Mass", unit: "kg", defaultValue: 2, step: 0.5 },
      { key: "v", label: "Speed", unit: "m/s", defaultValue: 6, step: 0.5 },
      { key: "r", label: "Radius", unit: "m", defaultValue: 3, step: 0.5 },
    ],
    compute: (v) => (v.r !== 0 ? (v.m * v.v * v.v) / v.r : Number.NaN),
  },
  {
    id: "d4",
    name: "Gravitational Force",
    category: "dynamics",
    latex: "F = G\\frac{m_1 m_2}{r^2}",
    description: "Universal gravitation between two masses.",
    outputKey: "F",
    outputLabel: "Gravitational Force",
    outputUnit: "N",
    inputs: [
      { key: "m1", label: "Mass 1", unit: "kg", defaultValue: 5.97e24, step: 1 },
      { key: "m2", label: "Mass 2", unit: "kg", defaultValue: 1000, step: 10 },
      { key: "r", label: "Distance", unit: "m", defaultValue: 6.37e6, step: 1000 },
    ],
    compute: (v) => (v.r !== 0 ? (6.6743e-11 * v.m1 * v.m2) / (v.r * v.r) : Number.NaN),
  },
  // Energy & Momentum
  {
    id: "e1",
    name: "Kinetic Energy",
    category: "energy",
    latex: "K = \\frac{1}{2}mv^2",
    description: "Translational kinetic energy.",
    outputKey: "KE",
    outputLabel: "Kinetic Energy",
    outputUnit: "J",
    inputs: [
      { key: "m", label: "Mass", unit: "kg", defaultValue: 2, step: 0.5 },
      { key: "v", label: "Velocity", unit: "m/s", defaultValue: 5, step: 0.5 },
    ],
    compute: (v) => 0.5 * v.m * v.v * v.v,
  },
  {
    id: "e3",
    name: "Gravitational PE",
    category: "energy",
    latex: "U_g = mgh",
    description: "Gravitational potential energy near Earth's surface.",
    outputKey: "PE",
    outputLabel: "Potential Energy",
    outputUnit: "J",
    inputs: [
      { key: "m", label: "Mass", unit: "kg", defaultValue: 2, step: 0.5 },
      { key: "g", label: "Gravity", unit: "m/s²", defaultValue: 9.81, step: 0.1 },
      { key: "h", label: "Height", unit: "m", defaultValue: 5, step: 0.5 },
    ],
    compute: (v) => v.m * v.g * v.h,
  },
  {
    id: "e4",
    name: "Momentum",
    category: "energy",
    latex: "p = mv",
    description: "Linear momentum of a moving mass.",
    outputKey: "p",
    outputLabel: "Momentum",
    outputUnit: "kg·m/s",
    inputs: [
      { key: "m", label: "Mass", unit: "kg", defaultValue: 3, step: 0.5 },
      { key: "v", label: "Velocity", unit: "m/s", defaultValue: 4, step: 0.5 },
    ],
    compute: (v) => v.m * v.v,
  },
  {
    id: "e5",
    name: "Elastic Potential Energy",
    category: "energy",
    latex: "U_s = \\frac{1}{2}kx^2",
    description: "Energy stored in a compressed or stretched spring.",
    outputKey: "U_s",
    outputLabel: "Spring Energy",
    outputUnit: "J",
    inputs: [
      { key: "k", label: "Spring Constant", unit: "N/m", defaultValue: 200, step: 10 },
      { key: "x", label: "Displacement", unit: "m", defaultValue: 0.2, step: 0.05 },
    ],
    compute: (v) => 0.5 * v.k * v.x * v.x,
  },
  // Thermodynamics
  {
    id: "t1",
    name: "First Law of Thermo",
    category: "thermo",
    latex: "\\Delta U = Q - W",
    description: "Change in internal energy from heat added and work done by gas.",
    outputKey: "dU",
    outputLabel: "Δ Internal Energy",
    outputUnit: "J",
    inputs: [
      { key: "Q", label: "Heat Added", unit: "J", defaultValue: 500, step: 25 },
      { key: "W", label: "Work Done", unit: "J", defaultValue: 200, step: 25 },
    ],
    compute: (v) => v.Q - v.W,
  },
  {
    id: "t2",
    name: "Ideal Gas Pressure",
    category: "thermo",
    latex: "P = \\frac{nRT}{V}",
    description: "Pressure from moles, temperature, and volume.",
    outputKey: "P",
    outputLabel: "Pressure",
    outputUnit: "Pa",
    inputs: [
      { key: "n", label: "Moles", unit: "mol", defaultValue: 1, step: 0.25 },
      { key: "T", label: "Temperature", unit: "K", defaultValue: 300, step: 10 },
      { key: "V", label: "Volume", unit: "m³", defaultValue: 0.025, step: 0.005 },
    ],
    compute: (v) => (v.V !== 0 ? (v.n * 8.314462618 * v.T) / v.V : Number.NaN),
  },
  {
    id: "t3",
    name: "Specific Heat",
    category: "thermo",
    latex: "Q = mc\\Delta T",
    description: "Thermal energy transferred for a temperature change.",
    outputKey: "Q",
    outputLabel: "Heat Transfer",
    outputUnit: "J",
    inputs: [
      { key: "m", label: "Mass", unit: "kg", defaultValue: 1, step: 0.25 },
      { key: "c", label: "Specific Heat", unit: "J/(kg·K)", defaultValue: 4186, step: 100 },
      { key: "dT", label: "ΔT", unit: "K", defaultValue: 10, step: 1 },
    ],
    compute: (v) => v.m * v.c * v.dT,
  },
  // Waves & Optics
  {
    id: "w1",
    name: "Wave Speed",
    category: "optics",
    latex: "v = f\\lambda",
    description: "Wave speed from frequency and wavelength.",
    outputKey: "v",
    outputLabel: "Wave Speed",
    outputUnit: "m/s",
    inputs: [
      { key: "f", label: "Frequency", unit: "Hz", defaultValue: 440, step: 10 },
      { key: "lambda", label: "Wavelength", unit: "m", defaultValue: 0.78, step: 0.05 },
    ],
    compute: (v) => v.f * v.lambda,
  },
  {
    id: "w2",
    name: "Snell's Law (θ₂)",
    category: "optics",
    latex: "\\theta_2 = \\arcsin\\left(\\frac{n_1}{n_2}\\sin\\theta_1\\right)",
    description: "Refracted angle in degrees across a boundary.",
    outputKey: "theta2",
    outputLabel: "Refracted Angle",
    outputUnit: "°",
    inputs: [
      { key: "n1", label: "Index n₁", unit: "", defaultValue: 1.0, step: 0.05 },
      { key: "n2", label: "Index n₂", unit: "", defaultValue: 1.5, step: 0.05 },
      { key: "theta1", label: "Incident θ₁", unit: "°", defaultValue: 40, step: 1 },
    ],
    compute: (v) => {
      if (v.n2 === 0) return Number.NaN;
      const ratio = (v.n1 / v.n2) * Math.sin((v.theta1 * Math.PI) / 180);
      if (Math.abs(ratio) > 1) return Number.NaN;
      return (Math.asin(ratio) * 180) / Math.PI;
    },
  },
  {
    id: "w3",
    name: "Thin Lens Image Distance",
    category: "optics",
    latex: "d_i = \\left(\\frac{1}{f} - \\frac{1}{d_o}\\right)^{-1}",
    description: "Image distance from focal length and object distance.",
    outputKey: "di",
    outputLabel: "Image Distance",
    outputUnit: "cm",
    inputs: [
      { key: "f", label: "Focal Length", unit: "cm", defaultValue: 10, step: 1 },
      { key: "do", label: "Object Distance", unit: "cm", defaultValue: 30, step: 1 },
    ],
    compute: (v) => {
      if (v.f === 0 || v.do === 0) return Number.NaN;
      const inv = 1 / v.f - 1 / v.do;
      return Math.abs(inv) < 1e-12 ? Number.NaN : 1 / inv;
    },
  },
  // Electricity
  {
    id: "el1",
    name: "Ohm's Law (Current)",
    category: "electricity",
    latex: "I = \\frac{V}{R}",
    description: "Current through a resistor from voltage and resistance.",
    outputKey: "I",
    outputLabel: "Current",
    outputUnit: "A",
    inputs: [
      { key: "V", label: "Voltage", unit: "V", defaultValue: 12, step: 1 },
      { key: "R", label: "Resistance", unit: "Ω", defaultValue: 6, step: 0.5 },
    ],
    compute: (v) => (v.R !== 0 ? v.V / v.R : Number.NaN),
  },
  {
    id: "el1_v",
    name: "Ohm's Law (Voltage)",
    category: "electricity",
    latex: "V = IR",
    description: "Voltage drop across a resistor.",
    outputKey: "V",
    outputLabel: "Voltage",
    outputUnit: "V",
    inputs: [
      { key: "I", label: "Current", unit: "A", defaultValue: 2, step: 0.25 },
      { key: "R", label: "Resistance", unit: "Ω", defaultValue: 6, step: 0.5 },
    ],
    compute: (v) => v.I * v.R,
  },
  {
    id: "el2",
    name: "Electrical Power",
    category: "electricity",
    latex: "P = IV",
    description: "Rate of electrical energy transfer.",
    outputKey: "P",
    outputLabel: "Power",
    outputUnit: "W",
    inputs: [
      { key: "I", label: "Current", unit: "A", defaultValue: 2, step: 0.25 },
      { key: "V", label: "Voltage", unit: "V", defaultValue: 12, step: 1 },
    ],
    compute: (v) => v.I * v.V,
  },
  {
    id: "el3",
    name: "Coulomb's Law",
    category: "electricity",
    latex: "F = k_e\\frac{|q_1 q_2|}{r^2}",
    description: "Electrostatic force magnitude between point charges.",
    outputKey: "F",
    outputLabel: "Electric Force",
    outputUnit: "N",
    inputs: [
      { key: "q1", label: "Charge q₁", unit: "C", defaultValue: 1e-6, step: 1e-6 },
      { key: "q2", label: "Charge q₂", unit: "C", defaultValue: 2e-6, step: 1e-6 },
      { key: "r", label: "Separation", unit: "m", defaultValue: 0.1, step: 0.01 },
    ],
    compute: (v) =>
      v.r !== 0 ? (8.9875517923e9 * Math.abs(v.q1 * v.q2)) / (v.r * v.r) : Number.NaN,
  },
  // Nuclear & Atomic
  {
    id: "n1",
    name: "Mass-Energy",
    category: "nuclear",
    latex: "E = mc^2",
    description: "Rest energy equivalence of a mass.",
    outputKey: "E",
    outputLabel: "Energy",
    outputUnit: "J",
    inputs: [{ key: "m", label: "Mass", unit: "kg", defaultValue: 1e-12, step: 1e-13 }],
    compute: (v) => v.m * 299792458 * 299792458,
  },
  {
    id: "n2",
    name: "Photon Energy",
    category: "nuclear",
    latex: "E = hf",
    description: "Energy of a photon in Joules from frequency.",
    outputKey: "E",
    outputLabel: "Photon Energy",
    outputUnit: "J",
    inputs: [{ key: "f", label: "Frequency", unit: "Hz", defaultValue: 5e14, step: 1e13 }],
    compute: (v) => 6.62607015e-34 * v.f,
  },
  {
    id: "n3",
    name: "Radioactive Decay",
    category: "nuclear",
    latex: "N(t) = N_0 e^{-\\lambda t}",
    description: "Remaining nuclei after time t.",
    outputKey: "N",
    outputLabel: "Remaining Nuclei",
    outputUnit: "",
    inputs: [
      { key: "N0", label: "Initial N₀", unit: "", defaultValue: 1000, step: 50 },
      { key: "lambda", label: "Decay λ", unit: "s⁻¹", defaultValue: 0.1, step: 0.02 },
      { key: "t", label: "Time", unit: "s", defaultValue: 10, step: 1 },
    ],
    compute: (v) => v.N0 * Math.exp(-v.lambda * v.t),
  },
];

export const FORMULA_MAP: Record<string, CanvasFormula> = Object.fromEntries(
  CANVAS_FORMULAS.map((f) => [f.id, f]),
);

// ─── Safe Multi-Variable Expression Evaluator ────────────────────────────────
// No eval / Function: recursive-descent parser supporting multiple variables + physics constants.

const MATH_FNS: Record<string, (x: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sqrt: Math.sqrt,
  abs: Math.abs,
  exp: Math.exp,
  ln: Math.log,
  log: Math.log10,
  deg: (r) => (r * 180) / Math.PI,
  rad: (d) => (d * Math.PI) / 180,
};

const BUILTIN_CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  g: 9.80665,
  c: 299792458,
  G: 6.6743e-11,
  k_e: 8.9875517923e9,
  h: 6.62607015e-34,
  R: 8.314462618,
  k_B: 1.380649e-23,
  N_A: 6.02214076e23,
};

export function extractExpressionVariables(src: string): string[] {
  const toks = src.match(/\d*\.?\d+(?:[eE][+-]?\d+)?|[A-Za-z_]\w*|[-+*/^()]/g) ?? [];
  const vars: string[] = [];
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (!/^[A-Za-z_]/.test(t)) continue;
    if (t in MATH_FNS && toks[i + 1] === "(") continue;
    if (t in BUILTIN_CONSTANTS) continue;
    if (!vars.includes(t)) vars.push(t);
  }
  return vars;
}

export function evaluateExpression(
  src: string,
  vars: Record<string, number>,
): { value?: number; error?: string } {
  const trimmed = src.trim();
  if (!trimmed) return { error: "Enter an expression" };
  const toks = trimmed.match(/\d*\.?\d+(?:[eE][+-]?\d+)?|[A-Za-z_]\w*|[-+*/^()]/g) ?? [];
  if (toks.join("") !== trimmed.replace(/\s+/g, "")) {
    return { error: "Unsupported character in expression" };
  }
  let idx = 0;
  const peek = () => toks[idx];
  const take = () => toks[idx++];

  function expr(): number {
    let left = term();
    while (peek() === "+" || peek() === "-") {
      const op = take();
      const right = term();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }

  function term(): number {
    let left = unary();
    while (peek() === "*" || peek() === "/") {
      const op = take();
      const right = unary();
      left = op === "*" ? left * right : left / right;
    }
    return left;
  }

  function unary(): number {
    if (peek() === "-") {
      take();
      return -unary();
    }
    if (peek() === "+") {
      take();
      return unary();
    }
    return power();
  }

  function power(): number {
    const base = atom();
    if (peek() === "^") {
      take();
      return base ** unary();
    }
    return base;
  }

  function atom(): number {
    const t = take();
    if (t === undefined) throw new Error("Expression ends unexpectedly");
    if (t === "(") {
      const val = expr();
      if (take() !== ")") throw new Error("Missing closing parenthesis");
      return val;
    }
    if (/^[\d.]/.test(t)) {
      const n = Number(t);
      if (!Number.isFinite(n)) throw new Error(`Invalid number "${t}"`);
      return n;
    }
    if (t in MATH_FNS && peek() === "(") {
      take();
      const arg = expr();
      if (take() !== ")") throw new Error(`Missing ) after ${t}(...)`);
      return MATH_FNS[t](arg);
    }
    if (t in vars) {
      return vars[t];
    }
    if (t in BUILTIN_CONSTANTS) {
      return BUILTIN_CONSTANTS[t];
    }
    throw new Error(`Unknown symbol "${t}"`);
  }

  try {
    const value = expr();
    if (idx < toks.length) return { error: `Unexpected "${toks[idx]}"` };
    if (!Number.isFinite(value)) return { error: "Result is undefined or infinite" };
    return { value };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Invalid expression" };
  }
}

export function formatCanvasNumber(n: number): string {
  if (!Number.isFinite(n)) return "—";
  if (n === 0) return "0";
  const abs = Math.abs(n);
  if (abs >= 1e5 || (abs > 0 && abs < 1e-3)) {
    return n.toExponential(3);
  }
  return Number(n.toPrecision(4)).toString();
}

export function hasUnitMismatch(fromUnit?: string, toUnit?: string): boolean {
  const a = (fromUnit ?? "").trim();
  const b = (toUnit ?? "").trim();
  if (!a || !b) return false;
  const norm = (u: string) => (u === "deg" ? "°" : u);
  return norm(a) !== norm(b);
}

export { PHYSICS_CONSTANTS };
