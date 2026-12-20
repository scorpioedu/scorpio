/**
 * Zero-dependency, in-memory SWR cache for authenticated portal data.
 *
 * Intentionally avoids persistent browser storage (such as IndexedDB or
 * localStorage) so shared school devices never leak student or teacher records
 * across sessions. Call `clearPortalCache()` on sign-out to wipe all entries,
 * in-flight promises, and one-time prefetch markers.
 */

export const DEFAULT_STALE_TIME_MS = 30_000;

export interface CacheEntry<T> {
  data: T;
  updatedAt: number;
}

export interface FetchOptions {
  /** Maximum age in ms before a cached entry is treated as stale. Defaults to 30s. */
  staleTimeMs?: number;
  /** Bypass fresh cache and trigger a new fetch (still deduplicates in-flight calls). */
  force?: boolean;
}

const cache = new Map<string, CacheEntry<unknown>>();
const inFlight = new Map<string, Promise<unknown>>();
type CacheChange = "update" | "invalidate" | "clear";
type CacheListener = (change: CacheChange) => void;

const subscribers = new Map<string, Set<CacheListener>>();
const clearListeners = new Set<() => void>();

/**
 * Builds a colon-delimited portal cache key from non-empty segments.
 *
 * Key conventions:
 * - `portalKey("teacher", uid, "courses")`
 * - `portalKey("teacher", uid, "assignments", courseId)`
 * - `portalKey("teacher", uid, "submissions", assignmentId)`
 * - `portalKey("student", uid, "courses")`
 * - `portalKey("student", uid, "assignment", assignmentId)`
 */
export function portalKey(...parts: (string | null | undefined)[]): string {
  return parts
    .filter((part): part is string => typeof part === "string" && part.length > 0)
    .join(":");
}

function notifyMatchingSubscribers(
  change: CacheChange,
  match: (subKeyOrPrefix: string) => boolean,
): void {
  const toNotify = new Set<CacheListener>();
  for (const [subKeyOrPrefix, listeners] of subscribers) {
    if (match(subKeyOrPrefix)) {
      for (const listener of listeners) {
        toNotify.add(listener);
      }
    }
  }
  for (const listener of toNotify) {
    listener(change);
  }
}

/**
 * Reads a cached entry and reports whether it is still fresh within `staleTimeMs`.
 * Returns `null` when no entry exists for `key`.
 */
export function getCached<T>(
  key: string,
  staleTimeMs: number = DEFAULT_STALE_TIME_MS,
): { data: T; fresh: boolean } | null {
  const entry = cache.get(key);
  if (!entry) return null;

  const fresh = Date.now() - entry.updatedAt < staleTimeMs;
  return { data: entry.data as T, fresh };
}

/**
 * Writes `data` to the in-memory cache and notifies matching subscribers.
 */
export function setCached<T>(key: string, data: T): void {
  cache.set(key, { data, updatedAt: Date.now() });
  notifyMatchingSubscribers("update", (subKey) => key.startsWith(subKey));
}

/**
 * Fetches portal data with stale-while-revalidate freshness checks and
 * concurrent in-flight request deduplication.
 */
export function fetchCached<T>(
  key: string,
  fetcher: () => Promise<T>,
  options?: FetchOptions,
): Promise<T> {
  const { staleTimeMs = DEFAULT_STALE_TIME_MS, force = false } = options ?? {};

  if (!force) {
    const cached = getCached<T>(key, staleTimeMs);
    if (cached?.fresh) {
      return Promise.resolve(cached.data);
    }
  }

  const existing = inFlight.get(key) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }

  let rawPromise: Promise<T>;
  try {
    rawPromise = fetcher();
  } catch (error) {
    return Promise.reject(error);
  }

  const promise = rawPromise
    .then((data) => {
      // Invalidation or sign-out may have retired this request and started a replacement.
      if (inFlight.get(key) === promise) {
        setCached(key, data);
      }
      return data;
    })
    .finally(() => {
      if (inFlight.get(key) === promise) {
        inFlight.delete(key);
      }
    });

  inFlight.set(key, promise);
  return promise;
}

/**
 * Removes a single cached entry, retires any pending fetch, and notifies subscribers.
 */
export function invalidateCache(key: string): void {
  cache.delete(key);
  inFlight.delete(key);
  notifyMatchingSubscribers("invalidate", (subKey) => key.startsWith(subKey));
}

/**
 * Removes cached entries and retires pending fetches whose keys start with `prefix`.
 */
export function invalidateCachePrefix(prefix: string): void {
  for (const key of cache.keys()) {
    if (key.startsWith(prefix)) cache.delete(key);
  }
  for (const key of inFlight.keys()) {
    if (key.startsWith(prefix)) inFlight.delete(key);
  }
  notifyMatchingSubscribers(
    "invalidate",
    (subKey) => subKey.startsWith(prefix) || prefix.startsWith(subKey),
  );
}

/**
 * Clears all cached entries, in-flight requests, and notifies all listeners
 * (including registered session clear hooks).
 */
export function clearPortalCache(): void {
  cache.clear();
  inFlight.clear();
  notifyMatchingSubscribers("clear", () => true);
  for (const listener of Array.from(clearListeners)) {
    listener();
  }
}

/**
 * Subscribes a listener to updates/invalidations for an exact key or prefix.
 * Returns an unsubscribe function.
 */
export function subscribeCache(keyOrPrefix: string, listener: CacheListener): () => void {
  let listeners = subscribers.get(keyOrPrefix);
  if (!listeners) {
    listeners = new Set();
    subscribers.set(keyOrPrefix, listeners);
  }
  listeners.add(listener);

  return () => {
    const current = subscribers.get(keyOrPrefix);
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) {
      subscribers.delete(keyOrPrefix);
    }
  };
}

/**
 * Registers a callback invoked whenever `clearPortalCache()` runs.
 * Returns an unregister function.
 */
export function onPortalCacheClear(listener: () => void): () => void {
  clearListeners.add(listener);
  return () => {
    clearListeners.delete(listener);
  };
}
