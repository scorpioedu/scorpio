import { render } from "@/lib/diagram";
import { ink } from "@/lib/diagram/ink";
import { isSafeSvg } from "@/lib/diagram/safe";

describe("textbook solids", () => {
  it.each(["", "flip"])("keeps each wheel tangent to the track (%s)", (flip) => {
    const source = `scene
incline R 0,0 30 5 ${flip}
cart C on=R t=.5 w=1.5 h=.7 "0.25 kg"
f C.t up 1 "T"`;
    const { svg, alt, errors, visible, warnings } = render(source);
    expect(errors).toEqual([]);
    expect(warnings).toEqual([]);
    expect(alt).toContain("a cart 0.25 kg on the incline");
    expect(visible).toEqual(["30°", "0.25 kg", "T"]);
    const ramp = svg
      .match(/<polygon points="([^"]+)"/)![1]
      .split(" ")
      .map((p) => p.split(",").map(Number));
    const [[x, y], , [x2, y2]] = ramp;
    const wheels = [
      ...svg.matchAll(
        /<circle cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)" fill="url\(#dg-ink-dense\)"/g,
      ),
    ];
    expect(wheels).toHaveLength(2);
    for (const [, cx, cy, r] of wheels) {
      const distance =
        Math.abs((+cx - x) * (y2 - y) - (+cy - y) * (x2 - x)) / Math.hypot(x2 - x, y2 - y);
      expect(Math.abs(distance - +r)).toBeLessThan(0.2);
    }
  });

  it("uses only authored cart geometry and escapes the label", () => {
    const { svg, visible, warnings } = render('scene\ncart C 1,0 "<script>"\nf C.c left 1');
    expect(isSafeSvg(svg)).toBe(true);
    expect(visible).toEqual(["<script>"]);
    expect(warnings).toContainEqual(
      expect.objectContaining({
        kind: "physics",
        msg: expect.stringContaining("inside of a cart"),
      }),
    );
    expect(render("scene\ncart C 1,0 w=0").ok).toBe(false);
    expect(render('scene\nblock C 1,0 "cart"').svg).not.toContain(ink("dense"));
  });

  it.each([
    'fbd box "m" tilt=30\nf 120 F_N',
    'scene\nground 0..5\nblock M 2,0 "m"',
    "scene\npend Q 0,3 2 30",
    "scene\npulley P 2,3 r=.5\nball A 1,1",
  ])("draws local print textures behind physical objects (%#)", (src) => {
    const { svg, ok } = render(src);
    expect(ok).toBe(true);
    expect(isSafeSvg(svg)).toBe(true);
    expect(svg).toContain('fill="url(#dg-ink-');
  });
});
