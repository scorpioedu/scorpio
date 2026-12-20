"use client";

import { ProtectedRoute } from "@/components/protected-route";
import { StudentSidebar, studentNavSections } from "@/components/student-sidebar";
import { AppTopBar } from "@/components/app-top-bar";
import { TopBarSlotProvider } from "@/components/top-bar-slot";
import dynamic from "next/dynamic";
import { useSidebarState } from "@/hooks/use-sidebar-state";
import { usePathname, useRouter } from "next/navigation";
import { StudentAiProvider } from "@/contexts/student-ai-context";
import { StudentPortalProvider, useStudentPortal } from "@/contexts/student-portal-context";
import { AuthSeedProvider, useAuth } from "@/contexts/auth-context";
import { prefetchOnce, useIdlePrefetch } from "@/hooks/use-idle-prefetch";
import { portalKey } from "@/lib/portal-cache";
import type { AuthSeed } from "@/lib/server-auth-seed";

// Client-only floating widget; keep it (and its chat dependencies) out of the layout's initial JS. (I-018)
const NavigationChatbot = dynamic(
  () => import("@/components/navigation-chatbot").then((m) => m.NavigationChatbot),
  { ssr: false },
);

function StudentShellInner({ children }: { children: React.ReactNode }) {
  const { isCollapsed, setIsCollapsed } = useSidebarState("student");
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAuth();
  const { enrollmentReady, notInClass } = useStudentPortal();

  const isAssignmentView = pathname?.includes("assignment-view");
  const isTutor = pathname?.includes("/student/tutor");
  const isBlend =
    pathname?.startsWith("/student/blend") ||
    pathname?.startsWith("/student/studio") ||
    pathname?.startsWith("/student/canvas");
  // A unit guide is a reader with its own contents sidebar, so the site sidebar steps aside.
  const isGuideReader = pathname?.startsWith("/student/courses/");
  const isOnboarding = pathname?.includes("onboarding");
  const isFullScreen = isAssignmentView || isTutor || isBlend || isGuideReader;

  // Idle-prefetch core student navigation chunks once enrolled (never on full-screen/onboarding views).
  const canIdlePrefetch = Boolean(
    process.env.NEXT_PUBLIC_PORTAL_FRONTLOADING === "on" &&
    user?.uid &&
    enrollmentReady &&
    !notInClass &&
    !isFullScreen &&
    !isOnboarding,
  );
  useIdlePrefetch(canIdlePrefetch, () => {
    const uid = user?.uid;
    if (!uid) return;
    prefetchOnce(portalKey("student", uid, "route", "assignments"), () => {
      router.prefetch("/student/assignments");
    });
    prefetchOnce(portalKey("student", uid, "route", "grades"), () => {
      router.prefetch("/student/grades");
    });
  }, [user?.uid, router]);

  return (
    <TopBarSlotProvider>
      <div
        data-student-shell
        className="flex h-dvh flex-col overflow-clip bg-background md:flex-row"
      >
        {!isFullScreen && (
          <StudentSidebar isCollapsed={isCollapsed} onToggle={() => setIsCollapsed(!isCollapsed)} />
        )}
        {/* `relative`: content that is positioned absolutely (the screen-reader copy KaTeX keeps of
        every formula, sr-only labels) must scroll with the pane that scrolls. Without it those pieces are laid
        out against the page, which then grows as tall as the content and scrolls too: a second
        scrollbar, and a page that can be scrolled past its end. */}
        <main className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-clip">
          {isFullScreen ? (
            children
          ) : (
            <>
              {/* The page scrolls here, under the sticky top bar. `relative` for the reason above. */}
              <div className="relative min-h-0 flex-1 overflow-y-auto overflow-x-clip overscroll-contain">
                <AppTopBar
                  navSections={studentNavSections}
                  isCollapsed={isCollapsed}
                  onToggle={() => setIsCollapsed(!isCollapsed)}
                />
                <div className="mx-auto w-full max-w-7xl px-4 pb-24 pt-2 sm:px-6 md:pt-6 lg:px-8">
                  {children}
                </div>
              </div>
            </>
          )}
        </main>
        {!isFullScreen && <NavigationChatbot userRole="student" />}
      </div>
    </TopBarSlotProvider>
  );
}

export function StudentShell({
  initialAuth,
  children,
}: {
  initialAuth: AuthSeed | null;
  children: React.ReactNode;
}) {
  return (
    <AuthSeedProvider seed={initialAuth}>
      <ProtectedRoute allowedRole="student">
        <StudentPortalProvider>
          <StudentAiProvider>
            <StudentShellInner>{children}</StudentShellInner>
          </StudentAiProvider>
        </StudentPortalProvider>
      </ProtectedRoute>
    </AuthSeedProvider>
  );
}
