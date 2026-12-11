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
import { WhatsNew } from "@/components/teacher/whats-new";
import { SelectedClassProvider } from "@/contexts/selected-class-context";
import { TopBarSlotProvider } from "@/components/top-bar-slot";
import { usePathname } from "next/navigation";

// Client-only floating widget; keep it (and its chat dependencies) out of the layout's initial JS. (I-018)
const NavigationChatbot = dynamic(
  () => import("@/components/navigation-chatbot").then((m) => m.NavigationChatbot),
  { ssr: false },
);

export default function TeacherLayout({ children }: { children: React.ReactNode }) {
  const { isCollapsed, setIsCollapsed } = useSidebarState("teacher");
  // Get started (/teacher/welcome) is a focused setup flow: no sidebar, banner or help chat to wander
  // off into. The page has its own "Skip for now" and "Go to Home" exits.
  const pathname = usePathname();
  const onboarding = pathname?.startsWith("/teacher/welcome") ?? false;
  // Raise is full-screen like the student version: it has its own chat list and a way back.
  const fullScreen = pathname?.startsWith("/teacher/raise") ?? false;
  // A worksheet (/teacher/print) is the paper itself: nothing around it, and the page scrolls (and
  // prints) whole instead of inside the app's scrolling pane.
  if (pathname?.startsWith("/teacher/print"))
    return (
      <ProtectedRoute allowedRole="teacher">
        <SelectedClassProvider>{children}</SelectedClassProvider>
      </ProtectedRoute>
    );

  return (
    <ProtectedRoute allowedRole="teacher">
      <SelectedClassProvider>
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
              <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background/50">
                {/* The page scrolls here, under the sticky top bar. */}
                <div className="min-h-0 flex-1 overflow-y-auto">
                  {!onboarding && (
                    <AppTopBar
                      navSections={teacherNavSections}
                      isCollapsed={isCollapsed}
                      onToggle={() => setIsCollapsed(!isCollapsed)}
                    />
                  )}
                  {!onboarding && <DepartmentBanner />}
                  <div className="w-full px-4 pb-24 sm:px-6 md:px-8 md:pt-6">
                    <div className="max-w-7xl mx-auto">
                      {!onboarding && <WhatsNew />}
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
  );
}
