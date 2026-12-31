import { allowedNoteLink, noteToHtml, noteToMarkdown } from "./notebook-markdown";

describe("student notebook conversion", () => {
  test("raw HTML remains text and images cannot make requests in the editor", () => {
    const html = noteToHtml(
      '<b>plain</b> <img src="https://example.org/a"> ![note](https://example.org/b)',
    );
    expect(html).toContain("&lt;b&gt;plain&lt;/b&gt;");
    expect(html).not.toMatch(/<(img|b)\b/);
  });

  test("only approved note links become anchors", () => {
    for (const url of [
      "https://example.org",
      "http://example.org",
      "/student",
      "#notes",
      "mailto:a@example.org",
    ]) {
      expect(allowedNoteLink(url)).toBe(true);
      expect(noteToHtml(`[lesson](${url})`)).toContain(`href="${url}"`);
    }
    for (const url of [
      "//example.org",
      "/\\example.org",
      "file:///note",
      "javascript:example",
      "data:text/plain,hidden",
    ]) {
      expect(allowedNoteLink(url)).toBe(false);
      expect(noteToHtml(`[lesson](${url})`)).not.toContain("<a ");
      expect(noteToMarkdown(`<a href="${url}">lesson</a>`)).toEqual("lesson");
    }
  });

  test("Markdown formatting survives the editable HTML round trip", () => {
    const original = "# Notes\n\n- [x] **Done**\n- [ ] ~~Change~~\n\n[Study](/study)\n\n`x_y`";
    const html = noteToHtml(original);
    const saved = noteToMarkdown(html);
    expect(saved).toContain("[x] **Done**");
    expect(saved).toContain("[ ] ~~Change~~");
    expect(noteToHtml(saved)).toEqual(html);
  });

  test("table cells retain markup and escaped vertical bars", () => {
    const saved = noteToMarkdown(
      "<table><tbody><tr><th><p>Axis</p></th><th><p>Unit</p></th></tr><tr><td><p><strong>x</strong></p></td><td><p>m|s</p></td></tr></tbody></table>",
    );
    expect(saved).toContain("| Axis | Unit |\n| --- | --- |\n| **x** | m\\|s |");
    expect(noteToHtml(saved)).toContain("<td>m|s</td>");
  });

  test.each([
    String.raw`Distance $x_1 + x_2 = \frac{1}{2}a t^2$.`,
    String.raw`$$\sqrt{x_1^2 + y_1^2} < a*b*c$$`,
  ])("math source is preserved exactly in %s", (source) => {
    expect(noteToMarkdown(noteToHtml(source))).toEqual(source);
  });
});
