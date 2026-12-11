import { findAvatar } from "../src/components/avatar-art";
import { INITIALS_AVATAR, initialsOf } from "../src/lib/avatars";

describe("profile pictures", () => {
  it("finds no picture for unset, unknown or non-string values", () => {
    for (const value of [undefined, null, "", "retired-avatar", INITIALS_AVATAR, 3]) {
      expect(findAvatar(value)).toBeUndefined();
    }
  });

  it("builds initials from the name, then the email, then the fallback", () => {
    expect(initialsOf("Maya Rose Rodriguez")).toBe("MR");
    expect(initialsOf("  maya ")).toBe("MA");
    expect(initialsOf("", "leo@school.org")).toBe("LE");
    expect(initialsOf(null, null, "Student")).toBe("ST");
    expect(initialsOf()).toBe("U");
  });
});
