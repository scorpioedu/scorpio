// A class works online (students join, sets are assigned and graded on Scorpio) or on paper. A paper
// class is for teachers whose students cannot use screens: its sets are printed as worksheets and
// counted with the "done on paper" mark (src/lib/curriculum-plan.ts). It is locked to that: nothing
// can be assigned online until the teacher switches the class back, which they can do at any time in
// the class settings. The class doc stores `onPaper: true` (written by POST /api/courses and
// PATCH /api/courses/{id}); a missing field means online, so every existing class is online.

/** The field on courses/{id}. */
export const ON_PAPER_FIELD = "onPaper";

/** Whether a class doc (raw, as stored) is a paper class. Only a literal `true` counts. */
export function classOnPaper(course: unknown): boolean {
  return (
    !!course &&
    typeof course === "object" &&
    (course as Record<string, unknown>)[ON_PAPER_FIELD] === true
  );
}

/** What the server tells a request to assign work online in a paper class. */
export const PAPER_CLASS_MESSAGE =
  "This class is on paper, so nothing can be assigned online. Switch it to online in the class settings first.";

/** A paper class prints its worksheets from a course, so it always follows one. */
export const PAPER_NEEDS_COURSE_MESSAGE =
  "A paper class prints its worksheets from a course. Pick a course for it first.";

/** What a student is told when they try to join a paper class with its code. */
export const PAPER_JOIN_MESSAGE =
  "This class works on paper, so there is nothing to join online. Ask your teacher if you think this is a mistake.";

/** The lock, said the same way wherever a teacher chooses how a class works. */
export const PAPER_LOCK_TEXT =
  "Worksheets only. You print each set and mark it done yourself. Nothing can be assigned online, students do not join, and there is no auto-grading or results.";
export const ONLINE_TEXT =
  "Students join with a code, you assign sets with due dates, and Scorpio grades them. You can still print any set.";
export const PAPER_SWITCH_TEXT = "You can switch a class between the two in its settings.";

/** The teacher's last choice, so the next class they make starts the same way. */
const KEY = "scorpio:class-on-paper";
export function lastClassOnPaper(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}
export function rememberClassOnPaper(onPaper: boolean) {
  try {
    window.localStorage.setItem(KEY, onPaper ? "1" : "0");
  } catch {
    /* private window: the next class just starts online */
  }
}
