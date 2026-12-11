import { AVATARS, findAvatar } from "../src/components/avatar-art";

describe("built-in profile picture art", () => {
  it("gives every avatar a label and a unique id that fits the stored field", () => {
    const ids = AVATARS.map((spec) => spec.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
    for (const spec of AVATARS) {
      // firestore.rules caps users/{uid}.avatar at 40 characters.
      expect(spec.id.length).toBeLessThanOrEqual(40);
      expect(spec.label.trim()).not.toBe("");
    }
  });

  it("has fifteen people, each on its own background", () => {
    expect(AVATARS).toHaveLength(15);
    expect(new Set(AVATARS.map((spec) => spec.background)).size).toBe(15);
  });

  it("finds each avatar by its id", () => {
    for (const spec of AVATARS) expect(findAvatar(spec.id)).toBe(spec);
  });
});
