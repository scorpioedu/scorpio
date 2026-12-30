import { Metadata } from "next";
import { aiCompany, freeMonthly } from "@/components/landing/plan-cards";
import { publicPageMetadata } from "@/lib/public-metadata";

export const metadata: Metadata = publicPageMetadata({
  path: "/pricing",
  title: "Pricing",
  description: `Scorpio is free for every teacher. AI runs on a prepaid balance charged at ${aiCompany}'s exact cost, with ${freeMonthly} free every month.`,
});

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
