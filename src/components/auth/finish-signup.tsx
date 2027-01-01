"use client";

import { useEffect, useRef, useState } from "react";
import { logout, requestEmailCode, startSession, type SignupResult } from "@/lib/firebase";
import { VerifyEmailStep } from "@/components/auth/verify-email-step";
import { Button } from "@/components/ui/button";
import { LineLoader } from "@/components/ui/line-loader";
import { errorMessage } from "@/lib/error-utils";

type Role = "teacher" | "student";

/** Resume a signed-in account on either auth page if verification was interrupted. */
export function FinishSignup({
  signUpPath,
  onVerified,
}: {
  signUpPath: string;
  onVerified: (role: Role) => void;
}) {
  const [sent, setSent] = useState<Extract<SignupResult, { status: "sent" }> | null>(null);
  const [problem, setProblem] = useState("");
  const asked = useRef(false);
  const [leaving, setLeaving] = useState(false);

  async function leaveSignup(restart: boolean) {
    if (leaving) return;
    setLeaving(true);
    try {
      // Navigating before logout succeeds would resume this same failed signup.
      await logout();
      if (restart) window.location.assign(signUpPath);
    } catch {
      setProblem("Couldn’t sign out. Check your connection and try again.");
    } finally {
      setLeaving(false);
    }
  }

  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    requestEmailCode()
      .then(async (result) => {
        if (result.status === "sent") return setSent(result);
        await startSession();
        onVerified(result.role);
      })
      .catch((err) => setProblem(errorMessage(err) || "Couldn't send your code. Try again."));
  }, [onVerified]);

  if (sent)
    return (
      <VerifyEmailStep
        {...sent}
        onVerified={onVerified}
        onStartOver={() => window.location.assign(signUpPath)}
      />
    );

  return (
    <div>
      <h1 className="font-semibold text-3xl tracking-tight">Finish signing up</h1>
      {problem ? (
        <p role="status" className="mt-2 mb-6 text-sm text-muted-foreground">
          {problem}
        </p>
      ) : (
        <LineLoader
          size="sm"
          label="Sending your code…"
          className="mt-3 flex-row justify-start gap-2"
        />
      )}
      {problem && (
        <div className="flex flex-col gap-3">
          <Button disabled={leaving} onClick={() => leaveSignup(true)}>
            Go to sign up
          </Button>
          <Button variant="ghost" disabled={leaving} onClick={() => leaveSignup(false)}>
            Sign out
          </Button>
        </div>
      )}
    </div>
  );
}
