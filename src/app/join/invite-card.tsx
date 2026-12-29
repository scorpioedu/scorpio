import type { ReactNode } from "react";
import { AccountHeading, AuthSplit } from "@/components/landing/auth-split";

export function InviteCard({
  eyebrow,
  code,
  title,
  description,
  children,
}: {
  eyebrow?: string;
  code?: string;
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <AuthSplit>
      {(eyebrow || code) && (
        <p className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          {eyebrow}
          {code && <span className="break-all font-mono font-medium text-foreground">{code}</span>}
        </p>
      )}
      <AccountHeading description={description}>{title}</AccountHeading>
      {children}
    </AuthSplit>
  );
}
