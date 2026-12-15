"use client";

import { ProtectedRoute } from "@/components/protected-route";
import { StudentSidebar, studentNavSections } from "@/components/student-sidebar";
import { AppTopBar } from "@/components/app-top-bar";
import { TopBarSlotProvider } from "@/components/top-bar-slot";
import dynamic from "next/dynamic";
import { useSidebarState } from "@/hooks/use-sidebar-state";
import { usePathname } from "next/navigation";
import { StudentAiProvider } from "@/contexts/student-ai-context";

// Client-only floating widget; keep it (and its chat dependencies) out of the layout's initial JS. (I-018)
const NavigationChatbot = dynamic(
  () => import("@/components/navigation-chatbot").then((m) => m.NavigationChatbot),
  { ssr: false },
);

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  const { isCollapsed, setIsCollapsed } = useSidebarState("student");
  const pathname = usePathname();

  const isAssignmentView = pathname?.includes("assignment-view");
  const isTutor = pathname?.includes("/student/tutor");
  const isBlend =
    pathname?.startsWith("/student/blend") ||
    pathname?.startsWith("/student/studio") ||
    pathname?.startsWith("/student/canvas");
  // A unit guide is a reader with its own contents sidebar, so the site sidebar steps aside.
  const isGuideReader = pathname?.startsWith("/student/courses/");
  const isFullScreen = isAssignmentView || isTutor || isBlend || isGuideReader;

  return (
    <ProtectedRoute allowedRole="student">
      <StudentAiProvider>
        <TopBarSlotProvider>
          <div
            data-student-shell
            className="flex h-dvh flex-col overflow-clip bg-background md:flex-row"
          >
            {!isFullScreen && (
              <StudentSidebar
                isCollapsed={isCollapsed}
                onToggle={() => setIsCollapsed(!isCollapsed)}
              />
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
      </StudentAiProvider>
    </ProtectedRoute>
  );
}
