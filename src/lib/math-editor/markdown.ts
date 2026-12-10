// The answer box's text side: markdown with `$…$` math to and from the editor's DOM, and the
// rules for when a character typed in plain text starts math ("3/", "x^", "sqrt", "\\theta").

import { KNOWN_SYMS, type MathModel } from "./model";
import { chipHTML, isValidLatex } from "./island";

// ─── Markdown ⇄ DOM ───────────────────────────────────────────────────────────

function esc(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Markdown with `$…$` math → the editor's HTML. */
export function valueToHTML(value: string): string {
  if (!value) return "";

  // 1. Isolate math so markdown parsing cannot touch it. "\\" and "\$" are a typed backslash
  //    and dollar (see domToValue); hide them first so "\$" never opens math.
  const unhide = (t: string, plain: boolean) =>
    t
      .replace(/\u0001/g, plain ? "\\" : "\\\\")
      .replace(/\u0002/g, plain ? "$" : "\\$")
      .replace(/\u0003/g, plain ? "<" : "\\<")
      .replace(/\u0004/g, plain ? "`" : "\\`");
  // 0. Text the editor doesn't model is kept exactly as written: fenced blocks (diagrams are
  //    ```dg fences) and `inline code` become locked pieces that save byte for byte.
  const raws: string[] = [];
  const keep = (raw: string, block: boolean) => {
    raws.push(raw);
    return `\u0005${block ? "b" : "i"}${raws.length - 1}\u0005`;
  };
  let source = value
    .replace(/^(```|~~~)[^\n]*\n[\s\S]*?\n\1[ \t]*$/gm, (m) => keep(m, true))
    .replace(/(?<!\\)`[^`\n]+`/g, (m) => keep(m, false));

  const chips: string[] = [];
  const displays = new Set<number>();
  source = source.replace(/\\\\/g, "\u0001").replace(/\\\$/g, "\u0002");
  // Display math stays display math.
  source = source.replace(/\$\$([^$]+?)\$\$/g, (_, latex: string) => {
    chips.push(latex.replace(/\u0001/g, "\\\\").replace(/\u0002/g, "\\$"));
    displays.add(chips.length - 1);
    return `\u0000${chips.length - 1}\u0000`;
  });
  let processed = source
    .replace(/\\</g, "\u0003")
    .replace(/\\`/g, "\u0004")
    .replace(/\$([^$]+?)\$/g, (_, latex: string) => {
      chips.push(unhide(latex, false));
      return `\u0000${chips.length - 1}\u0000`;
    });
  processed = unhide(processed, true);

  processed = esc(processed);
  processed = processed.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  // Italic only for _word_ with no letter or digit on the outside, as markdown reads it:
  // "p_X … p_Y" stays plain text.
  processed = processed.replace(/(^|[^A-Za-z0-9_])_([^_\n]+?)_(?![A-Za-z0-9_])/g, "$1<em>$2</em>");

  const lines = processed.split("\n");
  let html = "";
  let inUL = false;
  let inOL = false;
  for (const line of lines) {
    const ulMatch = line.match(/^-\s+(.*)$/);
    const olMatch = line.match(/^(\d+)\.\s+(.*)$/);
    if (ulMatch) {
      if (inOL) {
        html += "</ol>";
        inOL = false;
      }
      if (!inUL) {
        html += "<ul>";
        inUL = true;
      }
      html += `<li>${ulMatch[1]}</li>`;
    } else if (olMatch) {
      if (inUL) {
        html += "</ul>";
        inUL = false;
      }
      if (!inOL) {
        html += "<ol>";
        inOL = true;
      }
      html += `<li data-n="${olMatch[1]}">${olMatch[2]}</li>`;
    } else {
      if (inUL) {
        html += "</ul>";
        inUL = false;
      }
      if (inOL) {
        html += "</ol>";
        inOL = false;
      }
      html += `<div>${line || "<br>"}</div>`;
    }
  }
  if (inUL) html += "</ul>";
  if (inOL) html += "</ol>";

  return html
    .replace(/\u0000(\d+)\u0000/g, (_, idx) => {
      const i = Number(idx);
      const chip = chipHTML(chips[i]);
      return displays.has(i) ? chip.replace("<span ", '<span data-display="" ') : chip;
    })
    .replace(/\u0005([bi])(\d+)\u0005/g, (_, kind: string, idx: string) => {
      const raw = raws[Number(idx)];
      const cls = kind === "b" ? "md-raw md-raw-block" : "md-raw";
      return `<span contenteditable="false" class="${cls}" data-raw="${esc(raw)}">${esc(raw)}</span>`;
    });
}

/** The editor's DOM → markdown with `$…$` math. */
export function domToValue(div: HTMLElement): string {
  let out = "";
  // Typed text waits here until something else is written, so it is escaped as one run: a "$"
  // becomes "\$" (or "costs $5" would pair with the next math), "`" becomes "\`" (a code span
  // would swallow math), "<b" becomes "\<b", and a backslash before any of these or at the end of
  // the run (just before math) becomes "\\".
  let text = "";
  const flush = () => {
    if (!text) return;
    out += text
      .replace(/\\(?=\\*(?:[$<`]|$))/g, "\\\\")
      .replace(/[$`]/g, "\\$&")
      // "<b" would start raw HTML and hide the rest of the line in the preview.
      .replace(/<(?=[A-Za-z/!?])/g, "\\<");
    text = "";
  };
  const write = (s: string) => {
    flush();
    out += s;
  };
  // Where the last chip's closing "$" sits. Two chips with nothing between them would save as
  // "$a$$b$", and "$$" reads as display math, so a chip right after a chip joins it instead.
  let chipEnd = -1;
  let displayEnd = -1;
  function walk(node: Node) {
    if (node.nodeType === Node.TEXT_NODE) {
      text += (node.textContent ?? "").replace(/\u200B/g, "");
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    if (node.hasAttribute("data-raw")) {
      write(node.getAttribute("data-raw") ?? "");
      return;
    }
    if (node.hasAttribute("data-math")) {
      const latex = node.getAttribute("data-math") ?? "";
      if (!latex.trim()) return;
      flush();
      if (node.hasAttribute("data-display")) {
        out += `$$${latex}$$`;
        displayEnd = out.length;
        return;
      }
      // Right after display math, a space so "$$a$$$b$" can't happen.
      if (out.length === displayEnd) out += " ";
      // "{}" when the next piece starts with a prime or script, so it can't attach to the last one.
      if (out.length === chipEnd)
        out = `${out.slice(0, -1)}${/^['^_]/.test(latex) ? "{}" : " "}${latex}$`;
      else out += `$${latex}$`;
      chipEnd = out.length;
      return;
    }
    const tag = node.tagName.toUpperCase();
    if (tag === "BR") {
      write("\n");
      return;
    }
    if (tag === "STRONG" || tag === "B") {
      write("**");
      node.childNodes.forEach(walk);
      write("**");
      return;
    }
    if (tag === "EM" || tag === "I") {
      write("_");
      node.childNodes.forEach(walk);
      write("_");
      return;
    }
    if (tag === "LI") {
      const parent = node.parentElement;
      let marker = "- ";
      if (parent?.tagName.toUpperCase() === "OL") {
        // Keep the list's own numbers: count on from its first item's number.
        const items = [...parent.children].filter((c) => c.tagName.toUpperCase() === "LI");
        const start = Number(items[0]?.getAttribute("data-n") ?? "1") || 1;
        marker = `${start + items.indexOf(node)}. `;
      }
      flush();
      if (out !== "" && !out.endsWith("\n")) out += "\n";
      out += marker;
      node.childNodes.forEach(walk);
      return;
    }
    if (tag === "UL" || tag === "OL" || tag === "DIV" || tag === "P") {
      flush();
      if (out !== "" && !out.endsWith("\n")) out += "\n";
      node.childNodes.forEach(walk);
      return;
    }
    node.childNodes.forEach(walk);
  }
  div.childNodes.forEach(walk);
  flush();
  // A last empty line is <div><br></div>: its line break was already counted once.
  const last = div.lastChild;
  if (
    last instanceof HTMLElement &&
    last.tagName.toUpperCase() === "DIV" &&
    last.childNodes.length === 1 &&
    last.firstChild instanceof HTMLElement &&
    last.firstChild.tagName.toUpperCase() === "BR" &&
    out.endsWith("\n\n")
  )
    out = out.slice(0, -1);
  // Four spaces or a tab at the start of a line make a code block, which would show math as code.
  return out.replace(/^(?: {4,}|\t)[ \t]*/gm, "");
}

// ─── Typing in text: when to start math ───────────────────────────────────────

export type TextTrigger =
  | { kind: "math"; remove: number; latex: string; then: (m: MathModel) => void }
  | { kind: "chip"; remove: number; latex: string; after?: string }
  | { kind: "text"; text: string };

const STRUCTURE_CMDS: Record<string, (m: MathModel) => void> = {
  frac: (m) => m.fraction(false),
  sqrt: (m) => m.sqrt(),
  vec: (m) => m.vec(),
};

/**
 * What a character typed in plain text should do, given the text before it on the same line.
 * Undefined means type it as text.
 */
export function textTrigger(before: string, c: string): TextTrigger | undefined {
  // Hand-typed $…$ : stay out of the way, and turn it into math when the closing $ arrives.
  const dollars = (before.match(/\$/g) ?? []).length;
  if (dollars % 2 === 1) {
    if (c !== "$") return undefined;
    const m = before.match(/\$([^$]+)$/);
    // Like markdown, no space just inside the dollars ("costs $5 or $" stays text), and only
    // LaTeX that renders becomes math; anything else stays as typed.
    if (!m || /^\s|\s$/.test(m[1]) || !isValidLatex(m[1])) return undefined;
    return { kind: "chip", remove: m[0].length, latex: m[1] };
  }
  // "3.0*10^4": a star after a number is a times sign.
  if (c === "*" && /\d\s*$/.test(before)) return { kind: "text", text: "×" };
  if (c === "/") {
    // Only numbers: "3/4" is a fraction, "m/s" and "and/or" stay as written.
    const m = before.match(/(?:^|[^A-Za-z0-9.])(\d+(?:\.\d+)?)$/);
    if (!m) return undefined;
    return { kind: "math", remove: m[1].length, latex: m[1], then: (x) => x.type("/") };
  }
  if (c === "^" || c === "_") {
    const num = c === "^" ? before.match(/(?:^|[^A-Za-z0-9.])(\d+(?:\.\d+)?)$/) : null;
    // "mv^2" keeps "mv" together; a longer word ("kinetic_") only takes its last letter.
    const pair = before.match(/(?:^|[^A-Za-z])([A-Za-z]{2})$/)?.[1];
    const base = num?.[1] ?? pair ?? before.match(/([A-Za-zΑ-Ωα-ω])$/)?.[1];
    if (!base) return undefined;
    return {
      kind: "math",
      remove: base.length,
      latex: base,
      then: (x) => {
        // A Greek letter typed as text comes in as its symbol.
        if (base.length === 1 && !/[A-Za-z0-9]/.test(base)) {
          x.root.atoms.splice(0, 1);
          x.home(true);
          x.type(base);
        }
        x.type(c);
      },
    };
  }
  if (/[A-Za-z]/.test(c)) {
    const word = (before + c).match(/(?:^|[^A-Za-z\\])sqrt$/);
    if (word) return { kind: "math", remove: 3, latex: "", then: (x) => x.sqrt() };
    // "\theta", "\frac": a command name the moment it is complete and cannot grow.
    const cmd = (before + c).match(/\\([A-Za-z]+)$/);
    if (cmd) {
      const name = cmd[1];
      const known = KNOWN_SYMS.has(name) || name in STRUCTURE_CMDS;
      const grows = [...KNOWN_SYMS, ...Object.keys(STRUCTURE_CMDS)].some(
        (k) => k !== name && k.startsWith(name),
      );
      if (known && !grows) return commandTrigger(name, cmd[0].length - 1);
    }
    return undefined;
  }
  // Any other character completes a pending "\le" (which could have grown into "\leq").
  const cmd = before.match(/\\([A-Za-z]+)$/);
  if (cmd && KNOWN_SYMS.has(cmd[1])) {
    return { kind: "chip", remove: cmd[0].length, latex: `\\${cmd[1]}`, after: c };
  }
  if (cmd && cmd[1] in STRUCTURE_CMDS) return commandTrigger(cmd[1], cmd[0].length);
  return undefined;
}

function commandTrigger(name: string, remove: number): TextTrigger {
  const structure = STRUCTURE_CMDS[name];
  return {
    kind: "math",
    remove,
    latex: "",
    then: structure ?? ((x) => x.symbol(name)),
  };
}
