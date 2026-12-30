// A math "island" inside the answer box: a `<span class="math-chip" data-math="…">` that shows
// KaTeX when idle and becomes a structured editor when active. While active, keys go to a hidden
// textarea inside the chip (so phone keyboards work), the model updates, and the chip re-renders
// with a drawn caret. `data-math` always holds the clean LaTeX the answer box saves.

import katex from "katex";
import { MathModel, toLatex, toSpeech, type RenderIds } from "./model";

export interface IslandHost {
  /** The chip's LaTeX changed. */
  onChange(): void;
  /**
   * The cursor left the island. `anchor` is the chip, or the text node that replaced it when it
   * was empty. `text` is typed into the answer box right after (a space, usually).
   */
  onExit(anchor: Node, side: "left" | "right", text?: string): void;
  /** The island lost focus to something else on the page. */
  onBlur(): void;
}

const KATEX_STATIC = { throwOnError: false, displayMode: false, strict: "ignore" as const };
const KATEX_EDIT = {
  ...KATEX_STATIC,
  output: "html" as const,
  trust: (ctx: { command: string }) => ctx.command === "\\htmlData",
};

function escAttr(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** The idle chip's inner HTML. */
export function renderChipHTML(latex: string): string {
  try {
    return katex.renderToString(`\\displaystyle ${latex}`, KATEX_STATIC);
  } catch {
    return `[${escAttr(latex)}]`;
  }
}

/** The whole idle chip, for building the answer box from saved markdown. */
/** Whether KaTeX can render this LaTeX without an error. */
export function isValidLatex(latex: string): boolean {
  try {
    katex.renderToString(latex, { throwOnError: true, strict: "ignore" });
    return true;
  } catch {
    return false;
  }
}

export function chipHTML(latex: string): string {
  return `<span contenteditable="false" data-math="${escAttr(latex)}" class="math-chip">${renderChipHTML(latex)}</span>`;
}

export function makeChip(latex = ""): HTMLSpanElement {
  const el = document.createElement("span");
  el.contentEditable = "false";
  el.className = "math-chip";
  el.setAttribute("data-math", latex);
  el.innerHTML = latex ? renderChipHTML(latex) : "";
  return el;
}

export type ActivateAt = "start" | "end" | { x: number; y: number } | "keep";

export class MathIsland {
  readonly el: HTMLElement;
  model: MathModel;
  private host: IslandHost;
  private ids: RenderIds = { atoms: [], empties: [] };
  private view!: HTMLSpanElement;
  private caret!: HTMLSpanElement;
  private input!: HTMLTextAreaElement;
  private live!: HTMLSpanElement;
  private blink?: Animation;
  private dirty = false;
  private active = false;
  private exiting = false;

  constructor(el: HTMLElement, host: IslandHost, model?: MathModel) {
    this.el = el;
    this.host = host;
    this.model = model ?? new MathModel(el.getAttribute("data-math") ?? "");
    if (model) this.dirty = true;
  }

  get isActive() {
    return this.active;
  }

  activate(at: ActivateAt) {
    const el = this.el;
    this.active = true;
    el.classList.add("mf-active");
    el.innerHTML = "";
    if (this.dirty) el.setAttribute("data-math", this.model.latex());

    this.view = document.createElement("span");
    this.view.className = "mf-view";
    this.caret = document.createElement("span");
    this.caret.className = "mf-caret";
    this.caret.setAttribute("aria-hidden", "true");
    this.live = document.createElement("span");
    this.live.className = "sr-only";
    this.live.setAttribute("aria-live", "polite");

    const input = document.createElement("textarea");
    input.className = "mf-input";
    if (el.closest('[inputmode="none"]')) input.inputMode = "none";
    input.setAttribute("autocapitalize", "off");
    input.setAttribute("autocomplete", "off");
    input.setAttribute("autocorrect", "off");
    input.setAttribute("spellcheck", "false");
    input.setAttribute("rows", "1");
    input.setAttribute("aria-roledescription", "math input");
    input.addEventListener("keydown", this.onKeyDown);
    input.addEventListener("input", this.onInput);
    input.addEventListener("compositionend", this.onCompositionEnd);
    input.addEventListener("blur", this.onBlur);
    this.input = input;

    el.append(this.view, this.caret, input, this.live);
    el.addEventListener("mousedown", this.onMouseDown);

    this.render();
    if (typeof at === "object") this.placeAt(at.x, at.y);
    else if (at !== "keep") this.model.home(at === "end");
    this.render();
    input.focus({ preventScroll: true });
  }

  /**
   * Back to an idle chip. An empty island is removed and replaced by an empty text node, which is
   * returned so the caller can put the text cursor there.
   */
  deactivate(): Node {
    const el = this.el;
    if (!this.active) return el;
    this.active = false;
    this.blink?.cancel();
    el.removeEventListener("mousedown", this.onMouseDown);
    this.input.removeEventListener("keydown", this.onKeyDown);
    this.input.removeEventListener("input", this.onInput);
    this.input.removeEventListener("compositionend", this.onCompositionEnd);
    this.input.removeEventListener("blur", this.onBlur);
    el.classList.remove("mf-active");
    const latex = this.dirty ? this.model.latex() : (el.getAttribute("data-math") ?? "");
    if (!latex.trim() || this.model.isEmpty()) {
      const gap = document.createTextNode("");
      el.replaceWith(gap);
      return gap;
    }
    el.setAttribute("data-math", latex);
    el.innerHTML = renderChipHTML(latex);
    return el;
  }

  /** Runs an edit from the toolbar, then redraws. */
  apply(edit: (m: MathModel) => void) {
    edit(this.model);
    this.changed();
    this.input.focus({ preventScroll: true });
  }

  private changed() {
    this.dirty = true;
    this.el.setAttribute("data-math", this.model.latex());
    this.render();
    this.host.onChange();
  }

  private exit(side: "left" | "right", text?: string) {
    this.exiting = true;
    const anchor = this.deactivate();
    this.exiting = false;
    this.host.onExit(anchor, side, text);
  }

  // ── Drawing ──

  private render() {
    const ids: RenderIds = { atoms: [], empties: [] };
    const latex = toLatex(this.model.root, ids);
    this.ids = ids;
    try {
      katex.render(
        `\\displaystyle ${latex || "\\htmlData{mfe=0}{\\phantom{0}}"}`,
        this.view,
        KATEX_EDIT,
      );
    } catch {
      this.view.textContent = this.model.latex();
    }
    if (!latex) ids.empties.push(this.model.root);
    const speech = toSpeech(this.model.root);
    this.input.setAttribute(
      "aria-label",
      `Math: ${speech || "empty"}. Arrow keys move, space or Escape leaves.`,
    );
    this.live.textContent = speech;
    this.placeCaret();
  }

  private findAtom(block: unknown, index: number): HTMLElement | null {
    const n = this.ids.atoms.findIndex((a) => a.block === block && a.index === index);
    return n < 0 ? null : this.view.querySelector(`[data-mfa="${n}"]`);
  }

  private placeCaret() {
    const { block, i } = this.model.cursor;
    const box = this.el.getBoundingClientRect();
    let x: number;
    let rect: DOMRect | undefined;
    if (block.atoms.length === 0) {
      const n = this.ids.empties.indexOf(block);
      const ph = this.view.querySelector<HTMLElement>(`[data-mfe="${n}"]`);
      rect = ph?.getBoundingClientRect();
      x = rect ? rect.left + 1 : box.left;
    } else if (i > 0) {
      rect = this.findAtom(block, i - 1)?.getBoundingClientRect();
      x = rect ? rect.right : box.right;
    } else {
      rect = this.findAtom(block, 0)?.getBoundingClientRect();
      x = rect ? rect.left : box.left;
    }
    const top = rect && rect.height > 4 ? rect.top : box.top + 2;
    const height = rect && rect.height > 4 ? rect.height : box.height - 4;
    Object.assign(this.caret.style, {
      left: `${x - box.left}px`,
      top: `${top - box.top}px`,
      height: `${Math.max(height, 12)}px`,
    });
    // Keep the textarea under the caret so the phone keyboard and IME pop up in the right place.
    this.input.style.left = this.caret.style.left;
    this.input.style.top = this.caret.style.top;
    this.blink?.cancel();
    if (typeof this.caret.animate === "function") {
      this.blink = this.caret.animate(
        [{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }],
        {
          duration: 1060,
          iterations: Infinity,
          delay: 500,
        },
      );
    }
  }

  /** Puts the cursor at the atom under a point. */
  private placeAt(x: number, y: number) {
    const hit = document.elementFromPoint(x, y);
    const target = hit && this.view.contains(hit) ? hit.closest("[data-mfa],[data-mfe]") : null;
    if (target instanceof HTMLElement && target.dataset.mfe !== undefined) {
      const b = this.ids.empties[Number(target.dataset.mfe)];
      if (b) this.model.cursor = { block: b, i: 0 };
      return;
    }
    if (target instanceof HTMLElement && target.dataset.mfa !== undefined) {
      const entry = this.ids.atoms[Number(target.dataset.mfa)];
      if (entry) {
        const r = target.getBoundingClientRect();
        this.model.cursor = {
          block: entry.block,
          i: x > r.left + r.width / 2 ? entry.index + 1 : entry.index,
        };
        return;
      }
    }
    const r = this.view.getBoundingClientRect();
    this.model.home(x > r.left + r.width / 2);
  }

  // ── Events ──

  private onMouseDown = (e: MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    this.placeAt(e.clientX, e.clientY);
    this.render();
    this.input.focus({ preventScroll: true });
  };

  private onBlur = () => {
    if (this.exiting || !this.active) return;
    this.deactivate();
    this.host.onBlur();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    e.stopPropagation();
    if (e.isComposing) return;
    const m = this.model;
    const mod = e.metaKey || e.ctrlKey || e.altKey;
    const move = (ok: boolean, side: "left" | "right") => {
      e.preventDefault();
      if (ok) this.render();
      else this.exit(side);
    };
    switch (e.key) {
      case "ArrowLeft":
        if (mod) return move(false, "left");
        return move(m.left(), "left");
      case "ArrowRight":
        if (mod) return move(false, "right");
        return move(m.right(), "right");
      case "ArrowUp":
      case "ArrowDown":
        e.preventDefault();
        if (m.vertical(e.key === "ArrowUp")) this.render();
        return;
      case "Home":
        e.preventDefault();
        m.home(false);
        return this.render();
      case "End":
        e.preventDefault();
        m.home(true);
        return this.render();
      case "Backspace": {
        e.preventDefault();
        if (m.backspace() === "left") return this.exit("left");
        return this.changed();
      }
      case "Delete": {
        e.preventDefault();
        if (m.deleteForward() === "right") return this.exit("right");
        return this.changed();
      }
      case "Escape":
      case "Enter":
        e.preventDefault();
        return this.exit("right");
      case "Tab":
        // Let Tab move focus as usual; blur turns the island back into a chip.
        return;
    }
    if (mod && (e.key === "a" || e.key === "z" || e.key === "y")) e.preventDefault();
  };

  private onCompositionEnd = () => this.onInput();

  private onInput = (e?: Event) => {
    // Mid-word on a phone keyboard: clearing the field now would garble the word, so wait for
    // compositionend.
    if ((e as InputEvent | undefined)?.isComposing) return;
    const text = this.input.value;
    this.input.value = "";
    if (!text) return;
    // Phone keyboards and dictation send several letters at once: whatever comes after the
    // point where the math ends goes back into the text.
    const chars = [...text];
    for (let i = 0; i < chars.length; i++) {
      const c = chars[i];
      const rest = chars.slice(i + 1).join("");
      if (c === " " || c === "\u00A0") {
        if (!this.model.exitBlock()) {
          if (this.model.atTopEnd()) return this.exit("right", " " + rest);
          continue;
        }
        if (this.model.atTopEnd()) return this.exit("right", " " + rest);
        continue;
      }
      // "m/s^2," : a comma after a power ends the math, like a space would.
      if (",;:".includes(c) && this.model.cursorInScriptEnd()) {
        this.model.exitBlock();
        if (this.model.atTopEnd()) {
          this.changed();
          return this.exit("right", c + rest);
        }
      }
      this.dirty = true;
      this.model.type(c);
    }
    this.changed();
  };
}
