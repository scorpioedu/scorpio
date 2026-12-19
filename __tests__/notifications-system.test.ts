// Unit tests for Scorpio's unified notification helpers, dispatch claims, audience filtering,
// and submission/network-share notification triggers.

type Doc = Record<string, unknown>;
const store = new Map<string, Doc>();
let batchCommitCount = 0;

function matchFilters(doc: Doc, filters: Array<[string, string, unknown]>): boolean {
  return filters.every(([field, op, value]) => {
    if (op === "==") return doc[field] === value;
    return false;
  });
}

function makeRef(path: string) {
  return {
    path,
    id: path.split("/").at(-1)!,
    get: async () => ({
      exists: store.has(path),
      data: () => (store.has(path) ? { ...store.get(path) } : undefined),
      get: (field: string) => store.get(path)?.[field],
    }),
    set: async (data: Doc, opts?: { merge?: boolean }) => {
      store.set(path, opts?.merge ? { ...(store.get(path) ?? {}), ...data } : { ...data });
    },
    create: async (data: Doc) => {
      if (store.has(path)) throw Object.assign(new Error("ALREADY_EXISTS"), { code: 6 });
      store.set(path, { ...data });
    },
    update: async (data: Doc) => {
      if (!store.has(path)) throw new Error("NOT_FOUND");
      store.set(path, { ...store.get(path), ...data });
    },
    collection: (sub: string) => makeCollection(`${path}/${sub}`),
  };
}

function makeCollection(colPath: string) {
  const depth = colPath.split("/").length;
  const query = (filters: Array<[string, string, unknown]>) => ({
    where: (f: string, op: string, v: unknown) => query([...filters, [f, op, v]]),
    select: () => query(filters),
    get: async () => {
      const docs = [...store.entries()]
        .filter(([p]) => {
          const parts = p.split("/");
          return parts.length === depth + 1 && p.startsWith(`${colPath}/`);
        })
        .filter(([, d]) => matchFilters(d, filters))
        .map(([p, d]) => ({ id: p.split("/").at(-1)!, ref: makeRef(p), data: () => ({ ...d }) }));
      return { docs, size: docs.length, empty: docs.length === 0 };
    },
  });
  return { doc: (id: string) => makeRef(`${colPath}/${id}`), ...query([]) };
}

jest.mock(require.resolve("../functions/node_modules/firebase-admin"), () => {
  const firestore = () => ({
    collection: (name: string) => makeCollection(name),
    batch: () => {
      const ops: Array<() => void> = [];
      return {
        set: (ref: { path: string }, data: Doc) => {
          ops.push(() => store.set(ref.path, { ...data }));
        },
        commit: async () => {
          batchCommitCount += 1;
          ops.forEach((op) => op());
        },
      };
    },
    runTransaction: async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        get: async (ref: ReturnType<typeof makeRef>) => ref.get(),
        update: (ref: ReturnType<typeof makeRef>, data: Doc) => {
          store.set(ref.path, { ...(store.get(ref.path) ?? {}), ...data });
        },
        set: (ref: ReturnType<typeof makeRef>, data: Doc, opts?: { merge?: boolean }) => {
          store.set(
            ref.path,
            opts?.merge ? { ...(store.get(ref.path) ?? {}), ...data } : { ...data },
          );
        },
      }),
  });
  (firestore as unknown as { FieldValue: unknown }).FieldValue = {
    serverTimestamp: () => "SERVER_TS",
  };
  return { initializeApp: jest.fn(), firestore };
});

jest.mock(
  require.resolve("../functions/node_modules/firebase-functions/lib/logger/index.js"),
  () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }),
);

import * as admin from "../functions/node_modules/firebase-admin";
import {
  resolveGroupedNotification,
  upsertGroupedNotification,
  writeNotification,
  writeNotificationBatch,
} from "../functions/src/lib/notifications";
import { claim, withClaim } from "../functions/src/lib/dispatch";
import { filterEmailRecipients, selectClassStudents } from "../functions/src/lib/audience";
import { dateKey, firstName, millis, millisOrIso, text } from "../functions/src/lib/utils";
import {
  countPendingSubmissions,
  mayAffectPendingReview,
  notifyAssignmentShared,
  syncPendingReviewNotification,
} from "../functions/src/submission-notifications";
import { truncatePreview } from "../src/lib/notifications-server";

const db = admin.firestore();

beforeEach(() => {
  store.clear();
  batchCommitCount = 0;
});

describe("functions/src/lib/notifications", () => {
  test("writeNotification is idempotent by default and supports overwrite", async () => {
    const first = await writeNotification(db, "u1", "n1", {
      kind: "billing",
      title: "First",
      detail: undefined,
    });
    expect(first).toBe(true);
    expect(store.get("users/u1/notifications/n1")).toEqual({
      kind: "billing",
      title: "First",
      createdAt: "SERVER_TS",
      readAt: null,
    });

    // Simulate user reading it; duplicate create does not reset readAt.
    store.set("users/u1/notifications/n1", {
      ...store.get("users/u1/notifications/n1"),
      readAt: 12345,
    });
    const dup = await writeNotification(db, "u1", "n1", { kind: "billing", title: "Dup" });
    expect(dup).toBe(false);
    expect(store.get("users/u1/notifications/n1")?.readAt).toBe(12345);

    const over = await writeNotification(
      db,
      "u1",
      "n1",
      { kind: "billing", title: "Updated" },
      { overwrite: true },
    );
    expect(over).toBe(true);
    expect(store.get("users/u1/notifications/n1")).toMatchObject({
      title: "Updated",
      readAt: null,
    });
  });

  test("upsertGroupedNotification resurfaces read rows and resolveGroupedNotification marks unread rows read", async () => {
    await upsertGroupedNotification(db, "t1", "pending_review_a1", () => ({
      kind: "submission_ready",
      title: "1 waiting for review",
      href: "/teacher/assignment-view?id=a1&tab=results",
    }));
    expect(store.get("users/t1/notifications/pending_review_a1")).toMatchObject({
      title: "1 waiting for review",
      readAt: null,
    });

    // Resolve marks it read; second resolve is a no-op.
    expect(await resolveGroupedNotification(db, "t1", "pending_review_a1")).toBe(true);
    expect(store.get("users/t1/notifications/pending_review_a1")?.readAt).toBe("SERVER_TS");
    expect(await resolveGroupedNotification(db, "t1", "pending_review_a1")).toBe(false);

    // Upsert resets readAt back to null.
    await upsertGroupedNotification(db, "t1", "pending_review_a1", () => ({
      kind: "submission_ready",
      title: "2 waiting for review",
    }));
    expect(store.get("users/t1/notifications/pending_review_a1")).toMatchObject({
      title: "2 waiting for review",
      readAt: null,
      createdAt: "SERVER_TS",
    });
  });

  test("writeNotificationBatch chunks into batches of 400 and skips invalid IDs", async () => {
    const items = Array.from({ length: 405 }, (_, i) => ({
      uid: `u${i}`,
      id: "notif_1",
      payload: { kind: "assignment_created" as const, title: "HW" },
    }));
    items.push({
      uid: "bad/uid",
      id: "notif_1",
      payload: { kind: "assignment_created" as const, title: "HW" },
    });
    const written = await writeNotificationBatch(db, items);
    expect(written).toBe(405);
    expect(batchCommitCount).toBe(2);
    expect(store.has("users/u0/notifications/notif_1")).toBe(true);
    expect(store.has("users/u404/notifications/notif_1")).toBe(true);
  });
});

describe("functions/src/lib/dispatch", () => {
  test("claim prevents duplicate runs and supports explicit values", async () => {
    store.set("orgs/o1", {});
    const ref = db.collection("orgs").doc("o1");
    expect(await claim(db, ref, "lowBalanceEmailMonth", { value: "2026-12" })).toBe(true);
    expect(await claim(db, ref, "lowBalanceEmailMonth", { value: "2026-12" })).toBe(false);
    expect(await claim(db, ref, "lowBalanceEmailMonth", { value: "2027-01" })).toBe(true);
  });

  test("withClaim releases the claim on error or when shouldRelease returns true", async () => {
    store.set("assignments/a1", {});
    const ref = db.collection("assignments").doc("a1");

    await expect(
      withClaim(db, ref, "emailsSentAt", async () => {
        throw new Error("SES timeout");
      }),
    ).rejects.toThrow("SES timeout");
    expect(store.get("assignments/a1")?.emailsSentAt).toBeNull();

    const skipped = await withClaim(db, ref, "emailsSentAt", async () => 0, {
      shouldRelease: (sent) => sent === 0,
    });
    expect(skipped).toEqual({ claimed: true, result: 0 });
    expect(store.get("assignments/a1")?.emailsSentAt).toBeNull();

    const sent = await withClaim(db, ref, "emailsSentAt", async () => 2, {
      shouldRelease: (count) => count === 0,
    });
    expect(sent).toEqual({ claimed: true, result: 2 });
    expect(store.get("assignments/a1")?.emailsSentAt).toBeInstanceOf(Date);

    const dup = await withClaim(db, ref, "emailsSentAt", async () => 2);
    expect(dup).toEqual({ claimed: false });
  });
});

describe("audience & utils", () => {
  test("selectClassStudents keeps all active students; filterEmailRecipients filters opt-outs & missing emails", () => {
    const docs = [
      { id: "s1", data: () => ({ courseId: "c1", email: "s1@x.test" }) },
      {
        id: "s2",
        data: () => ({
          courseId: "c1",
          email: "s2@x.test",
          preferences: { disableStudentEmails: true },
        }),
      },
      { id: "s3", data: () => ({ courseId: "c1" }) },
      { id: "s4", data: () => ({ courseId: "c1", status: "pending_invite", email: "p@x.test" }) },
      { id: "s5", data: () => ({ courseId: "c2", email: "s5@x.test" }) },
    ];
    const active = selectClassStudents(docs, "c1");
    expect(active.map((s) => s.uid)).toEqual(["s1", "s2", "s3"]);
    expect(filterEmailRecipients(active).map((s) => s.uid)).toEqual(["s1"]);
  });

  test("utils helpers behave consistently", () => {
    expect(text("  hi  ")).toBe("hi");
    expect(text("   ")).toBeNull();
    expect(firstName("  Dana Rivera ")).toBe("Dana");
    expect(firstName(null)).toBe("");
    expect(millis("2026-01-01")).toBeNull();
    expect(millisOrIso("2026-01-01T00:00:00Z")).toBe(Date.parse("2026-01-01T00:00:00Z"));
    expect(dateKey(new Date("2026-12-18T12:00:00Z"), "America/Los_Angeles")).toBe("2026-12-18");
    expect(truncatePreview("  hello\n\nworld  ", 8)).toBe("hello wo…");
    expect(truncatePreview("short", 120)).toBe("short");
  });
});

describe("submission-notifications", () => {
  test("mayAffectPendingReview & countPendingSubmissions handle auto and manual assignments", () => {
    expect(mayAffectPendingReview({ status: "draft" }, { status: "submitted" }, false)).toBe(false);
    expect(mayAffectPendingReview({ status: "draft" }, { status: "submitted" }, true)).toBe(true);
    expect(
      mayAffectPendingReview({ status: "submitted" }, { status: "pending_review" }, false),
    ).toBe(true);
    expect(mayAffectPendingReview({ status: "pending_review" }, { status: "graded" }, false)).toBe(
      true,
    );

    const subs = [
      { status: "pending_review" },
      { status: "submitted", graded: false },
      { status: "submitted", graded: true },
      { status: "graded", graded: true },
    ];
    expect(countPendingSubmissions(subs, false)).toBe(1);
    expect(countPendingSubmissions(subs, true)).toBe(2);
  });

  test("syncPendingReviewNotification upserts count and resolves to read at 0", async () => {
    store.set("courses/c1", { name: "AP Physics 1" });
    store.set("assignments/a1", { teacherId: "t1", courseId: "c1", title: "Lab 1" });
    store.set("submissions/sub1", {
      assignmentId: "a1",
      teacherId: "t1",
      status: "pending_review",
    });
    store.set("submissions/sub2", {
      assignmentId: "a1",
      teacherId: "t1",
      status: "pending_review",
    });

    await syncPendingReviewNotification(
      db,
      { assignmentId: "a1", status: "submitted" },
      { assignmentId: "a1", status: "pending_review" },
    );
    expect(store.get("users/t1/notifications/pending_review_a1")).toMatchObject({
      kind: "submission_ready",
      title: "2 waiting for review",
      detail: "Lab 1 · AP Physics 1",
      href: "/teacher/assignment-view?id=a1&tab=results",
      readAt: null,
    });

    store.set("submissions/sub1", { assignmentId: "a1", status: "graded" });
    store.set("submissions/sub2", { assignmentId: "a1", status: "graded" });
    await syncPendingReviewNotification(
      db,
      { assignmentId: "a1", status: "pending_review" },
      { assignmentId: "a1", status: "graded" },
    );
    expect(store.get("users/t1/notifications/pending_review_a1")?.readAt).toBe("SERVER_TS");
  });

  test("notifyAssignmentShared notifies other network teachers only on transition to network", async () => {
    store.set("users/t1", { role: "teacher", organizationId: "org1", displayName: "Ms. Rivera" });
    store.set("users/t2", { role: "teacher", organizationId: "org1", displayName: "Mr. Chen" });
    store.set("users/t3", { role: "teacher", organizationId: "org1" });

    const count = await notifyAssignmentShared(
      db,
      "a9",
      { visibility: "private", organizationId: "org1", teacherId: "t1" },
      { visibility: "network", organizationId: "org1", teacherId: "t1", title: "Kinematics" },
    );
    expect(count).toBe(2);
    expect(store.has("users/t1/notifications/network_shared_a9")).toBe(false);
    expect(store.get("users/t2/notifications/network_shared_a9")).toMatchObject({
      kind: "department",
      title: "Ms. Rivera shared Kinematics",
      href: "/teacher/waypoints",
    });

    // No-op when already network.
    const again = await notifyAssignmentShared(
      db,
      "a9",
      { visibility: "network", organizationId: "org1", teacherId: "t1" },
      { visibility: "network", organizationId: "org1", teacherId: "t1", title: "Kinematics" },
    );
    expect(again).toBe(0);
  });
});
