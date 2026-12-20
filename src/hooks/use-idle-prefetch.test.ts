import { clearPortalCache } from "@/lib/portal-cache";

type EffectCallback = () => void | (() => void);

const registeredEffects: Array<{ cb: EffectCallback; deps?: readonly unknown[] }> = [];
const refs: Array<{ current: unknown }> = [];
let refIndex = 0;

jest.mock("react", () => ({
  useRef: <T>(initial: T) => {
    if (!refs[refIndex]) {
      refs[refIndex] = { current: initial };
    }
    return refs[refIndex++];
  },
  useEffect: (cb: EffectCallback, deps?: readonly unknown[]) => {
    registeredEffects.push({ cb, deps });
  },
}));

import {
  prefetchOnce,
  resetPrefetchOnce,
  shouldSkipPrefetch,
  useIdlePrefetch,
} from "./use-idle-prefetch";

function setMockNavigator(value: unknown): () => void {
  const original = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", {
    value,
    configurable: true,
    writable: true,
  });
  return () => {
    if (original) {
      Object.defineProperty(globalThis, "navigator", original);
    } else {
      delete (globalThis as Record<string, unknown>).navigator;
    }
  };
}

function setMockWindow(value: unknown): () => void {
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    value,
    configurable: true,
    writable: true,
  });
  return () => {
    if (original) {
      Object.defineProperty(globalThis, "window", original);
    } else {
      delete (globalThis as Record<string, unknown>).window;
    }
  };
}

describe("use-idle-prefetch", () => {
  let restoreNavigator: (() => void) | undefined;
  let restoreWindow: (() => void) | undefined;

  beforeEach(() => {
    clearPortalCache();
    resetPrefetchOnce();
    registeredEffects.length = 0;
    refs.length = 0;
    refIndex = 0;
  });

  afterEach(() => {
    restoreNavigator?.();
    restoreNavigator = undefined;
    restoreWindow?.();
    restoreWindow = undefined;
    jest.restoreAllMocks();
  });

  describe("shouldSkipPrefetch", () => {
    it("returns true when saveData is enabled", () => {
      restoreNavigator = setMockNavigator({
        connection: { saveData: true, effectiveType: "4g" },
      });
      expect(shouldSkipPrefetch()).toBe(true);
    });

    it("returns true on 2g or slow-2g connections", () => {
      restoreNavigator = setMockNavigator({
        connection: { saveData: false, effectiveType: "2g" },
      });
      expect(shouldSkipPrefetch()).toBe(true);

      restoreNavigator();
      restoreNavigator = setMockNavigator({
        connection: { saveData: false, effectiveType: "slow-2g" },
      });
      expect(shouldSkipPrefetch()).toBe(true);
    });

    it("returns false on normal connections or when connection info is unavailable", () => {
      restoreNavigator = setMockNavigator({
        connection: { saveData: false, effectiveType: "4g" },
      });
      expect(shouldSkipPrefetch()).toBe(false);

      restoreNavigator();
      restoreNavigator = setMockNavigator({});
      expect(shouldSkipPrefetch()).toBe(false);
    });
  });

  describe("prefetchOnce", () => {
    it("runs a key only once per session and resets on clearPortalCache()", () => {
      const fn = jest.fn();

      prefetchOnce("teacher:u1:courses", fn);
      prefetchOnce("teacher:u1:courses", fn);
      expect(fn).toHaveBeenCalledTimes(1);

      const otherFn = jest.fn();
      prefetchOnce("teacher:u1:assignments", otherFn);
      expect(otherFn).toHaveBeenCalledTimes(1);

      clearPortalCache();

      prefetchOnce("teacher:u1:courses", fn);
      expect(fn).toHaveBeenCalledTimes(2);
    });
  });

  describe("useIdlePrefetch", () => {
    it("schedules with requestIdleCallback and cancels on unmount", () => {
      restoreNavigator = setMockNavigator({
        connection: { saveData: false, effectiveType: "4g" },
      });

      let scheduledCallback: (() => void) | undefined;
      const requestIdleCallback = jest.fn((cb: () => void) => {
        scheduledCallback = cb;
        return 42;
      });
      const cancelIdleCallback = jest.fn();

      restoreWindow = setMockWindow({
        requestIdleCallback,
        cancelIdleCallback,
        setTimeout: globalThis.setTimeout,
        clearTimeout: globalThis.clearTimeout,
      });

      const run = jest.fn();
      useIdlePrefetch(true, run, ["course-1"]);

      // Flush ref sync + scheduling effects
      const cleanups = registeredEffects.map((entry) => entry.cb()).filter(Boolean) as Array<
        () => void
      >;

      expect(requestIdleCallback).toHaveBeenCalledTimes(1);
      expect(requestIdleCallback).toHaveBeenCalledWith(expect.any(Function), { timeout: 2500 });
      expect(run).not.toHaveBeenCalled();

      // Simulate unmount before idle callback fires
      for (const cleanup of cleanups) {
        cleanup();
      }
      expect(cancelIdleCallback).toHaveBeenCalledWith(42);

      // Even if a previously queued callback still fires, cleanup prevents execution
      scheduledCallback?.();
      expect(run).not.toHaveBeenCalled();
    });

    it("falls back to setTimeout(1200) when requestIdleCallback is unavailable and cleans up on unmount", () => {
      restoreNavigator = setMockNavigator({
        connection: { saveData: false, effectiveType: "4g" },
      });

      const setTimeoutMock = jest.fn(() => 99);
      const clearTimeoutMock = jest.fn();

      restoreWindow = setMockWindow({
        setTimeout: setTimeoutMock,
        clearTimeout: clearTimeoutMock,
      });

      const run = jest.fn();
      useIdlePrefetch(true, run);

      const cleanups = registeredEffects.map((entry) => entry.cb()).filter(Boolean) as Array<
        () => void
      >;

      expect(setTimeoutMock).toHaveBeenCalledWith(expect.any(Function), 1200);

      for (const cleanup of cleanups) {
        cleanup();
      }
      expect(clearTimeoutMock).toHaveBeenCalledWith(99);
    });

    it("does not schedule when disabled or when shouldSkipPrefetch is true", () => {
      restoreNavigator = setMockNavigator({
        connection: { saveData: true, effectiveType: "4g" },
      });

      const requestIdleCallback = jest.fn(() => 1);
      restoreWindow = setMockWindow({
        requestIdleCallback,
        cancelIdleCallback: jest.fn(),
        setTimeout: jest.fn(),
        clearTimeout: jest.fn(),
      });

      const run = jest.fn();
      useIdlePrefetch(false, run);
      useIdlePrefetch(true, run);

      for (const entry of registeredEffects) {
        entry.cb();
      }

      expect(requestIdleCallback).not.toHaveBeenCalled();
      expect(run).not.toHaveBeenCalled();
    });
  });
});
