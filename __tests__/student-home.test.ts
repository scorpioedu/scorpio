import { homeDeadline, studentHome } from "@/lib/student-home";
import { DAY } from "@/lib/submission-activity";

const now = new Date(2027, 0, 6, 10).getTime();
const a = { id: "a", questions: [{ id: "q" }, { id: "r" }] };
const b = { id: "b", dueDate: now - DAY };
const draft = {
  id: "draft",
  assignmentId: "a",
  status: "draft",
  updatedAt: now - 10,
  answers: [{ questionId: "q", answer: "3" }],
};
const sent = {
  id: "sent",
  assignmentId: "a",
  status: "graded",
  submittedAt: now - 500,
  graded: true,
  score: 87,
};
const none = () => null;

test("the next deadline takes priority over a saved draft and older late work", () => {
  const soon = { id: "c", dueDate: now + 1000 };
  const data = studentHome([a, b, soon], [draft], now, none);
  expect(data.lead.id).toBe("c");
  expect(data.remaining.map((t) => t.id)).toEqual(["b", "a"]);
  expect(data.history).toHaveLength(0);
  expect(data.activity.counts.reduce((n, x) => n + x, 0)).toBe(0);
});

test("only answers to current questions in the newer draft count", () => {
  const local = { answers: { q: " ", r: "4", removed: "5" }, savedAt: now };
  expect(studentHome([a, b], [draft], now, () => local).lead.answered).toEqual([false, true]);
  expect(
    studentHome([a], [draft], now, () => ({ ...local, savedAt: now - 100 })).lead.answered,
  ).toEqual([true, false]);
  expect(studentHome([a], [], now, () => local).lead.started).toBe(true);
});

test("one result per current assignment, including pending work without a stale grade", () => {
  const data = studentHome(
    [a],
    [
      draft,
      sent,
      { ...sent, id: "new", submittedAt: now, status: "pending_review" },
      { ...sent, assignmentId: "archived" },
    ],
    now,
    none,
  );
  expect(data.lead).toBeUndefined();
  expect(data.history).toMatchObject([{ released: false, score: null }]);
  expect(data.activity.counts.reduce((n, x) => n + x, 0)).toBe(1);
});

test("local submission dates match the calendar, and undated work adds no activity", () => {
  const data = studentHome(
    [a, b],
    [
      { ...sent, submittedAt: new Date(2027, 0, 5, 23, 59), score: 0 },
      { ...sent, assignmentId: "b", submittedAt: undefined },
    ],
    now,
    none,
  );
  expect(data.activity.counts.slice(-7)).toEqual([0, 1, 0, 0, 0, 0, 0]);
  expect(data.history[0].score).toBe(0);
});

test("deadlines use local days and respect a cutoff earlier today", () => {
  expect(homeDeadline(null, now).text).toBe("No due date");
  expect(homeDeadline(new Date(now + 1000), now).text).toBe("Due today");
  expect(homeDeadline(new Date(now - 1000), now).late).toBe(true);
  expect(homeDeadline(new Date(now - DAY), now).text).toBe("1 day overdue");
});
