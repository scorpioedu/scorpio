// Per-student persistence for Student Canvas (Firestore `canvases` collection + localStorage fallback)
// plus Notebook handoff helpers to send ```dg diagram blocks into /student/notebook.

import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { defaultNotebookId } from "@/lib/notebook-ids";
import { defaultDiagramParams } from "./diagrams";
import type { CanvasPayload, SavedCanvas } from "./types";

const LOCAL_STORAGE_KEY = "scorpio:student-canvases:v1";
export const MAX_STUDENT_BOARDS = 5;

export class BoardLimitError extends Error {
  constructor() {
    super(`You can save up to ${MAX_STUDENT_BOARDS} boards. Delete a board to create a new one.`);
    this.name = "BoardLimitError";
  }
}

export function createStarterCanvas(): CanvasPayload {
  return {
    nodes: [
      {
        id: "node-circuit-1",
        type: "diagram",
        title: "Series-Parallel DC Circuit",
        x: 60,
        y: 80,
        width: 370,
        data: {
          presetId: "circuit-series-parallel",
          mode: "params",
          params: defaultDiagramParams("circuit-series-parallel"),
          customSource: "",
        },
      },
      {
        id: "node-formula-1",
        type: "formula",
        title: "Electrical Power",
        x: 500,
        y: 90,
        width: 310,
        data: {
          formulaId: "el2",
          inputs: { I: 2, V: 12 },
          customExpression: "I * V",
          customOutputName: "P",
          customOutputUnit: "W",
        },
      },
      {
        id: "node-note-1",
        type: "note",
        title: "Circuit Derivation",
        x: 500,
        y: 470,
        width: 320,
        data: {
          color: "amber",
          content:
            "For parallel branches $R_2$ and $R_3$: $R_{23} = \\frac{R_2 R_3}{R_2 + R_3}$, then $R_{eq} = R_1 + R_{23}$ and $P = I V$. Drag sliders on the circuit node to watch $P$ update live.",
        },
      },
    ],
    edges: [
      {
        id: "edge-starter-i",
        fromNodeId: "node-circuit-1",
        fromPort: "I_total",
        toNodeId: "node-formula-1",
        toPort: "I",
      },
      {
        id: "edge-starter-v",
        fromNodeId: "node-circuit-1",
        fromPort: "V_term",
        toNodeId: "node-formula-1",
        toPort: "V",
      },
    ],
    strokes: [],
    viewport: { x: 24, y: 24, zoom: 1 },
  };
}

export function createBlankCanvas(): CanvasPayload {
  return {
    nodes: [],
    edges: [],
    strokes: [],
    viewport: { x: 40, y: 40, zoom: 1 },
  };
}

export interface CanvasTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  build: () => CanvasPayload;
}

export const CANVAS_TEMPLATES: CanvasTemplate[] = [
  {
    id: "dc-circuit",
    name: "Series-Parallel DC Circuit",
    category: "Electricity",
    description: "Live nodal circuit solver wired into electrical power P = IV.",
    build: createStarterCanvas,
  },
  {
    id: "incline-dynamics",
    name: "Incline Forces & Kinematics",
    category: "Mechanics",
    description: "Inclined plane FBD wired into displacement and kinetic energy.",
    build: () => ({
      nodes: [
        {
          id: "tpl-fbd-1",
          type: "diagram",
          title: "Incline Free-Body Diagram",
          x: 60,
          y: 60,
          width: 370,
          data: {
            presetId: "fbd-incline",
            mode: "params",
            params: defaultDiagramParams("fbd-incline"),
            customSource: "",
          },
        },
        {
          id: "tpl-vel-1",
          type: "formula",
          title: "Final Velocity",
          x: 510,
          y: 60,
          width: 310,
          data: {
            formulaId: "k1",
            inputs: { u: 0, a: 2, t: 3 } as Record<string, number>,
            customExpression: "u + a * t",
            customOutputName: "v",
            customOutputUnit: "m/s",
          },
        },
        {
          id: "tpl-ke-1",
          type: "formula",
          title: "Kinetic Energy",
          x: 900,
          y: 60,
          width: 310,
          data: {
            formulaId: "e1",
            inputs: { m: 5, v: 6 } as Record<string, number>,
            customExpression: "0.5 * m * v^2",
            customOutputName: "KE",
            customOutputUnit: "J",
          },
        },
        {
          id: "tpl-note-1",
          type: "note",
          title: "Newton's 2nd Law Notes",
          x: 510,
          y: 430,
          width: 320,
          data: {
            color: "blue",
            content:
              "Along the incline: $F_{net} = F_{app} - m g \\sin\\theta - \\mu m g \\cos\\theta$, giving $a = \\frac{F_{net}}{m}$.",
          },
        },
      ],
      edges: [
        {
          id: "tpl-e1",
          fromNodeId: "tpl-fbd-1",
          fromPort: "a",
          toNodeId: "tpl-vel-1",
          toPort: "a",
        },
        {
          id: "tpl-e2",
          fromNodeId: "tpl-vel-1",
          fromPort: "v",
          toNodeId: "tpl-ke-1",
          toPort: "v",
        },
      ],
      strokes: [],
      viewport: { x: 24, y: 24, zoom: 0.9 },
    }),
  },
  {
    id: "thin-lens-optics",
    name: "Thin Lens & Refraction Lab",
    category: "Optics",
    description: "Converging lens ray diagram paired with the thin lens equation.",
    build: () => ({
      nodes: [
        {
          id: "tpl-ray-1",
          type: "diagram",
          title: "Thin Lens Ray Diagram",
          x: 60,
          y: 70,
          width: 370,
          data: {
            presetId: "ray-lens",
            mode: "params",
            params: defaultDiagramParams("ray-lens"),
            customSource: "",
          },
        },
        {
          id: "tpl-lens-eq",
          type: "formula",
          title: "Thin Lens Image Distance",
          x: 510,
          y: 70,
          width: 310,
          data: {
            formulaId: "w3",
            inputs: { f: 10, do: 30 },
            customExpression: "1 / (1/f - 1/do)",
            customOutputName: "di",
            customOutputUnit: "cm",
          },
        },
        {
          id: "tpl-opt-note",
          type: "note",
          title: "Sign Conventions",
          x: 510,
          y: 410,
          width: 320,
          data: {
            color: "emerald",
            content:
              "Converging lens: $f > 0$. Real image when $d_o > f$ ($d_i > 0$, inverted); virtual image when $d_o < f$ ($d_i < 0$, upright).",
          },
        },
      ],
      edges: [],
      strokes: [],
      viewport: { x: 32, y: 24, zoom: 0.95 },
    }),
  },
  {
    id: "thermo-pv",
    name: "Thermodynamic P-V Engine",
    category: "Thermodynamics",
    description: "Closed P-V cycle wired directly into the First Law ΔU = Q − W.",
    build: () => ({
      nodes: [
        {
          id: "tpl-pv-1",
          type: "diagram",
          title: "Thermodynamic P-V Cycle",
          x: 60,
          y: 70,
          width: 370,
          data: {
            presetId: "pv-cycle",
            mode: "params",
            params: defaultDiagramParams("pv-cycle"),
            customSource: "",
          },
        },
        {
          id: "tpl-firstlaw-1",
          type: "formula",
          title: "First Law of Thermo",
          x: 510,
          y: 70,
          width: 310,
          data: {
            formulaId: "t1",
            inputs: { Q: 500, W: 200 },
            customExpression: "Q - W",
            customOutputName: "dU",
            customOutputUnit: "J",
          },
        },
      ],
      edges: [
        {
          id: "tpl-pv-e1",
          fromNodeId: "tpl-pv-1",
          fromPort: "W_net",
          toNodeId: "tpl-firstlaw-1",
          toPort: "W",
        },
      ],
      strokes: [],
      viewport: { x: 32, y: 24, zoom: 0.95 },
    }),
  },
  {
    id: "atomic-levels",
    name: "Hydrogen Photon Transitions",
    category: "Modern Physics",
    description: "Atomic energy levels wired into photon energy E = hf.",
    build: () => ({
      nodes: [
        {
          id: "tpl-lvl-1",
          type: "diagram",
          title: "Hydrogen Energy Levels",
          x: 60,
          y: 70,
          width: 370,
          data: {
            presetId: "levels-atom",
            mode: "params",
            params: defaultDiagramParams("levels-atom"),
            customSource: "",
          },
        },
        {
          id: "tpl-phot-1",
          type: "formula",
          title: "Photon Energy",
          x: 510,
          y: 70,
          width: 310,
          data: {
            formulaId: "n2",
            inputs: { f: 4.57e14 },
            customExpression: "h * f",
            customOutputName: "E",
            customOutputUnit: "J",
          },
        },
      ],
      edges: [
        {
          id: "tpl-lvl-e1",
          fromNodeId: "tpl-lvl-1",
          fromPort: "f_Hz",
          toNodeId: "tpl-phot-1",
          toPort: "f",
        },
      ],
      strokes: [],
      viewport: { x: 32, y: 24, zoom: 0.95 },
    }),
  },
];

// ─── Local Storage Fallback ──────────────────────────────────────────────────

function readLocalCanvases(): SavedCanvas[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((c): c is SavedCanvas => Boolean(c && typeof c.id === "string"));
  } catch {
    return [];
  }
}

function writeLocalCanvases(list: SavedCanvas[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Quota exceeded or private browsing — ignore silently
  }
}

function upsertLocalCanvas(canvas: SavedCanvas): void {
  const existing = readLocalCanvases();
  const next = [canvas, ...existing.filter((c) => c.id !== canvas.id)].sort(
    (a, b) => b.updatedAt - a.updatedAt,
  );
  writeLocalCanvases(next);
}

function removeLocalCanvas(id: string): void {
  const existing = readLocalCanvases();
  writeLocalCanvases(existing.filter((c) => c.id !== id));
}

// ─── Cloud (Firestore) + Local Merged API ────────────────────────────────────

function timestampToMs(ts: unknown): number {
  if (typeof ts === "number") return ts;
  if (ts && typeof (ts as Timestamp).toMillis === "function") {
    return (ts as Timestamp).toMillis();
  }
  return Date.now();
}

export async function listStudentCanvases(uid: string | undefined): Promise<SavedCanvas[]> {
  const local = readLocalCanvases();
  if (!uid) return local;

  try {
    const q = query(collection(db, "canvases"), where("studentId", "==", uid));
    const snap = await getDocs(q);
    const cloud: SavedCanvas[] = [];
    for (const d of snap.docs) {
      const data = d.data();
      try {
        const payload =
          typeof data.payload === "string"
            ? (JSON.parse(data.payload) as CanvasPayload)
            : createBlankCanvas();
        cloud.push({
          id: d.id,
          title: typeof data.title === "string" ? data.title : "Untitled Canvas",
          nodes: Array.isArray(payload.nodes) ? payload.nodes : [],
          edges: Array.isArray(payload.edges) ? payload.edges : [],
          strokes: Array.isArray(payload.strokes) ? payload.strokes : [],
          viewport: payload.viewport ?? { x: 0, y: 0, zoom: 1 },
          createdAt: timestampToMs(data.createdAt),
          updatedAt: timestampToMs(data.updatedAt),
          storage: "cloud",
        });
      } catch {
        // Ignore malformed payloads
      }
    }

    // Merge cloud + local (cloud wins when same id and newer or equal)
    const byId = new Map<string, SavedCanvas>();
    for (const c of local) byId.set(c.id, c);
    for (const c of cloud) {
      const prev = byId.get(c.id);
      if (!prev || c.updatedAt >= prev.updatedAt) {
        byId.set(c.id, c);
      }
    }
    return [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return local;
  }
}

export async function saveStudentCanvas(
  uid: string | undefined,
  canvas: { id?: string; title: string; payload: CanvasPayload },
): Promise<{ saved: SavedCanvas; storage: "cloud" | "local" }> {
  const existing = await listStudentCanvases(uid);
  const isUpdatingExisting = Boolean(canvas.id && existing.some((c) => c.id === canvas.id));
  if (!isUpdatingExisting && existing.length >= MAX_STUDENT_BOARDS) {
    throw new BoardLimitError();
  }

  const now = Date.now();
  const id = canvas.id || `canvas_${now}_${Math.random().toString(36).slice(2, 8)}`;
  const cleanTitle = canvas.title.trim().slice(0, 120) || "Untitled Canvas";
  const serialized = JSON.stringify(canvas.payload);

  const localEntry: SavedCanvas = {
    id,
    title: cleanTitle,
    ...canvas.payload,
    createdAt: now,
    updatedAt: now,
    storage: "local",
  };
  upsertLocalCanvas(localEntry);

  if (!uid) {
    return { saved: localEntry, storage: "local" };
  }

  try {
    const ref = doc(db, "canvases", id);
    await setDoc(
      ref,
      {
        studentId: uid,
        title: cleanTitle,
        payload: serialized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
    const cloudEntry: SavedCanvas = { ...localEntry, storage: "cloud" };
    upsertLocalCanvas(cloudEntry);
    return { saved: cloudEntry, storage: "cloud" };
  } catch {
    return { saved: localEntry, storage: "local" };
  }
}

export async function deleteStudentCanvas(uid: string | undefined, id: string): Promise<void> {
  removeLocalCanvas(id);
  if (!uid) return;
  try {
    await deleteDoc(doc(db, "canvases", id));
  } catch {
    // Already removed locally
  }
}

// ─── Notebook Integration (Send ```dg block to /student/notebook) ────────────

export interface StudentNotebookSummary {
  id: string;
  title: string;
  content: string;
}

export async function listStudentNotebooks(uid: string): Promise<StudentNotebookSummary[]> {
  const q = query(collection(db, "notebooks"), where("studentId", "==", uid));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: typeof data.title === "string" ? data.title : "Untitled Notebook",
        content: typeof data.content === "string" ? data.content : "",
        updatedMs: timestampToMs(data.updatedAt),
      };
    })
    .sort((a, b) => b.updatedMs - a.updatedMs)
    .map(({ id, title, content }) => ({ id, title, content }));
}

export async function sendDiagramToNotebook(params: {
  uid: string;
  notebookId?: string;
  heading: string;
  dgSource: string;
  extraNotes?: string;
}): Promise<{ notebookId: string; notebookTitle: string }> {
  const { uid, heading, dgSource, extraNotes } = params;
  const block = [
    `\n\n## ${heading.trim() || "Canvas Diagram"}`,
    "```dg",
    dgSource.trim(),
    "```",
    extraNotes?.trim() ? `\n${extraNotes.trim()}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const notebooks = await listStudentNotebooks(uid);
  const target = params.notebookId
    ? notebooks.find((n) => n.id === params.notebookId)
    : notebooks[0];

  if (target) {
    await updateDoc(doc(db, "notebooks", target.id), {
      content: `${target.content}${block}`.trimStart(),
      updatedAt: serverTimestamp(),
    });
    return { notebookId: target.id, notebookTitle: target.title };
  }

  const newId = defaultNotebookId(uid);
  await setDoc(doc(db, "notebooks", newId), {
    studentId: uid,
    title: "My Research Notebook",
    content: `# My Research Notebook${block}`,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return { notebookId: newId, notebookTitle: "My Research Notebook" };
}
