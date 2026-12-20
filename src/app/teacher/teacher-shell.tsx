"use client";

import { ProtectedRoute } from "@/components/protected-route";
import { TeacherSidebar, teacherNavSections } from "@/components/teacher-sidebar";
import { AppTopBar } from "@/components/app-top-bar";
import { SpaceBackground } from "@/components/ui/space-background";
import dynamic from "next/dynamic";
import { useSidebarState } from "@/hooks/use-sidebar-state";
import { PageTransition } from "@/components/page-transition";
import { DepartmentBanner } from "@/components/department-banner";
import { PilotWelcome } from "@/components/pilot-welcome";
import { SelectedClassProvider, useSelectedClass } from "@/contexts/selected-class-context";
import { TopBarSlotProvider } from "@/components/top-bar-slot";
import { usePathname, useRouter } from "next/navigation";
import { AuthSeedProvider, useAuth } from "@/contexts/auth-context";
import type { AuthSeed } from "@/lib/server-auth-seed";
import { prefetchOnce, useIdlePrefetch } from "@/hooks/use-idle-prefetch";
import { loadPublishedSets } from "@/lib/curriculum-client";
import { portalKey } from "@/lib/portal-cache";

// Client-only floating widget; keep it (and its chat dependencies) out of the layout's initial JS. (I-018)
const NavigationChatbot = dynamic(
  () => import("@/components/navigation-chatbot").then((m) => m.NavigationChatbot),
  { ssr: false },
);

function TeacherIdlePrefetch({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const { user } = useAuth();
  const { selected } = useSelectedClass({ mirror: false });
  const curriculumId = selected?.curriculumId ?? null;
  const uid = user?.uid ?? null;

  useIdlePrefetch(
    process.env.NEXT_PUBLIC_PORTAL_FRONTLOADING === "on" && enabled && !!uid,
    () => {
      prefetchOnce("teacher:routes:core", () => {
        router.prefetch("/teacher/assignments");
        router.prefetch("/teacher/courses");
        router.prefetch("/teacher/grades");
      });
      if (curriculumId) {
        prefetchOnce(portalKey("published-sets", curriculumId), () =>
          loadPublishedSets(curriculumId),
        );
      }
    },
    [uid, curriculumId, router],
  );

  return null;
}

export function TeacherShell({
  initialAuth,
  children,
}: {
  initialAuth: AuthSeed | null;
  children: React.ReactNode;
}) {
  const { isCollapsed, setIsCollapsed } = useSidebarState("teacher");
  // Get started (/teacher/welcome) is a focused setup flow: no sidebar, banner or help chat to wander
  // off into. The page has its own "Skip for now" and "Go to Home" exits.
  const pathname = usePathname();
  const onboarding = pathname?.startsWith("/teacher/welcome") ?? false;
  // Raise is full-screen like the student version: it has its own chat list and a way back.
  const fullScreen = pathname?.startsWith("/teacher/raise") ?? false;
  // A worksheet (/teacher/print) is the paper itself: nothing around it, and the page scrolls (and
  // prints) whole instead of inside the app's scrolling pane. It needs the client UID on mount
  // to restore the teacher's saved worksheet edits.
  if (pathname?.startsWith("/teacher/print"))
    return (
      <ProtectedRoute allowedRole="teacher">
        <SelectedClassProvider>{children}</SelectedClassProvider>
      </ProtectedRoute>
    );

  return (
    <AuthSeedProvider seed={onboarding || fullScreen ? null : initialAuth}>
      <ProtectedRoute allowedRole="teacher">
        <SelectedClassProvider>
          <TeacherIdlePrefetch enabled={!onboarding && !fullScreen} />
          <TopBarSlotProvider>
            <SpaceBackground />
            <div className="flex h-dvh flex-col md:flex-row">
              {!onboarding && !fullScreen && (
                <TeacherSidebar
                  isCollapsed={isCollapsed}
                  onToggle={() => setIsCollapsed(!isCollapsed)}
                  collapseInTopBar
                />
              )}
              {fullScreen ? (
                // The template's fade-in wrapper must fill the height too.
                <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background [&>.page-enter]:flex [&>.page-enter]:min-h-0 [&>.page-enter]:flex-1 [&>.page-enter]:flex-col">
                  {children}
                </main>
              ) : (
                <main className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background/50">
                  {/* The page scrolls here, under the sticky top bar. */}
                  <div className="relative min-h-0 flex-1 overflow-y-auto overflow-x-clip overscroll-contain">
                    {!onboarding && (
                      <AppTopBar
                        navSections={teacherNavSections}
                        isCollapsed={isCollapsed}
                        onToggle={() => setIsCollapsed(!isCollapsed)}
                      />
                    )}
                    {!onboarding && <DepartmentBanner />}
                    <div className="w-full px-4 pb-24 pt-2 sm:px-6 md:px-8 md:pt-6">
                      <div className="max-w-7xl mx-auto">
                        <PageTransition>{children}</PageTransition>
                      </div>
                    </div>
                  </div>
                </main>
              )}
              {!onboarding && !fullScreen && <NavigationChatbot userRole="teacher" />}
              {!onboarding && <PilotWelcome />}
            </div>
          </TopBarSlotProvider>
        </SelectedClassProvider>
      </ProtectedRoute>
    </AuthSeedProvider>
  );
}
