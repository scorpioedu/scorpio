"use client";

import { Button } from "@/components/ui/button";
import { InviteCard } from "./invite-card";

export default function InviteError({ reset }: { reset: () => void }) {
  return (
    <InviteCard
      eyebrow="Invite error"
      title="Couldn’t load this invite"
      description="Try opening the invitation again."
    >
      <Button className="h-12 rounded-full px-6 text-[15px] font-medium" onClick={reset}>
        Try again
      </Button>
    </InviteCard>
  );
}
