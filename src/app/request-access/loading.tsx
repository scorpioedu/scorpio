import { FormSkeleton } from "@/components/auth/form-skeleton";
import { AccountHeading, AuthSplit } from "@/components/landing/auth-split";

export default function Loading() {
  return (
    <AuthSplit wide>
      <AccountHeading description="We’ll email your free access code within 1–2 business days.">
        Request teacher access.
      </AccountHeading>
      <FormSkeleton fields={4} access label="Loading teacher access form…" />
    </AuthSplit>
  );
}
