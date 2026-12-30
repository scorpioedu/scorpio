// The IDs are stored in courses.restrictedFormulaIds. A renamed equation must keep its ID.
export interface Formula {
  id: string;
  name: string;
  formula?: string;
  latex: string;
  description?: string;
  category: string;
  variables?: Record<string, string>;
  isCustom?: boolean;
}

export interface VaultSettings {
  restrictedFormulaIds?: string[];
  customFormulas?: Formula[];
}

export const TOPICS = [
  { id: "kinematics", name: "Kinematics" },
  { id: "dynamics", name: "Dynamics" },
  { id: "energy", name: "Energy & momentum" },
  { id: "optics", name: "Waves & optics" },
  { id: "thermo", name: "Thermodynamics" },
  { id: "electricity", name: "Electricity" },
  { id: "nuclear", name: "Nuclear & atomic" },
  { id: "custom", name: "Custom formulas" },
];

const FORMULAS: Formula[] = [
  // Kinematics
  {
    id: "k1",
    name: "Final velocity",
    formula: "v = u + at",
    latex: "v = u + at",
    description: "Find the velocity after a given time at constant acceleration.",
    category: "kinematics",
    variables: { v: "Final velocity", u: "Initial velocity", a: "Acceleration", t: "Time" },
  },
  {
    id: "k2",
    name: "Displacement",
    formula: "s = ut + ½at²",
    latex: "s = ut + \\frac{1}{2}at^2",
    description: "Find displacement over a time interval at constant acceleration.",
    category: "kinematics",
    variables: { s: "Displacement", u: "Initial velocity", t: "Time", a: "Acceleration" },
  },
  {
    id: "k3",
    name: "Velocity squared",
    formula: "v² = u² + 2as",
    latex: "v^2 = u^2 + 2as",
    description: "Use when acceleration is constant and time is unknown.",
    category: "kinematics",
    variables: { v: "Final velocity", u: "Initial velocity", a: "Acceleration", s: "Displacement" },
  },
  {
    id: "k4",
    name: "Average velocity",
    formula: "v_avg = (u + v)/2",
    latex: "v_{\\mathrm{avg}} = \\frac{u + v}{2}",
    description: "Average the endpoint velocities only for constant acceleration.",
    category: "kinematics",
    variables: {
      "v_{\\mathrm{avg}}": "Average velocity",
      u: "Initial velocity",
      v: "Final velocity",
    },
  },
  // Dynamics
  {
    id: "d1",
    name: "Newton's second law",
    formula: "F = ma",
    latex: "F = ma",
    description: "Use the net force on a constant mass.",
    category: "dynamics",
    variables: { F: "Net force", m: "Mass", a: "Acceleration" },
  },
  {
    id: "d2",
    name: "Friction force",
    formula: "f = μN",
    latex: "f = \\mu N",
    description:
      "Use the kinetic coefficient for sliding or the static coefficient at impending slip.",
    category: "dynamics",
    variables: { f: "Friction force", "\\mu": "Coefficient of friction", N: "Normal force" },
  },
  {
    id: "d3",
    name: "Centripetal force",
    formula: "Fc = mv²/r",
    latex: "F_c = \\frac{mv^2}{r}",
    description: "The net inward force for circular motion.",
    category: "dynamics",
    variables: { F_c: "Centripetal force", m: "Mass", v: "Speed", r: "Radius" },
  },
  {
    id: "d4",
    name: "Gravitational force",
    formula: "F = G(m1m2)/r²",
    latex: "F = G \\frac{m_1 m_2}{r^2}",
    description: "Force magnitude for two point masses separated by a distance r.",
    category: "dynamics",
    variables: {
      F: "Force",
      G: "Gravitational constant",
      m_1: "Mass 1",
      m_2: "Mass 2",
      r: "Distance",
    },
  },
  // Energy
  {
    id: "e1",
    name: "Kinetic energy",
    formula: "K = ½mv²",
    latex: "K = \\frac{1}{2}mv^2",
    description: "Energy of translational motion at nonrelativistic speeds.",
    category: "energy",
    variables: { K: "Kinetic energy", m: "Mass", v: "Speed" },
  },
  {
    id: "e3",
    name: "Gravitational potential energy",
    formula: "U_g = mgh",
    latex: "U_g = mgh",
    description: "Use height above a reference level in a uniform field.",
    category: "energy",
    variables: { U_g: "Potential energy", m: "Mass", g: "Gravitational acceleration", h: "Height" },
  },
  {
    id: "e4",
    name: "Momentum",
    formula: "p = mv",
    latex: "p = mv",
    description: "Momentum points in the direction of velocity.",
    category: "energy",
    variables: { p: "Momentum", m: "Mass", v: "Velocity" },
  },
  {
    id: "e5",
    name: "Elastic potential energy",
    formula: "U_s = ½kx²",
    latex: "U_s = \\frac{1}{2}kx^2",
    description: "Energy stored in a spring stretched or compressed by x.",
    category: "energy",
    variables: {
      U_s: "Potential energy",
      k: "Spring constant",
      x: "Displacement from equilibrium",
    },
  },
  // Thermodynamics
  {
    id: "t1",
    name: "First law of thermodynamics",
    formula: "ΔU = Q - W",
    latex: "\\Delta U = Q - W",
    description: "Heat added raises internal energy. Work done by the gas lowers it.",
    category: "thermo",
    variables: {
      "\\Delta U": "Change in internal energy",
      Q: "Heat added",
      W: "Work done by the gas",
    },
  },
  {
    id: "t2",
    name: "Ideal gas law",
    formula: "PV = nRT",
    latex: "PV = nRT",
    description: "Use absolute temperature in kelvins.",
    category: "thermo",
    variables: { P: "Pressure", V: "Volume", n: "Moles", R: "Gas constant", T: "Temperature" },
  },
  {
    id: "t3",
    name: "Specific heat",
    formula: "Q = mcΔT",
    latex: "Q = mc\\Delta T",
    description: "Heat transferred during a temperature change with no phase change.",
    category: "thermo",
    variables: {
      Q: "Heat transferred",
      m: "Mass",
      c: "Specific heat",
      "\\Delta T": "Temperature change",
    },
  },
  // Waves & Optics
  {
    id: "w1",
    name: "Wave speed",
    formula: "v = fλ",
    latex: "v = f\\lambda",
    description: "Multiply the frequency by the wavelength in the same medium.",
    category: "optics",
    variables: { v: "Wave speed", f: "Frequency", "\\lambda": "Wavelength" },
  },
  {
    id: "w2",
    name: "Snell's law",
    formula: "n1 sin θ1 = n2 sin θ2",
    latex: "n_1 \\sin \\theta_1 = n_2 \\sin \\theta_2",
    description: "Measure both angles from the normal to the interface.",
    category: "optics",
    variables: {
      n_1: "First refractive index",
      n_2: "Second refractive index",
      "\\theta_1": "Angle of incidence",
      "\\theta_2": "Angle of refraction",
    },
  },
  {
    id: "w3",
    name: "Thin lens equation",
    formula: "1/f = 1/do + 1/di",
    latex: "\\frac{1}{f} = \\frac{1}{d_o} + \\frac{1}{d_i}",
    description: "Relate the object and image distances to the focal length of a thin lens.",
    category: "optics",
    variables: { f: "Focal length", d_o: "Object distance", d_i: "Image distance" },
  },
  // Electricity
  {
    id: "el1",
    name: "Ohm's law",
    formula: "V = IR",
    latex: "V = IR",
    description: "The voltage across an ohmic resistor is proportional to current.",
    category: "electricity",
    variables: { V: "Voltage", I: "Current", R: "Resistance" },
  },
  {
    id: "el2",
    name: "Electrical power",
    formula: "P = IV = I²R = V²/R",
    latex: "P = IV = I^2 R = \\frac{V^2}{R}",
    description: "For a resistor, use any two of voltage, current and resistance.",
    category: "electricity",
    variables: { P: "Power", I: "Current", V: "Voltage", R: "Resistance" },
  },
  {
    id: "el3",
    name: "Coulomb's law",
    formula: "F = k_e|q1q2|/r²",
    latex: "F = k_e \\frac{|q_1 q_2|}{r^2}",
    description: "Force magnitude between two stationary point charges.",
    category: "electricity",
    variables: {
      F: "Force",
      k_e: "Coulomb constant",
      q_1: "First charge",
      q_2: "Second charge",
      r: "Separation",
    },
  },
  // Nuclear
  {
    id: "n1",
    name: "Mass–energy equivalence",
    formula: "E = mc²",
    latex: "E = mc^2",
    description: "Rest energy corresponding to mass m.",
    category: "nuclear",
    variables: { E: "Energy", m: "Mass", c: "Speed of light in vacuum" },
  },
  {
    id: "n2",
    name: "Photon energy",
    formula: "E = hf = hc/λ",
    latex: "E = hf = \\frac{hc}{\\lambda}",
    description: "Use the photon frequency or its wavelength in vacuum.",
    category: "nuclear",
    variables: {
      E: "Energy",
      h: "Planck’s constant",
      f: "Frequency",
      c: "Speed of light in vacuum",
      "\\lambda": "Wavelength in vacuum",
    },
  },
  {
    id: "n3",
    name: "Radioactive decay",
    formula: "N = N0 e^(-λt)",
    latex: "N(t) = N_0 e^{-\\lambda t}",
    description: "Expected number of undecayed nuclei after time t.",
    category: "nuclear",
    variables: {
      N: "Remaining nuclei",
      N_0: "Initial nuclei",
      "\\lambda": "Decay constant",
      t: "Time",
    },
  },
];

export function vaultFormulas(settings: VaultSettings, role: "teacher" | "student") {
  const formulas = [
    // Show teacher additions first within their topic.
    ...(settings.customFormulas ?? []).map((formula) => ({
      ...formula,
      isCustom: true,
      category: TOPICS.some((topic) => topic.id === formula.category) ? formula.category : "custom",
    })),
    ...FORMULAS,
  ];
  if (role === "teacher") return formulas;
  // Filter before computing search results, empty states or topic counts.
  return formulas.filter((item) => !settings.restrictedFormulaIds?.includes(item.id));
}

export function matchesFormula(item: Formula, query: string) {
  const normalize = (text: string) =>
    text
      .toLowerCase()
      .normalize("NFKC")
      .replace(/[\s{}'’_]/g, "");
  const needle = normalize(query);
  if (!needle) return true;
  return [
    item.name,
    item.formula,
    item.latex,
    item.description,
    item.category,
    TOPICS.find((t) => t.id === item.category)?.name,
    ...Object.keys(item.variables ?? {}),
    ...Object.values(item.variables ?? {}),
  ].some((field) => field && normalize(field).includes(needle));
}
