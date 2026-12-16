// Numeric answers with units. Shared by the Next.js grade route and the Cloud Function (through
// grading-core.ts), so it stays dependency-free. Everything here is deterministic: no AI.

/** Exponents of the SI base dimensions, in this order: m, kg, s, A, K, mol, cd. */
export type Dims = [number, number, number, number, number, number, number];

export interface Unit {
  /** Multiply a value in this unit by `factor` to get SI. */
  factor: number;
  dims: Dims;
  /**
   * Absolute temperature scales only ("°C"): SI = value × factor + offset. A unit keeps its offset only
   * when it stands alone; "J/(kg·°C)" and "°C/s" are about temperature differences and have none.
   */
  offset?: number;
}

/** Options for reading units. The grader passes none, so its behaviour does not depend on them. */
export interface UnitOptions {
  /**
   * Also read Celsius: "°C", "degC", "celsius", "degrees Celsius" as an absolute temperature
   * (20 °C is 293.15 K), and "C°", "Cdeg", "celsius degrees" as a temperature difference (20 C° is 20 K).
   * Off by default: without it "°C" is not a unit, exactly as before.
   */
  temperature?: boolean;
}

const D = (m = 0, kg = 0, s = 0, A = 0, K = 0, mol = 0, cd = 0): Dims => [m, kg, s, A, K, mol, cd];
const NONE = D();

const u = (factor: number, dims: Dims): Unit => ({ factor, dims });

// Derived SI units, written out so the table reads like a textbook.
const NEWTON = D(1, 1, -2);
const JOULE = D(2, 1, -2);
const WATT = D(2, 1, -3);
const PASCAL = D(-1, 1, -2);
const COULOMB = D(0, 0, 1, 1);
const VOLT = D(2, 1, -3, -1);
const OHM = D(2, 1, -3, -2);

/** Symbols that may take an SI prefix (case-sensitive). */
const PREFIXABLE: Record<string, Unit> = {
  m: u(1, D(1)),
  g: u(1e-3, D(0, 1)),
  s: u(1, D(0, 0, 1)),
  A: u(1, D(0, 0, 0, 1)),
  K: u(1, D(0, 0, 0, 0, 1)),
  mol: u(1, D(0, 0, 0, 0, 0, 1)),
  cd: u(1, D(0, 0, 0, 0, 0, 0, 1)),
  N: u(1, NEWTON),
  J: u(1, JOULE),
  W: u(1, WATT),
  Pa: u(1, PASCAL),
  Hz: u(1, D(0, 0, -1)),
  Bq: u(1, D(0, 0, -1)),
  C: u(1, COULOMB),
  V: u(1, VOLT),
  Ω: u(1, OHM),
  F: u(1, D(-2, -1, 4, 2)),
  T: u(1, D(0, 1, -2, -1)),
  Wb: u(1, D(2, 1, -2, -1)),
  H: u(1, D(2, 1, -2, -2)),
  eV: u(1.602176634e-19, JOULE),
  L: u(1e-3, D(3)),
  Wh: u(3600, JOULE),
  rad: u(1, NONE),
};

/** Symbols that never take a prefix (checked before prefix splitting, so "min" is minutes, not milli-inch). */
const PLAIN: Record<string, Unit> = {
  min: u(60, D(0, 0, 1)),
  h: u(3600, D(0, 0, 1)),
  hr: u(3600, D(0, 0, 1)),
  hrs: u(3600, D(0, 0, 1)),
  day: u(86400, D(0, 0, 1)),
  days: u(86400, D(0, 0, 1)),
  yr: u(3.15576e7, D(0, 0, 1)),
  sec: u(1, D(0, 0, 1)),
  ft: u(0.3048, D(1)),
  mi: u(1609.344, D(1)),
  mph: u(0.44704, D(1, 0, -1)),
  kph: u(1 / 3.6, D(1, 0, -1)),
  kmh: u(1 / 3.6, D(1, 0, -1)),
  lb: u(0.45359237, D(0, 1)),
  lbs: u(0.45359237, D(0, 1)),
  atm: u(101325, PASCAL),
  bar: u(1e5, PASCAL),
  cal: u(4.184, JOULE),
  kcal: u(4184, JOULE),
  Cal: u(4184, JOULE),
  "°": u(Math.PI / 180, NONE),
  "%": u(0.01, NONE),
  deg: u(Math.PI / 180, NONE),
  rev: u(2 * Math.PI, NONE),
  rpm: u((2 * Math.PI) / 60, D(0, 0, -1)),
  cc: u(1e-6, D(3)),
  ml: u(1e-6, D(3)),
};

const KELVIN = D(0, 0, 0, 0, 1);
/** 0 °C in kelvin. */
export const CELSIUS_OFFSET = 273.15;

/** Celsius, read only when UnitOptions.temperature is set. Kelvin ("K") is in PREFIXABLE. */
const TEMPERATURE: Record<string, Unit> = {
  "°C": { factor: 1, dims: KELVIN, offset: CELSIUS_OFFSET },
  degC: { factor: 1, dims: KELVIN, offset: CELSIUS_OFFSET },
  celsius: { factor: 1, dims: KELVIN, offset: CELSIUS_OFFSET },
  // A difference of one Celsius degree is one kelvin.
  "C°": u(1, KELVIN),
  Cdeg: u(1, KELVIN),
};

/** Spelled-out names, matched case-insensitively. */
const NAMES: Record<string, string> = {
  meter: "m",
  meters: "m",
  metre: "m",
  metres: "m",
  kilometer: "km",
  kilometers: "km",
  kilometre: "km",
  kilometres: "km",
  centimeter: "cm",
  centimeters: "cm",
  centimetre: "cm",
  centimetres: "cm",
  millimeter: "mm",
  millimeters: "mm",
  second: "s",
  seconds: "s",
  secs: "s",
  millisecond: "ms",
  milliseconds: "ms",
  minute: "min",
  minutes: "min",
  mins: "min",
  hour: "h",
  hours: "h",
  gram: "g",
  grams: "g",
  kilogram: "kg",
  kilograms: "kg",
  kilo: "kg",
  kilos: "kg",
  newton: "N",
  newtons: "N",
  joule: "J",
  joules: "J",
  kilojoule: "kJ",
  kilojoules: "kJ",
  watt: "W",
  watts: "W",
  kilowatt: "kW",
  kilowatts: "kW",
  pascal: "Pa",
  pascals: "Pa",
  hertz: "Hz",
  coulomb: "C",
  coulombs: "C",
  volt: "V",
  volts: "V",
  ohm: "Ω",
  ohms: "Ω",
  amp: "A",
  amps: "A",
  ampere: "A",
  amperes: "A",
  kelvin: "K",
  kelvins: "K",
  tesla: "T",
  teslas: "T",
  farad: "F",
  farads: "F",
  henry: "H",
  henries: "H",
  henrys: "H",
  weber: "Wb",
  webers: "Wb",
  mole: "mol",
  moles: "mol",
  mols: "mol",
  radian: "rad",
  radians: "rad",
  rads: "rad",
  degree: "°",
  degrees: "°",
  degs: "°",
  revolution: "rev",
  revolutions: "rev",
  revs: "rev",
  foot: "ft",
  feet: "ft",
  mile: "mi",
  miles: "mi",
  liter: "L",
  liters: "L",
  litre: "L",
  litres: "L",
  calorie: "cal",
  calories: "cal",
  kgs: "kg",
  cms: "cm",
  mms: "mm",
  kms: "km",
};

const PREFIXES: Record<string, number> = {
  Y: 1e24,
  Z: 1e21,
  E: 1e18,
  P: 1e15,
  T: 1e12,
  G: 1e9,
  M: 1e6,
  k: 1e3,
  h: 1e2,
  da: 1e1,
  d: 1e-1,
  c: 1e-2,
  m: 1e-3,
  u: 1e-6,
  n: 1e-9,
  p: 1e-12,
  f: 1e-15,
  a: 1e-18,
};

/** Common miscapitalisations that are not ambiguous ("KG" can only mean kilograms; "MS" is left alone). */
const CASE_ALIASES: Record<string, string> = {
  Kg: "kg",
  KG: "kg",
  Km: "km",
  KM: "km",
  KJ: "kJ",
  Kj: "kJ",
  KN: "kN",
  Kn: "kN",
  KW: "kW",
  Kw: "kW",
  j: "J",
  n: "N",
  w: "W",
  hz: "Hz",
  HZ: "Hz",
  pa: "Pa",
  PA: "Pa",
  kpa: "kPa",
  KPa: "kPa",
  ev: "eV",
  EV: "eV",
  v: "V",
  S: "s",
  Sec: "s",
  KMH: "kmh",
  MPH: "mph",
};

/**
 * Rare SI prefix+unit combinations that almost never appear in introductory or AP Physics
 * (e.g. "ks" = kiloseconds when a student meant "kg", or "as" = attoseconds). Used by the
 * grader and live input preview to spot likely one-letter typos.
 */
const RARE_PREFIXED_UNITS = new Set([
  "ks",
  "Ms",
  "Gs",
  "Ts",
  "hs",
  "das",
  "ds",
  "cs",
  "as",
  "fs",
  "ps",
  "dm",
  "hm",
  "dam",
  "am",
  "dg",
  "cg",
  "hg",
  "dag",
  "hN",
  "daN",
  "dN",
  "cN",
  "hJ",
  "daJ",
  "dJ",
  "cJ",
]);

/** True when a parsed unit expression contains an unusually rare SI prefix+unit (like "ks"). */
export function findRarePrefixedUnit(unitText: string): string | undefined {
  const tokens = normaliseMathText(unitText).match(/[A-Za-zΩµμ°%]+/g);
  if (!tokens) return undefined;
  return tokens.find((tok) => RARE_PREFIXED_UNITS.has(tok));
}

function lookupAtomicSymbol(symbol: string): Unit | undefined {
  if (PLAIN[symbol]) return PLAIN[symbol];
  if (PREFIXABLE[symbol]) return PREFIXABLE[symbol];
  for (const prefix of Object.keys(PREFIXES).sort((a, b) => b.length - a.length)) {
    if (symbol.startsWith(prefix)) {
      const base = PREFIXABLE[symbol.slice(prefix.length)];
      if (base) return u(base.factor * PREFIXES[prefix], base.dims);
    }
  }
  return undefined;
}

/**
 * Splits a juxtaposed compound unit token like "Ns", "Nm", "kgm", "Tm", "kNm", "gcm" into its
 * constituent atomic units (2 or 3 parts). Only runs after exact single-symbol lookup fails, so
 * "ms", "ns", "min", "cd", "mol", "Pa", "Hz" are never split. Rejects ambiguous splits where two
 * decompositions yield different SI dimensions.
 */
function lookupCompoundParts(raw: string): Unit[] | undefined {
  const cleaned = raw.replace(/[µμ]/g, "u");
  // Never split opt-in temperature symbols like "degC" or "Cdeg" into deg * C.
  if (TEMPERATURE[cleaned] || TEMPERATURE[cleaned.toLowerCase()]) return undefined;
  // Letters/Greek only (never "%%" or "°°"), and bounded length so English words aren't split.
  if (cleaned.length < 2 || cleaned.length > 10 || !/^[A-Za-zΩ]+$/.test(cleaned)) return undefined;
  // Require strict atomic symbols (no single-letter case aliases, no spelled-out English words).
  const results: Unit[][] = [];
  const search = (start: number, acc: Unit[]) => {
    if (start === cleaned.length) {
      if (acc.length >= 2) results.push([...acc]);
      return;
    }
    if (acc.length >= 3) return;
    // Try longer atoms first (e.g. "kg" before "k").
    for (let end = cleaned.length; end > start; end--) {
      const piece = cleaned.slice(start, end);
      // Do not split into rare prefix combos (like "ks") or single-letter non-SI quirks.
      if (RARE_PREFIXED_UNITS.has(piece)) continue;
      const atom = lookupAtomicSymbol(piece);
      if (atom) {
        acc.push(atom);
        search(end, acc);
        acc.pop();
      }
    }
  };
  search(0, []);
  if (results.length === 0) return undefined;
  // Reject if two valid splits disagree on dimensions or scale factor.
  const first = results[0].reduce((a, b) => multiply(a, b, 1), IDENTITY);
  for (let i = 1; i < results.length; i++) {
    const other = results[i].reduce((a, b) => multiply(a, b, 1), IDENTITY);
    if (!sameDims(first.dims, other.dims) || Math.abs(first.factor / other.factor - 1) > 1e-9) {
      return undefined;
    }
  }
  return results[0];
}

function lookupSymbol(raw: string, opts?: UnitOptions): Unit | undefined {
  const cleaned = raw.replace(/[µμ]/g, "u").replace(/^ohms?$/i, "Ω");
  if (opts?.temperature) {
    const temperature = TEMPERATURE[cleaned] ?? TEMPERATURE[cleaned.toLowerCase()];
    if (temperature) return temperature;
  }
  const symbol = CASE_ALIASES[cleaned] ?? cleaned;
  const atomic = lookupAtomicSymbol(symbol);
  if (atomic) return atomic;
  const named = NAMES[symbol.toLowerCase()];
  if (named) return lookupSymbol(named);
  return undefined;
}

const SUPERSCRIPTS: Record<string, string> = {
  "⁰": "0",
  "¹": "1",
  "²": "2",
  "³": "3",
  "⁴": "4",
  "⁵": "5",
  "⁶": "6",
  "⁷": "7",
  "⁸": "8",
  "⁹": "9",
  "⁻": "-",
};

/** Turns the LaTeX and Unicode students type (through the math chips) into plain text. */
export function normaliseMathText(input: string): string {
  let s = input;
  // Strip invisible zero-width / BOM characters inserted by rich-text & math editors.
  s = s.replace(/[\u200B-\u200D\uFEFF\u2060]/g, "");
  // The math editor saves a typed "$" as "\$" so it can't pair with math.
  s = s.replace(/\\\$/g, " ");
  // The math editor's μ and Ω buttons save math, so a unit arrives in pieces: "5 $\mu$C",
  // "5 $\mu C$", "2 k$\Omega$". Join the prefix to its unit before the dollars become spaces.
  s = s.replace(/\$\s*\\mu\s*\$(?=[A-Za-z])/g, "µ");
  s = s.replace(/\\mu\s+(?=[A-Za-z]|\\Omega)/g, "µ");
  s = s.replace(/(?<=[A-Za-zµ])\$\s*\\Omega\s*\$/g, "Ω");
  s = s.replace(/\$/g, " ");
  // Plain numbers lose the brackets so a sign in front still reads: "-\frac{3}{4}" is "-3/4".
  s = s.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (_, a: string, b: string) =>
    /^\s*\d+(?:\.\d+)?\s*$/.test(a) && /^\s*\d+(?:\.\d+)?\s*$/.test(b)
      ? ` ${a.trim()}/${b.trim()} `
      : `(${a})/(${b})`,
  );
  s = s.replace(/\\sqrt\s*\{([^{}]*)\}/g, "√($1)");
  s = s.replace(/\\(?:text|mathrm|mathit|operatorname|mbox)\s*\{([^{}]*)\}/g, " $1 ");
  s = s.replace(/\^\s*\{([^{}]*)\}/g, "^$1");
  s = s.replace(/\\(?:times|cdot)/g, "×");
  s = s
    .replace(/\\(?:Omega)/g, "Ω")
    .replace(/\\(?:mu)/g, "µ")
    .replace(/\^\s*\\circ|\\circ|\\degree/g, "°");
  s = s
    .replace(/\\approx/g, "≈")
    .replace(/\\(?:,|;|:|!|quad|qquad)|~/g, " ")
    .replace(/\\left|\\right/g, "");
  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, (m) => "^" + [...m].map((c) => SUPERSCRIPTS[c]).join(""));
  s = s.replace(/[−–—]/g, "-");
  s = s.replace(/\s+/g, " ").trim();
  // The math editor writes "-" as text and the fraction as math: "- 3/4" is "-3/4".
  s = s.replace(/(^|[=(\s])([+-]) (?=\d)/g, "$1$2");
  return s;
}

const IDENTITY: Unit = u(1, NONE);

function multiply(a: Unit, b: Unit, power: number): Unit {
  return u(
    a.factor * Math.pow(b.factor, power),
    a.dims.map((d, i) => d + b.dims[i] * power) as Dims,
  );
}

/**
 * Parses a unit expression such as "m/s^2", "kg·m/s²", "km/h", "J/(kg K)", "N m", "m s^-1",
 * "meters per second". "/" applies to the next factor or parenthesised group only.
 * Returns undefined when any part is not a known unit.
 */
export function parseUnit(input: string, opts?: UnitOptions): Unit | undefined {
  let source = normaliseMathText(input);
  if (opts?.temperature)
    source = source
      .replace(/\bcelsius\s+degrees?\b/gi, "C°")
      .replace(/(?:°|\bdegrees?|\bdeg)\s*(?:celsius|centigrade|C)\b/gi, "°C");
  const text = source
    // Hyphenated unit products like "N-m", "N-s", "kg-m/s" (never negative exponents like "s-2").
    .replace(/(?<=[A-Za-zΩµμ])-(?=[A-Za-zΩµμ])/g, "·")
    .replace(/\bper\b/gi, "/")
    .replace(/\bsquared\b/gi, "^2")
    .replace(/\bcubed\b/gi, "^3")
    .replace(/\*\*/g, "^");
  if (!text) return undefined;
  const tokens = text.match(/[A-Za-zΩµμ°%]+|\^\s*-?\d+|-?\d+|[/()·×*.]/g);
  if (!tokens || tokens.join("").replace(/\s+/g, "") !== text.replace(/\s+/g, "")) return undefined;
  let pos = 0;

  // group := factor ( [*·× .] factor | "/" factor )*
  const parseGroup = (): Unit | undefined => {
    let acc = IDENTITY;
    let expectFactor = true;
    while (pos < tokens.length && tokens[pos] !== ")") {
      let power = 1;
      const tok = tokens[pos];
      if (tok === "/") {
        power = -1;
        pos++;
      } else if (["·", "×", "*", "."].includes(tok)) {
        pos++;
        continue;
      } else if (!expectFactor && !/^[A-Za-zΩµμ°%(]/.test(tok)) return undefined;
      const factor = parseFactor();
      if (!factor) return undefined;
      acc = multiply(acc, factor, power);
      expectFactor = false;
    }
    return acc;
  };

  // factor := (symbol | "(" group ")") exponent?
  const parseFactor = (): Unit | undefined => {
    const tok = tokens[pos];
    let base: Unit | undefined;
    let compoundParts: Unit[] | undefined;
    if (tok === "(") {
      pos++;
      base = parseGroup();
      if (!base || tokens[pos] !== ")") return undefined;
      pos++;
    } else if (tok && /^[A-Za-zΩµμ°%]+$/.test(tok)) {
      base = lookupSymbol(tok, opts);
      if (!base) {
        compoundParts = lookupCompoundParts(tok);
        if (!compoundParts) return undefined;
      }
      pos++;
    } else {
      return undefined;
    }
    const next = tokens[pos];
    const hasExp = Boolean(next && /^\^?\s*-?\d+$/.test(next));
    const exp = hasExp ? Number(next.replace(/[\^\s]/g, "")) : 1;
    if (hasExp) pos++;
    if (compoundParts) {
      // Exponent on a juxtaposed compound like "kgm^2" applies to the trailing atom ("kg * m^2").
      let acc = IDENTITY;
      for (let i = 0; i < compoundParts.length; i++) {
        acc = multiply(acc, compoundParts[i], i === compoundParts.length - 1 ? exp : 1);
      }
      return acc;
    }
    return hasExp ? multiply(IDENTITY, base!, exp) : base;
  };

  const result = parseGroup();
  if (!result || pos !== tokens.length) return undefined;
  // A temperature scale on its own keeps its zero point; inside a larger unit it is a difference.
  if (opts?.temperature && tokens.length === 1) return lookupSymbol(tokens[0], opts) ?? result;
  return result;
}

export const sameDims = (a: Dims, b: Dims) => a.every((d, i) => Math.abs(d - b[i]) < 1e-9);
export const isDimensionless = (unit: Unit) => sameDims(unit.dims, NONE);

export interface ParsedQuantity {
  value: number;
  /** Undefined when the answer has no unit. */
  unit?: Unit;
  unitText: string;
  /** Significant figures as written. For "1200" (ambiguous trailing zeros) only the certain digits count. */
  sigFigs?: number;
  /** Half of one unit in the last written digit, in the answer's own unit: the rounding the student implied. */
  halfLastPlace: number;
  /** Words after the quantity that are not part of the unit ("to the left"). */
  trailingText: string;
}

const NUMBER = String.raw`[+-]?(?:\d{1,3}(?:,\d{3})+(?!\d)|\d+)?(?:\.\d*)?`;

function countSigFigs(mantissa: string): { sigFigs?: number; decimals: number } {
  const digits = mantissa.replace(/^[+-]/, "").replace(/,/g, "");
  const [intPart, fracPart = ""] = digits.split(".");
  const decimals = digits.includes(".") ? fracPart.length : 0;
  const all = (intPart + fracPart).replace(/^0+/, "");
  if (!all) return { sigFigs: 1, decimals }; // "0" or "0.0"
  if (!digits.includes(".") && /0$/.test(intPart)) {
    // "1200": trailing zeros are ambiguous. Count the certain digits only.
    return { sigFigs: intPart.replace(/^0+/, "").replace(/0+$/, "").length, decimals };
  }
  return { sigFigs: all.length, decimals };
}

/** Reads "a/b" where a and b are plain numbers (what \frac becomes). */
function readFraction(text: string): { value: number; rest: string } | undefined {
  const m = text.match(
    /^\(?\s*([+-]?\d+(?:\.\d+)?)\s*\)?\s*\/\s*\(?\s*(\d+(?:\.\d+)?)\s*\)?(?=\s|$|[A-Za-zΩµ°])/,
  );
  if (!m || Number(m[2]) === 0) return undefined;
  return { value: Number(m[1]) / Number(m[2]), rest: text.slice(m[0].length) };
}

/** Reads simple square-root expressions like "√(136)", "36√(2)", "-2*√(3)/2" (what \sqrt becomes). */
function readRadical(text: string): { value: number; rest: string } | undefined {
  const m = text.match(
    /^([+-])?\s*(?:(\d+(?:\.\d+)?)\s*(?:[*×·]\s*)?)?√\s*(?:\(\s*([+-]?\d+(?:\.\d+)?)\s*\)|(\d+(?:\.\d+)?))(?:\s*\/\s*\(?\s*(\d+(?:\.\d+)?)\s*\)?)?(?=\s|$|[A-Za-zΩµ°(])/,
  );
  if (!m) return undefined;
  const sign = m[1] === "-" ? -1 : 1;
  const coeff = m[2] !== undefined ? Number(m[2]) : 1;
  const radicand = Number(m[3] ?? m[4]);
  const denom = m[5] !== undefined ? Number(m[5]) : 1;
  if (!Number.isFinite(radicand) || radicand < 0 || !Number.isFinite(denom) || denom === 0) {
    return undefined;
  }
  return { value: (sign * coeff * Math.sqrt(radicand)) / denom, rest: text.slice(m[0].length) };
}

/**
 * Parses a single number with an optional unit: "12.5 m/s", "-3.0 m/s^2", "1.2e3 J", "1.2 × 10^3 J",
 * "4.5x10^-3 kg", "1,200 N", "v = 12.5 m/s", "≈ 3.1 s", "$1.2 \times 10^{3}$ J", "$\sqrt{136}$ kg*m/s".
 * Only the final "=" segment is read, so shown work ("v = d/t = 100/8 = 12.5 m/s") still parses.
 * Returns undefined when no number can be read.
 */
export function parseQuantity(input: string, opts?: UnitOptions): ParsedQuantity | undefined {
  let text = normaliseMathText(input);
  if (text.includes("=")) text = text.slice(text.lastIndexOf("=") + 1);
  text = text.replace(/^\s*(?:≈|~|about|approximately|approx\.?|roughly|around)\s*/i, "").trim();
  if (!text) return undefined;

  let value: number;
  let sigFigs: number | undefined;
  let halfLastPlace: number;
  let rest: string;

  const radical = readRadical(text);
  const fraction = readFraction(text);
  const sci = text.match(
    new RegExp(
      String.raw`^(${NUMBER})\s*(?:[eE]\s*([+-]?\d+)|(?:×|x|X|\*|·)\s*10\s*(?:\^|\*\*)\s*\(?\s*([+-]?\d+)\s*\)?)`,
    ),
  );
  const plain = text.match(new RegExp(String.raw`^(${NUMBER})`));
  if (radical) {
    value = radical.value;
    halfLastPlace = 0;
    rest = radical.rest;
  } else if (fraction) {
    value = fraction.value;
    halfLastPlace = 0;
    rest = fraction.rest;
  } else if (sci && /\d/.test(sci[1])) {
    const exponent = Number(sci[2] ?? sci[3]);
    const { sigFigs: sf, decimals } = countSigFigs(sci[1]);
    value = Number(sci[1].replace(/,/g, "")) * Math.pow(10, exponent);
    sigFigs = sf;
    halfLastPlace = 0.5 * Math.pow(10, exponent - decimals);
    rest = text.slice(sci[0].length);
  } else if (plain && /\d/.test(plain[1])) {
    const { sigFigs: sf, decimals } = countSigFigs(plain[1]);
    value = Number(plain[1].replace(/,/g, ""));
    sigFigs = sf;
    halfLastPlace = 0.5 * Math.pow(10, -decimals);
    rest = text.slice(plain[0].length);
  } else {
    return undefined;
  }
  if (!Number.isFinite(value)) return undefined;

  // The unit is the longest run of leading words that parses as a unit; anything after is trailing text.
  const words = rest.trim().split(/\s+/).filter(Boolean);
  let unit: Unit | undefined;
  let unitText = "";
  let used = 0;
  for (let n = words.length; n > 0; n--) {
    const candidate = words
      .slice(0, n)
      .join(" ")
      .replace(/[.,;]$/, "");
    const parsed = parseUnit(candidate, opts);
    if (parsed) {
      unit = parsed;
      unitText = candidate;
      used = n;
      break;
    }
  }
  const trailingText = words.slice(used).join(" ");
  return { value, unit, unitText, sigFigs, halfLastPlace, trailingText };
}

/**
 * Converts `value` in unit `from` to unit `to`. Only valid when the dimensions match. Zero points are
 * ignored, so for temperatures this converts a difference; use toSI and fromSI for a reading on a scale.
 */
export function convert(value: number, from: Unit, to: Unit): number {
  return (value * from.factor) / to.factor;
}

/** A reading in `unit` as an SI value: 20 °C is 293.15 (K), 5 km is 5000 (m). */
export function toSI(value: number, unit: Unit): number {
  return value * unit.factor + (unit.offset ?? 0);
}

/** An SI value as a reading in `unit`: 293.15 (K) is 20 °C. */
export function fromSI(value: number, unit: Unit): number {
  return (value - (unit.offset ?? 0)) / unit.factor;
}
