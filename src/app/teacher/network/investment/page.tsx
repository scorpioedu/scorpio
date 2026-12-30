import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { AICostCalculator } from "@/components/admin/ai-cost-calculator";

export default function InvestmentTrackerPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 pb-16 pt-4 sm:px-8">
      <Link
        href="/teacher/network"
        className="inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-4" /> Network
      </Link>
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Monthly AI cost estimator</h1>
        <p className="text-sm text-muted-foreground">
          Try different class sizes and request volumes. These estimates stay on this page and leave
          your network settings unchanged.
        </p>
      </div>
      <AICostCalculator />
      <div className="flex flex-wrap gap-x-6 text-sm">
        <Link
          href="/teacher/network"
          className="inline-flex min-h-11 items-center text-accent-foreground hover:underline"
        >
          Network settings
        </Link>
        <Link
          href="/research#costs"
          className="inline-flex min-h-11 items-center text-accent-foreground hover:underline"
        >
          How costs are estimated
        </Link>
      </div>
    </div>
  );
}
