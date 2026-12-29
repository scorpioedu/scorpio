import { InviteActionsSkeleton } from "@/components/auth/form-skeleton";
import { InviteCard } from "../../invite-card";

export default function Loading() {
  return (
    <InviteCard title="Finding your class…">
      <InviteActionsSkeleton />
    </InviteCard>
  );
}
