import { NextRequest } from "next/server";

const verifyIdToken = jest.fn();
const updates: Array<Record<string, unknown>> = [];
const sets: Array<Record<string, unknown>> = [];
let tickets: Array<{ id: string; data: Record<string, unknown> }> = [];
let failSet = false;

let whereUid: string | null = null;
const ticketsCol = {
  where: (_f: string, _op: string, v: string) => {
    whereUid = v;
    return {
      limit: () => ({
        get: async () => ({
          docs: tickets
            .filter((t) => t.data.userId === whereUid)
            .map((t) => ({ id: t.id, data: () => t.data })),
        }),
      }),
    };
  },
  orderBy: () => ticketsCol,
  limit: () => ticketsCol,
  get: async () => ({ docs: tickets.map((t) => ({ id: t.id, data: () => t.data })) }),
  doc: (id: string) => ({
    get: async () => {
      const t = tickets.find((x) => x.id === id);
      return { exists: !!t, data: () => t?.data };
    },
    update: async (u: Record<string, unknown>) => {
      updates.push({ id, ...u });
    },
    set: async (d: Record<string, unknown>) => {
      if (failSet) throw new Error("unavailable");
      sets.push(d);
    },
  }),
};
jest.mock("../src/lib/firebase-admin", () => ({
  adminAuth: {
    verifyIdToken: (...a: unknown[]) => verifyIdToken(...a),
    verifySessionCookie: jest.fn(),
  },
  adminDb: {
    collection: (name: string) =>
      name === "support_tickets"
        ? ticketsCol
        : {
            add: async () => ({ id: "x" }),
            doc: () => ({ get: async () => ({ data: () => ({ role: "teacher" }) }) }),
          },
  },
}));

import { GET, PATCH } from "../src/app/api/admin/support/route";
import { POST as report } from "../src/app/api/support/report/route";
import { GET as myReplies, POST as replySeen } from "../src/app/api/support/replies/route";
import { summariseTickets, serialiseTicket } from "../src/lib/support/tickets";
import { buildFeedbackPayload, feedbackAreaForPath } from "../src/lib/support/feedback";

const H = { Authorization: "Bearer t" };
const get = (qs = "") =>
  new NextRequest(`https://scorpio.test/api/admin/support${qs}`, { method: "GET", headers: H });
const patch = (body: unknown) =>
  new NextRequest("https://scorpio.test/api/admin/support", {
    method: "PATCH",
    headers: H,
    body: JSON.stringify(body),
  });
const asAdmin = () => verifyIdToken.mockResolvedValue({ uid: "root", admin: true });
const asTeacher = () => verifyIdToken.mockResolvedValue({ uid: "t1" });

const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();

beforeEach(() => {
  updates.length = 0;
  sets.length = 0;
  failSet = false;
  verifyIdToken.mockReset();
  tickets = [
    {
      id: "SC-A",
      data: {
        ticketId: "SC-A",
        description: "new",
        category: "bug",
        status: "open",
        createdAt: hoursAgo(2),
        screenshots: ["data:x"],
      },
    },
    {
      id: "SC-B",
      data: {
        ticketId: "SC-B",
        description: "old",
        category: "feature",
        status: "open",
        createdAt: hoursAgo(60),
      },
    },
    {
      id: "SC-C",
      data: { ticketId: "SC-C", description: "legacy", category: "bug", createdAt: hoursAgo(80) },
    },
    {
      id: "SC-D",
      data: {
        ticketId: "SC-D",
        description: "done",
        category: "bug",
        status: "done",
        createdAt: hoursAgo(100),
      },
    },
  ];
});

describe("GET /api/admin/support", () => {
  test("rejects non-admins and anonymous callers", async () => {
    expect((await GET(new NextRequest("https://scorpio.test/api/admin/support"))).status).toBe(401);
    asTeacher();
    expect((await GET(get())).status).toBe(403);
  });

  test("lists tickets with summary, without screenshot payloads", async () => {
    asAdmin();
    const res = await GET(get());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.tickets).toHaveLength(4);
    expect(body.tickets[0].screenshotCount).toBe(1);
    expect(body.tickets[0].screenshots).toBeUndefined();
    expect(body.summary).toMatchObject({
      total: 4,
      open: 3,
      done: 1,
      newLast24h: 1,
      openOverTwoDays: 2,
    });
  });

  test("filters by status and category; summary still covers everything", async () => {
    asAdmin();
    const body = await (await GET(get("?status=open&category=bug"))).json();
    expect(body.tickets.map((t: { id: string }) => t.id)).toEqual(["SC-A", "SC-C"]);
    expect(body.summary.total).toBe(4);
  });

  test("rejects unknown filters", async () => {
    asAdmin();
    expect((await GET(get("?status=nope"))).status).toBe(400);
    expect((await GET(get("?category=nope"))).status).toBe(400);
  });
});

describe("PATCH /api/admin/support", () => {
  test("is admin only", async () => {
    asTeacher();
    expect((await PATCH(patch({ id: "SC-A", status: "done" }))).status).toBe(403);
    expect(updates).toHaveLength(0);
  });

  test("validates status and requires a change", async () => {
    asAdmin();
    expect((await PATCH(patch({ id: "SC-A", status: "archived" }))).status).toBe(400);
    expect((await PATCH(patch({ id: "SC-A" }))).status).toBe(400);
    expect((await PATCH(patch({ id: "../x", status: "done" }))).status).toBe(400);
    expect(updates).toHaveLength(0);
  });

  test("404 for a missing ticket", async () => {
    asAdmin();
    expect((await PATCH(patch({ id: "SC-NOPE", status: "done" }))).status).toBe(404);
  });

  test("sets status and note and records updatedAt/updatedBy", async () => {
    asAdmin();
    const res = await PATCH(patch({ id: "SC-A", status: "triaged", note: "replied by email" }));
    expect(res.status).toBe(200);
    expect(updates[0]).toMatchObject({
      id: "SC-A",
      status: "triaged",
      adminNote: "replied by email",
      updatedBy: "root",
    });
    expect(typeof updates[0].updatedAt).toBe("string");
    expect((await res.json()).ticket.status).toBe("triaged");
  });
});

describe("replies to the person who sent a ticket", () => {
  const withSender = () => {
    tickets[0].data.userId = "s1";
    tickets[1].data.userId = "s2";
  };
  const asStudent = (uid: string) => verifyIdToken.mockResolvedValue({ uid });
  const listMine = () =>
    new NextRequest("https://scorpio.test/api/support/replies", { method: "GET", headers: H });
  const seen = (ticketId: string) =>
    new NextRequest("https://scorpio.test/api/support/replies", {
      method: "POST",
      headers: H,
      body: JSON.stringify({ ticketId }),
    });

  test("an admin reply is stored, marks the ticket done and waits unread", async () => {
    withSender();
    asAdmin();
    const res = await PATCH(patch({ id: "SC-A", reply: "  Thanks, we told your teacher.  " }));
    expect(res.status).toBe(200);
    expect(updates[0]).toMatchObject({
      id: "SC-A",
      reply: "Thanks, we told your teacher.",
      repliedBy: "root",
      replySeenAt: null,
      status: "done",
    });
    expect(updates[0].repliedAt).toBe(updates[0].updatedAt);
    const { ticket } = await res.json();
    expect(ticket).toMatchObject({ reply: "Thanks, we told your teacher.", canReply: true });
  });

  test("a status sent with the reply wins over done", async () => {
    withSender();
    asAdmin();
    await PATCH(patch({ id: "SC-A", reply: "Looking into it", status: "triaged" }));
    expect(updates[0].status).toBe("triaged");
  });

  test("no reply to a ticket without an account, and no blank replies", async () => {
    asAdmin();
    expect((await PATCH(patch({ id: "SC-A", reply: "hi" }))).status).toBe(400);
    withSender();
    expect((await PATCH(patch({ id: "SC-A", reply: "   " }))).status).toBe(400);
    expect(updates).toHaveLength(0);
  });

  test("students only see unread replies to their own tickets", async () => {
    withSender();
    tickets[0].data.reply = "Answer for s1";
    tickets[0].data.repliedAt = hoursAgo(1);
    tickets[1].data.reply = "Answer for s2";
    tickets.push({
      id: "SC-E",
      data: { ticketId: "SC-E", description: "read already", userId: "s1", reply: "x", replySeenAt: hoursAgo(1) },
    });
    asStudent("s1");
    const body = await (await myReplies(listMine())).json();
    expect(body.replies).toEqual([
      { ticketId: "SC-A", report: "new", reply: "Answer for s1", repliedAt: tickets[0].data.repliedAt },
    ]);
    expect(body.waiting).toBe(0);
    expect(whereUid).toBe("s1");
  });

  test("counts tickets still waiting for a reply, but not closed ones", async () => {
    withSender();
    tickets[3].data.userId = "s1"; // SC-D: done, no reply
    asStudent("s1");
    expect((await (await myReplies(listMine())).json()).waiting).toBe(1); // SC-A
    tickets[0].data.reply = "Answered";
    expect((await (await myReplies(listMine())).json()).waiting).toBe(0);
  });

  test("the list needs a signed-in caller", async () => {
    expect(
      (await myReplies(new NextRequest("https://scorpio.test/api/support/replies"))).status,
    ).toBe(401);
  });

  test("dismissing marks only your own ticket read", async () => {
    withSender();
    tickets[0].data.reply = "Answer";
    asStudent("s1");
    expect((await replySeen(seen("SC-A"))).status).toBe(200);
    expect(updates[0]).toMatchObject({ id: "SC-A" });
    expect(typeof updates[0].replySeenAt).toBe("string");

    updates.length = 0;
    expect((await replySeen(seen("SC-B"))).status).toBe(404); // s2's ticket
    expect((await replySeen(seen("SC-NOPE"))).status).toBe(404);
    expect((await replySeen(seen("../x"))).status).toBe(400);
    expect(updates).toHaveLength(0);
  });
});

describe("POST /api/support/report from the feedback widget", () => {
  const post = (body: unknown) =>
    new NextRequest("https://scorpio.test/api/support/report", {
      method: "POST",
      headers: H,
      body: JSON.stringify(body),
    });

  test("stores source, context and app area and returns the ticket id", async () => {
    verifyIdToken.mockResolvedValue({ uid: "t1" });
    const res = await report(
      post(
        buildFeedbackPayload({
          kind: "feature",
          text: "Dark mode",
          tryingTo: "grade at night",
          pathname: "/teacher/grades?x=1",
          area: "teacher",
          user: { uid: "t1", email: "t@example.test", displayName: null },
        }),
      ),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ticketId).toMatch(/^SC-FEAT-/);
    expect(sets[0]).toMatchObject({
      source: "feedback-widget",
      category: "feature",
      context: "grade at night",
      appContext: "teacher",
      pageUrl: "/teacher/grades",
      status: "open",
    });
  });

  test("keeps the identity check", async () => {
    verifyIdToken.mockResolvedValue({ uid: "t1" });
    const res = await report(
      post({ description: "x", source: "feedback-widget", userId: "someone-else" }),
    );
    expect(res.status).toBe(403);
    expect(sets).toHaveLength(0);
  });

  test("rejects an unknown source", async () => {
    verifyIdToken.mockResolvedValue({ uid: "t1" });
    expect((await report(post({ description: "x", source: "other", userId: "t1" }))).status).toBe(
      400,
    );
  });

  test("returns 503 and never success when the ticket is not stored", async () => {
    verifyIdToken.mockResolvedValue({ uid: "t1" });
    failSet = true;
    const res = await report(post({ description: "x", source: "feedback-widget", userId: "t1" }));
    expect(res.status).toBe(503);
    expect((await res.json()).success).toBeUndefined();
  });
});

describe("support helpers", () => {
  test("summariseTickets counts the 2-day target against open tickets only", () => {
    const now = Date.parse("2026-12-05T12:00:00Z");
    const mk = (status: string, createdAt: string) => serialiseTicket("i", { status, createdAt });
    const s = summariseTickets(
      [
        mk("open", "2026-12-02T12:00:00Z"),
        mk("triaged", "2026-12-01T12:00:00Z"),
        mk("open", "2026-12-05T10:00:00Z"),
      ],
      now,
    );
    expect(s).toMatchObject({ open: 2, triaged: 1, openOverTwoDays: 1, newLast24h: 1 });
  });

  test("the widget shows only on signed-in app areas", () => {
    expect(feedbackAreaForPath("/teacher/grades")).toBe("teacher");
    expect(feedbackAreaForPath("/admin")).toBe("admin");
    expect(feedbackAreaForPath("/student")).toBe("student");
    for (const p of [
      "/",
      "/pricing",
      "/login",
      "/join/abc",
      "/teachers",
      "/student/tutor",
      "/student/assignment-view/1",
      null,
    ]) {
      expect(feedbackAreaForPath(p)).toBeNull();
    }
  });
});
