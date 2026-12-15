"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import {
  AlertCircle,
  Camera,
  Check,
  Cloud,
  Download,
  HardDrive,
  Info,
  Loader2,
  Plus,
  X,
} from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { ArrowLeftIcon as AnimatedArrowLeft } from "@animateicons/react/lucide/arrow-left-icon";
import { ArrowUpRightIcon as AnimatedArrowUpRight } from "@animateicons/react/lucide/arrow-up-right-icon";
import { CalculatorIcon as AnimatedCalculator } from "@animateicons/react/lucide/calculator-icon";
import { ChevronDownIcon as AnimatedChevronDown } from "@animateicons/react/lucide/chevron-down-icon";
import { CircleQuestionMarkIcon as AnimatedQuestion } from "@animateicons/react/lucide/circle-question-mark-icon";
import { EllipsisVerticalIcon as AnimatedEllipsisVertical } from "@animateicons/react/lucide/ellipsis-vertical-icon";
import { EraserIcon as AnimatedEraser } from "@animateicons/react/lucide/eraser-icon";
import { LayoutTemplateIcon as AnimatedLayoutTemplate } from "@animateicons/react/lucide/layout-template-icon";
import { Maximize2Icon as AnimatedMaximize2 } from "@animateicons/react/lucide/maximize-2-icon";
import { MinusIcon as AnimatedMinus } from "@animateicons/react/lucide/minus-icon";
import { PaintbrushIcon as AnimatedPaintbrush } from "@animateicons/react/lucide/paintbrush-icon";
import { PenToolIcon as AnimatedPenTool } from "@animateicons/react/lucide/pen-tool-icon";
import { SaveIcon as AnimatedSave } from "@animateicons/react/lucide/save-icon";
import { ShapesIcon as AnimatedShapes } from "@animateicons/react/lucide/shapes-icon";
import { SigmaIcon as AnimatedSigma } from "@animateicons/react/lucide/sigma-icon";
import { SlidersHorizontalIcon as AnimatedSlidersHorizontal } from "@animateicons/react/lucide/sliders-horizontal-icon";
import { StickyNoteIcon as AnimatedStickyNote } from "@animateicons/react/lucide/sticky-note-icon";
import { Trash2Icon as AnimatedTrash2 } from "@animateicons/react/lucide/trash-2-icon";
import { RedoIcon as AnimatedRedo } from "@animateicons/react/lucide/redo-icon";
import { UndoIcon as AnimatedUndo } from "@animateicons/react/lucide/undo-icon";
import { ZoomInIcon as AnimatedZoomIn } from "@animateicons/react/lucide/zoom-in-icon";
import { ZoomOutIcon as AnimatedZoomOut } from "@animateicons/react/lucide/zoom-out-icon";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Dock, DockItem, DockSeparator } from "@/components/motion/dock";
import { MousePointerClickIcon } from "@/components/motion/mouse-pointer-click-icon";
import { CLEAR_CHROME } from "@/components/chrome-look";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/contexts/auth-context";
import { DIAGRAM_PRESETS, defaultDiagramParams, evaluateDiagramData } from "@/lib/canvas/diagrams";
import { downloadDiagramPng, downloadDiagramSvg } from "@/lib/canvas/export-image";
import { formatCanvasNumber } from "@/lib/canvas/formulas";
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
  type CanvasTemplate,
} from "@/lib/canvas/storage";
import type {
  CanvasEdge,
  CanvasNode,
  CanvasTool,
  CanvasViewport,
  DiagramPresetId,
  DrawPoint,
  DrawStroke,
  SavedCanvas,
} from "@/lib/canvas/types";
import { DiagramNodeCard } from "./diagram-node-card";
import { FormulaNodeCard } from "./formula-node-card";
import { NoteNodeCard } from "./note-node-card";
import { SliderNodeCard } from "./slider-node-card";
import { CANVAS_TOUR_STORAGE_KEY, CanvasTour } from "./canvas-tour";
import { cn } from "@/lib/utils";
import { toast } from "@/lib/toast";

const ScientificCalculator = dynamic(
  () => import("@/components/calculator/scientific-calculator").then((m) => m.ScientificCalculator),
  { ssr: false },
);

const DRAW_COLORS = [
  { id: "ink", value: "#2563eb", label: "Blue" },
  { id: "red", value: "#dc2626", label: "Red (Force)" },
  { id: "emerald", value: "#059669", label: "Green (Velocity)" },
  { id: "amber", value: "#d97706", label: "Amber" },
  { id: "slate", value: "#475569", label: "Slate" },
];

const MIN_ZOOM = 0.35;
const MAX_ZOOM = 2.0;
const MAX_HISTORY = 50;
const GRID_SIZE = 24;
const CANVAS_CLEARED_KEY = "scorpio:canvas-cleared:v1";

function markCanvasCleared(cleared: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (cleared) window.localStorage.setItem(CANVAS_CLEARED_KEY, "1");
    else window.localStorage.removeItem(CANVAS_CLEARED_KEY);
  } catch {
    // ignore storage errors
  }
}

function wasCanvasCleared(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(CANVAS_CLEARED_KEY) === "1";
  } catch {
    return false;
  }
}

function snapToGrid(value: number, bypass = false): number {
  if (bypass) return Math.round(value);
  return Math.round(value / GRID_SIZE) * GRID_SIZE;
}

interface CanvasHistoryEntry {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  strokes: DrawStroke[];
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function portKey(nodeId: string, kind: "in" | "out", port: string): string {
  return `${nodeId}::${kind}::${port}`;
}

function pointToSegmentDistSq(p: DrawPoint, a: DrawPoint, b: DrawPoint): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const wx = p.x - a.x;
  const wy = p.y - a.y;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-6) return wx * wx + wy * wy;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq));
  const dx = p.x - (a.x + t * vx);
  const dy = p.y - (a.y + t * vy);
  return dx * dx + dy * dy;
}

function strokeHitTest(stroke: DrawStroke, pt: DrawPoint, radius: number): boolean {
  const rSq = radius * radius;
  if (stroke.tool === "text" && stroke.points[0]) {
    const p0 = stroke.points[0];
    const approxW = Math.max(40, (stroke.text?.length ?? 6) * 8.5);
    return (
      pt.x >= p0.x - radius &&
      pt.x <= p0.x + approxW + radius &&
      pt.y >= p0.y - 18 - radius &&
      pt.y <= p0.y + 8 + radius
    );
  }
  const pts = stroke.points;
  if (pts.length === 0) return false;
  if (pts.length === 1) {
    const dx = pt.x - pts[0].x;
    const dy = pt.y - pts[0].y;
    return dx * dx + dy * dy <= rSq;
  }
  const segRadiusSq = (radius + stroke.width) * (radius + stroke.width);
  if (stroke.tool === "pen") {
    for (let i = 0; i < pts.length - 1; i++) {
      if (pointToSegmentDistSq(pt, pts[i], pts[i + 1]) <= segRadiusSq) return true;
    }
    return false;
  }
  return pointToSegmentDistSq(pt, pts[0], pts[pts.length - 1]) <= segRadiusSq;
}

export function CanvasWorkspace() {
  const router = useRouter();
  const { user } = useAuth();
  const reducedMotion = useReducedMotion() ?? false;

  const starter = React.useMemo(() => createStarterCanvas(), []);
  const [canvasId, setCanvasId] = React.useState<string | undefined>(undefined);
  const [title, setTitle] = React.useState("Physics Blend");
  const [nodes, setNodes] = React.useState<CanvasNode[]>(starter.nodes);
  const [edges, setEdges] = React.useState<CanvasEdge[]>(starter.edges);
  const [strokes, setStrokes] = React.useState<DrawStroke[]>(starter.strokes);
  const [viewport, setViewport] = React.useState<CanvasViewport>(starter.viewport);

  // Unified Undo / Redo history for tiles, wires, and drawings
  const [past, setPast] = React.useState<CanvasHistoryEntry[]>([]);
  const [future, setFuture] = React.useState<CanvasHistoryEntry[]>([]);
  const dragSnapshotPushedRef = React.useRef(false);
  const eraserSnapshotPushedRef = React.useRef(false);

  const [selectedNodeId, setSelectedNodeId] = React.useState<string | null>(null);
  const [tool, setTool] = React.useState<CanvasTool>("select");
  const [lastDrawTool, setLastDrawTool] = React.useState<"pen" | "arrow" | "line">("pen");
  const [drawColor, setDrawColor] = React.useState(DRAW_COLORS[0].value);
  const [drawWidth, setDrawWidth] = React.useState(2.5);
  const [activeStroke, setActiveStroke] = React.useState<DrawStroke | null>(null);
  const [isPanning, setIsPanning] = React.useState(false);
  const erasingRef = React.useRef(false);

  // Port wiring state
  const [connectingFrom, setConnectingFrom] = React.useState<{
    nodeId: string;
    port: string;
  } | null>(null);
  const [pointerWorld, setPointerWorld] = React.useState<DrawPoint | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = React.useState<string | null>(null);
  const [portHint, setPortHint] = React.useState<{
    nodeId: string;
    kind: "in" | "out";
    port: string;
    message: string;
    tone: "info" | "warning" | "error";
  } | null>(null);
  const portHintTimerRef = React.useRef<number | null>(null);
  const dragConnectRef = React.useRef<{
    nodeId: string;
    port: string;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);
  const suppressNextPortClickRef = React.useRef(false);

  const showPortHint = React.useCallback(
    (
      nodeId: string,
      kind: "in" | "out",
      port: string,
      message: string,
      tone: "info" | "warning" | "error" = "info",
    ) => {
      if (portHintTimerRef.current !== null) {
        window.clearTimeout(portHintTimerRef.current);
      }
      setPortHint({ nodeId, kind, port, message, tone });
      portHintTimerRef.current = window.setTimeout(() => {
        setPortHint(null);
        portHintTimerRef.current = null;
      }, 3600);
    },
    [],
  );

  React.useEffect(() => {
    return () => {
      if (portHintTimerRef.current !== null) {
        window.clearTimeout(portHintTimerRef.current);
      }
    };
  }, []);

  // UI panels & dialogs
  const [showCalc, setShowCalc] = React.useState(false);
  const [loadOpen, setLoadOpen] = React.useState(false);
  const [savedList, setSavedList] = React.useState<SavedCanvas[]>([]);
  const [savedBoardCount, setSavedBoardCount] = React.useState(0);
  const [saving, setSaving] = React.useState(false);
  const atBoardLimit = savedBoardCount >= MAX_STUDENT_BOARDS;
  const [saveStorage, setSaveStorage] = React.useState<"cloud" | "local" | null>(null);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = React.useState(false);
  const [deleteCanvasConfirmOpen, setDeleteCanvasConfirmOpen] = React.useState(false);
  const [pendingTemplate, setPendingTemplate] = React.useState<CanvasTemplate | null>(null);
  const [tourOpen, setTourOpen] = React.useState(false);
  const [snapEnabled, setSnapEnabled] = React.useState(false);
  const [showGrid, setShowGrid] = React.useState(true);
  const [screenshotMode, setScreenshotMode] = React.useState(false);

  // Open the interactive guide automatically on a student's first visit to Canvas
  React.useEffect(() => {
    let seen = false;
    try {
      seen = Boolean(window.localStorage.getItem(CANVAS_TOUR_STORAGE_KEY));
    } catch {
      seen = true;
    }
    if (seen) return;
    const id = window.setTimeout(() => setTourOpen(true), 250);
    return () => window.clearTimeout(id);
  }, []);

  // Track content snapshot (including node x/y positions) for dirty detection & autosave;
  // camera pan/zoom is still stored when saving, without marking the document unsaved.
  const currentSnapshot = React.useMemo(
    () => JSON.stringify({ title, nodes, edges, strokes }),
    [title, nodes, edges, strokes],
  );
  const [savedSnapshot, setSavedSnapshot] = React.useState<string>(() =>
    JSON.stringify({
      title: "Physics Blend",
      nodes: starter.nodes,
      edges: starter.edges,
      strokes: starter.strokes,
    }),
  );
  const hasUnsavedChanges = currentSnapshot !== savedSnapshot;
  const hydratedKeyRef = React.useRef<string | null>(null);
  const hasUnsavedRef = React.useRef(false);
  React.useEffect(() => {
    hasUnsavedRef.current = hasUnsavedChanges;
  }, [hasUnsavedChanges]);

  // Refs for smooth pan/drag, node measurement, & port geometry
  const stageRef = React.useRef<HTMLDivElement>(null);
  const nodeRefs = React.useRef<Map<string, HTMLDivElement>>(new Map());
  const portRefs = React.useRef<Map<string, HTMLButtonElement>>(new Map());
  const [portPositions, setPortPositions] = React.useState<Record<string, DrawPoint>>({});

  const dragRef = React.useRef<
    | { kind: "pan"; startClientX: number; startClientY: number; startX: number; startY: number }
    | {
        kind: "node";
        nodeId: string;
        startClientX: number;
        startClientY: number;
        startX: number;
        startY: number;
      }
    | null
  >(null);

  // Evaluate entire node graph live
  const evaluations = React.useMemo(() => evaluateCanvasGraph(nodes, edges), [nodes, edges]);

  // Measure port DOM handles outside of render whenever layout, viewport, or animations settle
  const measurePorts = React.useCallback(() => {
    const stageRect = stageRef.current?.getBoundingClientRect();
    if (!stageRect) return;
    const next: Record<string, DrawPoint> = {};
    for (const [k, el] of portRefs.current.entries()) {
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      next[k] = {
        x: (cx - stageRect.left - viewport.x) / viewport.zoom,
        y: (cy - stageRect.top - viewport.y) / viewport.zoom,
      };
    }
    setPortPositions(next);
  }, [viewport]);

  React.useEffect(() => {
    const rafId = window.requestAnimationFrame(measurePorts);
    // Re-measure once fonts/KaTeX/SVG layouts settle
    const timerId = window.setTimeout(measurePorts, 180);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, [nodes, edges, viewport, evaluations, measurePorts]);

  // Also re-measure on window resize
  React.useEffect(() => {
    window.addEventListener("resize", measurePorts);
    return () => window.removeEventListener("resize", measurePorts);
  }, [measurePorts]);

  const pushHistory = React.useCallback(
    (snapshot?: CanvasHistoryEntry) => {
      const entry = snapshot ?? { nodes, edges, strokes };
      setPast((prev) => [...prev.slice(-(MAX_HISTORY - 1)), entry]);
      setFuture([]);
    },
    [nodes, edges, strokes],
  );

  const handleUndo = React.useCallback(() => {
    setPast((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      setFuture((f) => [{ nodes, edges, strokes }, ...f.slice(0, MAX_HISTORY - 1)]);
      setNodes(previous.nodes);
      setEdges(previous.edges);
      setStrokes(previous.strokes);
      return prev.slice(0, -1);
    });
  }, [nodes, edges, strokes]);

  const handleRedo = React.useCallback(() => {
    setFuture((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[0];
      setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), { nodes, edges, strokes }]);
      setNodes(next.nodes);
      setEdges(next.edges);
      setStrokes(next.strokes);
      return prev.slice(1);
    });
  }, [nodes, edges, strokes]);

  // Keyboard shortcuts (Escape cancels wire; Cmd/Ctrl+Z undo, Cmd/Ctrl+Shift+Z / Ctrl+Y redo;
  // Cmd/Ctrl+D duplicate selected tile, Delete/Backspace delete selected tile)
  const keyActionsRef = React.useRef<{
    undo: () => void;
    redo: () => void;
    duplicate: (id: string) => void;
    remove: (id: string) => void;
  }>({
    undo: handleUndo,
    redo: handleRedo,
    duplicate: () => {},
    remove: () => {},
  });

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setConnectingFrom(null);
        setPortHint(null);
        setActiveStroke(null);
        setScreenshotMode(false);
        setTool("select");
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      ) {
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) keyActionsRef.current.redo();
        else keyActionsRef.current.undo();
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        keyActionsRef.current.redo();
      } else if (mod && e.key.toLowerCase() === "d" && selectedNodeId) {
        e.preventDefault();
        keyActionsRef.current.duplicate(selectedNodeId);
      } else if ((e.key === "Delete" || e.key === "Backspace") && selectedNodeId) {
        e.preventDefault();
        keyActionsRef.current.remove(selectedNodeId);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedNodeId]);

  const clientToWorld = React.useCallback(
    (clientX: number, clientY: number): DrawPoint => {
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - viewport.x) / viewport.zoom,
        y: (clientY - rect.top - viewport.y) / viewport.zoom,
      };
    },
    [viewport],
  );

  const registerPortRef = React.useCallback(
    (nodeId: string, kind: "in" | "out", port: string, el: HTMLButtonElement | null) => {
      const k = portKey(nodeId, kind, port);
      if (el) {
        portRefs.current.set(k, el);
      } else {
        portRefs.current.delete(k);
      }
    },
    [],
  );

  const eraseAt = React.useCallback(
    (pt: DrawPoint) => {
      const radius = 16 / viewport.zoom;
      setStrokes((prev) => {
        const next = prev.filter((s) => !strokeHitTest(s, pt, radius));
        if (next.length === prev.length) return prev;
        if (!eraserSnapshotPushedRef.current) {
          eraserSnapshotPushedRef.current = true;
          pushHistory({ nodes, edges, strokes: prev });
        }
        return next;
      });
    },
    [viewport.zoom, nodes, edges, pushHistory],
  );

  // ─── Stage Pointer Handlers (Pan, Node Drag, Draw Overlay) ─────────────────

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest("[data-canvas-ui]")) return;

    if (e.button === 1 || (tool === "select" && e.target === e.currentTarget)) {
      setPortHint(null);
      if (connectingFrom) {
        if (snappedTarget) {
          completeConnection(snappedTarget.nodeId, snappedTarget.port);
          return;
        }
        setConnectingFrom(null);
        return;
      }
      setSelectedNodeId(null);
      setIsPanning(true);
      dragRef.current = {
        kind: "pan",
        startClientX: e.clientX,
        startClientY: e.clientY,
        startX: viewport.x,
        startY: viewport.y,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (tool === "eraser") {
      erasingRef.current = true;
      eraserSnapshotPushedRef.current = false;
      eraseAt(clientToWorld(e.clientX, e.clientY));
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (tool === "pen") {
      const pt = clientToWorld(e.clientX, e.clientY);
      setActiveStroke({
        id: makeId("stroke"),
        tool: "pen",
        color: drawColor,
        width: drawWidth,
        points: [pt, pt],
      });
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (tool === "arrow" || tool === "line") {
      const pt = clientToWorld(e.clientX, e.clientY);
      if (activeStroke && (activeStroke.tool === "arrow" || activeStroke.tool === "line")) {
        // Second click: commit the line / vector arrow at the end point
        const finished: DrawStroke = {
          ...activeStroke,
          points: [activeStroke.points[0], pt],
        };
        pushHistory();
        setStrokes((prev) => [...prev, finished]);
        setActiveStroke(null);
      } else {
        // First click: set start point and preview live until second click
        setActiveStroke({
          id: makeId("stroke"),
          tool,
          color: drawColor,
          width: drawWidth,
          points: [pt, pt],
        });
      }
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const dragConn = dragConnectRef.current;
    if (dragConn) {
      if (
        !dragConn.moved &&
        Math.hypot(e.clientX - dragConn.startX, e.clientY - dragConn.startY) > 5
      ) {
        dragConn.moved = true;
        setConnectingFrom({ nodeId: dragConn.nodeId, port: dragConn.port });
        setPortHint(null);
      }
      if (dragConn.moved) {
        setPointerWorld(clientToWorld(e.clientX, e.clientY));
        return;
      }
    }

    if (connectingFrom) {
      setPointerWorld(clientToWorld(e.clientX, e.clientY));
    }

    if (erasingRef.current && tool === "eraser") {
      eraseAt(clientToWorld(e.clientX, e.clientY));
      return;
    }

    if (activeStroke) {
      const pt = clientToWorld(e.clientX, e.clientY);
      setActiveStroke((prev) => {
        if (!prev) return null;
        if (prev.tool === "pen") {
          return { ...prev, points: [...prev.points, pt] };
        }
        return { ...prev, points: [prev.points[0], pt] };
      });
      return;
    }

    const drag = dragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;

    if (drag.kind === "pan") {
      setViewport((v) => ({ ...v, x: drag.startX + dx, y: drag.startY + dy }));
    } else if (drag.kind === "node") {
      if (!dragSnapshotPushedRef.current && (Math.abs(dx) > 2 || Math.abs(dy) > 2)) {
        dragSnapshotPushedRef.current = true;
        pushHistory();
      }
      setNodes((prev) =>
        prev.map((n) =>
          n.id === drag.nodeId
            ? {
                ...n,
                x: snapToGrid(drag.startX + dx / viewport.zoom, !snapEnabled || e.altKey),
                y: snapToGrid(drag.startY + dy / viewport.zoom, !snapEnabled || e.altKey),
              }
            : n,
        ),
      );
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const dragConn = dragConnectRef.current;
    dragConnectRef.current = null;
    if (dragConn?.moved) {
      suppressNextPortClickRef.current = true;
      window.setTimeout(() => {
        suppressNextPortClickRef.current = false;
      }, 0);
      if (snappedTarget) {
        completeConnection(snappedTarget.nodeId, snappedTarget.port, {
          nodeId: dragConn.nodeId,
          port: dragConn.port,
        });
      } else {
        const hitPort = document
          .elementFromPoint(e.clientX, e.clientY)
          ?.closest<HTMLElement>("[data-port-kind]");
        if (
          hitPort?.dataset.portKind === "in" &&
          hitPort.dataset.portNode &&
          hitPort.dataset.portKey
        ) {
          completeConnection(hitPort.dataset.portNode, hitPort.dataset.portKey, {
            nodeId: dragConn.nodeId,
            port: dragConn.port,
          });
        } else {
          if (
            hitPort?.dataset.portKind === "out" &&
            hitPort.dataset.portNode &&
            hitPort.dataset.portKey
          ) {
            showPortHint(
              hitPort.dataset.portNode,
              "out",
              hitPort.dataset.portKey,
              "Drop onto a square input port on another tile to connect.",
              "info",
            );
          }
          setConnectingFrom(null);
          setPointerWorld(null);
        }
      }
    }

    erasingRef.current = false;
    eraserSnapshotPushedRef.current = false;
    dragSnapshotPushedRef.current = false;
    setIsPanning(false);
    // Only pen commits on pointerUp; arrow & line wait for the second click
    if (activeStroke && activeStroke.tool === "pen") {
      pushHistory();
      setStrokes((prev) => [...prev, activeStroke]);
      setActiveStroke(null);
    }
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    // Allow natural scrolling inside textareas / selects
    const target = e.target as HTMLElement | null;
    if (target?.closest("textarea, select, [role='listbox']")) return;
    e.preventDefault();

    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.08 : 0.92;

    setViewport((v) => {
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, v.zoom * factor));
      const worldX = (mx - v.x) / v.zoom;
      const worldY = (my - v.y) / v.zoom;
      return {
        zoom: nextZoom,
        x: mx - worldX * nextZoom,
        y: my - worldY * nextZoom,
      };
    });
  };

  const startNodeDrag = (node: CanvasNode, e: React.PointerEvent) => {
    if (tool !== "select") return;
    dragRef.current = {
      kind: "node",
      nodeId: node.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: node.x,
      startY: node.y,
    };
    stageRef.current?.setPointerCapture(e.pointerId);
  };

  // ─── Node CRUD & Wiring ────────────────────────────────────────────────────

  const spawnPosition = () => {
    const rect = stageRef.current?.getBoundingClientRect();
    const cx = rect ? (rect.width / 2 - viewport.x) / viewport.zoom : 240;
    const cy = rect ? (rect.height / 2 - viewport.y) / viewport.zoom : 200;
    const jitter = (nodes.length % 5) * 28;
    return {
      x: snapToGrid(cx - 170 + jitter, !snapEnabled),
      y: snapToGrid(cy - 120 + jitter, !snapEnabled),
    };
  };

  const addDiagramNode = (presetId: DiagramPresetId = "fbd-incline") => {
    const preset = DIAGRAM_PRESETS.find((p) => p.id === presetId) ?? DIAGRAM_PRESETS[0];
    const pos = spawnPosition();
    const id = makeId("diag");
    pushHistory();
    setNodes((prev) => [
      ...prev,
      {
        id,
        type: "diagram",
        title: preset.name,
        x: pos.x,
        y: pos.y,
        width: 370,
        data: {
          presetId: preset.id,
          mode: "params",
          params: defaultDiagramParams(preset.id),
          customSource: "",
        },
      },
    ]);
    setSelectedNodeId(id);
    setTool("select");
  };

  const addFormulaNode = () => {
    const pos = spawnPosition();
    const id = makeId("form");
    pushHistory();
    setNodes((prev) => [
      ...prev,
      {
        id,
        type: "formula",
        title: "Newton's Second Law",
        x: pos.x,
        y: pos.y,
        width: 310,
        data: {
          formulaId: "d1",
          inputs: { m: 5, a: 3 },
          customExpression: "m * a",
          customOutputName: "F",
          customOutputUnit: "N",
        },
      },
    ]);
    setSelectedNodeId(id);
    setTool("select");
  };

  const addNoteNode = () => {
    const pos = spawnPosition();
    const id = makeId("note");
    pushHistory();
    setNodes((prev) => [
      ...prev,
      {
        id,
        type: "note",
        title: "Derivation Note",
        x: pos.x,
        y: pos.y,
        width: 320,
        data: {
          color: "amber",
          content: "",
        },
      },
    ]);
    setSelectedNodeId(id);
    setTool("select");
  };

  const addSliderNode = () => {
    const pos = spawnPosition();
    const id = makeId("sldr");
    pushHistory();
    setNodes((prev) => [
      ...prev,
      {
        id,
        type: "slider",
        title: "Variable",
        x: pos.x,
        y: pos.y,
        width: 264,
        data: {
          symbol: "k",
          value: 10,
          min: 0,
          max: 100,
          step: 1,
          unit: "",
        },
      },
    ]);
    setSelectedNodeId(id);
    setTool("select");
  };

  const duplicateNode = (nodeId: string) => {
    const source = nodes.find((n) => n.id === nodeId);
    if (!source) return;
    const prefix = source.id.split("-")[0] || "node";
    const id = makeId(prefix);
    const copyTitle = source.title.endsWith(" (copy)") ? source.title : `${source.title} (copy)`;
    const cloned: CanvasNode = {
      ...structuredClone(source),
      id,
      title: copyTitle,
      x: source.x + 28,
      y: source.y + 28,
    };
    pushHistory();
    setNodes((prev) => [...prev, cloned]);
    setSelectedNodeId(id);
    setTool("select");
  };

  const deleteNode = (nodeId: string) => {
    pushHistory();
    setNodes((prev) => prev.filter((n) => n.id !== nodeId));
    setEdges((prev) => prev.filter((e) => e.fromNodeId !== nodeId && e.toNodeId !== nodeId));
    if (selectedNodeId === nodeId) setSelectedNodeId(null);
  };

  React.useEffect(() => {
    keyActionsRef.current = {
      undo: handleUndo,
      redo: handleRedo,
      duplicate: duplicateNode,
      remove: deleteNode,
    };
  });

  const handlePortPointerDown = (
    nodeId: string,
    kind: "in" | "out",
    port: string,
    e: React.PointerEvent<HTMLButtonElement>,
  ) => {
    if (e.button !== 0 || kind !== "out") return;
    if (!evaluations[nodeId]?.outputs[port]) return;
    dragConnectRef.current = {
      nodeId,
      port,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
    };
  };

  const startConnect = (nodeId: string, port: string) => {
    if (suppressNextPortClickRef.current) {
      suppressNextPortClickRef.current = false;
      return;
    }
    setPortHint(null);
    if (connectingFrom?.nodeId === nodeId && connectingFrom?.port === port) {
      setConnectingFrom(null);
      setPointerWorld(null);
      return;
    }
    if (!evaluations[nodeId]?.outputs[port]) {
      showPortHint(
        nodeId,
        "out",
        port,
        "This output has no valid number yet — fix the tile's inputs first.",
        "error",
      );
      return;
    }
    setConnectingFrom({ nodeId, port });
  };

  const wouldCreateCycle = (fromNodeId: string, toNodeId: string): boolean => {
    const visited = new Set<string>([toNodeId]);
    const queue = [toNodeId];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      if (cur === fromNodeId) return true;
      for (const edge of edges) {
        if (edge.fromNodeId === cur && !visited.has(edge.toNodeId)) {
          visited.add(edge.toNodeId);
          queue.push(edge.toNodeId);
        }
      }
    }
    return false;
  };

  const completeConnection = (
    toNodeId: string,
    toPort: string,
    sourceOverride?: { nodeId: string; port: string },
  ) => {
    const source = sourceOverride ?? connectingFrom;
    if (!source) {
      showPortHint(
        toNodeId,
        "in",
        toPort,
        "Try clicking a circle (output) first to start a connection.",
        "info",
      );
      return;
    }
    if (source.nodeId === toNodeId) {
      showPortHint(
        toNodeId,
        "in",
        toPort,
        "Can't connect a tile to itself — click a square on another tile.",
        "warning",
      );
      return;
    }
    if (wouldCreateCycle(source.nodeId, toNodeId)) {
      showPortHint(
        toNodeId,
        "in",
        toPort,
        "Circular connection — these tiles already feed into each other.",
        "error",
      );
      setConnectingFrom(null);
      setPointerWorld(null);
      return;
    }
    pushHistory();
    setEdges((prev) => {
      // Replace any existing edge driving the same target input port
      const filtered = prev.filter((e) => !(e.toNodeId === toNodeId && e.toPort === toPort));
      return [
        ...filtered,
        {
          id: makeId("edge"),
          fromNodeId: source.nodeId,
          fromPort: source.port,
          toNodeId,
          toPort,
        },
      ];
    });
    const targetNode = nodes.find((n) => n.id === toNodeId);
    if (targetNode?.type === "diagram" && targetNode.data.mode === "source") {
      toast.info("Wire connected — switch the diagram from raw code to sliders to use it.");
    }
    setConnectingFrom(null);
    setPointerWorld(null);
    setPortHint(null);
  };

  const disconnectInput = (toNodeId: string, toPort: string) => {
    pushHistory();
    setEdges((prev) => prev.filter((e) => !(e.toNodeId === toNodeId && e.toPort === toPort)));
  };

  // ─── Viewport Controls, Fit-to-View & Auto-Format ──────────────────────────

  const zoomBy = (factor: number) => {
    setViewport((v) => ({
      ...v,
      zoom: Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, v.zoom * factor)),
    }));
  };

  const fitNodesInView = React.useCallback((targetNodes: CanvasNode[]) => {
    const stageRect = stageRef.current?.getBoundingClientRect();
    if (!stageRect || targetNodes.length === 0) {
      setViewport({ x: 40, y: 40, zoom: 1 });
      return;
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const n of targetNodes) {
      const el = nodeRefs.current.get(n.id);
      const w = el ? el.offsetWidth : n.width;
      const h = el
        ? el.offsetHeight
        : n.type === "diagram"
          ? 440
          : n.type === "formula"
            ? 310
            : 220;
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + w);
      maxY = Math.max(maxY, n.y + h);
    }

    const contentW = Math.max(120, maxX - minX);
    const contentH = Math.max(120, maxY - minY);
    const padX = 56;
    const padTop = 44;
    const padBottom = 104; // leave breathing room above the floating dock
    const availW = Math.max(200, stageRect.width - padX * 2);
    const availH = Math.max(160, stageRect.height - padTop - padBottom);

    const nextZoom = Math.max(
      MIN_ZOOM,
      Math.min(1.1, Math.min(availW / contentW, availH / contentH)),
    );
    const nextX = padX + (availW - contentW * nextZoom) / 2 - minX * nextZoom;
    const nextY = padTop + (availH - contentH * nextZoom) / 2 - minY * nextZoom;

    setViewport({
      x: Math.round(nextX),
      y: Math.round(nextY),
      zoom: Math.round(nextZoom * 100) / 100,
    });
  }, []);

  const fitToView = () => fitNodesInView(nodes);

  const autoFormatLayout = () => {
    if (nodes.length === 0) return;

    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    const getDims = (n: CanvasNode) => {
      const el = nodeRefs.current.get(n.id);
      return {
        w: el ? el.offsetWidth : n.width,
        h: el ? el.offsetHeight : n.type === "diagram" ? 440 : n.type === "formula" ? 310 : 220,
      };
    };

    // Build directed + undirected adjacency for connected components
    const incoming = new Map<string, string[]>();
    const outgoing = new Map<string, string[]>();
    const undirected = new Map<string, Set<string>>();
    for (const n of nodes) {
      incoming.set(n.id, []);
      outgoing.set(n.id, []);
      undirected.set(n.id, new Set());
    }
    for (const e of edges) {
      if (!nodeById.has(e.fromNodeId) || !nodeById.has(e.toNodeId) || e.fromNodeId === e.toNodeId)
        continue;
      outgoing.get(e.fromNodeId)!.push(e.toNodeId);
      incoming.get(e.toNodeId)!.push(e.fromNodeId);
      undirected.get(e.fromNodeId)!.add(e.toNodeId);
      undirected.get(e.toNodeId)!.add(e.fromNodeId);
    }

    // Partition into wired components vs standalone nodes
    const visited = new Set<string>();
    const wiredComponents: CanvasNode[][] = [];
    const standalone: CanvasNode[] = [];

    for (const n of nodes) {
      if (visited.has(n.id)) continue;
      if ((undirected.get(n.id)?.size ?? 0) === 0) {
        visited.add(n.id);
        standalone.push(n);
        continue;
      }
      const comp: CanvasNode[] = [];
      const stack = [n.id];
      visited.add(n.id);
      while (stack.length > 0) {
        const cur = stack.pop()!;
        comp.push(nodeById.get(cur)!);
        for (const nbr of undirected.get(cur) ?? []) {
          if (!visited.has(nbr)) {
            visited.add(nbr);
            stack.push(nbr);
          }
        }
      }
      wiredComponents.push(comp);
    }

    // Sort wired components largest first, then left-to-right
    wiredComponents.sort((a, b) => b.length - a.length || a[0].x - b[0].x);

    const colGap = 56; // compact horizontal gap keeps wires short & taut
    const rowGap = 28;
    const bandGap = 44;
    const posMap = new Map<string, { x: number; y: number }>();

    let bandTopY = 60;
    let maxRightX = 60;

    // Lay out each wired component left-to-right with barycenter vertical alignment
    for (const comp of wiredComponents) {
      const colOf = new Map<string, number>();
      const queue: string[] = [];
      for (const n of comp) {
        if ((incoming.get(n.id)?.length ?? 0) === 0) {
          colOf.set(n.id, 0);
          queue.push(n.id);
        }
      }
      // Handle pure cycles gracefully
      if (queue.length === 0 && comp[0]) {
        colOf.set(comp[0].id, 0);
        queue.push(comp[0].id);
      }
      while (queue.length > 0) {
        const cur = queue.shift()!;
        const curCol = colOf.get(cur) ?? 0;
        for (const next of outgoing.get(cur) ?? []) {
          const prev = colOf.get(next) ?? -1;
          if (curCol + 1 > prev && curCol + 1 <= comp.length) {
            colOf.set(next, curCol + 1);
            queue.push(next);
          }
        }
      }

      const columns = new Map<number, CanvasNode[]>();
      for (const n of comp) {
        const c = colOf.get(n.id) ?? 0;
        if (!columns.has(c)) columns.set(c, []);
        columns.get(c)!.push(n);
      }

      const sortedCols = [...columns.keys()].sort((a, b) => a - b);
      let cursorX = 60;
      let bandBottomY = bandTopY;

      for (const colIdx of sortedCols) {
        const colNodes = columns.get(colIdx)!;

        // Compute desired vertical center from already-placed upstream parents to minimize wire length
        const desiredCenter = new Map<string, number>();
        for (const n of colNodes) {
          const parents = (incoming.get(n.id) ?? []).filter((pid) => posMap.has(pid));
          if (parents.length > 0) {
            let sumCenter = 0;
            for (const pid of parents) {
              const pPos = posMap.get(pid)!;
              const pDims = getDims(nodeById.get(pid)!);
              sumCenter += pPos.y + pDims.h / 2;
            }
            desiredCenter.set(n.id, sumCenter / parents.length);
          } else {
            desiredCenter.set(n.id, bandTopY + n.y);
          }
        }

        // Barycenter sort prevents wire crossings
        colNodes.sort((a, b) => (desiredCenter.get(a.id) ?? 0) - (desiredCenter.get(b.id) ?? 0));

        let cursorY = bandTopY;
        let maxColW = 300;

        for (const n of colNodes) {
          const { w, h } = getDims(n);
          const hasPlacedParents = (incoming.get(n.id) ?? []).some((pid) => posMap.has(pid));
          const idealY = hasPlacedParents
            ? Math.max(bandTopY, (desiredCenter.get(n.id) ?? bandTopY) - h / 2)
            : cursorY;
          const y = snapToGrid(Math.max(cursorY, idealY));
          posMap.set(n.id, { x: snapToGrid(cursorX), y });
          cursorY = y + h + rowGap;
          bandBottomY = Math.max(bandBottomY, y + h);
          maxColW = Math.max(maxColW, w);
        }

        cursorX += maxColW + colGap;
        maxRightX = Math.max(maxRightX, cursorX);
      }

      bandTopY = bandBottomY + bandGap;
    }

    // Place standalone nodes horizontally so the overall layout stays wide & clean
    if (standalone.length > 0) {
      standalone.sort((a, b) => a.x - b.x || a.y - b.y);
      // If there's only 1 wired band and 1-2 standalone tiles (e.g. a Note), place them horizontally to the right!
      const placeToRight = wiredComponents.length === 1 && standalone.length <= 2;
      let cursorX = placeToRight ? maxRightX : 60;
      let cursorY = placeToRight ? 60 : bandTopY;
      let rowMaxH = 0;
      let inRow = 0;

      for (const n of standalone) {
        const { w, h } = getDims(n);
        if (!placeToRight && inRow >= 3) {
          cursorX = 60;
          cursorY += rowMaxH + rowGap;
          rowMaxH = 0;
          inRow = 0;
        }
        posMap.set(n.id, { x: snapToGrid(cursorX), y: snapToGrid(cursorY) });
        cursorX += w + colGap;
        rowMaxH = Math.max(rowMaxH, h);
        inRow += 1;
      }
    }

    const formatted = nodes.map((n) => {
      const p = posMap.get(n.id);
      return p ? { ...n, x: p.x, y: p.y } : n;
    });
    pushHistory();
    setNodes(formatted);
    fitNodesInView(formatted);
    window.requestAnimationFrame(measurePorts);
    toast.success("Auto-formatted layout");
  };

  const loadTemplate = (tpl: CanvasTemplate, mode: "replace" | "new") => {
    const built = tpl.build();
    if (mode === "replace") {
      pushHistory();
      setNodes(built.nodes);
      setEdges(built.edges);
      setStrokes(built.strokes);
      setViewport(built.viewport);
    } else {
      setCanvasId(undefined);
      setTitle(tpl.name);
      setNodes(built.nodes);
      setEdges(built.edges);
      setStrokes(built.strokes);
      setViewport(built.viewport);
      setPast([]);
      setFuture([]);
      setSaveStorage(null);
    }
    setPendingTemplate(null);
    setLoadOpen(false);
    window.requestAnimationFrame(() => fitNodesInView(built.nodes));
    toast.success(
      mode === "replace" ? `Replaced blend with ${tpl.name}` : `Created new blend from ${tpl.name}`,
    );
  };

  const applyTemplate = (tpl: CanvasTemplate) => {
    if (nodes.length === 0 && strokes.length === 0) {
      loadTemplate(tpl, "replace");
      return;
    }
    setPendingTemplate(tpl);
  };

  // ─── Save / Load Canvases & Autosave ───────────────────────────────────────

  const uid = user?.uid;

  const applyBlankState = React.useCallback(() => {
    const blank = createBlankCanvas();
    setCanvasId(undefined);
    setTitle("Untitled Blend");
    setNodes(blank.nodes);
    setEdges(blank.edges);
    setStrokes(blank.strokes);
    setViewport(blank.viewport);
    setPast([]);
    setFuture([]);
    setSaveStorage(null);
    setSelectedNodeId(null);
    setConnectingFrom(null);
    setSavedSnapshot(
      JSON.stringify({
        title: "Untitled Blend",
        nodes: blank.nodes,
        edges: blank.edges,
        strokes: blank.strokes,
      }),
    );
  }, []);

  const applySavedBoard = React.useCallback((item: SavedCanvas) => {
    setCanvasId(item.id);
    setTitle(item.title);
    setNodes(item.nodes);
    setEdges(item.edges);
    setStrokes(item.strokes);
    setViewport(item.viewport);
    setPast([]);
    setFuture([]);
    setSaveStorage(item.storage);
    setSelectedNodeId(null);
    setConnectingFrom(null);
    setSavedSnapshot(
      JSON.stringify({
        title: item.title,
        nodes: item.nodes,
        edges: item.edges,
        strokes: item.strokes,
      }),
    );
  }, []);

  // Auto-restore the student's most recently saved board (re-runs once auth uid resolves)
  React.useEffect(() => {
    const key = uid ?? "__anon__";
    if (hydratedKeyRef.current === key) return;
    let cancelled = false;
    void (async () => {
      const list = await listStudentCanvases(uid);
      if (cancelled) return;
      hydratedKeyRef.current = key;
      setSavedList(list);
      setSavedBoardCount(list.length);
      if (hasUnsavedRef.current) return;
      const latest = list[0];
      if (latest) {
        markCanvasCleared(false);
        applySavedBoard(latest);
      } else if (wasCanvasCleared()) {
        // User previously deleted all boards: stay on a clean blank board instead of resurrecting starter
        applyBlankState();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [uid, applySavedBoard, applyBlankState]);

  const persistCanvas = React.useCallback(
    async (silent: boolean): Promise<boolean> => {
      setSaving(true);
      try {
        const snapshotAtStart = currentSnapshot;
        const wasNew = !canvasId;
        const { saved, storage } = await saveStudentCanvas(uid, {
          id: canvasId,
          title,
          payload: { nodes, edges, strokes, viewport },
        });
        markCanvasCleared(false);
        setCanvasId(saved.id);
        if (wasNew) setSavedBoardCount((c) => Math.min(MAX_STUDENT_BOARDS, c + 1));
        setSaveStorage(storage);
        setSavedSnapshot(snapshotAtStart);
        if (!silent) {
          toast.success(
            storage === "cloud"
              ? `Saved "${saved.title}" to cloud`
              : `Saved "${saved.title}" locally`,
          );
        }
        return true;
      } catch (err) {
        if (!silent) {
          toast.error(err instanceof BoardLimitError ? err.message : "Could not save blend.");
        }
        return false;
      } finally {
        setSaving(false);
      }
    },
    [uid, canvasId, title, nodes, edges, strokes, viewport, currentSnapshot, setSavedBoardCount],
  );

  const handleSave = () => persistCanvas(false);

  // Debounced autosave 2.5s after edits (skip auto-creating a new board if already at the 5-board limit)
  React.useEffect(() => {
    if (!hasUnsavedChanges || saving) return;
    if (!canvasId && atBoardLimit) return;
    const timer = window.setTimeout(() => {
      void persistCanvas(true);
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [hasUnsavedChanges, saving, canvasId, atBoardLimit, persistCanvas]);

  // Browser prompt when closing tab / refreshing with unsaved changes
  React.useEffect(() => {
    if (!hasUnsavedChanges && !saving) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [hasUnsavedChanges, saving]);

  const handleLeaveCanvas = () => {
    if (hasUnsavedChanges || saving) {
      setLeaveConfirmOpen(true);
      return;
    }
    router.push("/student");
  };

  const openLoadDialog = async () => {
    setLoadOpen(true);
    const list = await listStudentCanvases(user?.uid);
    setSavedList(list);
    setSavedBoardCount(list.length);
  };

  const handleLoadCanvas = (item: SavedCanvas) => {
    markCanvasCleared(false);
    applySavedBoard(item);
    setLoadOpen(false);
    toast.success(`Loaded "${item.title}"`);
  };

  const handleDeleteSaved = async (id: string) => {
    await deleteStudentCanvas(uid, id);
    const remaining = savedList.filter((c) => c.id !== id);
    setSavedList(remaining);
    setSavedBoardCount(remaining.length);

    if (remaining.length === 0) {
      markCanvasCleared(true);
      applyBlankState();
    } else if (canvasId === id) {
      // Deleted the currently open board: switch cleanly to the next remaining board
      applySavedBoard(remaining[0]);
    }
    toast.success("Blend deleted");
  };

  const handleNewBlank = () => {
    if (atBoardLimit) {
      toast.error(
        `Blend limit reached (${MAX_STUDENT_BOARDS}/${MAX_STUDENT_BOARDS}). Delete a blend to create a new one.`,
      );
      return;
    }
    applyBlankState();
    setLoadOpen(false);
  };

  const getExportableDiagram = (): { title: string; svg: string } | null => {
    const diagramNodes = nodes.filter((n) => n.type === "diagram");
    if (diagramNodes.length === 0) return null;
    const target = diagramNodes.find((n) => n.id === selectedNodeId) ?? diagramNodes[0];
    if (!target || target.type !== "diagram") return null;
    const resolved = evaluations[target.id]?.resolvedInputs ?? target.data.params;
    const res = evaluateDiagramData(target.data, resolved);
    if (!res.renderResult.ok || !res.renderResult.svg) return null;
    return { title: target.title || "diagram", svg: res.renderResult.svg };
  };

  const handleExportDiagramImage = async (format: "png" | "svg") => {
    const target = getExportableDiagram();
    if (!target) {
      toast.info("Add or select a valid diagram tile first.");
      return;
    }
    if (format === "svg") {
      if (!downloadDiagramSvg(target.svg, target.title)) {
        toast.error("Could not export SVG.");
      } else {
        toast.success(`Saved "${target.title}" as SVG`);
      }
      return;
    }
    try {
      const ok = await downloadDiagramPng(target.svg, target.title);
      if (ok) toast.success(`Saved "${target.title}" as PNG`);
      else toast.error("Could not export PNG.");
    } catch {
      toast.error("Could not export PNG.");
    }
  };

  // ─── Render Bezier Wires & Strokes ─────────────────────────────────────────

  const renderedEdges = edges
    .map((edge) => {
      const from = portPositions[portKey(edge.fromNodeId, "out", edge.fromPort)];
      const to = portPositions[portKey(edge.toNodeId, "in", edge.toPort)];
      if (!from || !to) return null;
      const dx = Math.max(48, Math.abs(to.x - from.x) * 0.5);
      const d = `M ${from.x} ${from.y} C ${from.x + dx} ${from.y}, ${to.x - dx} ${to.y}, ${to.x} ${to.y}`;
      // Cubic bezier midpoint at t = 0.5
      const midX = 0.125 * from.x + 0.375 * (from.x + dx) + 0.375 * (to.x - dx) + 0.125 * to.x;
      const midY = 0.5 * from.y + 0.5 * to.y;
      return { edge, d, midX, midY };
    })
    .filter((x): x is { edge: CanvasEdge; d: string; midX: number; midY: number } => x !== null);

  const validTargetNodeIds = new Set<string>();
  const wiredInputPortKeys = new Set<string>(edges.map((e) => `${e.toNodeId}:${e.toPort}`));
  if (connectingFrom) {
    for (const n of nodes) {
      if (
        n.id !== connectingFrom.nodeId &&
        n.type !== "note" &&
        !wouldCreateCycle(connectingFrom.nodeId, n.id)
      ) {
        validTargetNodeIds.add(n.id);
      }
    }
  }

  let snappedTarget: { nodeId: string; port: string; pos: DrawPoint; dist: number } | null = null;
  if (connectingFrom && pointerWorld) {
    const snapRadius = 32;
    for (const [k, pos] of Object.entries(portPositions)) {
      const firstColon = k.indexOf(":");
      const secondColon = k.indexOf(":", firstColon + 1);
      if (firstColon === -1 || secondColon === -1) continue;
      const nodeId = k.slice(0, firstColon);
      const kind = k.slice(firstColon + 1, secondColon);
      const port = k.slice(secondColon + 1);
      if (
        kind !== "in" ||
        !validTargetNodeIds.has(nodeId) ||
        wiredInputPortKeys.has(`${nodeId}:${port}`)
      ) {
        continue;
      }
      const dist = Math.hypot(pos.x - pointerWorld.x, pos.y - pointerWorld.y);
      if (dist <= snapRadius && (!snappedTarget || dist < snappedTarget.dist)) {
        snappedTarget = { nodeId, port, pos, dist };
      }
    }
  }

  let previewWire: string | null = null;
  if (connectingFrom && pointerWorld) {
    const from = portPositions[portKey(connectingFrom.nodeId, "out", connectingFrom.port)];
    if (from) {
      const target = snappedTarget ? snappedTarget.pos : pointerWorld;
      const dx = Math.max(40, Math.abs(target.x - from.x) * 0.45);
      previewWire = `M ${from.x} ${from.y} C ${from.x + dx} ${from.y}, ${target.x - dx} ${target.y}, ${target.x} ${target.y}`;
    }
  }

  const allStrokes = activeStroke ? [...strokes, activeStroke] : strokes;
  const isSketchTool = tool === "pen" || tool === "arrow" || tool === "line";
  const isDrawingTool = isSketchTool || tool === "eraser";

  const selectSketchTool = (next: "pen" | "arrow" | "line") => {
    setActiveStroke(null);
    setLastDrawTool(next);
    setTool(next);
  };

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-background text-foreground">
      {/* Clean Top Bar matched to Scorpio's AppTopBar chrome */}
      <header
        className={cn(
          "z-20 flex min-h-15 shrink-0 items-center justify-between gap-3 border-b px-4 py-2.5",
          CLEAR_CHROME
            ? "border-border/30 bg-background/40 backdrop-blur-md"
            : "border-border/40 bg-card/60 backdrop-blur-xl",
        )}
      >
        {/* Left: Back, Board Title & Board Switcher */}
        <div className="flex min-w-0 items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Back to Home"
            onClick={handleLeaveCanvas}
            className="h-8 cursor-pointer gap-1.5 rounded-xl px-2.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <ClickIcon icon={AnimatedArrowLeft} className="size-4" />
            <span className="hidden sm:inline">Home</span>
          </Button>
          <div aria-hidden="true" className="h-5 w-px shrink-0 bg-border" />
          <div className="flex min-w-0 items-center rounded-xl transition-colors hover:bg-muted/40 focus-within:bg-background focus-within:ring-1 focus-within:ring-border">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              aria-label="Blend title"
              className="h-8 w-36 cursor-text border-0 bg-transparent pl-2.5 pr-1 text-sm font-semibold shadow-none focus-visible:ring-0 sm:w-52"
            />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Switch or manage saved blends"
                  className="size-7 shrink-0 cursor-pointer rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                  onClick={() => void openLoadDialog()}
                >
                  <ClickIcon icon={AnimatedChevronDown} className="size-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={8}>
                Switch blend
              </TooltipContent>
            </Tooltip>
          </div>
        </div>

        {/* Right: Templates, Save/Saved, Raise (if enabled), Options (⋮) */}
        <div className="flex shrink-0 items-center gap-1.5">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label="Load a physics template"
                className="h-8 cursor-pointer gap-1.5 rounded-xl text-xs text-muted-foreground hover:text-foreground"
              >
                <ClickIcon icon={AnimatedLayoutTemplate} className="size-3.5" />
                <span className="hidden sm:inline">Templates</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72">
              <DropdownMenuLabel className="text-xs">Blend Templates</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {CANVAS_TEMPLATES.map((tpl) => (
                <DropdownMenuItem
                  key={tpl.id}
                  onSelect={() => applyTemplate(tpl)}
                  className="flex cursor-pointer flex-col items-start gap-0.5 py-2"
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-xs font-medium">{tpl.name}</span>
                    <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                      {tpl.category}
                    </Badge>
                  </div>
                  <span className="text-[11px] text-muted-foreground">{tpl.description}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant={hasUnsavedChanges ? "default" : "outline"}
                size="sm"
                aria-label={
                  saving
                    ? "Saving canvas"
                    : hasUnsavedChanges
                      ? "Save unsaved changes"
                      : saveStorage === "local"
                        ? "Saved locally — click to save again"
                        : "Saved — click to save again"
                }
                aria-live="polite"
                className="h-8 cursor-pointer gap-1.5 text-xs"
                disabled={saving}
                onClick={() => void handleSave()}
              >
                {saving ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    <span>Saving…</span>
                  </>
                ) : hasUnsavedChanges ? (
                  <>
                    <ClickIcon icon={AnimatedSave} className="size-3.5" />
                    <span>Save</span>
                  </>
                ) : (
                  <>
                    <Check className="size-3.5 text-emerald-500" />
                    <span>{saveStorage === "local" ? "Saved locally" : "Saved"}</span>
                  </>
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={8}>
              {saving
                ? "Saving changes…"
                : hasUnsavedChanges
                  ? "Unsaved changes — click to save now"
                  : "All changes saved (autosave on)"}
            </TooltipContent>
          </Tooltip>

          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8 cursor-pointer rounded-xl text-muted-foreground hover:text-foreground"
                    aria-label="Blend options"
                  >
                    <ClickIcon icon={AnimatedEllipsisVertical} className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={8}>
                Blend options
              </TooltipContent>
            </Tooltip>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel className="text-xs">View &amp; Grid</DropdownMenuLabel>
              <div
                role="menuitemcheckbox"
                tabIndex={0}
                aria-checked={snapEnabled}
                onClick={() => setSnapEnabled((v) => !v)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSnapEnabled((v) => !v);
                  }
                }}
                className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-sm px-2 py-2 text-left transition-colors hover:bg-accent focus:bg-accent focus:outline-none"
              >
                <div className="space-y-0.5">
                  <div className="text-xs font-medium">Snap to grid</div>
                  <div className="text-[11px] text-muted-foreground">Align tiles to 24px dots</div>
                </div>
                <Switch
                  checked={snapEnabled}
                  onCheckedChange={() => {}}
                  tabIndex={-1}
                  aria-hidden="true"
                  className="pointer-events-none"
                />
              </div>
              <div
                role="menuitemcheckbox"
                tabIndex={0}
                aria-checked={showGrid}
                onClick={() => setShowGrid((v) => !v)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setShowGrid((v) => !v);
                  }
                }}
                className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-sm px-2 py-2 text-left transition-colors hover:bg-accent focus:bg-accent focus:outline-none"
              >
                <div className="space-y-0.5">
                  <div className="text-xs font-medium">Dot grid</div>
                  <div className="text-[11px] text-muted-foreground">Show background dots</div>
                </div>
                <Switch
                  checked={showGrid}
                  onCheckedChange={() => {}}
                  tabIndex={-1}
                  aria-hidden="true"
                  className="pointer-events-none"
                />
              </div>

              <div
                role="menuitemcheckbox"
                tabIndex={0}
                aria-checked={screenshotMode}
                onClick={() => {
                  setScreenshotMode((v) => !v);
                  setConnectingFrom(null);
                  setPortHint(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setScreenshotMode((v) => !v);
                    setConnectingFrom(null);
                    setPortHint(null);
                  }
                }}
                className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-sm px-2 py-2 text-left transition-colors hover:bg-accent focus:bg-accent focus:outline-none"
              >
                <div className="space-y-0.5">
                  <div className="text-xs font-medium">Screenshot mode</div>
                  <div className="text-[11px] text-muted-foreground">
                    Hide UI chrome &amp; ports
                  </div>
                </div>
                <Switch
                  checked={screenshotMode}
                  onCheckedChange={() => {}}
                  tabIndex={-1}
                  aria-hidden="true"
                  className="pointer-events-none"
                />
              </div>

              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-xs">Export &amp; Tools</DropdownMenuLabel>

              <DropdownMenuItem
                disabled={!nodes.some((n) => n.type === "diagram")}
                onSelect={() => void handleExportDiagramImage("png")}
                className="flex cursor-pointer items-center gap-2 text-xs"
              >
                <Download className="size-3.5" />
                Save diagram as PNG
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={!nodes.some((n) => n.type === "diagram")}
                onSelect={() => void handleExportDiagramImage("svg")}
                className="flex cursor-pointer items-center gap-2 text-xs"
              >
                <Download className="size-3.5" />
                Save diagram as SVG
              </DropdownMenuItem>

              <DropdownMenuItem
                onSelect={() => setShowCalc((v) => !v)}
                className="flex cursor-pointer items-center justify-between gap-2 text-xs"
              >
                <span className="flex items-center gap-2">
                  <ClickIcon icon={AnimatedCalculator} className="size-3.5" />
                  Calculator &amp; Constants
                </span>
                {showCalc && (
                  <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                    Open
                  </Badge>
                )}
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => setTourOpen(true)}
                className="flex cursor-pointer items-center gap-2 text-xs"
              >
                <ClickIcon icon={AnimatedQuestion} className="size-3.5" />
                Blend Guide
              </DropdownMenuItem>

              <DropdownMenuSeparator />

              <DropdownMenuItem
                disabled={strokes.length === 0}
                onSelect={() => {
                  pushHistory();
                  setStrokes([]);
                }}
                className="flex cursor-pointer items-center gap-2 text-xs"
              >
                <ClickIcon icon={AnimatedTrash2} className="size-3.5" />
                Clear all drawings
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={atBoardLimit}
                onSelect={handleNewBlank}
                className="flex cursor-pointer items-center justify-between gap-2 text-xs"
              >
                <span className="flex items-center gap-2">
                  <Plus className="size-3.5" />
                  New Blend
                </span>
                {atBoardLimit && (
                  <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                    {MAX_STUDENT_BOARDS}/{MAX_STUDENT_BOARDS} max
                  </Badge>
                )}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() => setDeleteCanvasConfirmOpen(true)}
                className="flex cursor-pointer items-center gap-2 text-xs text-destructive focus:text-destructive"
              >
                <ClickIcon icon={AnimatedTrash2} className="size-3.5" />
                Delete blend
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* Main Split: Workspace + Optional Raise AI Panel */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Infinite Pan/Zoom Stage */}
        <div
          ref={stageRef}
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerUp}
          onWheel={handleWheel}
          className={cn(
            "relative min-h-0 flex-1 overflow-hidden bg-muted/20",
            isPanning
              ? "cursor-grabbing"
              : tool === "eraser"
                ? "cursor-cell"
                : isSketchTool
                  ? "cursor-crosshair"
                  : "cursor-grab",
          )}
          style={
            showGrid && !screenshotMode
              ? {
                  backgroundImage:
                    "radial-gradient(circle, color-mix(in oklab, var(--muted-foreground) 22%, transparent) 1px, transparent 1px)",
                  backgroundSize: `${24 * viewport.zoom}px ${24 * viewport.zoom}px`,
                  backgroundPosition: `${viewport.x}px ${viewport.y}px`,
                }
              : undefined
          }
        >
          {/* Active wiring or 2-click line/arrow placement hint banner */}
          {connectingFrom ? (
            <div className="pointer-events-none absolute left-1/2 top-3 z-30 -translate-x-1/2 rounded-full border border-primary/40 bg-background/95 px-3 py-1 text-xs font-medium text-primary shadow-sm backdrop-blur-sm">
              Wiring <span className="font-mono">{connectingFrom.port}</span> — click a square input
              on another tile (or click the circle again / Esc to cancel)
            </div>
          ) : (
            activeStroke &&
            (activeStroke.tool === "arrow" || activeStroke.tool === "line") && (
              <div className="pointer-events-none absolute left-1/2 top-3 z-30 -translate-x-1/2 rounded-full border border-border bg-background/95 px-3 py-1 text-xs font-medium text-foreground shadow-sm backdrop-blur-sm">
                Click to place {activeStroke.tool === "arrow" ? "arrow" : "line"} end point (Esc to
                cancel)
              </div>
            )
          )}

          {/* World Transform Container */}
          <div
            className="pointer-events-none absolute inset-0 origin-top-left"
            style={{
              transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
            }}
          >
            {/* Wires Layer */}
            <svg
              className="pointer-events-none absolute left-0 top-0 z-15 overflow-visible"
              width="1"
              height="1"
            >
              {renderedEdges.map(({ edge, d }) => {
                const isHovered = hoveredEdgeId === edge.id;
                return (
                  <g key={edge.id} className="cursor-pointer">
                    <path
                      d={d}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={18}
                      pointerEvents={isDrawingTool ? "none" : "stroke"}
                      onMouseEnter={() => setHoveredEdgeId(edge.id)}
                      onMouseLeave={() => setHoveredEdgeId((id) => (id === edge.id ? null : id))}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        setHoveredEdgeId(null);
                        pushHistory();
                        setEdges((prev) => prev.filter((item) => item.id !== edge.id));
                        toast.success("Wire removed");
                      }}
                    />
                    <path
                      d={d}
                      fill="none"
                      pointerEvents="none"
                      className={cn(
                        "transition-colors",
                        isHovered ? "stroke-destructive" : "stroke-primary/75",
                      )}
                      strokeWidth={isHovered ? 3 : 2.5}
                      strokeLinecap="round"
                    />
                  </g>
                );
              })}
              {previewWire && (
                <g pointerEvents="none">
                  <path
                    d={previewWire}
                    fill="none"
                    className="stroke-primary"
                    strokeWidth={snappedTarget ? 2.75 : 2}
                    strokeDasharray={snappedTarget ? undefined : "6 4"}
                    strokeLinecap="round"
                  />
                  {snappedTarget && (
                    <circle
                      cx={snappedTarget.pos.x}
                      cy={snappedTarget.pos.y}
                      r={11}
                      fill="none"
                      className="stroke-primary/50"
                      strokeWidth={2}
                    />
                  )}
                </g>
              )}
            </svg>

            {/* Clickable Wire Disconnect Buttons + Live Value Pill on Hover */}
            {!isDrawingTool &&
              !screenshotMode &&
              renderedEdges.map(({ edge, midX, midY }) => {
                const isHovered = hoveredEdgeId === edge.id;
                const flowingVal = evaluations[edge.fromNodeId]?.outputs[edge.fromPort];
                return (
                  <React.Fragment key={`del-${edge.id}`}>
                    {isHovered && (
                      <div
                        className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-full border border-border/90 bg-background/95 px-2.5 py-0.5 font-mono text-[11px] font-medium text-foreground shadow-md backdrop-blur-sm"
                        style={{ left: midX, top: midY - 14 }}
                      >
                        <span className="text-muted-foreground">{edge.fromPort}</span>
                        {" = "}
                        <span className="font-semibold text-primary">
                          {flowingVal ? formatCanvasNumber(flowingVal.value) : "—"}
                          {flowingVal?.unit ? ` ${flowingVal.unit}` : ""}
                        </span>
                        <span className="text-muted-foreground"> → {edge.toPort}</span>
                      </div>
                    )}
                    <button
                      type="button"
                      data-canvas-ui="true"
                      aria-label={`Remove wire from ${edge.fromPort} to ${edge.toPort}`}
                      title={`Remove wire (${edge.fromPort} → ${edge.toPort})`}
                      onMouseEnter={() => setHoveredEdgeId(edge.id)}
                      onMouseLeave={() => setHoveredEdgeId((id) => (id === edge.id ? null : id))}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        setHoveredEdgeId(null);
                        pushHistory();
                        setEdges((prev) => prev.filter((item) => item.id !== edge.id));
                        toast.success("Wire removed");
                      }}
                      className={cn(
                        "pointer-events-auto absolute z-25 flex size-5 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border shadow-xs transition-colors",
                        isHovered
                          ? "border-destructive bg-destructive text-white"
                          : "border-border bg-background/95 text-muted-foreground",
                      )}
                      style={{ left: midX, top: midY }}
                    >
                      <X className="size-3" />
                    </button>
                  </React.Fragment>
                );
              })}

            {/* Nodes Layer with macOS Genie Entrance/Exit */}
            <AnimatePresence initial={false}>
              {nodes.map((node) => (
                <div
                  key={node.id}
                  ref={(el) => {
                    if (el) nodeRefs.current.set(node.id, el);
                    else nodeRefs.current.delete(node.id);
                  }}
                  className={cn(
                    "absolute left-0 top-0",
                    isDrawingTool ? "pointer-events-none" : "pointer-events-auto",
                  )}
                  style={{
                    transform: `translate(${node.x}px, ${node.y}px)`,
                    zIndex: selectedNodeId === node.id ? 20 : 10,
                  }}
                >
                  <motion.div
                    initial={
                      reducedMotion
                        ? { opacity: 0 }
                        : {
                            opacity: 0,
                            y: 110,
                            scaleX: 0.32,
                            scaleY: 0.16,
                            filter: "blur(6px)",
                          }
                    }
                    animate={{
                      opacity: 1,
                      y: 0,
                      scaleX: 1,
                      scaleY: 1,
                      filter: "blur(0px)",
                    }}
                    exit={
                      reducedMotion
                        ? { opacity: 0 }
                        : {
                            opacity: 0,
                            y: 80,
                            scaleX: 0.36,
                            scaleY: 0.18,
                            filter: "blur(5px)",
                          }
                    }
                    transition={
                      reducedMotion
                        ? { duration: 0.15 }
                        : { type: "spring", stiffness: 330, damping: 25, mass: 0.85 }
                    }
                    onAnimationComplete={measurePorts}
                    style={{ transformOrigin: "50% 100%" }}
                  >
                    {node.type === "diagram" ? (
                      <DiagramNodeCard
                        node={node}
                        evaluation={evaluations[node.id]}
                        selected={!screenshotMode && selectedNodeId === node.id}
                        screenshotMode={screenshotMode}
                        connectingFrom={connectingFrom}
                        canAcceptConnection={validTargetNodeIds.has(node.id)}
                        snappedInputPort={
                          snappedTarget?.nodeId === node.id ? snappedTarget.port : null
                        }
                        onSelect={() => setSelectedNodeId(node.id)}
                        onDragStart={(e) => startNodeDrag(node, e)}
                        onUpdateData={(patch, nextTitle) =>
                          setNodes((prev) =>
                            prev.map((n) =>
                              n.id === node.id && n.type === "diagram"
                                ? {
                                    ...n,
                                    title: nextTitle ?? n.title,
                                    data: { ...n.data, ...patch },
                                  }
                                : n,
                            ),
                          )
                        }
                        onDuplicate={() => duplicateNode(node.id)}
                        onDelete={() => deleteNode(node.id)}
                        onStartConnect={(port) => startConnect(node.id, port)}
                        onCompleteConnect={(port) => completeConnection(node.id, port)}
                        onDisconnectInput={(port) => disconnectInput(node.id, port)}
                        onPortPointerDown={(kind, port, e) =>
                          handlePortPointerDown(node.id, kind, port, e)
                        }
                        registerPortRef={(kind, port, el) =>
                          registerPortRef(node.id, kind, port, el)
                        }
                      />
                    ) : node.type === "formula" ? (
                      <FormulaNodeCard
                        node={node}
                        evaluation={evaluations[node.id]}
                        selected={!screenshotMode && selectedNodeId === node.id}
                        screenshotMode={screenshotMode}
                        connectingFrom={connectingFrom}
                        canAcceptConnection={validTargetNodeIds.has(node.id)}
                        snappedInputPort={
                          snappedTarget?.nodeId === node.id ? snappedTarget.port : null
                        }
                        onSelect={() => setSelectedNodeId(node.id)}
                        onDragStart={(e) => startNodeDrag(node, e)}
                        onUpdateData={(patch, nextTitle) =>
                          setNodes((prev) =>
                            prev.map((n) =>
                              n.id === node.id && n.type === "formula"
                                ? {
                                    ...n,
                                    title: nextTitle ?? n.title,
                                    data: { ...n.data, ...patch },
                                  }
                                : n,
                            ),
                          )
                        }
                        onDuplicate={() => duplicateNode(node.id)}
                        onDelete={() => deleteNode(node.id)}
                        onStartConnect={(port) => startConnect(node.id, port)}
                        onCompleteConnect={(port) => completeConnection(node.id, port)}
                        onDisconnectInput={(port) => disconnectInput(node.id, port)}
                        onPortPointerDown={(kind, port, e) =>
                          handlePortPointerDown(node.id, kind, port, e)
                        }
                        registerPortRef={(kind, port, el) =>
                          registerPortRef(node.id, kind, port, el)
                        }
                      />
                    ) : node.type === "slider" ? (
                      <SliderNodeCard
                        node={node}
                        evaluation={evaluations[node.id]}
                        selected={!screenshotMode && selectedNodeId === node.id}
                        screenshotMode={screenshotMode}
                        connectingFrom={connectingFrom}
                        onSelect={() => setSelectedNodeId(node.id)}
                        onDragStart={(e) => startNodeDrag(node, e)}
                        onUpdateData={(patch, nextTitle) =>
                          setNodes((prev) =>
                            prev.map((n) =>
                              n.id === node.id && n.type === "slider"
                                ? {
                                    ...n,
                                    title: nextTitle ?? n.title,
                                    data: { ...n.data, ...patch },
                                  }
                                : n,
                            ),
                          )
                        }
                        onDuplicate={() => duplicateNode(node.id)}
                        onDelete={() => deleteNode(node.id)}
                        onStartConnect={(port) => startConnect(node.id, port)}
                        onPortPointerDown={(kind, port, e) =>
                          handlePortPointerDown(node.id, kind, port, e)
                        }
                        registerPortRef={(kind, port, el) =>
                          registerPortRef(node.id, kind, port, el)
                        }
                      />
                    ) : (
                      <NoteNodeCard
                        node={node}
                        selected={!screenshotMode && selectedNodeId === node.id}
                        screenshotMode={screenshotMode}
                        onSelect={() => setSelectedNodeId(node.id)}
                        onDragStart={(e) => startNodeDrag(node, e)}
                        onUpdateData={(patch, nextTitle) =>
                          setNodes((prev) =>
                            prev.map((n) =>
                              n.id === node.id && n.type === "note"
                                ? {
                                    ...n,
                                    title: nextTitle ?? n.title,
                                    data: { ...n.data, ...patch },
                                  }
                                : n,
                            ),
                          )
                        }
                        onDuplicate={() => duplicateNode(node.id)}
                        onDelete={() => deleteNode(node.id)}
                      />
                    )}
                  </motion.div>
                </div>
              ))}
            </AnimatePresence>

            {/* Port Error / Guidance Popup */}
            <AnimatePresence>
              {portHint &&
                (() => {
                  const pos = portPositions[portKey(portHint.nodeId, portHint.kind, portHint.port)];
                  if (!pos) return null;
                  const toneClasses =
                    portHint.tone === "error"
                      ? "border-destructive/40 bg-background/95 text-destructive"
                      : portHint.tone === "warning"
                        ? "border-amber-500/40 bg-background/95 text-amber-700 dark:text-amber-300"
                        : "border-primary/40 bg-background/95 text-foreground";
                  return (
                    <motion.div
                      key={`${portHint.nodeId}-${portHint.kind}-${portHint.port}-${portHint.message}`}
                      initial={{ opacity: 0, y: 4, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 2, scale: 0.96 }}
                      transition={{ duration: 0.14 }}
                      data-canvas-ui="true"
                      onPointerDown={(e) => e.stopPropagation()}
                      role="status"
                      style={{ left: pos.x, top: pos.y - 14 }}
                      className={cn(
                        "pointer-events-auto absolute z-40 flex max-w-64 -translate-x-1/2 -translate-y-full items-start gap-2 rounded-xl border px-3 py-2 text-xs shadow-lg backdrop-blur-md",
                        toneClasses,
                      )}
                    >
                      {portHint.tone === "error" ? (
                        <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                      ) : (
                        <Info className="mt-0.5 size-3.5 shrink-0 text-primary" />
                      )}
                      <span className="leading-snug">{portHint.message}</span>
                      <button
                        type="button"
                        aria-label="Dismiss message"
                        onClick={() => setPortHint(null)}
                        className="ml-0.5 shrink-0 cursor-pointer rounded p-0.5 text-muted-foreground hover:text-foreground"
                      >
                        <X className="size-3" />
                      </button>
                    </motion.div>
                  );
                })()}
            </AnimatePresence>

            {/* Freehand & Vector Annotation SVG Overlay */}
            <svg
              className="pointer-events-none absolute left-0 top-0 z-30 overflow-visible"
              width="1"
              height="1"
            >
              <defs>
                {DRAW_COLORS.map((c) => (
                  <marker
                    key={c.id}
                    id={`arrow-${c.id}`}
                    markerWidth="10"
                    markerHeight="10"
                    refX="8"
                    refY="3"
                    orient="auto"
                    markerUnits="strokeWidth"
                  >
                    <path d="M0,0 L0,6 L9,3 z" fill={c.value} />
                  </marker>
                ))}
              </defs>
              {allStrokes.map((s) => {
                if (s.tool === "text" && s.points[0] && s.text) {
                  return (
                    <text
                      key={s.id}
                      x={s.points[0].x}
                      y={s.points[0].y}
                      fill={s.color}
                      fontSize={14}
                      fontWeight={600}
                      fontFamily="system-ui, sans-serif"
                    >
                      {s.text}
                    </text>
                  );
                }
                if (s.points.length < 2) return null;
                if (s.tool === "pen") {
                  const d = s.points
                    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`)
                    .join(" ");
                  return (
                    <path
                      key={s.id}
                      d={d}
                      fill="none"
                      stroke={s.color}
                      strokeWidth={s.width}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  );
                }
                const [p0, p1] = [s.points[0], s.points[s.points.length - 1]];
                const colorEntry = DRAW_COLORS.find((c) => c.value === s.color) ?? DRAW_COLORS[0];
                return (
                  <line
                    key={s.id}
                    x1={p0.x}
                    y1={p0.y}
                    x2={p1.x}
                    y2={p1.y}
                    stroke={s.color}
                    strokeWidth={s.width}
                    strokeLinecap="round"
                    markerEnd={s.tool === "arrow" ? `url(#arrow-${colorEntry.id})` : undefined}
                  />
                );
              })}
            </svg>
          </div>

          {!screenshotMode ? (
            <>
              {/* Bottom macOS-style Dock + Contextual Draw Sub-bar */}
              <div
                data-canvas-ui="true"
                onPointerDown={(e) => e.stopPropagation()}
                onWheel={(e) => e.stopPropagation()}
                className="absolute bottom-4 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center gap-2"
              >
                <AnimatePresence>
                  {isDrawingTool && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 8, scale: 0.96 }}
                      transition={{ duration: 0.16 }}
                      className="flex items-center gap-1 rounded-full border border-border/80 bg-background/90 px-2 py-1 shadow-md backdrop-blur-xl"
                    >
                      {isSketchTool && (
                        <>
                          {(
                            [
                              { id: "pen", icon: AnimatedPenTool, label: "Freehand pen" },
                              { id: "arrow", icon: AnimatedArrowUpRight, label: "Vector arrow" },
                              { id: "line", icon: AnimatedMinus, label: "Straight line" },
                            ] as const
                          ).map((sub) => (
                            <Tooltip key={sub.id}>
                              <TooltipTrigger asChild>
                                <Button
                                  type="button"
                                  variant={tool === sub.id ? "secondary" : "ghost"}
                                  size="icon"
                                  className="size-8 cursor-pointer"
                                  aria-label={sub.label}
                                  aria-pressed={tool === sub.id}
                                  onClick={() => selectSketchTool(sub.id)}
                                >
                                  <ClickIcon icon={sub.icon} className="size-4" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent side="top" sideOffset={8}>
                                {sub.label}
                              </TooltipContent>
                            </Tooltip>
                          ))}

                          <div className="mx-1 h-4 w-px bg-border" />

                          <div
                            className="flex items-center gap-1.5 px-1"
                            role="group"
                            aria-label="Stroke color"
                          >
                            {DRAW_COLORS.map((c) => (
                              <Tooltip key={c.id}>
                                <TooltipTrigger asChild>
                                  <button
                                    type="button"
                                    aria-label={`Stroke color: ${c.label}`}
                                    aria-pressed={drawColor === c.value}
                                    onClick={() => setDrawColor(c.value)}
                                    className={cn(
                                      "size-4 cursor-pointer rounded-full transition-transform",
                                      drawColor === c.value &&
                                        "scale-110 ring-2 ring-foreground ring-offset-1",
                                    )}
                                    style={{ backgroundColor: c.value }}
                                  />
                                </TooltipTrigger>
                                <TooltipContent side="top" sideOffset={8}>
                                  {c.label}
                                </TooltipContent>
                              </Tooltip>
                            ))}
                          </div>

                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                onClick={() => setDrawWidth((w) => (w === 2.5 ? 4.5 : 2.5))}
                                aria-label={`Stroke thickness ${drawWidth === 2.5 ? "1x" : "2x"}`}
                                className="cursor-pointer rounded-full px-2 py-0.5 font-mono text-xs text-muted-foreground hover:bg-accent"
                              >
                                {drawWidth === 2.5 ? "1×" : "2×"}
                              </button>
                            </TooltipTrigger>
                            <TooltipContent side="top" sideOffset={8}>
                              Stroke width
                            </TooltipContent>
                          </Tooltip>

                          <div className="mx-1 h-4 w-px bg-border" />
                        </>
                      )}

                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-8 cursor-pointer text-muted-foreground hover:text-destructive"
                            aria-label="Clear all drawings"
                            disabled={strokes.length === 0}
                            onClick={() => {
                              pushHistory();
                              setStrokes([]);
                            }}
                          >
                            <ClickIcon icon={AnimatedTrash2} className="size-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent side="top" sideOffset={8}>
                          Clear all drawings
                        </TooltipContent>
                      </Tooltip>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Port Error / Guidance Popup */}
                <AnimatePresence>
                  {portHint &&
                    (() => {
                      const pos =
                        portPositions[portKey(portHint.nodeId, portHint.kind, portHint.port)];
                      if (!pos) return null;
                      const toneClasses =
                        portHint.tone === "error"
                          ? "border-destructive/40 bg-background/95 text-destructive"
                          : portHint.tone === "warning"
                            ? "border-amber-500/40 bg-background/95 text-amber-700 dark:text-amber-300"
                            : "border-primary/40 bg-background/95 text-foreground";
                      return (
                        <motion.div
                          key={`${portHint.nodeId}-${portHint.kind}-${portHint.port}-${portHint.message}`}
                          initial={{ opacity: 0, y: 4, scale: 0.96 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 2, scale: 0.96 }}
                          transition={{ duration: 0.14 }}
                          data-canvas-ui="true"
                          onPointerDown={(e) => e.stopPropagation()}
                          role="status"
                          style={{ left: pos.x, top: pos.y - 14 }}
                          className={cn(
                            "pointer-events-auto absolute z-40 flex max-w-64 -translate-x-1/2 -translate-y-full items-start gap-2 rounded-xl border px-3 py-2 text-xs shadow-lg backdrop-blur-md",
                            toneClasses,
                          )}
                        >
                          {portHint.tone === "error" ? (
                            <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                          ) : (
                            <Info className="mt-0.5 size-3.5 shrink-0 text-primary" />
                          )}
                          <span className="leading-snug">{portHint.message}</span>
                          <button
                            type="button"
                            aria-label="Dismiss message"
                            onClick={() => setPortHint(null)}
                            className="ml-0.5 shrink-0 cursor-pointer rounded p-0.5 text-muted-foreground hover:text-foreground"
                          >
                            <X className="size-3" />
                          </button>
                        </motion.div>
                      );
                    })()}
                </AnimatePresence>

                <Dock size={42} aria-label="Canvas tools and tiles">
                  <DockItem
                    label="Select & Pan"
                    aria-label="Select nodes or drag grid to pan"
                    active={tool === "select"}
                    onClick={() => {
                      setActiveStroke(null);
                      setTool("select");
                    }}
                  >
                    <ClickIcon icon={MousePointerClickIcon} className="size-[18px]" />
                  </DockItem>
                  <DockItem
                    label="Draw"
                    aria-label="Draw and sketch"
                    active={isSketchTool}
                    onClick={() => {
                      setActiveStroke(null);
                      setTool(lastDrawTool);
                    }}
                  >
                    <ClickIcon icon={AnimatedPenTool} className="size-[18px]" />
                  </DockItem>
                  <DockItem
                    label="Eraser"
                    aria-label="Eraser"
                    active={tool === "eraser"}
                    onClick={() => {
                      setActiveStroke(null);
                      setTool("eraser");
                    }}
                  >
                    <ClickIcon icon={AnimatedEraser} className="size-[18px]" />
                  </DockItem>

                  <DockSeparator />

                  <DockItem
                    label="Add Diagram"
                    aria-label="Add physics diagram tile"
                    onClick={() => addDiagramNode("fbd-incline")}
                  >
                    <ClickIcon icon={AnimatedShapes} className="size-[18px]" />
                  </DockItem>
                  <DockItem
                    label="Add Formula"
                    aria-label="Add formula tile"
                    onClick={addFormulaNode}
                  >
                    <ClickIcon icon={AnimatedSigma} className="size-[18px]" />
                  </DockItem>
                  <DockItem
                    label="Add Slider"
                    aria-label="Add slider variable tile"
                    onClick={addSliderNode}
                  >
                    <ClickIcon icon={AnimatedSlidersHorizontal} className="size-[18px]" />
                  </DockItem>
                  <DockItem label="Add Note" aria-label="Add note tile" onClick={addNoteNode}>
                    <ClickIcon icon={AnimatedStickyNote} className="size-[18px]" />
                  </DockItem>
                </Dock>
              </div>

              {/* Bottom-Left Zoom Controls */}
              <div
                data-canvas-ui="true"
                onPointerDown={(e) => e.stopPropagation()}
                onWheel={(e) => e.stopPropagation()}
                role="group"
                aria-label="Zoom and view controls"
                className="absolute bottom-4 left-4 z-30 flex items-center gap-0.5 rounded-full border border-border/80 bg-background/90 px-1.5 py-1 shadow-md backdrop-blur-xl"
              >
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8 cursor-pointer"
                      aria-label="Zoom out"
                      onClick={() => zoomBy(0.88)}
                    >
                      <ClickIcon icon={AnimatedZoomOut} className="size-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top" sideOffset={8}>
                    Zoom out
                  </TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label="Reset zoom to 100%"
                      onClick={() => setViewport((v) => ({ ...v, zoom: 1 }))}
                      className="w-11 cursor-pointer rounded-full py-1 text-center font-mono text-xs font-medium tabular-nums text-foreground transition-colors hover:bg-accent"
                    >
                      {Math.round(viewport.zoom * 100)}%
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top" sideOffset={8}>
                    Reset zoom (100%)
                  </TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8 cursor-pointer"
                      aria-label="Zoom in"
                      onClick={() => zoomBy(1.12)}
                    >
                      <ClickIcon icon={AnimatedZoomIn} className="size-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top" sideOffset={8}>
                    Zoom in
                  </TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8 cursor-pointer"
                      aria-label="Fit canvas to view"
                      onClick={fitToView}
                    >
                      <ClickIcon icon={AnimatedMaximize2} className="size-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top" sideOffset={8}>
                    Fit all tiles in view
                  </TooltipContent>
                </Tooltip>
              </div>

              {/* Bottom-Right History & Auto-Format Controls */}
              <div
                data-canvas-ui="true"
                onPointerDown={(e) => e.stopPropagation()}
                onWheel={(e) => e.stopPropagation()}
                role="group"
                aria-label="History and layout controls"
                className="absolute bottom-4 right-4 z-30 flex items-center gap-0.5 rounded-full border border-border/80 bg-background/90 px-1.5 py-1 shadow-md backdrop-blur-xl"
              >
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8 cursor-pointer"
                      aria-label="Undo"
                      disabled={past.length === 0}
                      onClick={handleUndo}
                    >
                      <ClickIcon icon={AnimatedUndo} className="size-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top" sideOffset={8}>
                    Undo (⌘Z)
                  </TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8 cursor-pointer"
                      aria-label="Redo"
                      disabled={future.length === 0}
                      onClick={handleRedo}
                    >
                      <ClickIcon icon={AnimatedRedo} className="size-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top" sideOffset={8}>
                    Redo (⌘⇧Z)
                  </TooltipContent>
                </Tooltip>

                <div className="mx-0.5 h-4 w-px bg-border/80" />

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8 cursor-pointer"
                      aria-label="Auto-format layout"
                      disabled={nodes.length === 0}
                      onClick={autoFormatLayout}
                    >
                      <ClickIcon icon={AnimatedPaintbrush} className="size-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top" sideOffset={8}>
                    Auto-format layout
                  </TooltipContent>
                </Tooltip>
              </div>
            </>
          ) : (
            <div
              data-canvas-ui="true"
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute bottom-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-border/80 bg-background/90 px-2.5 py-1.5 shadow-md backdrop-blur-xl"
            >
              <span className="flex items-center gap-1.5 px-1.5 text-xs font-medium text-muted-foreground">
                <Camera className="size-3.5 text-primary" />
                Screenshot mode
              </span>
              {nodes.some((n) => n.type === "diagram") && (
                <>
                  <div className="h-4 w-px bg-border/80" />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 cursor-pointer gap-1.5 rounded-full px-2.5 text-xs"
                    onClick={() => void handleExportDiagramImage("png")}
                  >
                    <Download className="size-3.5" />
                    Save PNG
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 cursor-pointer gap-1.5 rounded-full px-2.5 text-xs"
                    onClick={() => void handleExportDiagramImage("svg")}
                  >
                    Save SVG
                  </Button>
                </>
              )}
              <div className="h-4 w-px bg-border/80" />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-7 cursor-pointer rounded-full px-3 text-xs"
                onClick={() => setScreenshotMode(false)}
              >
                Exit (Esc)
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Floating Scientific Calculator */}
      <ScientificCalculator isOpen={showCalc} onClose={() => setShowCalc(false)} />

      {/* Load / Manage Saved Blends Dialog */}
      <Dialog open={loadOpen} onOpenChange={setLoadOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="flex items-center justify-between pr-6">
              <DialogTitle>Saved Blends</DialogTitle>
              <Badge variant={atBoardLimit ? "destructive" : "secondary"} className="text-[11px]">
                {savedList.length} / {MAX_STUDENT_BOARDS} blends
              </Badge>
            </div>
            <DialogDescription>
              {atBoardLimit
                ? `You've reached the ${MAX_STUDENT_BOARDS}-blend limit. Delete a blend to create a new one.`
                : "Switch to a saved blend or start a fresh one. Blends sync to your account with automatic local fallback."}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-72 space-y-2 overflow-y-auto py-2">
            {savedList.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No saved blends yet. Click Save to store your current blend.
              </p>
            ) : (
              savedList.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2"
                >
                  <button
                    type="button"
                    onClick={() => handleLoadCanvas(item)}
                    className="min-w-0 flex-1 cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-medium">{item.title}</span>
                      <Badge variant="secondary" className="gap-1 px-1.5 py-0 text-[10px]">
                        {item.storage === "cloud" ? (
                          <Cloud className="size-2.5" />
                        ) : (
                          <HardDrive className="size-2.5" />
                        )}
                        {item.storage}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {item.nodes.length} tiles · {new Date(item.updatedAt).toLocaleDateString()}
                    </p>
                  </button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete saved blend ${item.title}`}
                    className="size-7 cursor-pointer text-muted-foreground hover:text-destructive"
                    onClick={() => void handleDeleteSaved(item.id)}
                  >
                    <ClickIcon icon={AnimatedTrash2} className="size-3.5" />
                  </Button>
                </div>
              ))
            )}
          </div>
          <DialogFooter className="flex-row justify-between sm:justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={atBoardLimit}
              onClick={handleNewBlank}
              className="cursor-pointer gap-1.5"
            >
              <Plus className="size-3.5" />
              New Blend
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setLoadOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* First-Time & On-Demand Interactive Guide / Tour */}
      <CanvasTour open={tourOpen} onOpenChange={setTourOpen} />

      {/* Template Replace vs New Blend Dialog */}
      <Dialog
        open={Boolean(pendingTemplate)}
        onOpenChange={(open) => {
          if (!open) setPendingTemplate(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Load &ldquo;{pendingTemplate?.name}&rdquo;?</DialogTitle>
            <DialogDescription>
              Choose whether to replace your current blend or start a brand-new blend from this
              template.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="cursor-pointer"
              onClick={() => setPendingTemplate(null)}
            >
              Cancel
            </Button>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="cursor-pointer"
                onClick={() => {
                  if (pendingTemplate) loadTemplate(pendingTemplate, "replace");
                }}
              >
                Replace this blend
              </Button>
              <Button
                type="button"
                size="sm"
                className="cursor-pointer"
                disabled={saving || atBoardLimit}
                title={
                  atBoardLimit
                    ? `Blend limit reached (${MAX_STUDENT_BOARDS}/${MAX_STUDENT_BOARDS})`
                    : undefined
                }
                onClick={async () => {
                  if (!pendingTemplate) return;
                  if (hasUnsavedChanges) {
                    await persistCanvas(true);
                  }
                  loadTemplate(pendingTemplate, "new");
                }}
              >
                {atBoardLimit ? `Limit (${MAX_STUDENT_BOARDS}/${MAX_STUDENT_BOARDS})` : "New Blend"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Current Blend Confirmation Dialog */}
      <Dialog open={deleteCanvasConfirmOpen} onOpenChange={setDeleteCanvasConfirmOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete &ldquo;{title || "Untitled Blend"}&rdquo;?</DialogTitle>
            <DialogDescription>
              This permanently removes this blend and all its tiles, wires, and drawings.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="cursor-pointer"
              onClick={() => setDeleteCanvasConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              className="cursor-pointer"
              onClick={async () => {
                if (canvasId) {
                  await deleteStudentCanvas(uid, canvasId);
                }
                const remaining = await listStudentCanvases(uid);
                setSavedList(remaining);
                setSavedBoardCount(remaining.length);
                setDeleteCanvasConfirmOpen(false);
                if (remaining.length > 0) {
                  applySavedBoard(remaining[0]);
                } else {
                  markCanvasCleared(true);
                  applyBlankState();
                }
                toast.success("Blend deleted");
              }}
            >
              Delete blend
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Unsaved Changes Leave Confirmation Dialog */}
      <Dialog open={leaveConfirmOpen} onOpenChange={setLeaveConfirmOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Unsaved changes</DialogTitle>
            <DialogDescription>
              You have changes that haven&apos;t finished saving yet. Would you like to save before
              leaving Blend?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="cursor-pointer"
              onClick={() => {
                setLeaveConfirmOpen(false);
                router.push("/student");
              }}
            >
              Leave without saving
            </Button>
            <Button
              type="button"
              size="sm"
              className="cursor-pointer"
              disabled={saving}
              onClick={async () => {
                const ok = await persistCanvas(true);
                if (ok) {
                  setLeaveConfirmOpen(false);
                  router.push("/student");
                }
              }}
            >
              {saving ? "Saving…" : "Save & leave"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
