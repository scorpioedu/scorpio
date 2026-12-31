import { welcomeSetSelection } from "../src/app/teacher/welcome/set-selection";

const sets = ["4A", "4B", "4C", "4D", "5A", "5B"].map((key) => ({
  sourceId: `published-${key}`,
  key,
  title: key,
  poolSize: 10,
  apUnit: Number(key[0]),
}));

describe("Welcome set selection", () => {
  test.each([
    ["cart-collisions", "4D"],
    ["skater-momentum", "4C"],
    ["torque-angle", "5B"],
  ])("%s suggests only the matching published set", (slug, key) => {
    const selection = welcomeSetSelection(sets, "ap-physics-1", slug, "", "");
    expect(selection.unit).toBe(key[0]);
    expect(selection.selected).toEqual([sets.find((set) => set.key === key)]);
  });

  test("a teacher can change the suggestion or choose the whole unit", () => {
    const choose = (unit: string, set: string) =>
      welcomeSetSelection(sets, "ap-physics-1", "cart-collisions", unit, set).selected;
    expect(choose("4", "4B")).toEqual([sets[1]]);
    expect(choose("5", "")).toEqual([sets[4]]);
    expect(choose("4", "unit")).toEqual(sets.slice(0, 4));
    expect(choose("4", "5B")).toEqual([]);
  });

  test("do not silently replace an unavailable or unrelated warm-up", () => {
    const suggestion = welcomeSetSelection(
      sets.slice(0, 3),
      "ap-physics-1",
      "cart-collisions",
      "",
      "",
    );
    expect(suggestion.unavailable).toBe(true);
    expect(suggestion.selected).toEqual([]);
    expect(welcomeSetSelection(sets, "ap-physics-2", "cart-collisions", "", "").selected).toEqual(
      [],
    );
    expect(welcomeSetSelection(sets, "ap-physics-1", "4D", "", "").selected).toEqual([]);
  });

  test("without a warm-up, selecting a unit starts on its first published set only", () => {
    const result = welcomeSetSelection(sets.slice(1), "ap-physics-1", undefined, "4", "");
    expect(result.selected).toEqual([sets[1]]);
  });
});
