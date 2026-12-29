import Link from "next/link";
import { Button } from "@/components/ui/button";
import { InviteCard } from "../invite-card";

export default function LegacyNetworkInvitePage() {
  return (
    <InviteCard
      title="This invite has changed."
      description="Ask the network owner for a new invitation."
    >
      <Button asChild variant="outline" className="h-10 w-full">
        <Link href="/teacher/network">Go to Network</Link>
      </Button>
    </InviteCard>
  );
}
