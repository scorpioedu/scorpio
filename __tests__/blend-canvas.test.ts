import {
  CANVAS_FORMULAS,
  FORMULA_MAP,
  evaluateExpression,
  extractExpressionVariables,
  formatCanvasNumber,
  hasUnitMismatch,
} from "@/lib/canvas/formulas";
import { DIAGRAM_PRESETS, defaultDiagramParams, evaluateDiagramData } from "@/lib/canvas/diagrams";
import { evaluateCanvasGraph } from "@/lib/canvas/graph";
import {
  BoardLimitError,
  CANVAS_TEMPLATES,
  MAX_STUDENT_BOARDS,
  createBlankCanvas,
  createStarterCanvas,
  deleteStudentCanvas,
  listStudentCanvases,
  saveStudentCanvas,
} from "@/lib/canvas/storage";
import { downloadDiagramPng, downloadDiagramSvg } from "@/lib/canvas/export-image";
import type { CanvasEdge, CanvasNode } from "@/lib/canvas/types";

const mockGetDocs = jest.fn();
const mockSetDoc = jest.fn();
const mockDeleteDoc = jest.fn();
const mockCollection = jest.fn((_db: unknown, name: string) => ({ name }));
const mockWhere = jest.fn((field: string, op: string, val: unknown) => ({ field, op, val }));
const mockQuery = jest.fn((...args: unknown[]) => ({ args }));
const mockDoc = jest.fn((_db: unknown, col: string, id: string) => ({ col, id }));
const mockServerTimestamp = jest.fn(() => "SERVER_TIMESTAMP");

jest.mock("@afixt/a11y-calc/style.css", () => ({}));

jest.mock("@/lib/firebase", () => ({
  db: { __mock: true },
}));

jest.mock("firebase/firestore", () => ({
  collection: (...args: unknown[]) => mockCollection(args[0], args[1] as string),
  where: (...args: unknown[]) => mockWhere(args[0] as string, args[1] as string, args[2]),
  query: (...args: unknown[]) => mockQuery(...args),
  doc: (...args: unknown[]) => mockDoc(args[0], args[1] as string, args[2] as string),
  getDocs: (...args: unknown[]) => mockGetDocs(...args),
  setDoc: (...args: unknown[]) => mockSetDoc(...args),
  deleteDoc: (...args: unknown[]) => mockDeleteDoc(...args),
  serverTimestamp: () => mockServerTimestamp(),
}));

describe("Blend formulas", () => {
  it("computes a finite result for every built-in formula using default inputs", () => {
    for (const formula of CANVAS_FORMULAS) {
      const defaults: Record<string, number> = {};
      for (const inp of formula.inputs) {
        defaults[inp.key] = inp.defaultValue;
      }
      const value = formula.compute(defaults);
      expect(Number.isFinite(value)).toBe(true);
    }
  });

  it("extracts expression variables while ignoring math functions and constants", () => {
    const vars = extractExpressionVariables("m * g * sin(theta) + 0.5 * k * x^2 + pi");
    expect(vars).toEqual(["m", "theta", "k", "x"]);
  });

  it("evaluates valid expressions and reports errors for invalid or undefined ones", () => {
    expect(evaluateExpression("2 * m + v^2", { m: 3, v: 4 }).value).toBeCloseTo(22);
    expect(evaluateExpression("sin(0) + sqrt(16)", {}).value).toBeCloseTo(4);
    expect(evaluateExpression("", {}).error).toBeDefined();
    expect(evaluateExpression("1 / x", { x: 0 }).error).toBeDefined();
    expect(evaluateExpression("2 + * 3", {}).error).toBeDefined();
  });

  it("formats numbers cleanly and detects unit mismatches", () => {
    expect(formatCanvasNumber(Number.NaN)).toBe("—");
    expect(formatCanvasNumber(0)).toBe("0");
    expect(formatCanvasNumber(24)).toBe("24");
    expect(formatCanvasNumber(0.00012)).toMatch(/e-/);

    expect(hasUnitMismatch("m/s", "m/s")).toBe(false);
    expect(hasUnitMismatch("deg", "°")).toBe(false);
    expect(hasUnitMismatch("A", "V")).toBe(true);
    expect(hasUnitMismatch(undefined, "V")).toBe(false);
  });
});

describe("Blend diagrams", () => {
  it("evaluates every diagram preset with default params without render errors", () => {
    for (const preset of DIAGRAM_PRESETS) {
      const params = defaultDiagramParams(preset.id);
      const result = evaluateDiagramData(
        {
          presetId: preset.id,
          mode: "params",
          params,
          customSource: "",
        },
        params,
      );
      expect(result.renderResult.ok).toBe(true);
      expect(result.source.length).toBeGreaterThan(0);
    }
  });

  it("evaluates custom diagram source and surfaces errors for invalid source", () => {
    const presetEval = evaluateDiagramData(
      {
        presetId: "fbd-incline",
        mode: "params",
        params: defaultDiagramParams("fbd-incline"),
        customSource: "",
      },
      defaultDiagramParams("fbd-incline"),
    );
    const valid = evaluateDiagramData(
      {
        presetId: "fbd-incline",
        mode: "source",
        params: {},
        customSource: presetEval.source,
      },
      {},
    );
    expect(valid.renderResult.ok).toBe(true);

    const invalid = evaluateDiagramData(
      {
        presetId: "fbd-incline",
        mode: "source",
        params: {},
        customSource: "not_a_real_diagram_command foo bar",
      },
      {},
    );
    expect(invalid.renderResult.ok).toBe(false);
  });
});

describe("Blend graph evaluation", () => {
  it("evaluates the starter board with live circuit-to-power wiring (24 W)", () => {
    const starter = createStarterCanvas();
    const results = evaluateCanvasGraph(starter.nodes, starter.edges);
    const formulaEval = results["node-formula-1"];
    expect(formulaEval?.error).toBeUndefined();
    expect(formulaEval?.outputs.P?.value).toBeCloseTo(24);
    expect(formulaEval?.outputs.P?.unit).toBe("W");
  });

  it("propagates slider -> formula -> formula and falls back when wire is removed", () => {
    const slider: CanvasNode = {
      id: "s1",
      type: "slider",
      title: "Voltage",
      x: 0,
      y: 0,
      width: 240,
      data: { symbol: "V", value: 18, min: 0, max: 50, step: 1, unit: "V" },
    };
    const ohmsLaw: CanvasNode = {
      id: "f1",
      type: "formula",
      title: "Ohm's Law",
      x: 300,
      y: 0,
      width: 300,
      data: {
        formulaId: "el1",
        inputs: { V: 12, R: 6 },
        customExpression: "",
        customOutputName: "",
        customOutputUnit: "",
      },
    };
    const customPow: CanvasNode = {
      id: "f2",
      type: "formula",
      title: "Custom P",
      x: 650,
      y: 0,
      width: 300,
      data: {
        formulaId: "custom",
        inputs: { I: 1, V: 10 },
        customExpression: "I * V",
        customOutputName: "P",
        customOutputUnit: "W",
      },
    };
    const note: CanvasNode = {
      id: "n1",
      type: "note",
      title: "Note",
      x: 0,
      y: 300,
      width: 280,
      data: { content: "hello", color: "default" },
    };

    const edges: CanvasEdge[] = [
      { id: "e1", fromNodeId: "s1", fromPort: "V", toNodeId: "f1", toPort: "V" },
      {
        id: "e2",
        fromNodeId: "f1",
        fromPort: FORMULA_MAP.el1.outputKey,
        toNodeId: "f2",
        toPort: "I",
      },
      { id: "e3", fromNodeId: "s1", fromPort: "V", toNodeId: "f2", toPort: "V" },
    ];

    const wired = evaluateCanvasGraph([slider, ohmsLaw, customPow, note], edges);
    // V=18, R=6 => I=3 A => P = 3 * 18 = 54 W
    expect(wired.f1?.outputs.I?.value).toBeCloseTo(3);
    expect(wired.f2?.outputs.P?.value).toBeCloseTo(54);
    expect(wired.n1?.outputs).toEqual({});

    // Remove wires: f1 falls back to manual V=12, R=6 => I=2; f2 falls back to manual I=1, V=10 => P=10
    const unwired = evaluateCanvasGraph([slider, ohmsLaw, customPow, note], []);
    expect(unwired.f1?.outputs.I?.value).toBeCloseTo(2);
    expect(unwired.f2?.outputs.P?.value).toBeCloseTo(10);
  });

  it("detects circular wires, unknown formulas, and undefined division", () => {
    const f1: CanvasNode = {
      id: "f1",
      type: "formula",
      title: "A",
      x: 0,
      y: 0,
      width: 300,
      data: {
        formulaId: "custom",
        inputs: { x: 2 },
        customExpression: "x + 1",
        customOutputName: "y",
        customOutputUnit: "",
      },
    };
    const f2: CanvasNode = {
      id: "f2",
      type: "formula",
      title: "B",
      x: 350,
      y: 0,
      width: 300,
      data: {
        formulaId: "custom",
        inputs: { y: 3 },
        customExpression: "y + 1",
        customOutputName: "x",
        customOutputUnit: "",
      },
    };
    const cycleEdges: CanvasEdge[] = [
      { id: "e1", fromNodeId: "f1", fromPort: "y", toNodeId: "f2", toPort: "y" },
      { id: "e2", fromNodeId: "f2", fromPort: "x", toNodeId: "f1", toPort: "x" },
    ];
    const cycleRes = evaluateCanvasGraph([f1, f2], cycleEdges);
    expect(cycleRes.f1?.error).toMatch(/Circular connection/);
    expect(cycleRes.f2?.error).toMatch(/Circular connection/);

    const unknown: CanvasNode = {
      id: "u1",
      type: "formula",
      title: "Unknown",
      x: 0,
      y: 0,
      width: 300,
      data: {
        formulaId: "does-not-exist",
        inputs: {},
        customExpression: "",
        customOutputName: "",
        customOutputUnit: "",
      },
    };
    const divZero: CanvasNode = {
      id: "dz1",
      type: "formula",
      title: "Ohm",
      x: 0,
      y: 0,
      width: 300,
      data: {
        formulaId: "el1",
        inputs: { V: 10, R: 0 },
        customExpression: "",
        customOutputName: "",
        customOutputUnit: "",
      },
    };
    const errRes = evaluateCanvasGraph([unknown, divZero], []);
    expect(errRes.u1?.error).toBe("Unknown formula");
    expect(errRes.dz1?.error).toMatch(/Undefined result/);
  });
});

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (k: string) => store.get(k) ?? null,
    key: (i: number) => [...store.keys()][i] ?? null,
    removeItem: (k: string) => {
      store.delete(k);
    },
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };
}

describe("Blend storage & templates", () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    const localStorage = createMemoryStorage();
    Object.defineProperty(globalThis, "window", {
      value: { localStorage, setTimeout: globalThis.setTimeout },
      configurable: true,
      writable: true,
    });
    jest.clearAllMocks();
  });

  afterAll(() => {
    Object.defineProperty(globalThis, "window", {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
  });

  it("evaluates every template without node errors and keeps payloads well under 500KB", () => {
    const blank = createBlankCanvas();
    expect(blank.nodes).toEqual([]);
    expect(blank.edges).toEqual([]);

    for (const tmpl of CANVAS_TEMPLATES) {
      const payload = tmpl.build();
      expect(JSON.stringify(payload).length).toBeLessThan(500_000);
      const evals = evaluateCanvasGraph(payload.nodes, payload.edges);
      for (const node of payload.nodes) {
        expect(evals[node.id]?.error).toBeUndefined();
      }
    }
  });

  it("saves, updates, lists, enforces MAX_STUDENT_BOARDS, and deletes locally when signed out", async () => {
    const first = await saveStudentCanvas(undefined, {
      title: "  My First Blend  ",
      payload: createStarterCanvas(),
    });
    expect(first.storage).toBe("local");
    expect(first.saved.title).toBe("My First Blend");

    // Updating an existing board succeeds even when counting toward limit
    const updated = await saveStudentCanvas(undefined, {
      id: first.saved.id,
      title: "",
      payload: createBlankCanvas(),
    });
    expect(updated.saved.id).toBe(first.saved.id);
    expect(updated.saved.title).toBe("Untitled Canvas");

    for (let i = 2; i <= MAX_STUDENT_BOARDS; i++) {
      await saveStudentCanvas(undefined, {
        title: `Board ${i}`,
        payload: createBlankCanvas(),
      });
    }

    const list = await listStudentCanvases(undefined);
    expect(list).toHaveLength(MAX_STUDENT_BOARDS);

    await expect(
      saveStudentCanvas(undefined, {
        title: "Board 6",
        payload: createBlankCanvas(),
      }),
    ).rejects.toThrow(BoardLimitError);

    await deleteStudentCanvas(undefined, first.saved.id);
    expect(await listStudentCanvases(undefined)).toHaveLength(MAX_STUDENT_BOARDS - 1);
  });

  it("reads, writes, and deletes from Firestore canvases collection when signed in", async () => {
    mockGetDocs.mockResolvedValueOnce({ docs: [] });
    mockSetDoc.mockResolvedValueOnce(undefined);
    mockDeleteDoc.mockResolvedValueOnce(undefined);

    const res = await saveStudentCanvas("student-123", {
      title: "Cloud Board",
      payload: createStarterCanvas(),
    });
    expect(res.storage).toBe("cloud");
    expect(mockSetDoc).toHaveBeenCalledWith(
      { col: "canvases", id: res.saved.id },
      expect.objectContaining({
        studentId: "student-123",
        title: "Cloud Board",
        payload: expect.any(String),
        createdAt: "SERVER_TIMESTAMP",
        updatedAt: "SERVER_TIMESTAMP",
      }),
      { merge: true },
    );

    mockGetDocs.mockResolvedValueOnce({
      docs: [
        {
          id: res.saved.id,
          data: () => ({
            studentId: "student-123",
            title: "Cloud Board",
            payload: JSON.stringify(createStarterCanvas()),
            createdAt: { toMillis: () => 1000 },
            updatedAt: { toMillis: () => 2000 },
          }),
        },
      ],
    });
    const listed = await listStudentCanvases("student-123");
    expect(listed.some((c) => c.id === res.saved.id && c.storage === "cloud")).toBe(true);

    await deleteStudentCanvas("student-123", res.saved.id);
    expect(mockDeleteDoc).toHaveBeenCalledWith({ col: "canvases", id: res.saved.id });
  });
});

describe("Blend diagram image export", () => {
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;

  afterEach(() => {
    Object.defineProperty(globalThis, "window", {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, "document", {
      value: originalDocument,
      configurable: true,
      writable: true,
    });
  });

  it("returns false for invalid SVGs and downloads valid SVGs", async () => {
    expect(downloadDiagramSvg("<div>not svg</div>", "test")).toBe(false);
    await expect(downloadDiagramPng("<div>not svg</div>", "test")).resolves.toBe(false);

    const createObjectURL = jest.fn(() => "blob:mock-url");
    const revokeObjectURL = jest.fn();
    Object.defineProperty(URL, "createObjectURL", { value: createObjectURL, writable: true });
    Object.defineProperty(URL, "revokeObjectURL", { value: revokeObjectURL, writable: true });

    const click = jest.fn();
    const remove = jest.fn();
    const anchor = { href: "", download: "", click, remove };
    Object.defineProperty(globalThis, "window", {
      value: { setTimeout: jest.fn() },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, "document", {
      value: {
        createElement: jest.fn(() => anchor),
        body: { appendChild: jest.fn() },
      },
      configurable: true,
      writable: true,
    });

    const ok = downloadDiagramSvg(
      '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="10"/></svg>',
      "Circuit",
    );
    expect(ok).toBe(true);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(1);
    expect(anchor.download).toMatch(/\.svg$/);
  });
});
