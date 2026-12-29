import { FormSkeleton } from "@/components/auth/form-skeleton";
import { AccountHeading, AuthSplit } from "@/components/landing/auth-split";

export default function Loading() {
  return (
    <AuthSplit>
      <AccountHeading description="Enter the code your teacher shared with you.">
        Join a class.
      </AccountHeading>
      <FormSkeleton fields={1} label="Loading class code form…" />
    </AuthSplit>
  );
}
