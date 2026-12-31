import { getCurriculum } from "@/data/curricula";
import { warmUps } from "@/data/warm-ups";
import { warmUpIntent, warmUpPath } from "./warm-up-intent";
import { accountNavigation } from "./onboarding-links";

test.each(warmUps)("the $slug suggestion matches the advertised set and topic", (activity) => {
  const intent = warmUpIntent(activity.slug)!;
  expect(intent.slug).toBe(activity.slug);
  expect(activity.set.startsWith(intent.setKey + " · ")).toBe(true);
  expect(
    getCurriculum(intent.curriculumId)?.sets.find((set) => set.key === intent.setKey)?.topics,
  ).toContain(activity.topic);
  expect(warmUpPath("/request-access", intent.slug)).toBe(
    `/request-access?warmUp=${activity.slug}`,
  );
});

test.each([undefined, null, "__proto__", "constructor", "4D", "/teacher", {}])(
  "invalid suggestion %j has no effect",
  (value) => expect(warmUpIntent(value)).toBeNull(),
);

test.each([
  ["", "student", "/signup"],
  ["role=teacher", "teacher", "/signup?role=teacher"],
  ["role=teacher&access=choose", "teacher", "/signup?role=teacher&access=choose"],
  ["teacherInvite=ABC", "teacher", "/signup?teacherInvite=ABC"],
  ["role=student&teacherInvite=ABC", "student", "/signup"],
  ["classCode=ROOM", "student", "/signup?classCode=ROOM"],
  ["role=teacher&classCode=ROOM", "teacher", "/signup?role=teacher"],
  ["next=/student/study", "student", "/signup?next=%2Fstudent%2Fstudy"],
  ["next=https://external.test&email=user&otp=123456", "student", "/signup"],
])("account navigation round-trips %s", (query, expectedRole, destination) => {
  let navigation = accountNavigation(new URLSearchParams(query));
  for (const page of ["forgot-password", "login"] as const) {
    const next = new URL(navigation.path(page), "https://scorpio.test");
    navigation = accountNavigation(next.searchParams);
  }
  expect(navigation.role).toBe(expectedRole);
  expect(navigation.path("signup")).toBe(destination);
});
