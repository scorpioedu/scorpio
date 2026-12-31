"use client";

import { AccountTabs, SecretInput } from "@/components/auth/account-form";
import { FormSkeleton } from "@/components/auth/form-skeleton";
import { Plus } from "lucide-react";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { FinishSignup } from "@/components/auth/finish-signup";
import { useAuth } from "@/contexts/auth-context";
import { accountNavigation, selectAccountTab, STUDY_HOME } from "@/lib/onboarding-links";
import { register, startSession, type SignupResult } from "@/lib/firebase";
import { VerifyEmailStep } from "@/components/auth/verify-email-step";
import { InviteCelebration } from "@/components/invite-celebration";
import { AccountHeading, AuthSplit } from "@/components/landing/auth-split";
import { Button } from "@/components/ui/button";
import { busyState, StatefulButton } from "@/components/ui/stateful-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Link from "next/link";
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
    <AuthSplit>
      <Suspense fallback={<SignupShell />}>
        <SignupForm />
      </Suspense>
    </AuthSplit>
  );
}

/** Shown until `useSearchParams` resolves: the real heading, with the form's room held. */
function SignupShell() {
  return (
    <>
      <AccountHeading>Join Scorpio.</AccountHeading>
      <FormSkeleton fields={3} label="Loading signup form…" />
    </>
  );
}

function SignupForm() {
  const { user, role: profileRole } = useAuth();
  const {
    role: activeRole,
    teacherInvite,
    classCode: classInvite,
    studyNext,
    chooseAccess,
    path,
  } = accountNavigation(useSearchParams());
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [accessCode, setAccessCode] = useState(teacherInvite);
  const [classCode, setClassCode] = useState(classInvite);
  const [showClassCode, setShowClassCode] = useState(!!classInvite);
  // Teacher sign-up needs an access code. Without one in the link, the Teacher tab first explains
  // how to get one instead of showing a form nobody can finish.
  const hasTeacherCode = !!teacherInvite || (activeRole === "teacher" && !chooseAccess);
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
            "Code already used":
              "This access code has already been used. Sign in if you created an account.",
            "Code expired": "This access code has expired. Request a new code above.",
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
      <>
        <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
          Email verification
        </p>
        <VerifyEmailStep {...sent} onVerified={enter} onStartOver={() => setSent(null)} />
      </>
    );

  // Firebase restores an interrupted account on reload. Reuse the server's pending details
  // and existing code, never the role or invite in the URL. Wait for register() on a fresh signup.
  if (user && profileRole === null && !loading && !error)
    return <FinishSignup key={user.uid} signUpPath={path("signup")} onVerified={enter} />;

  const isTeacher = activeRole === "teacher";

  return (
    <>
      {isTeacher && teacherInvite && <InviteCelebration kind="network" code={teacherInvite} />}
      <AccountHeading>Join Scorpio.</AccountHeading>
      <AccountTabs
        role={activeRole}
        onChange={(role) => {
          selectAccountTab(role, !teacherInvite && !accessCode);
          setError("");
        }}
      >
        {isTeacher && !hasTeacherCode ? (
          <div>
            <h2 className="font-semibold">Teacher access</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Request a free teacher access code. We review requests within 1–2 business days.
            </p>
            <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
              <Button asChild className="h-10 w-full">
                <Link href="/request-access">Request access</Link>
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-10 w-full"
                onClick={() => selectAccountTab("teacher")}
              >
                I have a code
              </Button>
            </div>
          </div>
        ) : (
          <form
            className="space-y-4"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              if (!loading) handleSignup(activeRole);
            }}
          >
            <div className="space-y-2">
              <Label htmlFor={`${activeRole}-name`}>Full name</Label>
              <Input
                id={`${activeRole}-name`}
                autoComplete="name"
                onBlur={() => leave("name")}
                aria-invalid={!!problem("name") || undefined}
                aria-describedby={problem("name") ? "name-error" : undefined}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-10"
                required
              />
              <FieldError id="name-error" message={problem("name")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${activeRole}-email`}>Email</Label>
              <Input
                id={`${activeRole}-email`}
                autoComplete="email"
                onBlur={() => leave("email")}
                aria-invalid={!!problem("email") || undefined}
                aria-describedby={problem("email") ? "email-error" : undefined}
                type="email"
                placeholder={isTeacher ? "teacher@school.edu" : "student@school.edu"}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-10"
                required
              />
              <FieldError id="email-error" message={problem("email")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${activeRole}-password`}>Password</Label>
              <SecretInput
                id={`${activeRole}-password`}
                autoComplete="new-password"
                onBlur={() => leave("password")}
                aria-invalid={!!problem("password") || undefined}
                aria-describedby={problem("password") ? "password-error" : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <FieldError id="password-error" message={problem("password")} />
              <PasswordStrength password={password} />
            </div>
            {isTeacher ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="teacher-code">Access code</Label>
                  <Link
                    href="/request-access"
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Request a code
                  </Link>
                </div>
                <SecretInput
                  aria-describedby="teacher-code-help"
                  secret="access code"
                  id="teacher-code"
                  aria-label="Teacher Access Code"
                  autoComplete="off"
                  className="font-mono"
                  value={accessCode}
                  onChange={(e) => setAccessCode(e.target.value)}
                  required
                />
                <p id="teacher-code-help" className="text-xs leading-relaxed text-muted-foreground">
                  Use the access code from your invitation. Next, we’ll email you a separate 6-digit
                  code to verify your address.
                </p>
              </div>
            ) : showClassCode ? (
              <div className="space-y-2">
                <Label htmlFor="student-code">
                  Class code <span className="font-normal text-muted-foreground">(optional)</span>
                </Label>
                <Input
                  id="student-code"
                  autoFocus={!classInvite}
                  placeholder="Code from your teacher"
                  value={classCode}
                  onChange={(e) => setClassCode(e.target.value)}
                  aria-label="Class Code"
                  className="h-10"
                />
              </div>
            ) : (
              <Button
                type="button"
                variant="link"
                className="h-auto px-0 py-1"
                onClick={() => setShowClassCode(true)}
              >
                <Plus size={15} aria-hidden="true" /> Add class code
              </Button>
            )}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <StatefulButton
              type="submit"
              className="h-10 w-full"
              disabled={loading}
              state={busyState(loading)}
              loadingText="Creating account…"
            >
              {isTeacher ? "Create teacher account" : "Create student account"}
            </StatefulButton>
            {!isTeacher && (
              <p className="text-center text-xs leading-relaxed text-muted-foreground">
                Student accounts can’t switch to teacher accounts.{" "}
                <button
                  type="button"
                  className="font-medium text-primary hover:underline"
                  onClick={() => {
                    selectAccountTab("teacher", !teacherInvite && !accessCode);
                    setError("");
                  }}
                >
                  Sign up as a teacher
                </button>
              </p>
            )}
          </form>
        )}
      </AccountTabs>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href={path("login")} className="font-medium text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
