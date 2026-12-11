"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { logout, requestEmailCode, startSession, type SignupResult } from "@/lib/firebase";
import { VerifyEmailStep } from "@/components/auth/verify-email-step";
import { Button } from "@/components/ui/button";
import { LineLoader } from "@/components/ui/line-loader";
import { errorMessage } from "@/lib/error-utils";

type Role = "teacher" | "student";

/** Shown on the sign-in page to an account that signed in before entering its sign-up code. */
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
          <Button asChild>
            <Link href={signUpPath}>Go to sign up</Link>
          </Button>
          <Button variant="ghost" onClick={() => logout()}>
            Sign out
          </Button>
        </div>
      )}
    </div>
  );
}
