"use client";

import { useEffect, useRef } from "react";
import { onPortalCacheClear } from "@/lib/portal-cache";

interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: string;
}

const IDLE_TIMEOUT_MS = 2500;
const FALLBACK_DELAY_MS = 1200;

const prefetchedKeys = new Set<string>();

onPortalCacheClear(() => {
  prefetchedKeys.clear();
});

/**
 * Returns `true` when the user has enabled Data Saver or is on a very slow
 * connection (`2g` / `slow-2g`), or when running outside a browser context.
 */
export function shouldSkipPrefetch(): boolean {
  if (typeof navigator === "undefined") return true;
  const connection = (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
  if (!connection) return false;
  if (connection.saveData === true) return true;
  return connection.effectiveType === "2g" || connection.effectiveType === "slow-2g";
}

/**
 * Ensures a prefetch task identified by `key` runs at most once per session
 * (until `clearPortalCache()` or `resetPrefetchOnce()` is called).
 */
export function prefetchOnce(key: string, fn: () => void | Promise<unknown>): void {
  if (prefetchedKeys.has(key)) return;
  prefetchedKeys.add(key);

  const result = fn();
  if (result && typeof (result as Promise<unknown>).catch === "function") {
    (result as Promise<unknown>).catch(() => {
      // Prefetch failures are non-fatal; swallow to avoid unhandled rejections.
    });
  }
}

/**
 * Clears recorded `prefetchOnce` keys. Automatically invoked on `clearPortalCache()`.
 */
export function resetPrefetchOnce(): void {
  prefetchedKeys.clear();
}

/**
 * Schedules `run` during browser idle time (`requestIdleCallback` with a
 * 2.5s timeout, falling back to a 1.2s `setTimeout`) unless prefetching should
 * be skipped. Returns a cleanup function that cancels any pending work.
 */
export function scheduleIdlePrefetch(run: () => void): () => void {
  if (typeof window === "undefined" || shouldSkipPrefetch()) {
    return () => {};
  }

  let cancelled = false;
  const execute = () => {
    if (!cancelled) {
      run();
    }
  };

  if (typeof window.requestIdleCallback === "function") {
    const idleId = window.requestIdleCallback(execute, { timeout: IDLE_TIMEOUT_MS });
    return () => {
      cancelled = true;
      window.cancelIdleCallback?.(idleId);
    };
  }

  const timerId = window.setTimeout(execute, FALLBACK_DELAY_MS);
  return () => {
    cancelled = true;
    window.clearTimeout(timerId);
  };
}

/**
 * Runs `run` once the browser becomes idle when `enabled` is `true`, and
 * cancels any pending idle callback or timeout on unmount or dependency change.
 */
export function useIdlePrefetch(
  enabled: boolean,
  run: () => void,
  deps: readonly unknown[] = [],
): void {
  const runRef = useRef(run);

  useEffect(() => {
    runRef.current = run;
  }, [run]);

  useEffect(() => {
    if (!enabled) return;
    return scheduleIdlePrefetch(() => {
      runRef.current();
    });
    // Callers pass explicit dependencies to re-schedule prefetch work.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);
}
