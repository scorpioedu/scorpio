"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
  type Timestamp,
} from "firebase/firestore";
import { useAuth } from "@/contexts/auth-context";
import { db, updateUserProfile } from "@/lib/firebase";
import type { AppNotification, NotificationKind } from "@/lib/notifications";
import { toast } from "@/lib/toast";
import {
  nextWhatsNewSeen,
  WHATS_NEW,
  WHATS_NEW_ID_PREFIX,
  whatsNewNotifications,
} from "@/lib/whats-new";

const REFRESH_THROTTLE_MS = 2 * 60 * 1000;
const MAX_NOTIFICATIONS = 25;

function toMillis(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (value && typeof value === "object" && "toMillis" in value) {
    const fn = (value as Timestamp).toMillis;
    if (typeof fn === "function") return fn.call(value);
  }
  return null;
}

/**
 * Loads the signed-in user's `users/{uid}/notifications` subcollection on mount, throttled route/focus
 * changes, and explicit inbox opens (no always-on listener).
 */
export function useNotifications({ enabled = true }: { enabled?: boolean } = {}) {
  const { user, profile } = useAuth();
  const uid = enabled ? (user?.uid ?? null) : null;
  const pathname = usePathname();
  const isTeacher = profile?.role === "teacher";

  const [store, setStore] = useState<{ uid: string | null; items: AppNotification[] }>({
    uid: null,
    items: [],
  });
  const [whatsNewSeenOverride, setWhatsNewSeenOverride] = useState<{
    uid: string;
    seen: string | null | undefined;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const lastFetchAt = useRef<{ uid: string | null; at: number }>({ uid: null, at: 0 });
  const inFlight = useRef(false);

  const effectiveWhatsNewSeen =
    uid && whatsNewSeenOverride?.uid === uid
      ? whatsNewSeenOverride.seen
      : profile?.preferences?.whatsNewSeen;

  const firestoreNotifications = useMemo(
    () => (uid && store.uid === uid ? store.items : []),
    [uid, store],
  );

  const whatsNewItems = useMemo(
    () =>
      uid && isTeacher ? whatsNewNotifications(effectiveWhatsNewSeen, profile?.createdAt) : [],
    [uid, isTeacher, effectiveWhatsNewSeen, profile?.createdAt],
  );

  const notifications = useMemo(() => {
    if (!uid) return [];
    if (whatsNewItems.length === 0) return firestoreNotifications;
    return [...firestoreNotifications, ...whatsNewItems].sort((a, b) => b.createdAt - a.createdAt);
  }, [uid, firestoreNotifications, whatsNewItems]);

  const refresh = useCallback(
    async (force = false) => {
      if (!uid || inFlight.current) return;
      const sameUser = lastFetchAt.current.uid === uid;
      if (!force && sameUser && Date.now() - lastFetchAt.current.at < REFRESH_THROTTLE_MS) {
        return;
      }

      inFlight.current = true;
      lastFetchAt.current = { uid, at: Date.now() };
      if (!sameUser) setLoading(true);
      try {
        const snap = await getDocs(
          query(
            collection(db, "users", uid, "notifications"),
            orderBy("createdAt", "desc"),
            limit(MAX_NOTIFICATIONS),
          ),
        );
        const items: AppNotification[] = snap.docs.map((entry) => {
          const data = entry.data();
          return {
            id: entry.id,
            kind: (typeof data.kind === "string"
              ? data.kind
              : "assignment_created") as NotificationKind,
            title: typeof data.title === "string" ? data.title : "",
            detail: typeof data.detail === "string" ? data.detail : undefined,
            body: typeof data.body === "string" ? data.body : undefined,
            quote: typeof data.quote === "string" ? data.quote : undefined,
            href: typeof data.href === "string" ? data.href : undefined,
            createdAt: toMillis(data.createdAt) ?? Date.now(),
            readAt: toMillis(data.readAt),
          };
        });
        setStore({ uid, items });
      } catch (error) {
        console.error("Error loading notifications:", error);
      } finally {
        inFlight.current = false;
        setLoading(false);
      }
    },
    [uid],
  );

  useEffect(() => {
    if (!uid) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [uid, pathname, refresh]);

  useEffect(() => {
    if (!uid) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [uid, refresh]);

  const setRead = useCallback(
    async (id: string, read: boolean) => {
      if (!uid) return;
      if (id.startsWith(WHATS_NEW_ID_PREFIX)) {
        const entryId = id.slice(WHATS_NEW_ID_PREFIX.length);
        const prevSeen = effectiveWhatsNewSeen;
        const nextSeen = nextWhatsNewSeen(prevSeen, entryId, read);
        setWhatsNewSeenOverride({ uid, seen: nextSeen ?? "" });
        try {
          await updateUserProfile(uid, {
            preferences: { ...profile?.preferences, whatsNewSeen: nextSeen ?? "" },
          });
        } catch (error) {
          console.error("Error updating What's new state:", error);
          setWhatsNewSeenOverride({ uid, seen: prevSeen ?? null });
          toast.error("Could not update notification. Please try again.");
        }
        return;
      }

      const previous = firestoreNotifications.find((item) => item.id === id);
      const prevReadAt = previous?.readAt ?? null;
      const nextReadAt = read ? Date.now() : null;
      setStore((prev) => ({
        uid,
        items: (prev.uid === uid ? prev.items : []).map((item) =>
          item.id === id ? { ...item, readAt: nextReadAt } : item,
        ),
      }));
      try {
        await updateDoc(doc(db, "users", uid, "notifications", id), {
          readAt: read ? serverTimestamp() : null,
        });
      } catch (error) {
        console.error("Error updating notification read state:", error);
        setStore((prev) => ({
          uid,
          items: (prev.uid === uid ? prev.items : []).map((item) =>
            item.id === id ? { ...item, readAt: prevReadAt } : item,
          ),
        }));
        toast.error("Could not update notification. Please try again.");
      }
    },
    [uid, effectiveWhatsNewSeen, profile, firestoreNotifications],
  );

  const markAllRead = useCallback(async () => {
    if (!uid) return;
    const unreadFirestoreIds = firestoreNotifications
      .filter((item) => !item.readAt)
      .map((item) => item.id);
    const hasUnreadWhatsNew = whatsNewItems.some((item) => !item.readAt);
    if (unreadFirestoreIds.length === 0 && !hasUnreadWhatsNew) return;

    const unreadSet = new Set(unreadFirestoreIds);
    const now = Date.now();
    const prevSeen = effectiveWhatsNewSeen;

    if (unreadFirestoreIds.length > 0) {
      setStore((prev) => ({
        uid,
        items: (prev.uid === uid ? prev.items : []).map((item) =>
          item.readAt ? item : { ...item, readAt: now },
        ),
      }));
    }
    if (hasUnreadWhatsNew && WHATS_NEW[0]) {
      setWhatsNewSeenOverride({ uid, seen: WHATS_NEW[0].id });
    }

    try {
      const tasks: Promise<unknown>[] = [];
      if (unreadFirestoreIds.length > 0) {
        const batch = writeBatch(db);
        for (const id of unreadFirestoreIds) {
          batch.update(doc(db, "users", uid, "notifications", id), { readAt: serverTimestamp() });
        }
        tasks.push(batch.commit());
      }
      if (hasUnreadWhatsNew && WHATS_NEW[0]) {
        tasks.push(
          updateUserProfile(uid, {
            preferences: { ...profile?.preferences, whatsNewSeen: WHATS_NEW[0].id },
          }),
        );
      }
      await Promise.all(tasks);
    } catch (error) {
      console.error("Error marking all notifications read:", error);
      if (unreadFirestoreIds.length > 0) {
        setStore((prev) => ({
          uid,
          items: (prev.uid === uid ? prev.items : []).map((item) =>
            unreadSet.has(item.id) ? { ...item, readAt: null } : item,
          ),
        }));
      }
      if (hasUnreadWhatsNew) {
        setWhatsNewSeenOverride({ uid, seen: prevSeen ?? null });
      }
      toast.error("Could not mark notifications as read. Please try again.");
    }
  }, [uid, firestoreNotifications, whatsNewItems, effectiveWhatsNewSeen, profile]);

  return {
    notifications,
    loading: Boolean(uid) && loading,
    refresh: () => void refresh(true),
    setRead,
    markAllRead,
  };
}
