"use client";

import Link from "next/link";
import { ClickIcon } from "@/components/ui/click-icon";
import { InfoIcon as AnimatedInfo } from "@animateicons/react/lucide/info-icon";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/**
 * A small info button that says Raise is optional and that each message uses environmental
 * resources. `linkToSustainability` is off inside assignments, where a link would take the student
 * away from their work.
 */
export function RaiseImpactNote({
  linkToSustainability = false,
  align = "end",
  className,
}: {
  linkToSustainability?: boolean;
  align?: "start" | "center" | "end";
  className?: string;
}) {
  return (
    <Popover>
      <PopoverTrigger
        aria-label="About Raise and its environmental impact"
        className={cn(
          "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
          className,
        )}
      >
        <ClickIcon icon={AnimatedInfo} className="size-4" />
      </PopoverTrigger>
      <PopoverContent align={align} className="w-72 space-y-2 text-xs leading-relaxed">
        <p className="text-sm font-medium text-foreground">Raise is optional</p>
        <p className="text-muted-foreground">
          Reasoning belongs to the student and teacher. Our core uses no AI, and Raise is
          constrained specifically to protect human reasoning — even when turned on, it refuses to
          think for you.
        </p>
        <p className="text-muted-foreground">
          Each message runs on an AI model, which uses energy and water.{" "}
          {linkToSustainability ? (
            <>
              See your footprint in{" "}
              <Link
                href="/student/sustainability"
                className="font-medium text-foreground underline underline-offset-2"
              >
                Green Impact
              </Link>{" "}
              or read more on{" "}
              <Link
                href="/sustainability"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-foreground underline underline-offset-2"
              >
                Sustainability
              </Link>
              .
            </>
          ) : (
            "Environmental impact can be found in Settings → Green Impact."
          )}
        </p>
      </PopoverContent>
    </Popover>
  );
}
