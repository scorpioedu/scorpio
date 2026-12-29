"use client";

import { AccountTabs, SecretInput } from "@/components/auth/account-form";
import { FormSkeleton } from "@/components/auth/form-skeleton";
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
import { AccountHeading, AuthSplit } from "@/components/landing/auth-split";
import { busyState, StatefulButton } from "@/components/ui/stateful-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Link from "next/link";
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
    <AuthSplit>
      <Suspense fallback={<LoginShell />}>
        <LoginForm />
      </Suspense>
    </AuthSplit>
  );
}

/**
 * Server-rendered placeholder shown until `useSearchParams` can resolve on the client.
 * It carries the real heading, so the LCP text is in the first HTML instead of a spinner. (I-020)
 */
function LoginShell() {
  return (
    <>
      <AccountHeading>Welcome back.</AccountHeading>
      <FormSkeleton fields={2} label="Loading sign in form…" />
    </>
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
    return <FinishSignup signUpPath={signUpPath} onVerified={finishSignup} />;
  }

  const isTeacher = activeRole === "teacher";

  return (
    <>
      <AccountHeading>Welcome back.</AccountHeading>

      {(classCode || teacherInvite) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs">
          <span className="text-muted-foreground">
            {teacherInvite ? "Teacher network invite attached" : "Signing in to join class"}
          </span>
          <span className="break-all font-mono font-medium">{teacherInvite || classCode}</span>
        </div>
      )}
      <AccountTabs
        role={activeRole}
        onChange={(role) => {
          setActiveRole(role);
          setError("");
        }}
      >
        <form
          className="space-y-5"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!loading && !authLoading) handleLogin(activeRole);
          }}
        >
          <div className="space-y-2">
            <Label htmlFor={`${activeRole}-email`}>Email</Label>
            <Input
              id={`${activeRole}-email`}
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
              <Label htmlFor={`${activeRole}-password`}>Password</Label>
              <Link
                href={forgotPasswordPath}
                className="text-xs font-medium text-primary hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <SecretInput
              id={`${activeRole}-password`}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-label={isTeacher ? "Teacher Password" : "Student Password"}
              required
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <StatefulButton
            type="submit"
            className="h-10 w-full"
            disabled={loading || authLoading}
            state={busyState(loading)}
            loadingText="Signing in…"
          >
            {authLoading ? "Preparing…" : "Sign in"}
          </StatefulButton>
        </form>
      </AccountTabs>
      <div className="mt-6 space-y-2 text-center text-sm text-muted-foreground">
        <p>
          New to Scorpio?{" "}
          <Link href={signUpPath} className="font-medium text-primary hover:underline">
            Sign up
          </Link>
        </p>
        {isTeacher && (
          <p className="text-xs">
            Need a teacher code?{" "}
            <Link href="/request-access" className="font-medium text-primary hover:underline">
              Request access
            </Link>
          </p>
        )}
      </div>
    </>
  );
}
