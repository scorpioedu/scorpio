// Parameterized physics diagram templates backed by Scorpio's render(src) engine
// (src/lib/diagram/index.ts) and circuit solver (src/lib/diagram/circuit-solve.ts).

import { render, type Result as RenderResult } from "@/lib/diagram";
import { parse } from "@/lib/diagram/parse";
import { circuitFromDoc, solveCircuit, type CircuitSolution } from "@/lib/diagram/circuit-solve";
import type { DiagramNodeData, DiagramPresetId, PortValue } from "./types";

export interface DiagramParamSpec {
  key: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
}

export interface DiagramPreset {
  id: DiagramPresetId;
  name: string;
  kind: "fbd" | "circuit" | "ray" | "wave" | "pv" | "rigid" | "levels" | "plot";
  category: string;
  description: string;
  params: DiagramParamSpec[];
  buildSource: (p: Record<string, number>) => string;
  /** Extra physics outputs computed from params when the diagram kind doesn't return a model (e.g., fbd, plot). */
  extraOutputs?: (p: Record<string, number>) => Record<string, PortValue>;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const clampLen = (val: number, scale: number) => {
  if (val <= 0.01) return 0;
  return r2(Math.max(0.35, Math.min(2.4, val / Math.max(scale, 1e-6))));
};

export const DIAGRAM_PRESETS: DiagramPreset[] = [
  {
    id: "fbd-incline",
    name: "Incline Free-Body Diagram",
    kind: "fbd",
    category: "Mechanics",
    description: "Block on an inclined plane with weight, normal, applied force, and friction.",
    params: [
      { key: "m", label: "Mass", unit: "kg", min: 0.5, max: 20, step: 0.5, defaultValue: 5 },
      { key: "tilt", label: "Incline θ", unit: "°", min: 0, max: 60, step: 1, defaultValue: 30 },
      {
        key: "F_app",
        label: "Applied Force",
        unit: "N",
        min: 0,
        max: 120,
        step: 1,
        defaultValue: 40,
      },
      { key: "mu", label: "Friction μ", unit: "", min: 0, max: 1, step: 0.05, defaultValue: 0.2 },
    ],
    buildSource: (p) => {
      const m = Math.max(0.1, p.m ?? 5);
      const tilt = Math.max(0, Math.min(75, p.tilt ?? 30));
      const F_app = Math.max(0, p.F_app ?? 40);
      const mu = Math.max(0, p.mu ?? 0.2);
      const rad = (tilt * Math.PI) / 180;
      const Fg = m * 9.81;
      const Fn = Fg * Math.cos(rad);
      const fk = mu * Fn;
      const scale = Math.max(Fg, F_app, 10) / 1.8;
      const lines = [
        tilt > 0 ? `fbd box "m" tilt=${r2(tilt)}` : `fbd box "m"`,
        `f down F_g ${clampLen(Fg, scale)}`,
        `f ${r2(90 + tilt)} F_N ${clampLen(Fn, scale)}`,
      ];
      if (F_app > 0.01) {
        lines.push(`f ${r2(tilt)} F_{app} ${clampLen(F_app, scale)}`);
      }
      if (fk > 0.01) {
        lines.push(`f ${r2(180 + tilt)} f_k ${clampLen(fk, scale)}`);
      }
      return lines.join("\n");
    },
    extraOutputs: (p) => {
      const m = Math.max(0.1, p.m ?? 5);
      const tilt = Math.max(0, Math.min(75, p.tilt ?? 30));
      const F_app = Math.max(0, p.F_app ?? 40);
      const mu = Math.max(0, p.mu ?? 0.2);
      const rad = (tilt * Math.PI) / 180;
      const Fg = m * 9.81;
      const Fn = Fg * Math.cos(rad);
      const fk = mu * Fn;
      const Fnet = F_app - Fg * Math.sin(rad) - fk;
      return {
        F_g: { value: Fg, unit: "N", label: "Weight" },
        F_N: { value: Fn, unit: "N", label: "Normal Force" },
        f_k: { value: fk, unit: "N", label: "Friction" },
        F_net: { value: Fnet, unit: "N", label: "Net Force (slope)" },
        a: { value: Fnet / m, unit: "m/s²", label: "Acceleration" },
      };
    },
  },
  {
    id: "circuit-series-parallel",
    name: "Series-Parallel DC Circuit",
    kind: "circuit",
    category: "Electricity",
    description: "Battery driving R₁ in series with parallel branches R₂ ∥ R₃. Live nodal solver.",
    params: [
      { key: "V", label: "Battery EMF", unit: "V", min: 1, max: 48, step: 1, defaultValue: 12 },
      { key: "R1", label: "Resistor R₁", unit: "Ω", min: 1, max: 100, step: 1, defaultValue: 4 },
      { key: "R2", label: "Resistor R₂", unit: "Ω", min: 1, max: 100, step: 1, defaultValue: 6 },
      { key: "R3", label: "Resistor R₃", unit: "Ω", min: 1, max: 100, step: 1, defaultValue: 3 },
    ],
    buildSource: (p) => {
      const V = Math.max(0.5, p.V ?? 12);
      const R1 = Math.max(0.5, p.R1 ?? 4);
      const R2 = Math.max(0.5, p.R2 ?? 6);
      const R3 = Math.max(0.5, p.R3 ?? 3);
      return [
        "circuit",
        `battery a c ${r2(V)}V "ε"`,
        `resistor a b ${r2(R1)}Ω R_1 i=I`,
        `parallel b c resistor ${r2(R2)}Ω R_2 resistor ${r2(R3)}Ω R_3`,
        "ground c",
      ].join("\n");
    },
  },
  {
    id: "ray-lens",
    name: "Thin Lens Ray Diagram",
    kind: "ray",
    category: "Optics",
    description: "Converging or diverging thin lens with computed image distance & magnification.",
    params: [
      {
        key: "f",
        label: "Focal Length f",
        unit: "cm",
        min: -30,
        max: 30,
        step: 1,
        defaultValue: 10,
      },
      {
        key: "do",
        label: "Object Distance d₀",
        unit: "cm",
        min: 4,
        max: 60,
        step: 1,
        defaultValue: 30,
      },
      {
        key: "ho",
        label: "Object Height h₀",
        unit: "cm",
        min: 1,
        max: 12,
        step: 0.5,
        defaultValue: 4,
      },
    ],
    buildSource: (p) => {
      let f = p.f ?? 10;
      if (Math.abs(f) < 1) f = f < 0 ? -1 : 1;
      const doVal = Math.max(2, p.do ?? 30);
      const hoVal = Math.max(0.5, p.ho ?? 4);
      return [`ray lens f=${r2(f)} unit=cm num`, `obj ${r2(doVal)} h=${r2(hoVal)}`].join("\n");
    },
  },
  {
    id: "ray-refract",
    name: "Snell's Law Refraction",
    kind: "ray",
    category: "Optics",
    description: "Light crossing an optical boundary with critical angle and TIR calculation.",
    params: [
      { key: "n1", label: "Index n₁", unit: "", min: 1, max: 2.5, step: 0.05, defaultValue: 1.0 },
      { key: "n2", label: "Index n₂", unit: "", min: 1, max: 2.5, step: 0.05, defaultValue: 1.5 },
      {
        key: "theta1",
        label: "Incident θ₁",
        unit: "°",
        min: 5,
        max: 85,
        step: 1,
        defaultValue: 40,
      },
    ],
    buildSource: (p) => {
      const n1 = Math.max(1, p.n1 ?? 1);
      const n2 = Math.max(1, p.n2 ?? 1.5);
      const th = Math.max(1, Math.min(89, p.theta1 ?? 40));
      return `ray refract n1=${r2(n1)} n2=${r2(n2)} in=${r2(th)} reflect m1="n_1" m2="n_2"`;
    },
  },
  {
    id: "wave-standing",
    name: "Standing Wave Harmonic",
    kind: "wave",
    category: "Waves",
    description: "Standing wave on a fixed string with computed wavelength, nodes, and antinodes.",
    params: [
      { key: "n", label: "Harmonic n", unit: "", min: 1, max: 6, step: 1, defaultValue: 3 },
      {
        key: "L",
        label: "String Length L",
        unit: "m",
        min: 0.5,
        max: 10,
        step: 0.5,
        defaultValue: 2,
      },
    ],
    buildSource: (p) => {
      const n = Math.max(1, Math.min(8, Math.round(p.n ?? 3)));
      const L = Math.max(0.2, p.L ?? 2);
      return `wave string n=${n} L=${r2(L)} unit=m`;
    },
  },
  {
    id: "wave-double",
    name: "Double-Slit Interference",
    kind: "wave",
    category: "Waves",
    description: "Two-slit intensity pattern with single-slit diffraction envelope.",
    params: [
      { key: "orders", label: "Orders", unit: "", min: 1, max: 4, step: 1, defaultValue: 2 },
      { key: "da", label: "Slit Ratio d/a", unit: "", min: 2, max: 8, step: 1, defaultValue: 4 },
    ],
    buildSource: (p) => {
      const orders = Math.max(1, Math.min(5, Math.round(p.orders ?? 2)));
      const da = Math.max(2, Math.min(10, Math.round(p.da ?? 4)));
      return `wave double orders=${orders} da=${da}`;
    },
  },
  {
    id: "pv-cycle",
    name: "Thermodynamic P-V Cycle",
    kind: "pv",
    category: "Thermodynamics",
    description: "Closed thermodynamic cycle with isothermal expansion and computed net work.",
    params: [
      { key: "V1", label: "Min Volume V₁", unit: "L", min: 1, max: 6, step: 0.5, defaultValue: 1 },
      { key: "V2", label: "Max Volume V₂", unit: "L", min: 2, max: 12, step: 0.5, defaultValue: 4 },
      {
        key: "P1",
        label: "High Pressure P₁",
        unit: "kPa",
        min: 150,
        max: 800,
        step: 25,
        defaultValue: 400,
      },
      {
        key: "P_low",
        label: "Low Pressure P₀",
        unit: "kPa",
        min: 50,
        max: 300,
        step: 25,
        defaultValue: 100,
      },
    ],
    buildSource: (p) => {
      const V1 = Math.max(0.5, p.V1 ?? 1);
      const V2 = Math.max(V1 + 0.5, p.V2 ?? 4);
      const P1 = Math.max(100, p.P1 ?? 400);
      const P_iso_end = (P1 * V1) / V2;
      const P_low = Math.min(Math.max(20, p.P_low ?? 100), Math.max(20, P_iso_end - 10));
      return [
        "pv num P=kPa V=L",
        `state A V=${r2(V1)} P=${r2(P1)}`,
        `state B V=${r2(V2)}`,
        `state C V=${r2(V2)} P=${r2(P_low)}`,
        `state D V=${r2(V1)} P=${r2(P_low)}`,
        "isothermal A B",
        "isochoric B C",
        "isobaric C D",
        "isochoric D A",
        "shade cycle",
      ].join("\n");
    },
  },
  {
    id: "rigid-rod",
    name: "Rigid Rod & Torque Balance",
    kind: "rigid",
    category: "Mechanics",
    description: "Extended rod with pivot and vertical forces; computes net torque and net force.",
    params: [
      { key: "L", label: "Rod Length L", unit: "m", min: 2, max: 10, step: 0.5, defaultValue: 4 },
      { key: "pivot", label: "Pivot Pos", unit: "m", min: 0, max: 4, step: 0.5, defaultValue: 1 },
      { key: "F1", label: "Down Force F₁", unit: "N", min: 1, max: 30, step: 1, defaultValue: 10 },
      { key: "F2", label: "Up Force F₂", unit: "N", min: 1, max: 30, step: 1, defaultValue: 6 },
    ],
    buildSource: (p) => {
      const L = Math.max(1, p.L ?? 4);
      const piv = Math.max(0, Math.min(L, p.pivot ?? 1));
      const F1 = Math.max(0.5, p.F1 ?? 10);
      const F2 = Math.max(0.5, p.F2 ?? 6);
      const mid = r2(L / 2);
      return [
        `rigid rod L=${r2(L)} unit=m`,
        `pivot ${r2(piv)}`,
        `f ${mid} down F_1 ${r2(F1)}`,
        `f ${r2(L)} up F_2 ${r2(F2)}`,
      ].join("\n");
    },
  },
  {
    id: "levels-atom",
    name: "Hydrogen Energy Levels",
    kind: "levels",
    category: "Modern Physics",
    description: "Atomic energy levels with photon energy, wavelength, and frequency calculation.",
    params: [
      {
        key: "n_from",
        label: "Start Level nᵢ",
        unit: "",
        min: 1,
        max: 4,
        step: 1,
        defaultValue: 3,
      },
      { key: "n_to", label: "End Level n_f", unit: "", min: 1, max: 4, step: 1, defaultValue: 2 },
    ],
    buildSource: (p) => {
      const from = Math.max(1, Math.min(4, Math.round(p.n_from ?? 3)));
      let to = Math.max(1, Math.min(4, Math.round(p.n_to ?? 2)));
      if (to === from) to = from === 1 ? 2 : 1;
      return [
        "levels unit=eV",
        'level -13.6 "n=1"',
        'level -3.4 "n=2"',
        'level -1.51 "n=3"',
        'level -0.85 "n=4"',
        `trans ${from} ${to} show=lambda`,
      ].join("\n");
    },
  },
  {
    id: "plot-kinematics",
    name: "Velocity-Time Graph",
    kind: "plot",
    category: "Mechanics",
    description: "Linear v(t) kinematics plot with shaded displacement area under the curve.",
    params: [
      { key: "v0", label: "Initial v₀", unit: "m/s", min: -10, max: 20, step: 1, defaultValue: 2 },
      { key: "a", label: "Accel a", unit: "m/s²", min: -5, max: 10, step: 0.5, defaultValue: 3 },
      { key: "t_max", label: "Duration t", unit: "s", min: 1, max: 12, step: 1, defaultValue: 6 },
    ],
    buildSource: (p) => {
      const v0 = p.v0 ?? 2;
      const a = p.a ?? 3;
      const tmax = Math.max(1, p.t_max ?? 6);
      const vf = v0 + a * tmax;
      const yMin = Math.min(0, Math.floor(Math.min(v0, vf) - 2));
      const yMax = Math.max(4, Math.ceil(Math.max(v0, vf) + 2));
      const expr = `${r2(v0)}+(${r2(a)})*t`;
      return [
        `plot x=t[s] y=v[m/s] xr=0,${r2(tmax)} yr=${yMin},${yMax} grid`,
        `fn ${expr} 0..${r2(tmax)}`,
        `shade 0..${r2(tmax)}`,
      ].join("\n");
    },
    extraOutputs: (p) => {
      const v0 = p.v0 ?? 2;
      const a = p.a ?? 3;
      const tmax = Math.max(1, p.t_max ?? 6);
      return {
        v_f: { value: v0 + a * tmax, unit: "m/s", label: "Final Velocity" },
        dx: { value: v0 * tmax + 0.5 * a * tmax * tmax, unit: "m", label: "Displacement" },
      };
    },
  },
];

export const DIAGRAM_PRESET_MAP: Record<DiagramPresetId, DiagramPreset> = Object.fromEntries(
  DIAGRAM_PRESETS.map((p) => [p.id, p]),
) as Record<DiagramPresetId, DiagramPreset>;

export function defaultDiagramParams(presetId: DiagramPresetId): Record<string, number> {
  const preset = DIAGRAM_PRESET_MAP[presetId];
  return Object.fromEntries(preset.params.map((spec) => [spec.key, spec.defaultValue]));
}

export interface DiagramEvaluation {
  source: string;
  renderResult: RenderResult;
  circuitSolution?: CircuitSolution;
  outputs: Record<string, PortValue>;
}

export function evaluateDiagramData(
  data: DiagramNodeData,
  resolvedParams: Record<string, number>,
): DiagramEvaluation {
  const preset = DIAGRAM_PRESET_MAP[data.presetId] ?? DIAGRAM_PRESETS[0];
  const source = data.mode === "source" ? data.customSource : preset.buildSource(resolvedParams);
  const renderResult = render(source);
  const outputs: Record<string, PortValue> = {};

  if (data.mode === "params" && preset.extraOutputs) {
    Object.assign(outputs, preset.extraOutputs(resolvedParams));
  }

  // Extract outputs from ray model
  if (renderResult.ray) {
    const r = renderResult.ray;
    if (r.kind === "lens" || r.kind === "mirror") {
      if (r.di !== null) outputs.d_i = { value: r.di, unit: "cm", label: "Image dist dᵢ" };
      if (r.hi !== null) outputs.h_i = { value: r.hi, unit: "cm", label: "Image height hᵢ" };
      if (r.m !== null) outputs.M = { value: r.m, unit: "×", label: "Magnification" };
    } else if (r.kind === "refraction") {
      if (r.theta2 !== null)
        outputs.theta_2 = { value: r.theta2, unit: "°", label: "Refracted θ₂" };
      if (r.critical !== null)
        outputs.theta_c = { value: r.critical, unit: "°", label: "Critical θ_c" };
    }
  }

  // Extract outputs from wave model
  if (renderResult.wave) {
    const w = renderResult.wave;
    if (w.kind === "standing") {
      if (w.wavelength !== undefined)
        outputs.lambda = { value: w.wavelength, unit: "m", label: "Wavelength λ" };
      outputs.nodes = { value: w.nodes.length, unit: "", label: "Nodes" };
      outputs.antinodes = { value: w.antinodes.length, unit: "", label: "Antinodes" };
    } else if (w.kind === "travelling") {
      if (w.wavelength !== undefined)
        outputs.lambda = { value: w.wavelength, unit: "m", label: "Wavelength λ" };
      if (w.amplitude !== undefined)
        outputs.A = { value: w.amplitude, unit: "m", label: "Amplitude" };
    } else if (w.kind === "double-slit" || w.kind === "single-slit") {
      outputs.orders = { value: w.orders, unit: "", label: "Orders" };
      if (w.spacing !== undefined)
        outputs.dy = { value: w.spacing, unit: "m", label: "Fringe spacing" };
    }
  }

  // Extract outputs from P-V model
  if (renderResult.pv) {
    const pv = renderResult.pv;
    if (pv.netWorkJ !== undefined) {
      outputs.W_net = { value: pv.netWorkJ, unit: "J", label: "Net Work" };
    } else if (pv.netWork !== undefined) {
      outputs.W_net = { value: pv.netWork, unit: "", label: "Net Work" };
    }
    const firstProc = pv.processes[0];
    if (firstProc) {
      outputs.W_1 = {
        value: firstProc.workJ ?? firstProc.work,
        unit: firstProc.workJ !== undefined ? "J" : "",
        label: `Work ${firstProc.from}→${firstProc.to}`,
      };
    }
    if (pv.states.B) {
      outputs.P_B = { value: pv.states.B.P, unit: pv.unitP ?? "", label: "Pressure P_B" };
    }
  }

  // Extract outputs from energy levels model
  if (renderResult.levels) {
    const tr = renderResult.levels.transitions[0];
    if (tr) {
      outputs.dE = { value: tr.dE, unit: renderResult.levels.unit, label: "Photon ΔE" };
      if (tr.wavelengthNm !== undefined)
        outputs.lambda_nm = { value: tr.wavelengthNm, unit: "nm", label: "Wavelength" };
      if (tr.frequencyHz !== undefined)
        outputs.f_Hz = { value: tr.frequencyHz, unit: "Hz", label: "Frequency" };
    }
  }

  // Extract outputs from rigid body model
  if (renderResult.rigid) {
    const rg = renderResult.rigid;
    outputs.tau_net = { value: rg.netTorque, unit: "N·m", label: "Net Torque" };
    outputs.F_net_x = { value: rg.netForce[0], unit: "N", label: "Net Force X" };
    outputs.F_net_y = { value: rg.netForce[1], unit: "N", label: "Net Force Y" };
  }

  // Run circuit solver whenever the parsed document is a circuit
  let circuitSolution: CircuitSolution | undefined;
  const parsed = parse(source);
  if (parsed.doc?.kind === "circuit") {
    const errs = [...parsed.errors];
    const circuit = circuitFromDoc(parsed.doc, errs);
    if (errs.length === 0) {
      const sol = solveCircuit(circuit);
      circuitSolution = sol;
      if (sol.ok) {
        if (sol.req !== undefined && Number.isFinite(sol.req)) {
          outputs.R_eq = { value: sol.req, unit: "Ω", label: "Equiv. Resistance" };
        }
        if (sol.source) {
          outputs.I_total = { value: sol.source.current, unit: "A", label: "Total Current" };
          outputs.V_term = {
            value: sol.source.terminalVoltage,
            unit: "V",
            label: "Terminal Voltage",
          };
          outputs.P_total = {
            value: sol.source.terminalVoltage * sol.source.current,
            unit: "W",
            label: "Total Power",
          };
        }
        if (sol.tau !== undefined && Number.isFinite(sol.tau)) {
          outputs.tau = { value: sol.tau, unit: "s", label: "Time Constant τ" };
        }
      }
    }
  }

  return { source, renderResult, circuitSolution, outputs };
}
