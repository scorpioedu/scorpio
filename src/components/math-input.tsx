"use client";

import * as React from "react";
import { useRef, useEffect, useCallback, useState } from "react";
import { createPortal } from "react-dom";
import "katex/dist/katex.min.css";
import { MarkdownRenderer } from "@/components/markdown-renderer";
import { cn } from "@/lib/utils";
import { ClassicMathInputField } from "@/components/math-input-classic";
import {
  Bold,
  Italic,
  List,
  ListOrdered,
  MoreHorizontal,
  Keyboard,
  Delete,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { EyeIcon as AnimatedEye } from "@animateicons/react/lucide/eye-icon";
import { MathModel, SYM_GLYPH } from "@/lib/math-editor/model";
import { MathIsland, makeChip, type IslandHost } from "@/lib/math-editor/island";
import { domToValue, textTrigger, valueToHTML } from "@/lib/math-editor/markdown";

// The answer box is rich text with math islands in it. Text is typed normally; "3/4", "x^2",
// "v_0", "sqrt" and "\theta" turn into structured math as you type. The value is markdown with
// `$…$` LaTeX, exactly as before, so grading and rendering do not change.

// ─── Toolbar data ─────────────────────────────────────────────────────────────

interface Sym {
  label: string;
  insert: string;
  tip: string;
}
const OPERATORS: Sym[] = [
  { label: "×", insert: "times", tip: "Times" },
  { label: "·", insert: "cdot", tip: "Dot" },
  { label: "÷", insert: "div", tip: "Divided by" },
  { label: "±", insert: "pm", tip: "Plus or minus" },
  { label: "≠", insert: "ne", tip: "Not equal" },
  { label: "≈", insert: "approx", tip: "Approximately" },
  { label: "≤", insert: "le", tip: "Less than or equal" },
  { label: "≥", insert: "ge", tip: "Greater than or equal" },
  { label: "∝", insert: "propto", tip: "Proportional to" },
  { label: "→", insert: "rightarrow", tip: "Arrow" },
  { label: "∞", insert: "infty", tip: "Infinity" },
  { label: "°", insert: "circ", tip: "Degrees" },
  { label: "∫", insert: "int", tip: "Integral" },
  { label: "Σ", insert: "sum", tip: "Sum" },
  { label: "∂", insert: "partial", tip: "Partial" },
  { label: "∇", insert: "nabla", tip: "Nabla" },
  { label: "ℏ", insert: "hbar", tip: "h-bar" },
];
const GREEK = [
  "alpha",
  "beta",
  "gamma",
  "delta",
  "epsilon",
  "theta",
  "lambda",
  "mu",
  "pi",
  "rho",
  "sigma",
  "tau",
  "phi",
  "omega",
  "eta",
  "Delta",
  "Sigma",
  "Phi",
  "Omega",
];
const UNITS: Sym[] = [
  { label: "m", insert: "m", tip: "Metres" },
  { label: "s", insert: "s", tip: "Seconds" },
  { label: "kg", insert: "kg", tip: "Kilograms" },
  { label: "m/s", insert: "m/s", tip: "Metres per second" },
  { label: "m/s²", insert: "m/s²", tip: "Metres per second squared" },
  { label: "N", insert: "N", tip: "Newtons" },
  { label: "J", insert: "J", tip: "Joules" },
  { label: "W", insert: "W", tip: "Watts" },
  { label: "kg·m/s", insert: "kg·m/s", tip: "Momentum" },
  { label: "N·m", insert: "N·m", tip: "Torque" },
  { label: "rad/s", insert: "rad/s", tip: "Radians per second" },
  { label: "Pa", insert: "Pa", tip: "Pascals" },
  { label: "Hz", insert: "Hz", tip: "Hertz" },
  { label: "C", insert: "C", tip: "Coulombs" },
  { label: "V", insert: "V", tip: "Volts" },
  { label: "A", insert: "A", tip: "Amperes" },
  { label: "Ω", insert: "Ω", tip: "Ohms" },
  { label: "T", insert: "T", tip: "Tesla" },
];

/** The quick row: each makes a structure and puts the cursor in its first box. */
/**
 * Toolbar icons, one system: a solid box is "what you already typed", a dashed box is "the slot
 * you fill in next". Drawn on a 20-unit grid with the same stroke, so they line up as a set.
 */
function Glyph({ kind }: { kind: "frac" | "sup" | "sub" | "sqrt" | "sci" | "vec" }) {
  const box = (x: number, y: number, w: number, h: number, slot = false) => (
    <rect
      x={x}
      y={y}
      width={w}
      height={h}
      rx={1.2}
      fill={slot ? "none" : "currentColor"}
      fillOpacity={slot ? undefined : 0.22}
      stroke="currentColor"
      strokeWidth={1.3}
      strokeDasharray={slot ? "2 1.6" : undefined}
    />
  );
  return (
    <svg viewBox="0 0 20 20" width={18} height={18} aria-hidden="true" className="shrink-0">
      {kind === "frac" && (
        <>
          {box(6.5, 1.5, 7, 6)}
          <line
            x1={3}
            y1={10}
            x2={17}
            y2={10}
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
          />
          {box(6.5, 12.5, 7, 6, true)}
        </>
      )}
      {kind === "sup" && (
        <>
          {box(2, 7, 9, 10)}
          {box(12.5, 2.5, 5.5, 5.5, true)}
        </>
      )}
      {kind === "sub" && (
        <>
          {box(2, 3, 9, 10)}
          {box(12.5, 12, 5.5, 5.5, true)}
        </>
      )}
      {kind === "sqrt" && (
        <>
          <path
            d="M1.5 11.5 L3.8 10.5 L6.5 17 L9.5 3 H18.5"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {box(10.5, 6, 7, 9.5, true)}
        </>
      )}
      {kind === "vec" && (
        <>
          <path
            d="M3.5 4 H16 M13.5 1.8 L16 4 L13.5 6.2"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {box(5, 8.5, 9.5, 9.5, true)}
        </>
      )}
      {kind === "sci" && (
        <>
          <text x={0.5} y={16.5} fontSize={10.5} fontWeight={600} fill="currentColor">
            ×10
          </text>
          {box(14.5, 2, 5, 5, true)}
        </>
      )}
    </svg>
  );
}

const QUICK: {
  id: "frac" | "sup" | "sub" | "sqrt" | "sci" | "vec";
  tip: string;
  keys: string;
  edit: (m: MathModel) => void;
  /** Uses a number or letter just typed in front of it, like typing "/" or "^" does. */
  takesOperand?: boolean;
}[] = [
  { id: "frac", tip: "Fraction", keys: "3/4", edit: (m) => m.fraction(true), takesOperand: true },
  { id: "sup", tip: "Power", keys: "^", edit: (m) => m.script("sup"), takesOperand: true },
  { id: "sub", tip: "Subscript", keys: "_", edit: (m) => m.script("sub"), takesOperand: true },
  { id: "sqrt", tip: "Square root", keys: "sqrt", edit: (m) => m.sqrt() },
  { id: "sci", tip: "Times ten to the power", keys: "", edit: (m) => m.timesTenPower() },
  { id: "vec", tip: "Vector", keys: "\\vec", edit: (m) => m.vec() },
];

const STYLES = `
.md-raw{font-family:var(--font-mono,ui-monospace,monospace);font-size:.85em;padding:.05em .3em;border-radius:.35rem;background:color-mix(in oklab,var(--muted) 80%,transparent);user-select:all}
.md-raw-block{display:block;white-space:pre-wrap;margin:.25rem 0;padding:.5rem .65rem;line-height:1.45;color:var(--muted-foreground)}
.math-chip{display:inline-block;position:relative;margin:0 .05em;padding:.05em .15em;border-radius:.35rem;vertical-align:baseline;line-height:1.2;cursor:text;transition:background-color .15s,box-shadow .15s}
.math-chip:hover{background:color-mix(in oklab,var(--primary) 8%,transparent)}
.math-chip .katex{font-size:1.04em}
.math-chip.mf-active{background:color-mix(in oklab,var(--primary) 9%,transparent);box-shadow:0 0 0 1px color-mix(in oklab,var(--primary) 45%,transparent)}
.math-chip [data-mfe]{display:inline-block;outline:1px dashed color-mix(in oklab,currentColor 45%,transparent);outline-offset:-1px;background:color-mix(in oklab,currentColor 7%,transparent);border-radius:2px;min-width:.55em}
.math-chip .mf-caret{position:absolute;width:1.5px;background:var(--primary);pointer-events:none;border-radius:1px}
.math-chip .mf-input{position:absolute;width:1px;height:1em;opacity:0;padding:0;border:0;resize:none;overflow:hidden;font-size:16px;caret-color:transparent;pointer-events:none;outline:none}
`;

/** One shared style tag for the chips, added the first time a math field mounts. */
function addStyles() {
  if (document.getElementById("scorpio-math-input")) return;
  const tag = document.createElement("style");
  tag.id = "scorpio-math-input";
  tag.textContent = STYLES;
  document.head.appendChild(tag);
}

// ─── Component ────────────────────────────────────────────────────────────────

type Tab = "symbols" | "greek" | "units" | "writing";

interface MathInputFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  rows?: number;
  compact?: boolean;
  defaultPreviewOpen?: boolean;
  docked?: boolean;
  numeric?: boolean;
}

function MathEditorField({
  value,
  onChange,
  placeholder = "Type your answer here…",
  ariaLabel = placeholder,
  disabled = false,
  rows = 4,
  compact = false,
  defaultPreviewOpen = true,
  docked = false,
  numeric = false,
}: MathInputFieldProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const lastExtracted = useRef("");
  const savedRange = useRef<Range | null>(null);
  const islandRef = useRef<MathIsland | null>(null);
  const hintId = React.useId();

  const [islandActive, setIslandActive] = useState(false);
  const [showPanel, setShowPanel] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>("symbols");
  const [showPreview, setShowPreview] = useState(defaultPreviewOpen);
  const [focused, setFocused] = useState(false);
  const [keypad, setKeypad] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const floatRef = useRef<HTMLDivElement>(null);
  const [floatPos, setFloatPos] = useState<{ left: number; top: number; above: boolean } | null>(
    null,
  );

  useEffect(addStyles, []);

  // The toolbar floats in a portal, pinned under the box, so a card with overflow-hidden can't
  // cut it off and nothing on the page moves when it appears. It flips above when there's no room.
  useEffect(() => {
    if (!focused || docked) return;
    let frame = 0;
    const place = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = boxRef.current?.getBoundingClientRect();
        if (!box) return;
        const h = floatRef.current?.offsetHeight ?? 44;
        const below = box.bottom + 6;
        const above = below + h > window.innerHeight - 8 && box.top - 6 - h > 8;
        setFloatPos({
          left: Math.max(
            8,
            Math.min(box.left, window.innerWidth - 8 - (floatRef.current?.offsetWidth ?? 0)),
          ),
          top: above ? box.top - 6 - h : below,
          above,
        });
      });
    };
    place();
    const ro = new ResizeObserver(place);
    if (boxRef.current) ro.observe(boxRef.current);
    if (floatRef.current) ro.observe(floatRef.current);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [focused, showPanel, activeTab, docked]);

  // Sync external value → DOM (only when the change came from outside).
  useEffect(() => {
    const div = editorRef.current;
    if (!div) return;
    if (value !== lastExtracted.current) {
      islandRef.current = null;
      setIslandActive(false);
      div.innerHTML = valueToHTML(value);
      lastExtracted.current = value;
    }
  }, [value]);

  // Callers pass a fresh onChange each render; islands hold on to syncValue, so read it from a ref.
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const syncValue = useCallback(() => {
    const div = editorRef.current;
    if (!div) return;
    const extracted = domToValue(div);
    if (extracted === lastExtracted.current) return;
    lastExtracted.current = extracted;
    onChangeRef.current(extracted);
  }, []);

  // Remember where the text cursor was, for toolbar inserts.
  useEffect(() => {
    const onSel = () => {
      const div = editorRef.current;
      const sel = window.getSelection();
      if (!div || !sel || sel.rangeCount === 0) return;
      const r = sel.getRangeAt(0);
      if (div.contains(r.startContainer) && !(r.startContainer instanceof HTMLTextAreaElement)) {
        savedRange.current = r.cloneRange();
      }
    };
    document.addEventListener("selectionchange", onSel);
    return () => document.removeEventListener("selectionchange", onSel);
  }, []);

  /** Puts the text cursor beside a node, making a text node there if needed. */
  const caretBeside = useCallback((anchor: Node, side: "left" | "right") => {
    const div = editorRef.current;
    if (!div) return;
    div.focus({ preventScroll: true });
    const sel = window.getSelection();
    if (!sel) return;
    const range = document.createRange();
    if (anchor instanceof Text && !anchor.data) {
      range.setStart(anchor, 0);
    } else if (side === "right") {
      let next = anchor.nextSibling;
      if (!(next instanceof Text)) {
        next = document.createTextNode("​");
        anchor.parentNode?.insertBefore(next, anchor.nextSibling);
      }
      const t = next as Text;
      range.setStart(t, t.data.startsWith("​") ? 1 : 0);
    } else {
      let prev = anchor.previousSibling;
      if (!(prev instanceof Text)) {
        prev = document.createTextNode("​");
        anchor.parentNode?.insertBefore(prev, anchor);
      }
      const t = prev as Text;
      range.setStart(t, t.data.length);
    }
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
  }, []);

  const host = React.useMemo<IslandHost>(
    () => ({
      onChange: () => syncValue(),
      onExit: (anchor, side, text) => {
        islandRef.current = null;
        setIslandActive(false);
        caretBeside(anchor, side);
        if (text) document.execCommand("insertText", false, text);
        syncValue();
      },
      onBlur: () => {
        islandRef.current = null;
        setIslandActive(false);
        syncValue();
      },
    }),
    [syncValue, caretBeside],
  );

  const activateChip = useCallback(
    (chip: HTMLElement, at: "start" | "end" | { x: number; y: number }, model?: MathModel) => {
      if (disabled) return;
      if (islandRef.current?.el === chip) return;
      islandRef.current?.deactivate();
      const island = new MathIsland(chip, host, model);
      islandRef.current = island;
      setIslandActive(true);
      island.activate(model ? "keep" : at);
      if (model) syncValue();
    },
    [disabled, host, syncValue],
  );

  /** Makes a new island at a range (removing what the range covers) and starts editing it. */
  const startMathAt = useCallback(
    (range: Range, latex: string, edit?: (m: MathModel) => void) => {
      const chip = makeChip(latex);
      range.deleteContents();
      range.insertNode(chip);
      const model = new MathModel(latex);
      edit?.(model);
      activateChip(chip, "end", model);
    },
    [activateChip],
  );

  // Typing in text: start math on "3/", "x^", "v_", "sqrt", "\theta", and closing "$".
  useEffect(() => {
    const div = editorRef.current;
    if (!div || disabled) return;
    /**
     * Apply the trigger for character `c` at `offset` in `node`. `inserted` says the character is
     * already in the text (phone keyboards, autocorrect and dictation put text in first and can't
     * be stopped), so it is removed along with the rest.
     */
    const applyTrigger = (node: Text, offset: number, c: string, inserted: boolean): boolean => {
      const upTo = inserted ? offset - 1 : offset;
      const before = node.data.slice(0, upTo).replace(/\u200B/g, "");
      const trigger = textTrigger(before, c);
      if (!trigger) return false;
      const extra = inserted ? 1 : 0;
      if (trigger.kind === "text") {
        if (inserted) {
          const r = document.createRange();
          r.setStart(node, offset - 1);
          r.setEnd(node, offset);
          r.deleteContents();
          const t = document.createTextNode(trigger.text);
          r.insertNode(t);
          const sel = window.getSelection();
          sel?.collapse(t, t.data.length);
          syncValue();
        } else document.execCommand("insertText", false, trigger.text);
        return true;
      }
      // Find where the removed characters start, counting past any zero-width spaces.
      let start = upTo;
      let left = trigger.remove;
      while (left > 0 && start > 0) {
        start--;
        if (node.data[start] !== "\u200B") left--;
      }
      const range = document.createRange();
      range.setStart(node, start);
      range.setEnd(node, upTo + extra);
      if (trigger.kind === "chip") {
        const chip = makeChip(trigger.latex);
        range.deleteContents();
        range.insertNode(chip);
        caretBeside(chip, "right");
        if (trigger.after) document.execCommand("insertText", false, trigger.after);
        syncValue();
        return true;
      }
      startMathAt(range, trigger.latex, trigger.then);
      return true;
    };
    const caretText = (): { node: Text; offset: number } | null => {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0 || !sel.isCollapsed) return null;
      const node = sel.anchorNode;
      if (!(node instanceof Text) || !div.contains(node)) return null;
      return { node, offset: sel.anchorOffset };
    };
    const onBeforeInput = (e: InputEvent) => {
      if (e.target !== div || e.inputType !== "insertText" || !e.data || e.data.length !== 1)
        return;
      const at = caretText();
      if (!at) return;
      // Some keyboards send beforeinput events that can't be stopped; handle those after.
      if (!e.cancelable) return;
      const { node, offset } = at;
      // Peek first so the event is only stopped when something happens.
      const before = node.data.slice(0, offset).replace(/\u200B/g, "");
      if (!textTrigger(before, e.data)) return;
      e.preventDefault();
      applyTrigger(node, offset, e.data, false);
    };
    // Text that arrived several letters at a time, or through a phone keyboard's composition:
    // check the last character once it is in.
    const checkAfter = () => {
      const at = caretText();
      if (!at || at.offset === 0) return;
      const c = at.node.data[at.offset - 1];
      if (!c || c === "\u200B") return;
      applyTrigger(at.node, at.offset, c, true);
    };
    const onInput = (e: Event) => {
      const ie = e as InputEvent;
      if (ie.target !== div || ie.isComposing) return;
      const single = ie.inputType === "insertText" && ie.data?.length === 1;
      if (single && ie.defaultPrevented) return;
      // A one-letter insertText that beforeinput already looked at needs nothing more, unless
      // that beforeinput couldn't be stopped.
      if (single && !uncancelable) return;
      uncancelable = false;
      if (
        ie.inputType === "insertText" ||
        ie.inputType === "insertCompositionText" ||
        ie.inputType === "insertReplacementText"
      )
        checkAfter();
    };
    let uncancelable = false;
    const markUncancelable = (e: InputEvent) => {
      uncancelable = e.inputType === "insertText" && !e.cancelable;
    };
    const onCompositionEnd = () => {
      // The final input event of a composition comes before compositionend in Chrome.
      setTimeout(checkAfter, 0);
    };
    div.addEventListener("beforeinput", markUncancelable, true);
    div.addEventListener("beforeinput", onBeforeInput);
    div.addEventListener("input", onInput);
    div.addEventListener("compositionend", onCompositionEnd);
    return () => {
      div.removeEventListener("beforeinput", markUncancelable, true);
      div.removeEventListener("beforeinput", onBeforeInput);
      div.removeEventListener("input", onInput);
      div.removeEventListener("compositionend", onCompositionEnd);
    };
  }, [disabled, startMathAt, caretBeside, syncValue]);

  // Pasting a diagram (a ```dg fence) or other fenced block keeps it as a locked block, like one
  // loaded from a saved question; typed backticks would otherwise be saved as plain text.
  useEffect(() => {
    const div = editorRef.current;
    if (!div || disabled) return;
    const onPaste = (e: ClipboardEvent) => {
      const text = e.clipboardData?.getData("text/plain");
      if (!text || !/^(```|~~~)/m.test(text)) return;
      e.preventDefault();
      document.execCommand("insertHTML", false, valueToHTML(text.replace(/\r\n?/g, "\n")));
      syncValue();
    };
    div.addEventListener("paste", onPaste);
    return () => div.removeEventListener("paste", onPaste);
  }, [disabled, syncValue]);

  /** The chip right beside the text cursor, ignoring zero-width spaces. */
  const chipBeside = (side: "left" | "right"): HTMLElement | null => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !sel.isCollapsed) return null;
    const node = sel.anchorNode;
    const offset = sel.anchorOffset;
    let sib: Node | null = null;
    if (node instanceof Text) {
      const rest = side === "left" ? node.data.slice(0, offset) : node.data.slice(offset);
      if (rest.replace(/​/g, "") !== "") return null;
      sib = side === "left" ? node.previousSibling : node.nextSibling;
    } else if (node) {
      sib = side === "left" ? node.childNodes[offset - 1] : node.childNodes[offset];
    }
    // Step over empty and zero-width text nodes left behind by editing.
    while (sib instanceof Text && sib.data.replace(/\u200B/g, "") === "") {
      sib = side === "left" ? sib.previousSibling : sib.nextSibling;
    }
    return sib instanceof HTMLElement && sib.classList.contains("math-chip") ? sib : null;
  };

  const onEditorKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== editorRef.current || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const side =
      e.key === "ArrowLeft" || e.key === "Backspace"
        ? "left"
        : e.key === "ArrowRight" || e.key === "Delete"
          ? "right"
          : null;
    if (!side) return;
    const chip = chipBeside(side);
    if (!chip) return;
    e.preventDefault();
    activateChip(chip, side === "left" ? "end" : "start");
  };

  const onEditorMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const chip = (e.target as HTMLElement).closest?.(".math-chip");
    if (!(chip instanceof HTMLElement) || disabled) return;
    e.preventDefault();
    activateChip(chip, { x: e.clientX, y: e.clientY });
  };

  /** A toolbar math action: into the island being edited, or a new one at the text cursor. */
  const mathAction = useCallback(
    (edit: (m: MathModel) => void, takeOperand = false) => {
      if (disabled) return;
      const island = islandRef.current;
      if (island?.isActive) {
        island.apply(edit);
        return;
      }
      const div = editorRef.current;
      if (!div) return;
      let range = savedRange.current;
      if (!range || !div.contains(range.startContainer)) {
        range = document.createRange();
        const last = div.lastElementChild;
        range.selectNodeContents(last && last.tagName === "DIV" ? last : div);
        range.collapse(false);
      }
      // A toolbar fraction takes a number just typed in front of it, like typing "/" does.
      const r = range.cloneRange();
      let latex = "";
      if (r.collapsed && r.startContainer instanceof Text) {
        const m = r.startContainer.data.slice(0, r.startOffset).match(/(\d+(?:\.\d+)?|[A-Za-z])$/);
        if (m && takeOperand) {
          latex = m[1];
          r.setStart(r.startContainer, r.startOffset - m[1].length);
        }
      }
      startMathAt(r, latex, (m) => {
        m.home(true);
        edit(m);
      });
    },
    [disabled, startMathAt],
  );

  /** A toolbar text action: leaves math first, then types at the text cursor. */
  const textAction = useCallback(
    (text: string) => {
      if (disabled) return;
      const island = islandRef.current;
      const div = editorRef.current;
      if (!div) return;
      if (island?.isActive) {
        const anchor = island.deactivate();
        islandRef.current = null;
        setIslandActive(false);
        caretBeside(anchor, "right");
      } else {
        div.focus({ preventScroll: true });
        const sel = window.getSelection();
        if (sel && savedRange.current && div.contains(savedRange.current.startContainer)) {
          sel.removeAllRanges();
          sel.addRange(savedRange.current);
        }
      }
      document.execCommand("insertText", false, text);
      syncValue();
    },
    [disabled, caretBeside, syncValue],
  );

  const applyFormat = useCallback(
    (cmd: "bold" | "italic" | "insertOrderedList" | "insertUnorderedList") => {
      if (disabled) return;
      editorRef.current?.focus();
      document.execCommand(cmd, false);
      syncValue();
    },
    [disabled, syncValue],
  );

  const renderTools = (tools: React.ReactNode) =>
    docked ? tools : createPortal(tools, document.body);
  function padKey(key: string) {
    const div = editorRef.current;
    if (!div) return;
    if (key === "Units") {
      setActiveTab("units");
      setShowPanel(true);
      setKeypad(false);
      return;
    }
    const island = islandRef.current;
    if (island?.isActive) {
      island.apply((m) => {
        if (key === "Delete") m.backspace();
        else if (key === "Left") m.left();
        else if (key === "Right") m.right();
        else m.type(key);
      });
      return;
    }
    if (key === "Delete" || key === "Left" || key === "Right") {
      div.focus({ preventScroll: true });
      if (key === "Delete") document.execCommand("delete");
      else
        window.getSelection()?.modify("move", key === "Left" ? "backward" : "forward", "character");
      syncValue();
    } else textAction(key);
  }
  const keep = (e: React.MouseEvent) => e.preventDefault();

  const iconBtn = cn(
    "inline-flex items-center justify-center rounded-lg text-foreground/75 hover:text-foreground hover:bg-muted active:scale-95 transition-all select-none cursor-pointer",
    compact ? "h-7 min-w-7" : "h-8 min-w-8",
  );
  // Panel keys share the toolbar's look: same height, no borders, a grid of equal cells.
  const symCls = cn(iconBtn, "h-9 w-full px-1 text-[15px] font-normal");

  return (
    <div
      className="space-y-2"
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        const next = e.relatedTarget as Node | null;
        if (next && (e.currentTarget.contains(next) || floatRef.current?.contains(next))) return;
        setFocused(false);
        setShowPanel(false);
        setKeypad(false);
      }}
    >
      {/* ── The answer box ── */}
      <div ref={boxRef} className="relative">
        <div
          ref={editorRef}
          inputMode={keypad ? "none" : undefined}
          contentEditable={!disabled}
          role="textbox"
          aria-label={ariaLabel}
          aria-describedby={disabled ? undefined : hintId}
          aria-multiline="true"
          aria-readonly={disabled}
          suppressContentEditableWarning
          onInput={syncValue}
          onBlur={syncValue}
          onKeyDown={onEditorKeyDown}
          onMouseDown={onEditorMouseDown}
          className={cn(
            "w-full rounded-lg border border-input bg-transparent px-3 py-2.5 outline-none text-foreground",
            // A fixed line height with room for a fraction, so the box never jumps when math appears.
            "text-base md:text-sm leading-8 transition-[color,box-shadow] shadow-xs",
            "focus:ring-2 focus:ring-ring/50 focus:border-ring",
            islandActive && "ring-2 ring-ring/50 border-ring",
            "[&_strong]:font-bold [&_em]:italic",
            docked && "text-[17px] md:text-[17px] bg-card px-4 py-3 rounded-t-2xl shadow-none",
            docked && !disabled && "rounded-b-none focus:ring-0",
            disabled && "cursor-default",
          )}
          style={{ minHeight: `calc(${rows * 2}rem + 1.25rem + 2px)` }}
        />
        {!value && !islandActive && (
          <span className="absolute top-2.5 left-3 leading-8 text-muted-foreground pointer-events-none text-sm md:text-sm">
            {placeholder}
          </span>
        )}
        {/* ── Math toolbar: floats under the box while it is in use, so nothing below moves ── */}
        {!disabled &&
          (docked || focused) &&
          renderTools(
            <div
              ref={floatRef}
              onMouseDown={keep}
              style={
                docked
                  ? undefined
                  : {
                      position: "fixed",
                      left: floatPos?.left ?? -9999,
                      top: floatPos?.top ?? -9999,
                    }
              }
              className={cn(
                "z-50 flex gap-1.5 items-start",
                !docked && floatPos?.above ? "flex-col-reverse" : "flex-col",
                docked && "w-full gap-0",
              )}
            >
              <div
                role="toolbar"
                aria-label="Math"
                className={
                  docked
                    ? "flex w-full flex-wrap items-center rounded-b-2xl border border-t-0 bg-muted/35 p-1 [&>button]:min-h-9 [&>button]:flex-1"
                    : "flex w-max max-w-full flex-wrap items-center gap-0.5 rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-lg"
                }
              >
                {QUICK.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    title={q.keys ? `${q.tip} (type ${q.keys})` : q.tip}
                    aria-label={q.tip}
                    onMouseDown={keep}
                    onClick={() => mathAction(q.edit, q.takesOperand)}
                    className={iconBtn}
                  >
                    <Glyph kind={q.id} />
                  </button>
                ))}
                {!compact && (
                  <button
                    type="button"
                    title={showPreview ? "Hide preview" : "Show preview"}
                    aria-label="Preview"
                    aria-pressed={showPreview}
                    onMouseDown={keep}
                    onClick={() => {
                      // Previewing means you're done typing for now: put the dock away.
                      setShowPreview((v) => !v);
                      setShowPanel(false);
                      setFocused(false);
                      (document.activeElement as HTMLElement | null)?.blur();
                    }}
                    className={cn(iconBtn, showPreview && "bg-primary/15 text-primary")}
                  >
                    <ClickIcon icon={AnimatedEye} className="h-4 w-4" />
                  </button>
                )}
                {/* Greek, units, symbols and formatting all live behind one "more" button. */}
                <button
                  type="button"
                  title="More: Greek letters, units, symbols, formatting"
                  aria-label="More: Greek letters, units, symbols, formatting"
                  aria-expanded={showPanel}
                  onMouseDown={keep}
                  onClick={() => {
                    setKeypad(false);
                    setShowPanel((v) => !v);
                  }}
                  className={cn(iconBtn, showPanel && "bg-primary/15 text-primary")}
                >
                  <MoreHorizontal className="h-4 w-4" />
                </button>
                {docked && numeric && (
                  <button
                    type="button"
                    aria-label="Math keyboard"
                    aria-expanded={keypad}
                    onMouseDown={keep}
                    className={iconBtn}
                    onClick={() => {
                      const div = editorRef.current;
                      if (div) {
                        div.blur();
                        div.inputMode = keypad ? "text" : "none";
                        div.focus({ preventScroll: true });
                      }
                      setKeypad(!keypad);
                      setShowPanel(false);
                      if (!keypad)
                        requestAnimationFrame(() =>
                          boxRef.current?.scrollIntoView({ block: "nearest" }),
                        );
                    }}
                  >
                    <Keyboard className="size-4" />
                  </button>
                )}
              </div>
              {keypad && (
                <div className="mt-2 w-full rounded-2xl bg-muted p-2">
                  <div className="flex items-center justify-between px-2 pb-2 text-sm">
                    <span>Math keyboard</span>
                    <button
                      type="button"
                      className="text-primary"
                      onClick={() => {
                        setKeypad(false);
                        editorRef.current?.blur();
                      }}
                    >
                      Done
                    </button>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {[
                      "7",
                      "8",
                      "9",
                      "/",
                      "Delete",
                      "4",
                      "5",
                      "6",
                      "*",
                      "Left",
                      "1",
                      "2",
                      "3",
                      "-",
                      "Right",
                      "0",
                      ".",
                      "e",
                      "+",
                      "Units",
                    ].map((key) => (
                      <button
                        type="button"
                        key={key}
                        aria-label={key}
                        onMouseDown={keep}
                        onClick={() => padKey(key)}
                        className="grid h-11 place-items-center rounded-lg bg-card text-base shadow-xs hover:text-primary active:bg-primary/10"
                      >
                        {key === "Delete" ? (
                          <Delete size={18} />
                        ) : key === "Left" ? (
                          <ArrowLeft size={18} />
                        ) : key === "Right" ? (
                          <ArrowRight size={18} />
                        ) : key === "*" ? (
                          "×"
                        ) : key === "/" ? (
                          "÷"
                        ) : (
                          key
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {/* Symbols panel */}
              {showPanel && (
                <div className="w-[min(26rem,calc(100vw-2rem))] max-w-full rounded-xl border border-border bg-popover text-popover-foreground shadow-lg overflow-hidden">
                  <div className="flex flex-wrap border-b border-border px-1" role="tablist">
                    {(
                      [
                        { id: "symbols", label: "Symbols" },
                        { id: "greek", label: "Greek" },
                        { id: "units", label: "Units" },
                        { id: "writing", label: "Writing" },
                      ] as { id: Tab; label: string }[]
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={activeTab === tab.id}
                        onMouseDown={keep}
                        onClick={() => setActiveTab(tab.id)}
                        className={cn(
                          "-mb-px border-b-2 px-3 py-2 text-xs font-medium transition-colors cursor-pointer",
                          activeTab === tab.id
                            ? "border-primary text-foreground"
                            : "border-transparent text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="p-1.5">
                    {activeTab === "symbols" && (
                      <div className="grid grid-cols-9 gap-0.5">
                        {OPERATORS.map((s) => (
                          <button
                            key={s.insert}
                            type="button"
                            title={s.tip}
                            aria-label={s.tip}
                            className={symCls}
                            onMouseDown={keep}
                            onClick={() => mathAction((m) => m.symbol(s.insert))}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                    )}

                    {activeTab === "greek" && (
                      <div className="grid grid-cols-10 gap-0.5">
                        {GREEK.map((name) => (
                          <button
                            key={name}
                            type="button"
                            title={`${name} (type \\${name})`}
                            aria-label={name}
                            className={symCls}
                            onMouseDown={keep}
                            onClick={() => mathAction((m) => m.symbol(name))}
                          >
                            {SYM_GLYPH[name] ?? name}
                          </button>
                        ))}
                      </div>
                    )}

                    {activeTab === "units" && (
                      <div className="space-y-2">
                        <div className="grid grid-cols-5 gap-0.5">
                          {UNITS.map((s) => (
                            <button
                              key={s.label}
                              type="button"
                              title={s.tip}
                              aria-label={s.tip}
                              className={cn(symCls, "text-[13px]")}
                              onMouseDown={keep}
                              onClick={() => textAction(` ${s.insert}`)}
                            >
                              {s.label}
                            </button>
                          ))}
                        </div>
                        <p className="px-1.5 pb-1 text-[11px] text-muted-foreground">
                          Units go in as plain text after your number, like 12.5 m/s.
                        </p>
                      </div>
                    )}

                    {activeTab === "writing" && (
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          {
                            icon: <Bold className="h-4 w-4" />,
                            label: "Bold",
                            run: () => applyFormat("bold"),
                          },
                          {
                            icon: <Italic className="h-4 w-4" />,
                            label: "Italic",
                            run: () => applyFormat("italic"),
                          },
                          {
                            icon: <List className="h-4 w-4" />,
                            label: "Bullets",
                            run: () => applyFormat("insertUnorderedList"),
                          },
                          {
                            icon: <ListOrdered className="h-4 w-4" />,
                            label: "Numbered",
                            run: () => applyFormat("insertOrderedList"),
                          },
                        ].map((b) => (
                          <button
                            key={b.label}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              b.run();
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg hover:bg-muted active:scale-95 transition-all h-9 px-2.5 text-sm text-foreground/80 hover:text-foreground cursor-pointer"
                          >
                            {b.icon}
                            {b.label}
                          </button>
                        ))}
                        {[
                          { label: "∴ Therefore", insert: " ∴ " },
                          { label: "∵ Because", insert: " ∵ " },
                        ].map((b) => (
                          <button
                            key={b.label}
                            type="button"
                            onMouseDown={keep}
                            onClick={() => textAction(b.insert)}
                            className="inline-flex items-center rounded-lg hover:bg-muted active:scale-95 transition-all h-9 px-2.5 text-sm text-foreground/80 hover:text-foreground cursor-pointer"
                          >
                            {b.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <p className="border-t border-border px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
                    Tip: type <kbd className="font-mono">3/4</kbd>,{" "}
                    <kbd className="font-mono">x^2</kbd>, <kbd className="font-mono">v_0</kbd>,{" "}
                    <kbd className="font-mono">sqrt</kbd> or <kbd className="font-mono">\theta</kbd>
                    . Space or → leaves the math.
                  </p>
                </div>
              )}
            </div>,
          )}
      </div>

      {!disabled && (
        <p id={hintId} className="sr-only">
          Type 3/4 for a fraction, ^ for a power, _ for a subscript, sqrt for a root, backslash
          theta for theta. Space or the right arrow leaves the math.
        </p>
      )}

      {/* ── Live rendered preview ── */}
      {showPreview && !compact && (
        <div className="rounded-xl border border-border/60 bg-muted/10 p-4">
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-2 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse inline-block" />
            Rendered Preview
          </p>
          {value ? (
            <MarkdownRenderer className="prose prose-sm dark:prose-invert max-w-none text-foreground leading-relaxed">
              {value}
            </MarkdownRenderer>
          ) : (
            <span className="text-sm text-muted-foreground italic">
              Start typing to see a preview…
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Off switch: NEXT_PUBLIC_MATH_EDITOR=off brings back the plain math box from before the new
 * editor, in case the new one misbehaves in class. Both save the same $…$ markdown, so answers
 * move between them. It is read at build time, so switching needs a redeploy (no code change).
 */
const MATH_EDITOR_ON = process.env.NEXT_PUBLIC_MATH_EDITOR !== "off";

export function MathInputField(props: MathInputFieldProps) {
  return MATH_EDITOR_ON ? <MathEditorField {...props} /> : <ClassicMathInputField {...props} />;
}
