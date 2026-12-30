import type { Metadata } from "next";
import { publicPageMetadata } from "@/lib/public-metadata";

export const metadata: Metadata = publicPageMetadata({
  path: "/demos",
  title: "Demos",
  description:
    "Watch the Scorpio tour, open a sample teacher classroom, or try Raise, the optional assistant.",
});

export default function DemosLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
