import type { Metadata } from "next";
import { diagramsOn } from "@/lib/ai/tutor";
import { TryAiClient } from "./try-ai-client";
import { publicPageMetadata } from "@/lib/public-metadata";

export const metadata: Metadata = publicPageMetadata({
  path: "/ai",
  title: "Test Raise",
  description:
    "Try Raise, Scorpio’s physics tutor. Ask a question or explore an example and get a hint about the next step.",
});

// RAISE_DIAGRAMS is the same switch Raise uses (src/lib/ai/tutor.ts). Read it per request, so switching RAISE_DIAGRAMS needs no rebuild.
export const dynamic = "force-dynamic";

export default function AIPage() {
  return <TryAiClient diagrams={diagramsOn()} />;
}
