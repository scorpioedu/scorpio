import { InviteActionsSkeleton } from "@/components/auth/form-skeleton";
import { InviteCard } from "../../invite-card";

export default function Loading() {
  return (
    <InviteCard
      title="Join a teacher network."
      description="Accept your colleague’s invitation to share teaching resources on Scorpio."
    >
      <InviteActionsSkeleton />
    </InviteCard>
  );
}
