// A second check on the renderer's output before it goes into a page. The renderer builds SVG from
// numbers and escaped labels; this confirms the result holds only drawing elements, with nothing
// that can run script or load a resource.

const ALLOWED = new Set([
  "svg",
  "defs",
  "pattern",
  "title",
  "g",
  "line",
  "polygon",
  "polyline",
  "text",
  "tspan",
  "circle",
  "path",
  "rect",
  "ellipse",
]);

export function isSafeSvg(svg: string): boolean {
  // Only exact local paint references with a matching pattern in this image are allowed.
  const paints = new Set(
    Array.from(
      svg.matchAll(/<pattern id="(dg-(?:[A-Za-z0-9_-]+-)?ink-(?:light|medium|dense|accent))" /g),
      (m) => m[1],
    ),
  );
  for (const tag of svg.match(/<[^>]*>/g) ?? []) {
    const name = /^<\/?\s*([A-Za-z][\w:-]*)/.exec(tag)?.[1];
    if (!name || !ALLOWED.has(name)) return false;
    if (
      name === "pattern" &&
      !tag.startsWith("</") &&
      !paints.has(/^<pattern id="([^"]+)"/.exec(tag)?.[1] ?? "")
    )
      return false;
    const checked = tag.replace(/ fill="url\(#([\w-]+)\)"/g, (attr, id) =>
      paints.has(id) ? "" : attr,
    );
    if (/\son[a-z]+\s*=|href\s*=|javascript:|url\s*\(/i.test(checked)) return false;
  }
  return true;
}
