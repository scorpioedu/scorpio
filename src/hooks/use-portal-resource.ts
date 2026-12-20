"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { getCached, subscribeCache } from "@/lib/portal-cache";

/** The loader and background prefetch must share the same cache key. */
export function usePortalResource<T>(key: string | null, load: () => Promise<T | undefined>) {
  const subscribe = useCallback(
    (notify: () => void) => (key ? subscribeCache(key, notify) : () => {}),
    [key],
  );
  const read = useCallback(() => (key ? getCached<T>(key)?.data : undefined), [key]);
  const cached = useSyncExternalStore(subscribe, read, () => undefined);
  const [settled, setSettled] = useState<{ key: string; data?: T; failed: boolean }>();

  useEffect(() => {
    if (!key) return;
    let request = 0;

    function revalidate(resourceKey: string) {
      const current = ++request;
      const previous = read();
      void load().then(
        (data) => {
          if (current === request) setSettled({ key: resourceKey, data, failed: false });
        },
        () => {
          if (current === request) {
            setSettled((last) => ({
              key: resourceKey,
              data: previous ?? (last?.key === resourceKey ? last.data : undefined),
              failed: true,
            }));
          }
        },
      );
    }

    const unsubscribe = subscribeCache(key, (change) => {
      if (change === "invalidate") revalidate(key);
      if (change === "clear") {
        request++;
        setSettled(undefined);
      }
    });
    revalidate(key);
    return () => {
      request++;
      unsubscribe();
    };
  }, [key, load, read]);

  const previous = settled?.key === key ? settled : undefined;
  return { data: cached ?? previous?.data, failed: previous?.failed ?? false };
}
