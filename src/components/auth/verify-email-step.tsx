"use client";

import { useEffect, useState } from "react";
import { cancelSignup, resendEmailCode, startSession, verifyEmailCode } from "@/lib/firebase";
import { OTPInput, type OTPStatus } from "@/components/motion/otp-input";
import { Button } from "@/components/ui/button";
import { LineLoader } from "@/components/ui/line-loader";
import { errorMessage } from "@/lib/error-utils";

type Role = "teacher" | "student";

/** The required last step of sign-up: the 6-digit code emailed to the new account. */
export function VerifyEmailStep({
  email,
  resendInSeconds,
  onVerified,
  onStartOver,
}: {
  email: string;
  resendInSeconds: number;
  onVerified: (role: Role) => void;
  onStartOver: () => void;
}) {
  const [otp, setOtp] = useState("");
  const [status, setStatus] = useState<OTPStatus>("idle");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(resendInSeconds);
  // Remounting the boxes empties them and puts the cursor back in the first one.
  const [round, setRound] = useState(0);
  const clearBoxes = () => {
    setOtp("");
    setStatus("idle");
    setRound((n) => n + 1);
  };

  // A wrong code shakes, then clears: the boxes only check a code when they go from unfilled to full.
  useEffect(() => {
    if (status !== "error") return;
    const timer = setTimeout(clearBoxes, 900);
    return () => clearTimeout(timer);
  }, [status]);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const finish = async (role: Role) => {
    setStatus("success");
    await startSession();
    onVerified(role);
  };

  const verify = async (value: string) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await verifyEmailCode(value);
      if (result.status === "registered") await finish(result.role);
    } catch (err) {
      setStatus("error");
      setError(errorMessage(err) || "Couldn't check the code. Try again.");
      setBusy(false);
    }
  };

  const resend = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await resendEmailCode();
      if (result.status === "registered") return await finish(result.role);
      clearBoxes();
      setWait(result.resendInSeconds);
      setNotice("We sent a new code.");
    } catch (err) {
      setError(errorMessage(err) || "Couldn't send a new code. Try again.");
    }
    setBusy(false);
  };

  const startOver = async () => {
    setBusy(true);
    await cancelSignup().catch(() => {});
    onStartOver();
  };

  const checking = busy && status === "idle" && otp.length === 6;

  return (
    <div>
      <h1 className="font-semibold text-4xl tracking-tight">Check your email.</h1>
      <p className="mt-2 mb-8 text-sm text-muted-foreground">
        We sent a 6-digit code to{" "}
        <span className="font-medium text-foreground break-all">{email}</span>. It can take a
        minute, so check spam too.
      </p>
      <OTPInput
        key={round}
        aria-label="Verification code"
        autoFocus
        value={otp}
        status={status}
        disabled={busy && status !== "success"}
        successMessage="Verified. Opening Scorpio…"
        errorMessage={error}
        onChange={(value) => {
          setOtp(value);
          if (value) setError("");
        }}
        onComplete={verify}
      />
      <div className="mt-3 min-h-5 text-sm">
        {checking ? (
          <LineLoader
            size="sm"
            label="Checking your code…"
            className="flex-row justify-start gap-2"
          />
        ) : status !== "error" && error ? (
          <p className="text-destructive">{error}</p>
        ) : notice ? (
          <p role="status" className="text-muted-foreground">
            {notice}
          </p>
        ) : null}
      </div>
      <div className="mt-8 flex flex-wrap items-center gap-x-1 gap-y-2 border-t border-border/60 pt-5 text-sm text-muted-foreground">
        <span>Didn&apos;t get it?</span>
        <Button
          type="button"
          variant="link"
          className="h-auto p-0 tabular-nums"
          onClick={resend}
          disabled={busy || wait > 0}
        >
          {wait > 0 ? `Resend in ${wait}s` : "Resend code"}
        </Button>
        <span aria-hidden="true" className="mx-1.5 text-border">
          ·
        </span>
        <Button
          type="button"
          variant="link"
          className="h-auto p-0 text-muted-foreground hover:text-foreground"
          onClick={startOver}
          disabled={busy}
        >
          Use a different email
        </Button>
      </div>
    </div>
  );
}
