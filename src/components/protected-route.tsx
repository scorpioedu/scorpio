"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/auth-context";
import { PortalLoading } from "@/components/portal-loading";

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRole?: "teacher" | "student";
}

export function ProtectedRoute({ children, allowedRole }: ProtectedRouteProps) {
  const { user, role, loading, seed } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading) {
      if (!user) {
        router.push("/login");
      } else if (allowedRole && role !== allowedRole) {
        if (role === "teacher") {
          router.push("/teacher");
        } else if (role === "student") {
          router.push("/student");
        } else {
          // If role is null (e.g. error or new user), redirect to login or home
          router.push("/login");
        }
      }
    }
  }, [user, role, loading, router, allowedRole]);

  // While Firebase client Auth is still resolving, render the portal shell immediately
  // if the server-verified session seed authorizes this route.
  if (loading && seed && (!allowedRole || seed.role === allowedRole)) {
    return <>{children}</>;
  }

  // If loading, only show the loader if we don't have enough data to render or redirect
  if (loading && (!user || (allowedRole && !role))) {
    return <PortalLoading portal={allowedRole ?? "student"} withShell />;
  }

  if (!user) {
    return null;
  }

  if (allowedRole && role !== allowedRole) {
    return null;
  }

  return <>{children}</>;
}
