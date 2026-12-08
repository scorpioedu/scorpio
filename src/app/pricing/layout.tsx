import { Metadata } from "next";
import { activeProviderInfo } from "@/lib/ai/provider-info";

export const metadata: Metadata = {
  title: "Pricing",
  description: `Scorpio is free for every teacher. AI runs on a prepaid balance charged at ${activeProviderInfo().company}'s exact cost, with $1 free every month.`,
};

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
