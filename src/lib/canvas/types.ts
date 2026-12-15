export interface CanvasViewport {
  x: number;
  y: number;
  zoom: number;
}

export interface PortValue {
  value: number;
  unit?: string;
  label?: string;
}

export type DiagramPresetId =
  | "fbd-incline"
  | "circuit-series-parallel"
  | "ray-lens"
  | "ray-refract"
  | "wave-standing"
  | "wave-double"
  | "pv-cycle"
  | "rigid-rod"
  | "levels-atom"
  | "plot-kinematics";

export interface DiagramNodeData {
  presetId: DiagramPresetId;
  mode: "params" | "source";
  params: Record<string, number>;
  customSource: string;
}

export interface FormulaNodeData {
  /** Formula ID from the physics vault catalog, or "custom" for a freeform expression. */
  formulaId: string;
  /** Manual input values keyed by variable symbol. Wired edges override these at evaluation time. */
  inputs: Record<string, number>;
  /** Used when formulaId === "custom". */
  customExpression: string;
  customOutputName: string;
  customOutputUnit: string;
}

export interface SliderNodeData {
  symbol: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
}

export type NoteColor = "default" | "amber" | "blue" | "emerald" | "rose";

export interface NoteNodeData {
  content: string;
  color: NoteColor;
}

interface BaseCanvasNode {
  id: string;
  title: string;
  x: number;
  y: number;
  width: number;
}

export interface DiagramCanvasNode extends BaseCanvasNode {
  type: "diagram";
  data: DiagramNodeData;
}

export interface FormulaCanvasNode extends BaseCanvasNode {
  type: "formula";
  data: FormulaNodeData;
}

export interface SliderCanvasNode extends BaseCanvasNode {
  type: "slider";
  data: SliderNodeData;
}

export interface NoteCanvasNode extends BaseCanvasNode {
  type: "note";
  data: NoteNodeData;
}

export type CanvasNode = DiagramCanvasNode | FormulaCanvasNode | SliderCanvasNode | NoteCanvasNode;

export interface CanvasEdge {
  id: string;
  fromNodeId: string;
  fromPort: string;
  toNodeId: string;
  toPort: string;
}

export type CanvasTool = "select" | "pen" | "arrow" | "line" | "eraser";

export interface DrawPoint {
  x: number;
  y: number;
}

export interface DrawStroke {
  id: string;
  tool: "pen" | "arrow" | "line" | "text";
  color: string;
  width: number;
  points: DrawPoint[];
  text?: string;
}

export interface CanvasPayload {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  strokes: DrawStroke[];
  viewport: CanvasViewport;
}

export interface SavedCanvas extends CanvasPayload {
  id: string;
  title: string;
  updatedAt: number;
  createdAt: number;
  storage: "cloud" | "local";
}

export interface EvaluatedNodeResult {
  /** Resolved numeric values for every input port (wired value if connected, else manual value). */
  resolvedInputs: Record<string, number>;
  /** Which input ports are currently driven by an incoming edge. */
  wiredInputs: Record<
    string,
    { fromNodeId: string; fromPort: string; value: number; fromUnit?: string }
  >;
  /** Computed numeric outputs exposed as output ports. */
  outputs: Record<string, PortValue>;
  /** Optional evaluation error message. */
  error?: string;
  /** For diagram nodes: the generated or custom dg source. */
  diagramSource?: string;
}
