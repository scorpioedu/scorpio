"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  classInvitePath,
  inviteAuthPath,
  networkInvitePath,
  studyNextPath,
} from "@/lib/onboarding-links";
import { login, logout } from "@/lib/firebase";
import { useAuth } from "@/contexts/auth-context";
import { AuthSplit } from "@/components/landing/auth-split";
import { Button } from "@/components/ui/button";
import { busyState, StatefulButton } from "@/components/ui/stateful-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
    <AuthSplit>
      <h1 className="font-semibold text-4xl tracking-tight">Welcome back.</h1>
      <p className="mt-2 text-sm text-muted-foreground">Sign in to Scorpio</p>
      {/* min-h matches the real form so swapping it in does not shift the layout */}
      <div className="mt-8 min-h-[300px] space-y-4" aria-busy="true">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
      </div>
    </AuthSplit>
  );
}

function LoginForm() {
  const params = useSearchParams();
  const teacherInvite = params.get("teacherInvite") || "";
  const classCode = params.get("classCode") || "";
  const studyNext = studyNextPath(params.get("next"));
  const signUpPath = teacherInvite
    ? inviteAuthPath("signup", "network", teacherInvite)
    : classCode
      ? inviteAuthPath("signup", "class", classCode)
      : "/signup";
  const { user, role, loading: authLoading } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [recoveryRole, setRecoveryRole] = useState<"student" | "teacher">("student");
  const [recoveryAccessCode, setRecoveryAccessCode] = useState("");
  const [isRecovering] = useState(false);

  // An empty field falls back to the signed-in account's email.
  const recoveryEmailValue = recoveryEmail || user?.email || "";

  const handleLogin = async (role: "teacher" | "student") => {
    console.log(`[Login] Starting login for role: ${role}`);
    setLoading(true);
    setError("");

    try {
      console.log(`[Login] Attempting Firebase Auth sign-in...`);
      const userCredential = await login(email, password);
      console.log(`[Login] Firebase Auth success. Fetching ID token...`);
      const idToken = await userCredential.user.getIdToken();

      console.log(`[Login] ID Token received. Calling session API...`);
      // Set session cookie
      const response = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken, role }),
      });

      console.log(`[Login] Session API response status: ${response.status}`);
      if (response.status === 429) throw new Error("rate-limited");
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to create session");
      }

      console.log(`[Login] Redirecting to: ${role === "teacher" ? "/teacher" : "/student"}`);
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
        if (joined?.ok) target = "/student";
      }
      window.location.href = target;
    } catch (err: unknown) {
      console.error("[Login] Detailed Error:", err);
      const message = errorMessage(err);
      // The password was right but the profile is unfinished: the Account Recovery screen that
      // appears says what to do, so don't also claim the password was wrong.
      if (message === "Complete registration first") setError("");
      else setError(loginErrorText(err));
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    await logout();
  };

  const handleRecovery = async () => {
    if (!recoveryEmailValue) {
      setError("Please enter your email");
      return;
    }

    setError(
      "For account recovery, contact rushil@scorpioedu.org. Roles cannot be restored from this browser.",
    );
  };
  if (user && role === null) {
    return (
      <AuthSplit>
        <div>
          <h1 className="font-semibold text-3xl tracking-tight">Account recovery</h1>
          <p className="mt-2 mb-6 text-sm text-muted-foreground">
            Profile setup was interrupted. Complete it now to continue.
          </p>
          <div className="space-y-4">
            {error && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                className="p-3 bg-destructive/10 border border-destructive/20 text-destructive text-xs rounded-md mb-4"
              >
                {error}
              </motion.div>
            )}

            <div className="space-y-2">
              <Label htmlFor="rec-email" className="text-sm font-medium">
                Account Email
              </Label>
              <Input
                id="rec-email"
                type="email"
                placeholder="Enter your email"
                value={recoveryEmailValue}
                onChange={(e) => setRecoveryEmail(e.target.value)}
                disabled={loading}
              />
            </div>

            <div className="space-y-3">
              <Label className="text-sm font-medium">Account Role</Label>
              <Tabs
                defaultValue="student"
                onValueChange={(v) => setRecoveryRole(v as "student" | "teacher")}
                className="w-full"
              >
                <TabsList className="grid w-full grid-cols-2 bg-muted/30 p-1">
                  <TabsTrigger value="student" className="flex items-center gap-2 cursor-pointer">
                    <ClickIcon icon={AnimatedGraduationCap} className="h-4 w-4" />
                    Student
                  </TabsTrigger>
                  <TabsTrigger value="teacher" className="flex items-center gap-2 cursor-pointer">
                    <ClickIcon icon={AnimatedPresentation} className="h-4 w-4" />
                    Teacher
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>

            {recoveryRole === "teacher" && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-2 pt-2"
              >
                <Label htmlFor="rec-code" className="text-sm font-medium">
                  Teacher Access Code
                </Label>
                <Input
                  id="rec-code"
                  type="password"
                  placeholder="Enter required access code"
                  value={recoveryAccessCode}
                  onChange={(e) => setRecoveryAccessCode(e.target.value)}
                  disabled={loading}
                />
              </motion.div>
            )}

            <div className="pt-4 flex flex-col gap-3">
              <Button
                className="w-full h-11 bg-primary text-primary-foreground hover:bg-primary/90"
                onClick={handleRecovery}
                disabled={loading}
              >
                {loading && isRecovering ? "Setting up profile..." : "Finalize Profile"}
              </Button>
              <Button
                variant="ghost"
                className="w-full text-muted-foreground hover:text-foreground transition-colors py-2 h-auto"
                onClick={handleLogout}
                disabled={loading}
              >
                Sign Out & Start Over
              </Button>
            </div>
          </div>
        </div>
      </AuthSplit>
    );
  }

  return (
    <AuthSplit>
      <motion.div
        initial={{ y: 12, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5 }}
      >
        <div>
          <h1 className="font-semibold text-4xl tracking-tight">Welcome back.</h1>
          <p className="mt-2 mb-8 text-sm text-muted-foreground">
            Sign in to Scorpio to pick up where you left off.
          </p>
          <div>
            <Tabs
              defaultValue={
                teacherInvite || params.get("role") === "teacher" ? "teacher" : "student"
              }
              className="w-full"
            >
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="student" className="flex items-center gap-2 cursor-pointer">
                  <ClickIcon icon={AnimatedGraduationCap} className="h-4 w-4" />
                  Student
                </TabsTrigger>
                <TabsTrigger value="teacher" className="flex items-center gap-2 cursor-pointer">
                  <ClickIcon icon={AnimatedPresentation} className="h-4 w-4" />
                  Teacher
                </TabsTrigger>
              </TabsList>

              <TabsContent value="student" className="mt-4">
                <motion.form
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.3 }}
                  className="space-y-4"
                  noValidate
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!loading && !authLoading) handleLogin("student");
                  }}
                >
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 }}
                    className="space-y-2"
                  >
                    <Label htmlFor="student-email">Email</Label>
                    <Input
                      id="student-email"
                      type="email"
                      placeholder="student@school.edu"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      aria-label="Student Email"
                      required
                    />
                  </motion.div>
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 }}
                    className="space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <Label htmlFor="student-password">Password</Label>
                      <Link
                        href="/forgot-password"
                        className="text-xs text-primary hover:underline"
                      >
                        Forgot password?
                      </Link>
                    </div>
                    <div className="relative">
                      <Input
                        id="student-password"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="pr-10"
                        aria-label="Student Password"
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
                  </motion.div>
                  {error && (
                    <motion.p
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="text-sm font-medium text-destructive bg-destructive/10 p-2 rounded-md border border-destructive/20"
                    >
                      {error}
                    </motion.p>
                  )}
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.3 }}
                  >
                    <StatefulButton
                      type="submit"
                      className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
                      disabled={loading || authLoading}
                      state={busyState(loading)}
                      loadingText="Signing in…"
                    >
                      {authLoading ? "Preparing..." : "Sign in as Student"}
                    </StatefulButton>
                  </motion.div>
                </motion.form>
              </TabsContent>

              <TabsContent value="teacher" className="mt-4">
                <motion.form
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.3 }}
                  className="space-y-4"
                  noValidate
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!loading && !authLoading) handleLogin("teacher");
                  }}
                >
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 }}
                    className="space-y-2"
                  >
                    <Label htmlFor="teacher-email">Email</Label>
                    <Input
                      id="teacher-email"
                      type="email"
                      placeholder="teacher@school.edu"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      aria-label="Teacher Email"
                      required
                    />
                  </motion.div>
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 }}
                    className="space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <Label htmlFor="teacher-password">Password</Label>
                      <Link
                        href="/forgot-password"
                        className="text-xs text-primary hover:underline"
                      >
                        Forgot password?
                      </Link>
                    </div>
                    <div className="relative">
                      <Input
                        id="teacher-password"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="pr-10"
                        aria-label="Teacher Password"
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
                  </motion.div>
                  {error && (
                    <motion.p
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="text-sm font-medium text-destructive bg-destructive/10 p-2 rounded-md border border-destructive/20"
                    >
                      {error}
                    </motion.p>
                  )}
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.3 }}
                  >
                    <StatefulButton
                      type="submit"
                      className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
                      disabled={loading || authLoading}
                      state={busyState(loading)}
                      loadingText="Signing in…"
                    >
                      {authLoading ? "Preparing..." : "Sign in as Teacher"}
                    </StatefulButton>
                  </motion.div>
                </motion.form>
              </TabsContent>
            </Tabs>

            <div className="mt-4 text-center text-sm">
              Don&apos;t have an account?{" "}
              <Link href={signUpPath} className="text-primary hover:underline">
                Sign up
              </Link>
            </div>
          </div>
        </div>
      </motion.div>
    </AuthSplit>
  );
}
