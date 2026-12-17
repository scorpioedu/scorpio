"use client";

import { Suspense, useCallback, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  classInvitePath,
  inviteAuthPath,
  networkInvitePath,
  studyNextPath,
} from "@/lib/onboarding-links";
import { login } from "@/lib/firebase";
import { confettiOnArrival } from "@/lib/confetti";
import { FinishSignup } from "@/components/auth/finish-signup";
import { useAuth } from "@/contexts/auth-context";
import { AuthSplit } from "@/components/landing/auth-split";
import { Button } from "@/components/ui/button";
import { busyState, StatefulButton } from "@/components/ui/stateful-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import Link from "next/link";
import { ClickIcon } from "@/components/ui/click-icon";
import { EyeIcon as AnimatedEye } from "@animateicons/react/lucide/eye-icon";
import { EyeOffIcon as AnimatedEyeOff } from "@animateicons/react/lucide/eye-off-icon";
import { GraduationCapIcon as AnimatedGraduationCap } from "@animateicons/react/lucide/graduation-cap-icon";
import { PresentationIcon as AnimatedPresentation } from "@animateicons/react/lucide/presentation-icon";
import { motion } from "framer-motion";
import { Skeleton } from "@/components/ui/skeleton";
import { errorCode, errorMessage } from "@/lib/error-utils";

/** What to tell someone whose sign-in failed. Only a real credential failure blames the password. */
function loginErrorText(err: unknown): string {
  const code = errorCode(err);
  const message = errorMessage(err);
  if (code === "auth/too-many-requests" || message === "rate-limited")
    return "Too many sign-in attempts. Wait a few minutes, or reset your password.";
  if (code === "auth/network-request-failed")
    return "Can't reach Scorpio. Check your internet connection and try again.";
  if (code === "auth/user-disabled")
    return "This account has been turned off. Email rushil@scorpioedu.org for help.";
  if (code === "auth/invalid-email") return "That email address doesn't look right.";
  if (message === "Failed to create session") return "Session creation failed. Please try again.";
  return "Invalid email or password";
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginShell />}>
      <LoginForm />
    </Suspense>
  );
}

/**
 * Server-rendered placeholder shown until `useSearchParams` can resolve on the client.
 * It carries the real heading, so the LCP text is in the first HTML instead of a spinner. (I-020)
 */
function LoginShell() {
  return (
    <AuthSplit visual="tree">
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
        Sign in
      </p>
      <h1 className="mt-2 font-inter text-3xl font-bold tracking-tight sm:text-4xl">
        Welcome back.
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Sign in to Scorpio to pick up where you left off.
      </p>
      {/* min-h matches the real form so swapping it in does not shift the layout */}
      <div className="mt-7 min-h-[300px] space-y-4" aria-busy="true">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    </AuthSplit>
  );
}

function LoginForm() {
  const params = useSearchParams();
  const teacherInvite = params.get("teacherInvite") || "";
  const classCode = params.get("classCode") || "";
  const studyNext = studyNextPath(params.get("next"));
  const initialRole: "teacher" | "student" =
    teacherInvite || params.get("role") === "teacher" ? "teacher" : "student";
  const signUpPath = teacherInvite
    ? inviteAuthPath("signup", "network", teacherInvite)
    : classCode
      ? inviteAuthPath("signup", "class", classCode)
      : studyNext
        ? `/signup?next=${encodeURIComponent(studyNext)}`
        : "/signup";
  const forgotParams = new URLSearchParams();
  if (teacherInvite) forgotParams.set("teacherInvite", teacherInvite);
  if (classCode) forgotParams.set("classCode", classCode);
  if (studyNext) forgotParams.set("next", studyNext);
  const forgotPasswordPath = forgotParams.size
    ? `/forgot-password?${forgotParams.toString()}`
    : "/forgot-password";
  const { user, role, loading: authLoading } = useAuth();
  const [activeRole, setActiveRole] = useState<"teacher" | "student">(initialRole);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const finishSignup = useCallback(
    (joined: "teacher" | "student") => {
      window.location.href =
        joined === "teacher"
          ? teacherInvite
            ? networkInvitePath(teacherInvite)
            : "/teacher"
          : classCode
            ? classInvitePath(classCode)
            : (studyNext ?? "/student");
    },
    [teacherInvite, classCode, studyNext],
  );

  const handleLogin = async (loginRole: "teacher" | "student") => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Enter your email and password.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const userCredential = await login(trimmedEmail, password);
      const idToken = await userCredential.user.getIdToken();

      // Set session cookie
      const response = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken, role: loginRole }),
      });

      if (response.status === 429) throw new Error("rate-limited");
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to create session");
      }

      // Hard redirect is safer for ensuring middleware catches the new session
      const sessionData = await response.json();
      let target =
        sessionData.role === "teacher"
          ? teacherInvite
            ? networkInvitePath(teacherInvite)
            : "/teacher"
          : classCode
            ? classInvitePath(classCode)
            : (studyNext ?? "/student");
      // "Sign in and join" joins here. Anything the join can't settle on its own (a bad code, or
      // already being in another class) falls through to the invite page, which explains it.
      if (sessionData.role === "student" && classCode) {
        const joined = await fetch("/api/student/enrollment", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
          body: JSON.stringify({ action: "join", code: classCode }),
        }).catch(() => null);
        if (joined?.ok) {
          confettiOnArrival();
          target = "/student";
        }
      }
      window.location.assign(target);
    } catch (err: unknown) {
      console.error("[Login] Detailed Error:", err);
      const message = errorMessage(err);
      // The password was right but sign-up is unfinished: the "Finish signing up" step that
      // appears says what to do, so don't also claim the password was wrong.
      if (message === "Complete registration first") setError("");
      else setError(loginErrorText(err));
      setLoading(false);
    }
  };

  // Signed in with no profile: the sign-up code was never entered.
  if (user && role === null) {
    return (
      <AuthSplit visual="tree" activeRole={activeRole} step={2}>
        <FinishSignup signUpPath={signUpPath} onVerified={finishSignup} />
      </AuthSplit>
    );
  }

  const isTeacher = activeRole === "teacher";

  return (
    <AuthSplit visual="tree" activeRole={activeRole}>
      <motion.div
        initial={{ y: 10, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      >
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
          Sign in
        </p>
        <h1 className="mt-2 font-inter text-3xl font-bold tracking-tight sm:text-4xl">
          Welcome back.
        </h1>
        <p className="mt-2 mb-6 text-sm text-muted-foreground">
          Sign in to Scorpio to pick up where you left off.
        </p>

        {(classCode || teacherInvite) && (
          <div className="mb-5 flex items-center justify-between rounded-lg border border-border/70 bg-muted/40 px-3 py-2 text-xs">
            <span className="text-muted-foreground">
              {teacherInvite ? "Teacher network invite attached" : "Signing in to join class"}
            </span>
            <span className="font-mono font-medium text-foreground">
              {teacherInvite ? teacherInvite : classCode}
            </span>
          </div>
        )}

        <Tabs
          value={activeRole}
          className="w-full"
          onValueChange={(value) => {
            setActiveRole(value === "teacher" ? "teacher" : "student");
            setError("");
          }}
        >
          <TabsList className="grid h-10 w-full grid-cols-2">
            <TabsTrigger value="student" className="flex items-center gap-2 cursor-pointer">
              <ClickIcon icon={AnimatedGraduationCap} className="h-4 w-4" />
              Student
            </TabsTrigger>
            <TabsTrigger value="teacher" className="flex items-center gap-2 cursor-pointer">
              <ClickIcon icon={AnimatedPresentation} className="h-4 w-4" />
              Teacher
            </TabsTrigger>
          </TabsList>

          <form
            className="mt-5 space-y-4"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (!loading && !authLoading) handleLogin(activeRole);
            }}
          >
            <div className="space-y-2">
              <Label htmlFor={isTeacher ? "teacher-email" : "student-email"}>Email</Label>
              <Input
                id={isTeacher ? "teacher-email" : "student-email"}
                type="email"
                autoComplete="email"
                placeholder={isTeacher ? "teacher@school.edu" : "student@school.edu"}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-label={isTeacher ? "Teacher Email" : "Student Email"}
                className="h-10"
                required
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor={isTeacher ? "teacher-password" : "student-password"}>
                  Password
                </Label>
                <Link
                  href={forgotPasswordPath}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Input
                  id={isTeacher ? "teacher-password" : "student-password"}
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-10 pr-10"
                  aria-label={isTeacher ? "Teacher Password" : "Student Password"}
                  required
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 text-muted-foreground"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <ClickIcon icon={AnimatedEyeOff} className="h-4 w-4" />
                  ) : (
                    <ClickIcon icon={AnimatedEye} className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>

            {error && (
              <motion.p
                role="alert"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                className="rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive"
              >
                {error}
              </motion.p>
            )}

            <StatefulButton
              type="submit"
              className="h-10 w-full bg-primary text-primary-foreground hover:bg-primary/90"
              disabled={loading || authLoading}
              state={busyState(loading)}
              loadingText="Signing in…"
            >
              {authLoading
                ? "Preparing..."
                : isTeacher
                  ? "Sign in as Teacher"
                  : "Sign in as Student"}
            </StatefulButton>
          </form>
        </Tabs>

        <div className="mt-6 space-y-1.5 border-t border-border/60 pt-5 text-center text-sm text-muted-foreground">
          <p>
            Don&apos;t have an account?{" "}
            <Link href={signUpPath} className="font-medium text-primary hover:underline">
              Sign up
            </Link>
          </p>
          {isTeacher && (
            <p className="text-xs">
              Need a teacher access code?{" "}
              <Link href="/request-access" className="font-medium text-primary hover:underline">
                Request access
              </Link>
            </p>
          )}
        </div>
      </motion.div>
    </AuthSplit>
  );
}
