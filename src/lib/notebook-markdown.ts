import MarkdownIt from "markdown-it";
import TurndownService from "turndown";

// Use the same allowlist for stored Markdown, links pasted into Tiptap and saved links.
export function allowedNoteLink(url: string): boolean {
  return /^(?:https?:\/\/|mailto:|\/(?![\/\\]|%5c|%2f)|#)/i.test(url) && !/\s/.test(url);
}

// A note is untrusted text. Do not parse raw HTML or fetch embedded images in the editor.
const parser = new MarkdownIt({ html: false, linkify: true, breaks: true }).disable("image");
parser.validateLink = allowedNoteLink;

// Keep dollar-delimited TeX literal while editing. The preview renders it with KaTeX.
// In particular, neither Markdown emphasis nor Turndown should change TeX subscripts.
const formula = /\$\$[^$]+\$\$|\$[^$\n]+\$/y;
parser.inline.ruler.before("escape", "formula", (state, silent) => {
  if (state.src[state.pos] !== "$") return false;
  formula.lastIndex = state.pos;
  const match = formula.exec(state.src);
  if (!match || formula.lastIndex > state.posMax) return false;
  if (!silent) state.pending += match[0];
  state.pos = formula.lastIndex;
  return true;
});

export function noteToHtml(markdown: string): string {
  return parser.render(markdown);
}

// Task markers remain editable text in Tiptap and become checkboxes in preview.
const delimiters = new RegExp(`(${formula.source}|^\\[[ xX]\\] )`);
class NoteWriter extends TurndownService {
  override escape(text: string): string {
    return text
      .split(delimiters)
      .map((part, i) => (i % 2 ? part : super.escape(part)))
      .join("");
  }
}

const writer = new NoteWriter({ codeBlockStyle: "fenced", headingStyle: "atx" });
writer.addRule("disallowedLink", {
  filter: (node) => node.nodeName === "A" && !allowedNoteLink(node.getAttribute("href") ?? ""),
  replacement: (text) => text,
});
writer.addRule("strike", {
  filter: ["del", "s"],
  replacement: (text) => `~~${text}~~`,
});
writer.addRule("table", {
  filter: "table",
  replacement: (_, table) => {
    const rows = Array.from((table as HTMLTableElement).rows, (row) =>
      Array.from(row.cells, (cell) =>
        writer.turndown(cell).replaceAll("|", "\\|").replace(/\n+/g, " "),
      ),
    );
    if (!rows.length) return "";
    rows.splice(
      1,
      0,
      rows[0].map(() => "---"),
    );
    return "\n\n" + rows.map((row) => "| " + row.join(" | ") + " |").join("\n") + "\n\n";
  },
});

export function noteToMarkdown(editorHtml: string): string {
  return writer.turndown(editorHtml);
}
