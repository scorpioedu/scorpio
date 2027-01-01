"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import type { User } from "firebase/auth";
import type { UserProfile, UserRole } from "@/lib/types";
import type { AuthSeed } from "@/lib/server-auth-seed";
import { clearPortalCache } from "@/lib/portal-cache";

type AuthRole = UserRole | "checking" | null;

interface AuthState {
  user: User | null;
  role: AuthRole;
  profile: UserProfile | null;
  loading: boolean;
}

const initialState: AuthState = {
  user: null,
  role: null,
  profile: null,
  loading: true,
};

const AuthContext = createContext(initialState);
type PendingLogin = { resume?: () => void };
const LoginContext = createContext<RefObject<PendingLogin | null> | null>(null);

// The session endpoint reads the profile during sign-in. Wait to open a live listener
// until the form needs it (e.g. unfinished registration), or the user leaves the form.
// A successful sign-in loads a fresh document with its own auth provider.
export function useDeferLoginProfile(submitting: boolean) {
  const pendingRef = useContext(LoginContext);
  useEffect(() => {
    if (!submitting || !pendingRef) return;
    const pending: PendingLogin = {};
    pendingRef.current = pending;
    return () => {
      pendingRef.current = null;
      pending.resume?.();
    };
  }, [pendingRef, submitting]);
}

const AuthSeedContext = createContext<AuthSeed | null>(null);

export function AuthSeedProvider({
  seed,
  children,
}: {
  seed: AuthSeed | null;
  children: ReactNode;
}) {
  return <AuthSeedContext.Provider value={seed}>{children}</AuthSeedContext.Provider>;
}

export function AuthProvider({ children, needsAuth }: { children: ReactNode; needsAuth: boolean }) {
  const [state, setState] = useState(initialState);
  const pendingLogin = useRef<PendingLogin | null>(null);
  const [started, setStarted] = useState(needsAuth);

  // After an app route starts auth, keep the session listener across navigation.
  if (needsAuth && !started) setStarted(true);

  useEffect(() => {
    if (!started) return;

    let disposed = false;
    let authUnsubscribe: (() => void) | undefined;
    let profileUnsubscribe: (() => void) | undefined;
    let activeUid: string | undefined;

    async function connect() {
      const [{ onAuthChange, db, auth }, { doc, onSnapshot }] = await Promise.all([
        import("@/lib/firebase"),
        import("firebase/firestore"),
      ]);
      if (disposed) return;

      authUnsubscribe = onAuthChange((user) => {
        const nextUid = user?.uid;
        if (activeUid && activeUid !== nextUid) clearPortalCache();
        activeUid = nextUid;
        profileUnsubscribe?.();
        profileUnsubscribe = undefined;

        if (!user) {
          setState({ ...initialState, loading: false });
          fetch("/api/auth/session", { method: "DELETE" }).catch(() => {});
          return;
        }

        setState({ user, role: "checking", profile: null, loading: true });
        if (pendingLogin.current) {
          pendingLogin.current.resume = () => {
            if (!disposed && auth.currentUser === user) watchProfile(user);
          };
        } else {
          watchProfile(user);
        }
      });

      function watchProfile(user: User) {
        let syncedSessionKey: string | null = null;
        profileUnsubscribe = onSnapshot(
          doc(db, "users", user.uid),
          (snapshot) => {
            const profile = snapshot.exists() ? (snapshot.data() as UserProfile) : null;
            setState({ user, role: profile?.role ?? null, profile, loading: false });

            if (profile) {
              // /login creates the session cookie explicitly before navigating; skip the duplicate POST here.
              if (typeof window !== "undefined" && window.location.pathname === "/login") return;
              const sessionKey = `${user.uid}:${profile.role}:${profile.organizationId ?? ""}`;
              if (syncedSessionKey === sessionKey) return;
              syncedSessionKey = sessionKey;
              user
                .getIdToken()
                .then((idToken) => {
                  if (disposed || auth.currentUser !== user) return;
                  return fetch("/api/auth/session", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      idToken,
                      role: profile.role,
                      organizationId: profile.organizationId,
                    }),
                  });
                })
                .catch(() => {
                  if (syncedSessionKey === sessionKey) syncedSessionKey = null;
                });
            }
          },
          (error) => {
            if (error.code !== "permission-denied") console.error("Profile snapshot error:", error);
            setState({ user, role: null, profile: null, loading: false });
          },
        );
      }
    }

    connect().catch((error) => {
      if (disposed) return;
      console.error("Error setting up auth listener:", error);
      setState({ ...initialState, loading: false });
    });

    return () => {
      disposed = true;
      authUnsubscribe?.();
      profileUnsubscribe?.();
    };
  }, [started]);

  return (
    <LoginContext.Provider value={pendingLogin}>
      <AuthContext.Provider value={state}>{children}</AuthContext.Provider>
    </LoginContext.Provider>
  );
}

export function useAuth() {
  const auth = useContext(AuthContext);
  const initialSeed = useContext(AuthSeedContext);
  const seed =
    auth.loading && initialSeed && (!auth.user || auth.user.uid === initialSeed.uid)
      ? initialSeed
      : null;
  return useMemo(() => ({ ...auth, seed }), [auth, seed]);
}
