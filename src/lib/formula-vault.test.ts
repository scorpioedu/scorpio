import katex from "katex";
import { matchesFormula, TOPICS, vaultFormulas } from "./formula-vault";

const builtins = vaultFormulas({}, "student");

it("keeps the IDs used by existing course restrictions and renders every symbol", () => {
  expect(builtins.map(({ id }) => id).sort()).toEqual(
    "k1 k2 k3 k4 d1 d2 d3 d4 e1 e3 e4 e5 t1 t2 t3 w1 w2 w3 el1 el2 el3 n1 n2 n3".split(" ").sort(),
  );
  for (const item of builtins) {
    expect(TOPICS.some((topic) => topic.id === item.category)).toBe(true);
    for (const math of [item.latex, ...Object.keys(item.variables ?? {})]) {
      expect(() => katex.renderToString(math, { throwOnError: true })).not.toThrow();
    }
  }
});

it("restricts built-in and custom formulas per class without hiding them from the teacher", () => {
  const formula = { id: "custom-1", name: "Hooke’s law", latex: "F = -kx", category: "dynamics" };
  const settings = { customFormulas: [formula], restrictedFormulaIds: ["d1", formula.id] };
  const student = vaultFormulas(settings, "student");
  expect(student.some((item) => item.id === "d1" || item.id === formula.id)).toBe(false);
  const teacher = vaultFormulas(settings, "teacher");
  expect(teacher.find((item) => item.id === formula.id)).toEqual({ ...formula, isCustom: true });
  expect(teacher.find((item) => item.id === "d1")).toBeDefined();
  expect(vaultFormulas({}, "student")).toEqual(builtins);
});

it.each([
  ["wavelength", "w1"],
  ["OHM’S LAW", "el1"],
  ["p=mv", "e4"],
  ["λ", "n2"],
  ["\\mu", "d2"],
  ["Optics", "w2"],
])("matches %s in names, topics, equations and symbols", (query, id) => {
  const matches = builtins.filter((item) => matchesFormula(item, query));
  expect(matches.map((item) => item.id)).toContain(id);
  expect(matches.length).toBeLessThan(builtins.length);
});
