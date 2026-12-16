"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { inviteAuthPath, STUDY_HOME, studyNextPath } from "@/lib/onboarding-links";
import { register, startSession, type SignupResult } from "@/lib/firebase";
import { VerifyEmailStep } from "@/components/auth/verify-email-step";
import { InviteCelebration } from "@/components/invite-celebration";
import { AuthSplit } from "@/components/landing/auth-split";
import { LineLoader } from "@/components/ui/line-loader";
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
import { InfoIcon as AnimatedInfo } from "@animateicons/react/lucide/info-icon";
import { PresentationIcon as AnimatedPresentation } from "@animateicons/react/lucide/presentation-icon";
import { motion } from "framer-motion";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { errorCode } from "@/lib/error-utils";
import {
  FieldError,
  type Field,
  fieldProblem,
  PasswordStrength,
  useLeftFields,
} from "@/components/auth/field-check";

export default function SignupPage() {
  return (
    <Suspense fallback={<SignupShell />}>
      <SignupForm />
    </Suspense>
  );
}

/** Shown until `useSearchParams` resolves: the real heading, with the form's room held. */
function SignupShell() {
  return (
    <AuthSplit side="left" wide>
      <h1 className="font-semibold text-4xl tracking-tight">Join Scorpio.</h1>
      <p className="mt-2 mb-8 text-sm text-muted-foreground">Create your account to get started.</p>
      <LineLoader className="min-h-[420px]" />
    </AuthSplit>
  );
}

function SignupForm() {
  const params = useSearchParams();
  const teacherInvite = params.get("teacherInvite") || "";
  const classInvite = params.get("classCode") || "";
  const studyNext = studyNextPath(params.get("next"));
  const signInPath = teacherInvite
    ? inviteAuthPath("login", "network", teacherInvite)
    : classInvite
      ? inviteAuthPath("login", "class", classInvite)
      : studyNext
        ? `/login?next=${encodeURIComponent(studyNext)}`
        : "/login";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showAccessCode, setShowAccessCode] = useState(false);
  const [accessCode, setAccessCode] = useState(teacherInvite);
  const [classCode, setClassCode] = useState(classInvite);
  // Teacher sign-up needs an access code. Without one in the link, the Teacher tab first explains
  // how to get one instead of showing a form nobody can finish.
  const [hasTeacherCode, setHasTeacherCode] = useState(
    !!teacherInvite || params.get("role") === "teacher",
  );
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  // Set once the code is on its way: the form gives place to the code step.
  const [sent, setSent] = useState<Extract<SignupResult, { status: "sent" }> | null>(null);

  // A student who joined no class has nothing on Home yet, so they start in Study (or the Study
  // page a link asked for). Hard navigation ensures middleware sees the new __session cookie.
  const enter = (role: "teacher" | "student", joinedClass = !!classCode.trim()) => {
    window.location.assign(
      role === "teacher" ? "/teacher" : (studyNext ?? (joinedClass ? "/student" : STUDY_HOME)),
    );
  };

  const { left, leave, leaveAll } = useLeftFields();
  const values = { name, email, password };
  // A field shows its problem once it has been left, and stops the moment it is fixed.
  const problem = (field: Field) => (left.has(field) ? fieldProblem(field, values[field]) : "");

  const handleSignup = async (role: "teacher" | "student") => {
    if ((["name", "email", "password"] as const).some((f) => fieldProblem(f, values[f]))) {
      leaveAll();
      return;
    }

    // Validate teacher invite code server-side before creating the account
    if (role === "teacher") {
      if (!accessCode.trim()) {
        setError("A Teacher Invite Code is required");
        return;
      }
      setLoading(true);
      setError("");
      try {
        const validateRes = await fetch("/api/auth/teacher-code", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "validate", code: accessCode.trim() }),
        });

        // 1. Explicitly check for non-2xx HTTP responses
        if (!validateRes.ok) {
          // Attempt to parse JSON error message if the server provided one
          let serverErrorMsg = `Server error: ${validateRes.statusText}`;
          try {
            const errData = await validateRes.json();
            if (errData.error) serverErrorMsg = errData.error;
          } catch {
            // If it returns an HTML Error Page (common in Next.js 500s)
            serverErrorMsg = "Server encountered an error parsing your request. Please try again.";
          }
          setError(serverErrorMsg);
          setLoading(false);
          return;
        }

        const validateData = await validateRes.json();

        // 2. Safely check if the request was valid
        if (validateData.valid === false) {
          const messages: Record<string, string> = {
            "Code already used": "This invite code has already been used.",
            "Code expired": "This invite code has expired.",
            "Invalid code": "Invalid Teacher Invite Code. Please check for typos.",
          };
          setError(
            messages[validateData.reason] ?? validateData.reason ?? "Invalid Teacher Invite Code.",
          );
          setLoading(false);
          return;
        }
      } catch (err: unknown) {
        // 3. Catch actual network failures (e.g. ERR_CONNECTION_REFUSED)
        console.error("Invite code verification failed:", err);
        setError(
          "Network error: Could not reach the verification server. Please ensure your connection is stable.",
        );
        setLoading(false);
        return;
      }
    } else {
      setLoading(true);
      setError("");
    }

    try {
      const result = await register(
        email.trim(),
        password,
        role,
        name.trim(),
        (role === "teacher" ? accessCode : classCode).trim(),
      );
      if (result.status === "sent") return setSent(result);
      await startSession();
      enter(result.role);
    } catch (err: unknown) {
      console.error(err);
      if (errorCode(err) === "auth/email-already-in-use") {
        setError("Email is already in use");
      } else if (errorCode(err) === "auth/weak-password") {
        setError("Password should be at least 6 characters");
      } else {
        setError(
          err instanceof Error ? err.message : "Failed to create account. Please try again.",
        );
      }
    } finally {
      setLoading(false);
    }
  };

  if (sent)
    return (
      <AuthSplit side="left" wide>
        <VerifyEmailStep {...sent} onVerified={enter} onStartOver={() => setSent(null)} />
      </AuthSplit>
    );

  return (
    <AuthSplit side="left" wide>
      {teacherInvite && <InviteCelebration kind="network" code={teacherInvite} />}
      <motion.div
        initial={{ y: 12, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5 }}
      >
        <h1 className="font-semibold text-4xl tracking-tight">Join Scorpio.</h1>
        <p className="mt-2 mb-8 text-sm text-muted-foreground">
          Create your account to get started.
        </p>
        <div>
          <TooltipProvider>
            <Tabs
              defaultValue={
                teacherInvite || params.get("role") === "teacher" ? "teacher" : "student"
              }
              className="w-full"
              onValueChange={() => setError("")}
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
                    if (!loading) handleSignup("student");
                  }}
                >
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 }}
                    className="space-y-2"
                  >
                    <Label htmlFor="student-name">Full Name</Label>
                    <Input
                      id="student-name"
                      onBlur={() => leave("name")}
                      aria-invalid={!!problem("name") || undefined}
                      aria-describedby={problem("name") ? "student-name-error" : undefined}
                      placeholder="John Doe"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      aria-label="Full Name"
                      required
                    />
                    <FieldError id="student-name-error" message={problem("name")} />
                  </motion.div>
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.15 }}
                    className="space-y-2"
                  >
                    <Label htmlFor="student-email">Email</Label>
                    <Input
                      id="student-email"
                      onBlur={() => leave("email")}
                      aria-invalid={!!problem("email") || undefined}
                      aria-describedby={problem("email") ? "student-email-error" : undefined}
                      type="email"
                      placeholder="student@school.edu"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      aria-label="Email"
                      required
                    />
                    <FieldError id="student-email-error" message={problem("email")} />
                  </motion.div>
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 }}
                    className="space-y-2"
                  >
                    <Label htmlFor="student-password">Password</Label>
                    <div className="relative">
                      <Input
                        id="student-password"
                        onBlur={() => leave("password")}
                        aria-invalid={!!problem("password") || undefined}
                        aria-describedby={
                          problem("password") ? "student-password-error" : undefined
                        }
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="pr-10"
                        aria-label="Password"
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
                    <FieldError id="student-password-error" message={problem("password")} />
                    <PasswordStrength password={password} />
                  </motion.div>
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.25 }}
                    className="space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <Label htmlFor="student-code">Class Code (Optional)</Label>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <ClickIcon
                            icon={AnimatedInfo}
                            className="h-3 w-3 text-muted-foreground cursor-help"
                          />
                        </TooltipTrigger>
                        <TooltipContent>
                          <p className="text-xs">
                            Ask your teacher for a code to join their class.
                          </p>
                        </TooltipContent>
                      </Tooltip>
                    </div>
                    <Input
                      id="student-code"
                      placeholder="e.g. CLASS123"
                      value={classCode}
                      onChange={(e) => setClassCode(e.target.value)}
                      aria-label="Class Code"
                    />
                  </motion.div>
                  {error && (
                    <motion.p
                      role="alert"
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
                      disabled={loading}
                      state={busyState(loading)}
                      loadingText="Creating account…"
                    >
                      Sign up as Student
                    </StatefulButton>
                    <p className="mt-3 text-center text-xs text-muted-foreground">
                      A teacher?{" "}
                      <Link
                        href="/request-access"
                        className="font-medium text-primary hover:underline"
                      >
                        Request teacher access
                      </Link>{" "}
                      instead. A student account can&apos;t be changed to a teacher one later.
                    </p>
                  </motion.div>
                </motion.form>
              </TabsContent>

              <TabsContent value="teacher" className="mt-4">
                {!hasTeacherCode ? (
                  <motion.div
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.3 }}
                    className="rounded-xl border border-border p-5"
                  >
                    <h2 className="text-base font-semibold">Teachers need an access code</h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                      Scorpio is free for teachers. Request access and we&apos;ll email you a code
                      within 1–2 business days.
                    </p>
                    <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
                      <Button asChild className="sm:flex-1">
                        <Link href="/request-access">Request access</Link>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="sm:flex-1"
                        onClick={() => setHasTeacherCode(true)}
                      >
                        I have a code
                      </Button>
                    </div>
                  </motion.div>
                ) : (
                  <motion.form
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.3 }}
                    className="space-y-4"
                    noValidate
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!loading) handleSignup("teacher");
                    }}
                  >
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.1 }}
                      className="space-y-2"
                    >
                      <Label htmlFor="teacher-name">Full Name</Label>
                      <Input
                        id="teacher-name"
                        onBlur={() => leave("name")}
                        aria-invalid={!!problem("name") || undefined}
                        aria-describedby={problem("name") ? "teacher-name-error" : undefined}
                        placeholder="Alex Rivera"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        aria-label="Full Name"
                        required
                      />
                      <FieldError id="teacher-name-error" message={problem("name")} />
                    </motion.div>
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.15 }}
                      className="space-y-2"
                    >
                      <Label htmlFor="teacher-email">Email</Label>
                      <Input
                        id="teacher-email"
                        onBlur={() => leave("email")}
                        aria-invalid={!!problem("email") || undefined}
                        aria-describedby={problem("email") ? "teacher-email-error" : undefined}
                        type="email"
                        placeholder="teacher@school.edu"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        aria-label="Email"
                        required
                      />
                      <FieldError id="teacher-email-error" message={problem("email")} />
                    </motion.div>
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.2 }}
                      className="space-y-2"
                    >
                      <Label htmlFor="teacher-password">Password</Label>
                      <div className="relative">
                        <Input
                          id="teacher-password"
                          onBlur={() => leave("password")}
                          aria-invalid={!!problem("password") || undefined}
                          aria-describedby={
                            problem("password") ? "teacher-password-error" : undefined
                          }
                          type={showPassword ? "text" : "password"}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="pr-10"
                          aria-label="Password"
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
                      <FieldError id="teacher-password-error" message={problem("password")} />
                      <PasswordStrength password={password} />
                    </motion.div>
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.25 }}
                      className="space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Label htmlFor="teacher-code">Access Code</Label>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <ClickIcon
                                icon={AnimatedInfo}
                                className="h-3 w-3 text-muted-foreground cursor-help"
                              />
                            </TooltipTrigger>
                            <TooltipContent>
                              <p className="text-xs">
                                Enter the invite code sent to you. Don&apos;t have one? Request
                                access below.
                              </p>
                            </TooltipContent>
                          </Tooltip>
                        </div>
                        <Link
                          href="/request-access"
                          className="text-[11px] text-primary hover:underline font-medium shrink-0"
                        >
                          Request a code →
                        </Link>
                      </div>
                      <div className="relative">
                        <Input
                          id="teacher-code"
                          type={showAccessCode ? "text" : "password"}
                          placeholder="Required for teacher accounts"
                          value={accessCode}
                          onChange={(e) => setAccessCode(e.target.value)}
                          className="pr-10"
                          aria-label="Teacher Access Code"
                          required
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => setShowAccessCode(!showAccessCode)}
                          className="absolute inset-y-0 right-0 text-muted-foreground"
                          aria-label={showAccessCode ? "Hide access code" : "Show access code"}
                        >
                          {showAccessCode ? (
                            <ClickIcon icon={AnimatedEyeOff} className="h-4 w-4" />
                          ) : (
                            <ClickIcon icon={AnimatedEye} className="h-4 w-4" />
                          )}
                        </Button>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Don&apos;t have a code?{" "}
                        <Link
                          href="/request-access"
                          className="text-primary hover:underline font-medium"
                        >
                          Request teacher access
                        </Link>{" "}
                        and we&apos;ll email one within 1–2 business days.
                      </p>
                    </motion.div>
                    {error && (
                      <motion.p
                        role="alert"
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
                        disabled={loading}
                        state={busyState(loading)}
                        loadingText="Creating account…"
                      >
                        Sign up as Teacher
                      </StatefulButton>
                    </motion.div>
                  </motion.form>
                )}
              </TabsContent>
            </Tabs>
          </TooltipProvider>

          <div className="mt-4 text-center text-sm">
            Already have an account?{" "}
            <Link href={signInPath} className="text-primary hover:underline">
              Sign in
            </Link>
          </div>
        </div>
      </motion.div>
    </AuthSplit>
  );
}
