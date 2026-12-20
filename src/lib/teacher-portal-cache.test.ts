import { clearPortalCache, getCached, portalKey, setCached } from "./portal-cache";

const mockGetDocs = jest.fn();
const mockGetDoc = jest.fn();
const mockCollection = jest.fn((...args: unknown[]) => ({ kind: "collection", args }));
const mockDoc = jest.fn((...args: unknown[]) => ({ kind: "doc", args }));
const mockQuery = jest.fn((...args: unknown[]) => ({ kind: "query", args }));
const mockWhere = jest.fn((...args: unknown[]) => ({ kind: "where", args }));
const mockDb = { kind: "mock-db" };

jest.mock("firebase/firestore", () => ({
  collection: (...args: unknown[]) => mockCollection(...args),
  doc: (...args: unknown[]) => mockDoc(...args),
  getDoc: (...args: unknown[]) => mockGetDoc(...args),
  getDocs: (...args: unknown[]) => mockGetDocs(...args),
  query: (...args: unknown[]) => mockQuery(...args),
  where: (...args: unknown[]) => mockWhere(...args),
}));

jest.mock("@/lib/firebase", () => ({
  db: mockDb,
}));

import {
  invalidateTeacherAssignments,
  invalidateTeacherCourses,
  loadTeacherAssignments,
  loadTeacherDashboardCounts,
  loadTeacherNetwork,
} from "./teacher-portal-cache";

describe("teacher-portal-cache", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-02-01T12:00:00.000Z"));
    clearPortalCache();
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe("loadTeacherAssignments", () => {
    it("fetches once, caches for 60s, deduplicates concurrent calls, and supports force", async () => {
      mockGetDocs.mockResolvedValue({
        docs: [
          {
            id: "a1",
            data: () => ({ title: "Kinematics", courseId: "c1", visibility: "private" }),
          },
        ],
      });

      const [first, second] = await Promise.all([
        loadTeacherAssignments("t1"),
        loadTeacherAssignments("t1"),
      ]);

      expect(mockGetDocs).toHaveBeenCalledTimes(1);
      expect(first).toEqual([
        { id: "a1", title: "Kinematics", courseId: "c1", visibility: "private" },
      ]);
      expect(second).toEqual(first);
      expect(getCached(portalKey("teacher", "t1", "assignments"), 60_000)?.fresh).toBe(true);

      jest.advanceTimersByTime(59_000);
      await loadTeacherAssignments("t1");
      expect(mockGetDocs).toHaveBeenCalledTimes(1);

      jest.advanceTimersByTime(1_000);
      mockGetDocs.mockResolvedValueOnce({
        docs: [{ id: "a2", data: () => ({ title: "Dynamics", courseId: "c1" }) }],
      });
      const refreshed = await loadTeacherAssignments("t1");
      expect(mockGetDocs).toHaveBeenCalledTimes(2);
      expect(refreshed.map((r) => r.id)).toEqual(["a2"]);

      mockGetDocs.mockResolvedValueOnce({
        docs: [{ id: "a3", data: () => ({ title: "Energy", courseId: "c1" }) }],
      });
      const forced = await loadTeacherAssignments("t1", { force: true });
      expect(mockGetDocs).toHaveBeenCalledTimes(3);
      expect(forced.map((r) => r.id)).toEqual(["a3"]);
    });
  });

  describe("loadTeacherNetwork", () => {
    it("caches organization data for 5 minutes and does not cache missing docs", async () => {
      mockGetDoc.mockResolvedValueOnce({
        exists: () => false,
        data: () => undefined,
      });

      await expect(loadTeacherNetwork("org-missing")).rejects.toThrow("Network unavailable");
      expect(getCached(portalKey("org", "org-missing"))).toBeNull();

      mockGetDoc.mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ name: "Physics Dept" }),
      });

      const net1 = await loadTeacherNetwork("org-1");
      expect(net1).toEqual({ id: "org-1", name: "Physics Dept" });

      jest.advanceTimersByTime(4 * 60_000);
      const net2 = await loadTeacherNetwork("org-1");
      expect(net2).toEqual(net1);
      expect(mockGetDoc).toHaveBeenCalledTimes(2);

      jest.advanceTimersByTime(60_000);
      mockGetDoc.mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ name: "Updated Dept" }),
      });
      const net3 = await loadTeacherNetwork("org-1");
      expect(net3).toEqual({ id: "org-1", name: "Updated Dept" });
      expect(mockGetDoc).toHaveBeenCalledTimes(3);
    });
  });

  describe("loadTeacherDashboardCounts", () => {
    it("caches aggregate counts per signature for 90s", async () => {
      const fetcherA = jest.fn().mockResolvedValue({ totalStudents: 12 });
      const fetcherB = jest.fn().mockResolvedValue({ totalStudents: 25 });

      await expect(loadTeacherDashboardCounts("t1", "c1|a1", fetcherA)).resolves.toEqual({
        totalStudents: 12,
      });
      await expect(loadTeacherDashboardCounts("t1", "c1|a1", fetcherA)).resolves.toEqual({
        totalStudents: 12,
      });
      expect(fetcherA).toHaveBeenCalledTimes(1);

      await expect(loadTeacherDashboardCounts("t1", "c1,c2|a1", fetcherB)).resolves.toEqual({
        totalStudents: 25,
      });
      expect(fetcherB).toHaveBeenCalledTimes(1);

      jest.advanceTimersByTime(90_000);
      await loadTeacherDashboardCounts("t1", "c1|a1", fetcherA);
      expect(fetcherA).toHaveBeenCalledTimes(2);
    });
  });

  describe("invalidators", () => {
    it("invalidateTeacherAssignments clears assignments and dashboard-counts for uid without clearing courses", () => {
      setCached(portalKey("teacher", "t1", "assignments"), []);
      setCached(portalKey("teacher", "t1", "dashboard-counts", "sig1"), { ok: true });
      setCached(portalKey("teacher", "t1", "courses"), [{ id: "c1" }]);
      setCached(portalKey("teacher", "t2", "assignments"), []);

      invalidateTeacherAssignments("t1");

      expect(getCached(portalKey("teacher", "t1", "assignments"))).toBeNull();
      expect(getCached(portalKey("teacher", "t1", "dashboard-counts", "sig1"))).toBeNull();
      expect(getCached(portalKey("teacher", "t1", "courses"))?.data).toEqual([{ id: "c1" }]);
      expect(getCached(portalKey("teacher", "t2", "assignments"))?.data).toEqual([]);
    });

    it("invalidateTeacherAssignments without uid clears all teacher:* entries", () => {
      setCached(portalKey("teacher", "t1", "assignments"), []);
      setCached(portalKey("teacher", "t2", "dashboard-counts", "sig2"), { ok: true });
      setCached(portalKey("org", "org-1"), { id: "org-1", name: "Dept" });

      invalidateTeacherAssignments();

      expect(getCached(portalKey("teacher", "t1", "assignments"))).toBeNull();
      expect(getCached(portalKey("teacher", "t2", "dashboard-counts", "sig2"))).toBeNull();
      expect(getCached(portalKey("org", "org-1"))?.data).toEqual({ id: "org-1", name: "Dept" });
    });

    it("invalidateTeacherCourses clears courses for uid or all teacher:* when omitted", () => {
      setCached(portalKey("teacher", "t1", "courses"), [{ id: "c1" }]);
      setCached(portalKey("teacher", "t1", "assignments"), []);
      setCached(portalKey("teacher", "t2", "courses"), [{ id: "c2" }]);

      invalidateTeacherCourses("t1");

      expect(getCached(portalKey("teacher", "t1", "courses"))).toBeNull();
      expect(getCached(portalKey("teacher", "t1", "assignments"))?.data).toEqual([]);
      expect(getCached(portalKey("teacher", "t2", "courses"))?.data).toEqual([{ id: "c2" }]);

      invalidateTeacherCourses();
      expect(getCached(portalKey("teacher", "t2", "courses"))).toBeNull();
    });
  });
});
