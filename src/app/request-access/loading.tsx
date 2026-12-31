import { FormSkeleton } from "@/components/auth/form-skeleton";
import { AccountHeading, AuthSplit } from "@/components/landing/auth-split";

export default function Loading() {
  return (
    <AuthSplit wide>
      <AccountHeading description="Try one set with your class for free. We review requests within 1–2 business days.">
        Request teacher access.
      </AccountHeading>
      <FormSkeleton fields={4} access label="Loading teacher access form…" />
    </AuthSplit>
  );
}
