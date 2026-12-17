import type { Metadata } from "next";
import { diagramsOn } from "@/lib/ai/tutor";
import { TryAiClient } from "./try-ai-client";

export const metadata: Metadata = {
  title: "Test Raise",
  description:
    "Ask Raise, Scorpio's physics tutor, a question. Raise is constrained specifically to protect human reasoning — even when turned on, it refuses to think for you.",
};

// RAISE_DIAGRAMS is the same switch Raise uses (src/lib/ai/tutor.ts). Read it per request, so switching RAISE_DIAGRAMS needs no rebuild.
export const dynamic = "force-dynamic";

export default function AIPage() {
  return <TryAiClient diagrams={diagramsOn()} />;
}
