"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AccountHeading, AuthSplit } from "@/components/landing/auth-split";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { busyState, StatefulButton } from "@/components/ui/stateful-button";
import { classInvitePath } from "@/lib/onboarding-links";

export default function JoinPage() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  return (
    <AuthSplit>
      <AccountHeading description="Enter the code your teacher shared with you.">
        Join a class.
      </AccountHeading>
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          const code = String(new FormData(event.currentTarget).get("code") ?? "").trim();
          if (!code || code.includes("/") || code === "." || code === "..") {
            setError("Enter a class code, such as ABCD2345.");
            return;
          }
          startTransition(() => router.push(classInvitePath(code)));
        }}
      >
        <div className="space-y-2">
          <Label htmlFor="class-code">Class code</Label>
          <Input
            id="class-code"
            name="code"
            placeholder="ABCD2345"
            autoComplete="off"
            spellCheck={false}
            required
            maxLength={128}
            className="h-10 font-mono"
            aria-invalid={!!error}
            aria-describedby={error ? "code-error" : undefined}
            onChange={() => setError("")}
            disabled={pending}
          />
          {error && (
            <p id="code-error" role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
        <StatefulButton
          type="submit"
          className="h-10 w-full"
          state={busyState(pending)}
          loadingText="Finding class…"
        >
          Continue
        </StatefulButton>
      </form>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        No code?{" "}
        <Link href="/signup?role=student" className="font-medium text-primary hover:underline">
          Sign up without one
        </Link>
      </p>
    </AuthSplit>
  );
}
