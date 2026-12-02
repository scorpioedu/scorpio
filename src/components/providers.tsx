"use client";

import { AuthProvider } from "@/contexts/auth-context";
import { usePathname } from "next/navigation";
import { pathNeedsAuth } from "@/lib/auth-routes";
import { ThemeProvider } from "next-themes";
import { SpaceEffectsProvider } from "@/contexts/space-effects-context";
import { AppearanceProvider } from "@/contexts/appearance-context";
import { Toaster } from "@/components/ui/toaster";
import { RouteProgressBar } from "@/components/route-progress-bar";
import { Suspense, useEffect } from "react";
import { playArrivalConfetti } from "@/lib/confetti";
import { MotionConfig } from "framer-motion";
import { FeedbackWidget } from "@/components/feedback-widget";

export function Providers({ children }: Readonly<{ children: React.ReactNode }>) {
  const pathname = usePathname();
  const needsAuth = pathNeedsAuth(pathname);
  useEffect(() => playArrivalConfetti(), []);

  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
      <MotionConfig reducedMotion="user">
        <AppearanceProvider>
          <SpaceEffectsProvider>
            <Suspense fallback={null}>
              <RouteProgressBar />
            </Suspense>
            <AuthProvider needsAuth={needsAuth}>
              {children}
              {needsAuth && <FeedbackWidget />}
            </AuthProvider>
            <Toaster />
          </SpaceEffectsProvider>
        </AppearanceProvider>
      </MotionConfig>
    </ThemeProvider>
  );
}
