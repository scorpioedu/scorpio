"use client";

import { useEffect, useState } from "react";
import {
  cancelSignup,
  joinClassInstead,
  resendEmailCode,
  startSession,
  verifyEmailCode,
} from "@/lib/firebase";
import { isPersonalMail } from "@/lib/personal-mail";
import { Input } from "@/components/ui/input";
import { OTPInput, type OTPStatus } from "@/components/motion/otp-input";
import { Button } from "@/components/ui/button";
import { LineLoader } from "@/components/ui/line-loader";
import { errorMessage } from "@/lib/error-utils";

type Role = "teacher" | "student";

/**
 * The required last step of sign-up: the 6-digit code emailed to the new account. A student on a
 * school address can join with a class code instead, since some schools block outside mail.
 */
export function VerifyEmailStep({
  email,
  resendInSeconds,
  role,
  onVerified,
  onStartOver,
}: {
  email: string;
  resendInSeconds: number;
  role?: Role;
  /** `joinedClass`: the student joined a class here with its code. */
  onVerified: (role: Role, joinedClass?: boolean) => void;
  onStartOver: () => void;
}) {
  const offerClassCode = role === "student" && !isPersonalMail(email);
  const [classOpen, setClassOpen] = useState(false);
  const [classCode, setClassCode] = useState("");
  const [joined, setJoined] = useState(false);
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

  const finish = async (role: Role, joinedClass?: boolean) => {
    setStatus("success");
    await startSession();
    onVerified(role, joinedClass);
  };

  const joinClass = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!classCode.trim()) return setError("Enter your class code.");
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await joinClassInstead(classCode.trim());
      if (result.status === "registered") {
        setJoined(true);
        return await finish(result.role, true);
      }
      setNotice("Class code saved. Enter the code from your email to finish.");
    } catch (err) {
      const message = errorMessage(err);
      // The server's wording is for the sign-up form ("clear the field and join from Home later").
      setError(
        message?.startsWith("That class code")
          ? "That class code doesn't match a class. Check it with your teacher."
          : message || "Couldn't join the class. Try again.",
      );
    }
    setBusy(false);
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
        {role === "teacher" &&
          " This code expires in 10 minutes. Your teacher access code is for the previous step."}
      </p>
      <OTPInput
        key={round}
        aria-label="Verification code"
        autoFocus
        value={otp}
        status={status}
        disabled={busy && status !== "success"}
        successMessage={joined ? "Joined. Opening Scorpio…" : "Verified. Opening Scorpio…"}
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
      {offerClassCode &&
        (classOpen ? (
          <form onSubmit={joinClass} className="mt-5 flex flex-col gap-2">
            <label htmlFor="join-class-code" className="text-sm text-muted-foreground">
              Some schools block email from outside senders. Enter the class code from your teacher
              to join without the email code.
            </label>
            <div className="flex gap-2">
              <Input
                id="join-class-code"
                placeholder="e.g. CLASS123"
                autoComplete="off"
                autoCapitalize="characters"
                value={classCode}
                onChange={(e) => setClassCode(e.target.value)}
                disabled={busy}
                autoFocus
              />
              <Button type="submit" disabled={busy || !classCode.trim()}>
                Join class
              </Button>
            </div>
          </form>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            School email not getting through?{" "}
            <Button
              type="button"
              variant="link"
              className="h-auto p-0"
              onClick={() => setClassOpen(true)}
              disabled={busy}
            >
              Join with a class code
            </Button>
          </p>
        ))}
    </div>
  );
}
