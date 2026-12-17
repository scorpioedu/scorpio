"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { inviteAuthPath, studyNextPath } from "@/lib/onboarding-links";
import { resetPassword } from "@/lib/firebase";
import { AuthSplit } from "@/components/landing/auth-split";
import { Button } from "@/components/ui/button";
import { WaveReveal } from "@/components/motion/wave-reveal";
import { busyState, StatefulButton } from "@/components/ui/stateful-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { SendIcon as AnimatedSend } from "@animateicons/react/lucide/send-icon";
import { motion } from "framer-motion";
import { errorCode } from "@/lib/error-utils";

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={<ForgotPasswordShell />}>
      <ForgotPasswordForm />
    </Suspense>
  );
}

function ForgotPasswordShell() {
  return (
    <AuthSplit>
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
        Password reset
      </p>
      <h1 className="mt-2 font-inter text-3xl font-bold tracking-tight sm:text-4xl">
        Reset password.
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Enter your email and we&apos;ll send you a link to set a new password.
      </p>
      <div className="mt-7 min-h-[180px] space-y-4" aria-busy="true">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    </AuthSplit>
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

  return (
    <AuthSplit>
      <motion.div
        initial={{ y: 10, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      >
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
          Password reset
        </p>
        <h1 className="mt-2 font-inter text-3xl font-bold tracking-tight sm:text-4xl">
          Forgot password?
        </h1>
        <p className="mt-2 mb-6 text-sm text-muted-foreground">
          Enter your email and we&apos;ll send you a link to set a new password.
        </p>

        {/* Sending turns the form into "Check your email" on a wave from the button. */}
        <WaveReveal
          revealed={success}
          className="-m-2 rounded-2xl"
          revealedContent={
            <div className="p-2">
              <div className="space-y-5 rounded-xl border border-border bg-muted/20 p-5">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-primary/20 bg-primary/10">
                    <CheckCircle2 className="h-5 w-5 text-primary" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-base font-semibold">Check your email</h2>
                    <p className="text-sm text-muted-foreground">
                      We&apos;ve sent a password reset link to{" "}
                      <span className="font-medium text-foreground">{email}</span>.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <Button
                    variant="outline"
                    className="h-10 sm:flex-1"
                    onClick={() => setSuccess(false)}
                  >
                    Try another email
                  </Button>
                  <Button asChild className="h-10 sm:flex-1">
                    <Link href={loginPath}>Return to sign in</Link>
                  </Button>
                </div>
              </div>
            </div>
          }
        >
          <div className="p-2">
            <form onSubmit={handleSubmit} className="space-y-4">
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
                disabled={loading}
                state={busyState(loading)}
                loadingText="Sending…"
                icon={<ClickIcon icon={AnimatedSend} className="size-4" />}
              >
                Send Reset Link
              </StatefulButton>
            </form>
          </div>
        </WaveReveal>

        <div className="mt-6 border-t border-border/60 pt-5 text-center text-sm text-muted-foreground">
          Remembered your password?{" "}
          <Link href={loginPath} className="font-medium text-primary hover:underline">
            Back to sign in
          </Link>
        </div>
      </motion.div>
    </AuthSplit>
  );
}
