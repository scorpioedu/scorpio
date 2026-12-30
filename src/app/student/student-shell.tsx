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
import { auth } from "@/lib/firebase";
import { loadStudentStudyProgress } from "@/lib/study/student-progress";

// Client-only floating widget; keep it (and its chat dependencies) out of the layout's initial JS. (I-018)
const NavigationChatbot = dynamic(
  () => import("@/components/navigation-chatbot").then((m) => m.NavigationChatbot),
  { ssr: false },
);

function StudentShellInner({ children }: { children: React.ReactNode }) {
  const { isCollapsed, setIsCollapsed } = useSidebarState("student");
  const pathname = usePathname();
  const router = useRouter();
  const { user, role } = useAuth();
  const { enrollmentReady, courseId, teacherId, assignments, submissions, dataReady, warmLists } =
    useStudentPortal();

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

  // Warm the student workspace after auth, including Study for students with no class.
  const canIdlePrefetch = Boolean(
    process.env.NEXT_PUBLIC_PORTAL_FRONTLOADING === "on" &&
    user?.uid &&
    role === "student" &&
    enrollmentReady &&
    !isFullScreen &&
    !isOnboarding,
  );
  useIdlePrefetch(canIdlePrefetch, () => {
    const uid = user?.uid;
    if (!uid) return;
    warmLists();
    prefetchOnce(portalKey("study-progress", uid, "warm"), () => loadStudentStudyProgress(uid));
    prefetchOnce(portalKey("student", uid, "route", "study"), () => {
      router.prefetch("/student/study");
    });
    if (dataReady && courseId) {
      prefetchOnce(
        portalKey("student", uid, "warm-grade-details", courseId, teacherId),
        async () => {
          const { loadStudentGradeDetails, missingStudentGradeAssignments } =
            await import("@/lib/student-grade-details");
          const missing = missingStudentGradeAssignments(assignments, submissions);
          if (auth.currentUser?.uid === uid && missing.length > 0 && missing.length <= 12) {
            await loadStudentGradeDetails(uid, courseId, teacherId, missing);
          }
        },
      );
    }
  }, [user?.uid, router, courseId, teacherId, dataReady]);

  return (
    <TopBarSlotProvider>
      {!isFullScreen && (
        <a
          href="#student-main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-background focus:px-4 focus:py-3 focus:ring-2 focus:ring-ring"
        >
          Skip to content
        </a>
      )}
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
                <div
                  id="student-main"
                  tabIndex={-1}
                  className="mx-auto w-full max-w-7xl scroll-mt-16 px-4 pb-24 pt-2 outline-none sm:px-6 md:pt-6 lg:px-8"
                >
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
