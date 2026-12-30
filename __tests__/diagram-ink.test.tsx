import { renderToStaticMarkup } from "react-dom/server";
import { Diagram, DiagramExport } from "@/components/diagram";
import { render } from "@/lib/diagram";
import { DARK_THEME, exportSvg, LIGHT_THEME } from "@/lib/diagram/export";
import { scopeDiagram } from "@/lib/diagram/ink";
import { lessonFigure } from "@/lib/diagram/lesson";
import { isSafeSvg } from "@/lib/diagram/safe";

const lens = "ray lens f=10 unit=cm num=all\nobj 25 h=4";

describe("diagram ink", () => {
  it("keeps repeated drawings and the enlarged view independent", () => {
    const { svg } = render(lens);
    const first = scopeDiagram(svg, ":r1:");
    const second = scopeDiagram(svg, ":r1:-expanded");
    const id = first.match(/pattern id="([^"]+)"/)![1];
    expect(first).toContain('fill="url(#' + id + ')"');
    expect(second).not.toContain(id);
    expect(isSafeSvg(first)).toBe(true);
    expect(render(lens).svg).toEqual(svg);
    const graph = render("plot x=t[s] y=x[m]\nseg 0,0 2,1");
    expect(graph.ok).toBe(true);
    expect(graph.svg).not.toContain("<defs>");
  });

  it.each([LIGHT_THEME, DARK_THEME])("exports self-contained prints", (theme) => {
    const { svg } = exportSvg(render(lens).svg, theme)!;
    expect(svg).toContain("<pattern");
    expect(svg).not.toMatch(/currentColor|var\(/);
    expect(isSafeSvg(svg)).toBe(true);
  });

  it("accepts only declared local inks", () => {
    const { svg } = render(lens);
    for (const paint of [
      "#other",
      "#dg-ink-dense",
      "https://example.com/paint",
      "#dg-ink-medium) url(#other",
    ]) {
      expect(isSafeSvg(svg.replace("url(#dg-ink-medium)", "url(" + paint + ")"))).toBe(false);
    }
    expect(isSafeSvg(svg.replace("<pattern ", '<pattern href="#other" '))).toBe(false);
  });
});

describe("lesson walkthroughs", () => {
  it("matches the force subscript in the drawing and step title", () => {
    const html = renderToStaticMarkup(<Diagram source={"fbd dot\nf down F_g 1"} guided />);
    expect(html).toContain("Trace F<sub>g</sub>");
  });
  it("retains every measurement on the full diagram and moves duplicated ones into the lesson readout", () => {
    const result = render(lens);
    const guide = lessonFigure(lens, result);
    expect(guide.steps.map((s) => s.part)).toEqual(["incident", "center", "focal"]);
    expect(guide.measures.map((m) => m.value)).toEqual(["10 cm", "4 cm", "−2.67 cm"]);
    expect(guide.compactSvg).toBeDefined();
    expect(isSafeSvg(guide.compactSvg!)).toBe(true);
    expect(guide.compactSvg).not.toContain("−2.67");
    expect(result.svg).toContain("−2.67");
  });
  it("leaves setup-only figures unsolved", () => {
    const source = lens.replace("num=all", "num setup");
    const guide = lessonFigure(source, render(source));
    expect(guide.steps).toEqual([]);
    expect(guide.measures).toEqual([]);
    expect(guide.compactSvg).toBeUndefined();
  });
  it.each([30, 50])("hides outgoing rays and solutions in refraction setups at %i°", (angle) => {
    const source = `ray refract n1=1.5 n2=1 in=${angle} reflect num=all`;
    const setup = source + " setup";
    const result = render(setup);
    expect(result.ok).toBe(true);
    expect(result.ray).toEqual(render(source).ray);
    expect(result.svg).toContain('data-dg-part="incident"');
    expect(result.svg).not.toMatch(/reflected|refracted|refracts|critical angle/);
    expect(lessonFigure(setup, result).steps).toEqual([]);
  });
  it("describes a straight path for equal indices without marking either medium as denser", () => {
    const source = "ray refract n1=1.33 n2=1.33 in=30";
    const result = render(source);
    expect(result.ray).toMatchObject({ theta2: 30 });
    expect(result.svg).not.toContain("<pattern");
    expect(result.alt).toContain("neither towards nor away");
    expect(lessonFigure(source, result).steps.at(-1)?.detail).toContain(
      "without changing direction",
    );
  });
  it("distinguishes the critical angle from total internal reflection", () => {
    const critical = (Math.asin(1 / 1.5) * 180) / Math.PI;
    const source = `ray refract n1=1.5 n2=1 in=${critical}`;
    const result = render(source);
    expect(result.ray).toMatchObject({ theta2: 90, tir: false });
    expect(lessonFigure(source, result).steps.at(-1)?.detail).toContain("along the boundary");
  });
  it("keeps the walkthrough opt-in separate from export permissions", () => {
    const question = renderToStaticMarkup(
      <DiagramExport>
        <Diagram source={lens} exportable={false} />
      </DiagramExport>,
    );
    expect(question).toContain("Enlarge diagram");
    expect(question).not.toMatch(/Next diagram step|Save or copy|data-current=/);
    const lesson = renderToStaticMarkup(<Diagram source={lens} guided />);
    expect(lesson).toContain("Next diagram step");
    expect(lesson).not.toContain("Save or copy");
  });
  it.each([
    "fbd dot\nf up T 1\nf down F_g 1",
    'levels noE schematic\nlevel 1 "A"\nlevel 2 "B"\ntrans B A',
    "pv num P=kPa V=L\nstate A V=1 P=3\nstate B V=3 P=3\nisobaric A B",
  ])("links each explanation to a rendered part for %s", (source) => {
    const result = render(source);
    const guide = lessonFigure(source, result);
    expect(guide.steps.length).toBeGreaterThan(0);
    for (const step of guide.steps)
      expect(result.svg).toContain('data-dg-part="' + step.part + '"');
  });
});
