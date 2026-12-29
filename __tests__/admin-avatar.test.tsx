import { renderToStaticMarkup } from "react-dom/server";
import { Person } from "@/components/admin/user-parts";
import { AVATARS, AvatarArt } from "@/components/avatar-art";

const profile = {
  uid: "t1",
  name: "Dana Reyes",
  email: "dana@example.test",
  lastActiveAt: null,
  // A stale directory response may still contain a sign-in photo.
  photoURL: "https://example.test/old.png",
};

it.each(AVATARS)("shows the user's chosen Scorpio portrait $id", (spec) => {
  const row = renderToStaticMarkup(<Person user={{ ...profile, avatar: spec.id }} />);
  expect(row).toContain(renderToStaticMarkup(<AvatarArt spec={spec} />));
  expect(row).not.toContain("<img");
});

it.each([null, "initials", "unknown"])(
  "shows initials without a sign-in photo for %s",
  (avatar) => {
    const row = renderToStaticMarkup(<Person user={{ ...profile, avatar }} status="disabled" />);
    expect(row).toContain(">DR</span>");
    expect(row).not.toContain("<img");
    expect(row).toContain("dana@example.test · disabled");
  },
);
