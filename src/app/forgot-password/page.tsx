"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { inviteAuthPath, studyNextPath } from "@/lib/onboarding-links";
import { resetPassword } from "@/lib/firebase";
import { AuthPageNav } from "@/components/landing/auth-page-nav";
import { Button } from "@/components/ui/button";
import { WaveReveal } from "@/components/motion/wave-reveal";
import { busyState, StatefulButton } from "@/components/ui/stateful-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SpaceBackground } from "@/components/ui/space-background";
import { Logo } from "@/components/ui/logo";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { SendIcon as AnimatedSend } from "@animateicons/react/lucide/send-icon";
import { motion } from "framer-motion";
import { errorCode } from "@/lib/error-utils";

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ForgotPasswordForm />
    </Suspense>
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
    <div className="min-h-dvh flex items-center justify-center px-4 pt-20 pb-8 relative">
      <SpaceBackground />

      <AuthPageNav backToLogin />

      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-md relative z-10"
      >
        <Card className="bg-card">
          <CardHeader className="text-center pb-2">
            <div className="flex justify-center mb-6">
              <motion.div
                initial={{ rotate: -10, opacity: 0 }}
                animate={{ rotate: 0, opacity: 1 }}
                transition={{ delay: 0.2, type: "spring" }}
              >
                <Logo size={56} className="text-primary" />
              </motion.div>
            </div>
            <CardTitle className="text-2xl font-bold tracking-tight">Forgot Password?</CardTitle>
            <CardDescription className="text-balance px-4 mt-2">
              No problem! It happens to the best of us. Enter your email and we&apos;ll send you a
              link to reset it.
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-6">
            {/* Sending turns the form into "Check your email" on a wave from the button. */}
            <WaveReveal
              revealed={success}
              className="-m-2 rounded-2xl"
              revealedContent={
                <div className="p-2">
                  <div className="text-center py-6 space-y-6">
                    <div className="flex justify-center flex-col items-center gap-4">
                      <div className="h-16 w-16 bg-primary/10 rounded-full flex items-center justify-center border border-primary/20">
                        <CheckCircle2 className="h-8 w-8 text-primary" />
                      </div>
                      <div className="space-y-2">
                        <h3 className="text-xl font-semibold">Check your email</h3>
                        <p className="text-sm text-muted-foreground px-4">
                          We&apos;ve sent a password reset link to{" "}
                          <span className="font-medium text-foreground">{email}</span>. Click the
                          link in the email to set a new password.
                        </p>
                      </div>
                    </div>

                    <div className="pt-4 space-y-3">
                      <Button
                        variant="outline"
                        className="w-full h-11"
                        onClick={() => setSuccess(false)}
                      >
                        Try a different email
                      </Button>
                      <Button
                        asChild
                        variant="ghost"
                        className="w-full text-muted-foreground hover:text-foreground"
                      >
                        <Link href={loginPath} className="block">
                          Return to sign in
                        </Link>
                      </Button>
                    </div>
                  </div>
                </div>
              }
            >
              <div className="p-2">
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="email" className="text-sm font-medium ml-1">
                      Email Address
                    </Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="name@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      className="h-11"
                      disabled={loading}
                    />
                  </div>

                  {error && (
                    <motion.div
                      role="alert"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      className="p-3 bg-destructive/10 border border-destructive/20 text-destructive text-xs font-medium rounded-lg flex items-center gap-2"
                    >
                      <div className="h-1.5 w-1.5 rounded-full bg-destructive animate-pulse" />
                      {error}
                    </motion.div>
                  )}

                  <StatefulButton
                    type="submit"
                    className="w-full h-11 bg-primary text-primary-foreground hover:bg-primary/90"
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
          </CardContent>
        </Card>

        <p className="text-center mt-8 text-xs text-muted-foreground/60 tracking-wider font-medium">
          SCORPIO PLATFORM &copy; 2026
        </p>
      </motion.div>
    </div>
  );
}
