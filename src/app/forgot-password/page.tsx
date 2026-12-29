"use client";

import { FormSkeleton } from "@/components/auth/form-skeleton";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { inviteAuthPath, studyNextPath } from "@/lib/onboarding-links";
import { resetPassword } from "@/lib/firebase";
import { AccountHeading, AuthSplit } from "@/components/landing/auth-split";
import { Button } from "@/components/ui/button";
import { busyState, StatefulButton } from "@/components/ui/stateful-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { errorCode } from "@/lib/error-utils";

export default function ForgotPasswordPage() {
  return (
    <AuthSplit>
      <Suspense fallback={<ForgotPasswordShell />}>
        <ForgotPasswordForm />
      </Suspense>
    </AuthSplit>
  );
}

function ForgotPasswordShell() {
  return (
    <>
      <ResetHeading />
      <FormSkeleton fields={1} label="Loading password reset form…" />
    </>
  );
}

function ForgotPasswordForm() {
  const params = useSearchParams();
  const teacherInvite = params.get("teacherInvite") || "";
  const classCode = params.get("classCode") || "";
  const studyNext = studyNextPath(params.get("next"));
  const loginPath = teacherInvite
    ? inviteAuthPath("login", "network", teacherInvite)
    : classCode
      ? inviteAuthPath("login", "class", classCode)
      : studyNext
        ? `/login?next=${encodeURIComponent(studyNext)}`
        : "/login";
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Please enter your email address.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      await resetPassword(trimmedEmail);
      setEmail(trimmedEmail);
      setSuccess(true);
    } catch (err: unknown) {
      console.error("Reset password error:", err);
      if (errorCode(err) === "auth/user-not-found") {
        setError("No account found with this email address.");
      } else if (errorCode(err) === "auth/invalid-email") {
        setError("Please enter a valid email address.");
      } else {
        setError("An error occurred. Please try again later.");
      }
    } finally {
      setLoading(false);
    }
  };

  return success ? (
    <>
      <div role="status">
        <CheckCircle2 aria-hidden="true" className="mb-5 size-9 text-primary" />
        <AccountHeading>Check your email.</AccountHeading>
        <p className="text-sm leading-relaxed text-muted-foreground">
          We sent a reset link to{" "}
          <strong className="break-all font-medium text-foreground">{email}</strong>.
        </p>
      </div>
      <div className="mt-6 grid gap-3">
        <Button asChild className="h-10">
          <Link href={loginPath}>Back to sign in</Link>
        </Button>
        <Button type="button" variant="outline" className="h-10" onClick={() => setSuccess(false)}>
          Try another email
        </Button>
      </div>
    </>
  ) : (
    <>
      <ResetHeading />
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="name@school.edu"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="h-10"
            disabled={loading}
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
          disabled={loading}
          state={busyState(loading)}
          loadingText="Sending link…"
        >
          Send reset link
        </StatefulButton>
      </form>
      <p className="mt-6 text-center text-sm">
        <Link href={loginPath} className="font-medium text-primary hover:underline">
          Back to sign in
        </Link>
      </p>
    </>
  );
}

function ResetHeading() {
  return (
    <AccountHeading description="Enter your email and we’ll send you a reset link.">
      Forgot password?
    </AccountHeading>
  );
}
