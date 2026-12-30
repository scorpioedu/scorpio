// Print textures are renderer-owned. Diagram source can never supply an SVG resource or ID.
// Screen pitch stays constant in drawing coordinates, independent of an object's proportions.
const TONES = { light: 0.53, medium: 0.81, dense: 1.12, accent: 0.76 } as const;
type Tone = keyof typeof TONES;

export function ink(tone: Tone): string {
  return `url(#dg-ink-${tone})`;
}

/** Emit only paints the drawing actually uses. Keep diagrams and exported images self-contained. */
export function inkDefinitions(body: string, accent: string): string {
  if (!body.includes('fill="url(#dg-ink-')) return "";
  let defs = "";
  for (const tone of Object.keys(TONES) as Tone[]) {
    if (!body.includes(`fill="${ink(tone)}"`)) continue;
    const color = tone === "accent" ? accent : "currentColor";
    defs +=
      `<pattern id="dg-ink-${tone}" patternUnits="userSpaceOnUse" width="3.5" height="3.5" patternTransform="rotate(30)">` +
      `<circle cx="1.75" cy="1.75" r="${TONES[tone]}" fill="${color}" stroke="none"/></pattern>`;
  }
  return defs ? `<defs>${defs}</defs>` : "";
}

/** Each inline SVG needs its own namespace (multiple themes, repeats and hidden tabs).
 * Use React's stable useId at the mounting site. Never rewrite text or the export source. */
export function scopeDiagram(svg: string, id: string): string {
  if (!svg.includes("<defs>")) return svg;
  const key = id.replace(/[^A-Za-z0-9_-]/g, (s) => "_" + s.charCodeAt(0).toString(16) + "_");
  return svg.replace(/<[^>]+>/g, (tag) =>
    tag.replace(/( id="| fill="url\(#)dg-ink-/g, `$1dg-${key}-ink-`),
  );
}
