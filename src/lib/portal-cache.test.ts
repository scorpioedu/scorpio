import {
  clearPortalCache,
  fetchCached,
  getCached,
  invalidateCache,
  invalidateCachePrefix,
  onPortalCacheClear,
  portalKey,
  setCached,
  subscribeCache,
} from "./portal-cache";

describe("portal-cache", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-01-15T12:00:00.000Z"));
    clearPortalCache();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe("portalKey", () => {
    it("joins non-empty segments with colons and skips null/undefined/empty values", () => {
      expect(portalKey("teacher", "u1", "assignments", undefined, null, "", "c1")).toBe(
        "teacher:u1:assignments:c1",
      );
      expect(portalKey("student", "s1", "courses")).toBe("student:s1:courses");
    });
  });

  describe("fresh hits and stale refetches", () => {
    it("returns fresh cached data without invoking fetcher again", async () => {
      const key = portalKey("student", "s1", "courses");
      const fetcher = jest.fn().mockResolvedValue(["PHYS-101"]);

      const first = await fetchCached(key, fetcher, { staleTimeMs: 10_000 });
      expect(first).toEqual(["PHYS-101"]);
      expect(fetcher).toHaveBeenCalledTimes(1);

      jest.advanceTimersByTime(5_000);
      expect(getCached<string[]>(key, 10_000)).toEqual({
        data: ["PHYS-101"],
        fresh: true,
      });

      const second = await fetchCached(key, fetcher, { staleTimeMs: 10_000 });
      expect(second).toEqual(["PHYS-101"]);
      expect(fetcher).toHaveBeenCalledTimes(1);
    });

    it("refetches when the cached entry becomes stale", async () => {
      const key = portalKey("teacher", "t1", "courses");
      const fetcher = jest
        .fn<Promise<string[]>, []>()
        .mockResolvedValueOnce(["v1"])
        .mockResolvedValueOnce(["v2"]);

      await expect(fetchCached(key, fetcher, { staleTimeMs: 5_000 })).resolves.toEqual(["v1"]);

      jest.advanceTimersByTime(5_000);
      expect(getCached<string[]>(key, 5_000)).toEqual({
        data: ["v1"],
        fresh: false,
      });

      await expect(fetchCached(key, fetcher, { staleTimeMs: 5_000 })).resolves.toEqual(["v2"]);
      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(getCached<string[]>(key, 5_000)).toEqual({
        data: ["v2"],
        fresh: true,
      });
    });

    it("refetches when force is true even if cached data is fresh", async () => {
      const key = portalKey("student", "s1", "assignment", "a1");
      setCached(key, { title: "Old" });

      const fetcher = jest.fn().mockResolvedValue({ title: "New" });
      const result = await fetchCached(key, fetcher, { staleTimeMs: 60_000, force: true });

      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(result).toEqual({ title: "New" });
    });
  });

  describe("concurrent in-flight deduplication", () => {
    it("deduplicates concurrent requests for the same key and returns the same promise", async () => {
      const key = portalKey("teacher", "t1", "assignments", "c1");
      let resolveFetch!: (value: number[]) => void;
      const fetcher = jest.fn(
        () =>
          new Promise<number[]>((resolve) => {
            resolveFetch = resolve;
          }),
      );

      const p1 = fetchCached(key, fetcher);
      const p2 = fetchCached(key, fetcher);
      const p3 = fetchCached(key, fetcher, { force: true });

      expect(p1).toBe(p2);
      expect(p2).toBe(p3);
      expect(fetcher).toHaveBeenCalledTimes(1);

      resolveFetch([1, 2, 3]);
      await expect(Promise.all([p1, p2, p3])).resolves.toEqual([
        [1, 2, 3],
        [1, 2, 3],
        [1, 2, 3],
      ]);

      // In-flight map is cleared after settlement, so a forced call fetches again.
      const fetcher2 = jest.fn().mockResolvedValue([4, 5]);
      await expect(fetchCached(key, fetcher2, { force: true })).resolves.toEqual([4, 5]);
      expect(fetcher2).toHaveBeenCalledTimes(1);
    });
  });

  describe("failed fetch non-caching", () => {
    it("does not cache rejected promises and retries on subsequent calls", async () => {
      const key = portalKey("student", "s1", "courses");
      const fetcher = jest
        .fn<Promise<string[]>, []>()
        .mockRejectedValueOnce(new Error("network down"))
        .mockResolvedValueOnce(["recovered"]);

      await expect(fetchCached(key, fetcher)).rejects.toThrow("network down");
      expect(getCached(key)).toBeNull();

      await expect(fetchCached(key, fetcher)).resolves.toEqual(["recovered"]);
      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(getCached(key)?.data).toEqual(["recovered"]);
    });

    it("propagates synchronous fetcher throws without caching", async () => {
      const key = portalKey("student", "s1", "sync-error");
      const fetcher = jest.fn(() => {
        throw new Error("sync boom");
      });

      await expect(fetchCached(key, fetcher)).rejects.toThrow("sync boom");
      expect(getCached(key)).toBeNull();
    });
  });

  describe("invalidation and clearing", () => {
    it.each(["key", "prefix"] as const)(
      "starts a fresh read after %s invalidation while the first read is pending",
      async (scope) => {
        const prefix = portalKey("student", "s1");
        const key = portalKey(prefix, "submissions");
        let resolveDraft!: (status: string) => void;
        const firstRead = fetchCached(
          key,
          () =>
            new Promise<string>((resolve) => {
              resolveDraft = resolve;
            }),
        );
        const listener = jest.fn();
        const unsubscribe = subscribeCache(`${prefix}:`, listener);
        try {
          if (scope === "key") invalidateCache(key);
          else invalidateCachePrefix(`${prefix}:`);

          expect(listener).toHaveBeenCalledWith("invalidate");
          const fetchSubmitted = jest.fn().mockResolvedValue("submitted");
          await expect(fetchCached(key, fetchSubmitted)).resolves.toBe("submitted");
          resolveDraft("draft");
          await firstRead;
          expect(fetchSubmitted).toHaveBeenCalledTimes(1);
          expect(getCached(key)?.data).toBe("submitted");
        } finally {
          unsubscribe();
        }
      },
    );

    it("invalidateCache removes only the targeted key and notifies matching subscribers", () => {
      const k1 = portalKey("teacher", "t1", "assignments", "c1");
      const k2 = portalKey("teacher", "t1", "assignments", "c2");
      setCached(k1, [1]);
      setCached(k2, [2]);

      const exactListener = jest.fn();
      const prefixListener = jest.fn();
      const otherListener = jest.fn();

      const unsub1 = subscribeCache(k1, exactListener);
      const unsub2 = subscribeCache(portalKey("teacher", "t1", "assignments"), prefixListener);
      const unsub3 = subscribeCache(k2, otherListener);

      invalidateCache(k1);

      expect(getCached(k1)).toBeNull();
      expect(getCached(k2)?.data).toEqual([2]);
      expect(exactListener).toHaveBeenCalledTimes(1);
      expect(prefixListener).toHaveBeenCalledTimes(1);
      expect(otherListener).not.toHaveBeenCalled();

      unsub1();
      unsub2();
      unsub3();
    });

    it("invalidateCachePrefix removes all matching keys and leaves unrelated keys intact", () => {
      const a1 = portalKey("teacher", "t1", "assignments", "c1");
      const a2 = portalKey("teacher", "t1", "assignments", "c2");
      const courses = portalKey("teacher", "t1", "courses");
      const otherTeacher = portalKey("teacher", "t2", "assignments", "c1");

      setCached(a1, ["a1"]);
      setCached(a2, ["a2"]);
      setCached(courses, ["courses"]);
      setCached(otherTeacher, ["other"]);

      const prefixListener = jest.fn();
      const childListener = jest.fn();
      const unrelatedListener = jest.fn();

      const unsub1 = subscribeCache(portalKey("teacher", "t1", "assignments"), prefixListener);
      const unsub2 = subscribeCache(a1, childListener);
      const unsub3 = subscribeCache(otherTeacher, unrelatedListener);

      invalidateCachePrefix(portalKey("teacher", "t1", "assignments"));

      expect(getCached(a1)).toBeNull();
      expect(getCached(a2)).toBeNull();
      expect(getCached(courses)?.data).toEqual(["courses"]);
      expect(getCached(otherTeacher)?.data).toEqual(["other"]);
      expect(prefixListener).toHaveBeenCalledTimes(1);
      expect(childListener).toHaveBeenCalledTimes(1);
      expect(unrelatedListener).not.toHaveBeenCalled();

      unsub1();
      unsub2();
      unsub3();
    });

    it("clearPortalCache wipes all entries, blocks stale in-flight writes, and notifies listeners", async () => {
      const key = portalKey("student", "s1", "courses");
      setCached(portalKey("teacher", "t1", "courses"), ["old"]);

      let resolveInFlight!: (val: string[]) => void;
      const inFlightPromise = fetchCached(
        key,
        () =>
          new Promise<string[]>((resolve) => {
            resolveInFlight = resolve;
          }),
      );

      const subListener = jest.fn();
      const clearListener = jest.fn();
      const unsubSub = subscribeCache(key, subListener);
      const unsubClear = onPortalCacheClear(clearListener);

      clearPortalCache();

      expect(getCached(portalKey("teacher", "t1", "courses"))).toBeNull();
      expect(subListener).toHaveBeenCalledTimes(1);
      expect(clearListener).toHaveBeenCalledTimes(1);

      // Even if a pre-logout request settles afterwards, it must not repopulate the cache.
      resolveInFlight(["leaked-session-data"]);
      await expect(inFlightPromise).resolves.toEqual(["leaked-session-data"]);
      expect(getCached(key)).toBeNull();

      unsubSub();
      unsubClear();
    });
  });
});
