"use client";

import { useRef } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Maximize2, ChevronDown, ChevronUp, X } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { EditorGuard } from "../submission/grade/submission-editor";

// Keep the math renderer, attachment previews and grading tools out of the initial sheet bundle.
const SubmissionEditor = dynamic(() => import("../submission/grade/submission-editor"), {
  loading: () => <Skeleton className="mx-5 my-4 h-48" />,
});

export type GradingQueue = {
  uid: string;
  title: string;
  entries: { id: string; name: string }[];
  index: number;
};

export function SubmissionPanel({
  queue: { index, entries, title },
  onClose,
  onMove,
}: {
  queue: GradingQueue;
  onClose: () => void;
  onMove: (index: number) => void;
}) {
  const guard = useRef<EditorGuard>(null);
  const { id, name } = entries[index];
  const previous = entries[index - 1];
  const next = entries[index + 1];
  function leave(action: () => void) {
    if (guard.current) guard.current.leave(action);
    else action();
  }
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) leave(onClose);
      }}
    >
      <SheetContent
        hideClose
        className="h-dvh w-full gap-0 overflow-hidden sm:max-w-[36rem] lg:max-w-[39rem] motion-reduce:animate-none"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          // A saved row can disappear from a filtered view. Keep keyboard users in Gradebook.
          const target =
            document.querySelector<HTMLElement>(`[data-submission-id="${CSS.escape(id)}"]`) ??
            document.querySelector<HTMLElement>('[data-score] [tabindex="0"]') ??
            document.querySelector<HTMLElement>("#gradebook-class");
          target?.focus({ preventScroll: true });
          target?.scrollIntoView({ block: "nearest", inline: "nearest" });
        }}
      >
        <header className="shrink-0 border-b px-4 pb-4 pt-2 sm:px-6 sm:pb-5 sm:pt-3 [@media(max-height:500px)]:py-1">
          <div className="-mx-2 mb-2 flex items-center gap-0.5 [@media(max-height:500px)]:mb-0">
            <Button
              size="icon"
              variant="ghost"
              onClick={() => leave(onClose)}
              aria-label="Close submission"
            >
              <X />
            </Button>
            <Link
              href={`/teacher/submission/grade?id=${encodeURIComponent(id)}`}
              prefetch={false}
              className="flex h-10 items-center gap-1 rounded-md px-1.5 text-sm text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Maximize2 className="size-3.5" />
              <span className="[@media(max-height:500px)]:sr-only">Full page</span>
            </Link>
            <div aria-hidden className="hidden min-w-0 px-2 [@media(max-height:500px)]:block">
              <p className="truncate text-sm font-semibold">{name}</p>
              <p className="truncate text-xs text-muted-foreground">{title}</p>
            </div>
            <span
              className="ml-auto mr-2 shrink-0 text-xs tabular-nums text-muted-foreground"
              aria-live="polite"
            >
              {index + 1} of {entries.length}
            </span>
            <Button
              size="icon"
              variant="ghost"
              disabled={!previous}
              onClick={() => leave(() => onMove(index - 1))}
              aria-label="Previous student"
              title={previous?.name}
            >
              <ChevronUp />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              disabled={!next}
              onClick={() => leave(() => onMove(index + 1))}
              aria-label="Next student"
              title={next?.name}
            >
              <ChevronDown />
            </Button>
          </div>
          <SheetTitle
            className="truncate text-xl font-semibold tracking-tight sm:text-2xl [@media(max-height:500px)]:sr-only"
            title={name}
          >
            {name}
          </SheetTitle>
          <SheetDescription
            className="mt-1 line-clamp-2 wrap-anywhere [@media(max-height:500px)]:sr-only"
            title={title}
          >
            {title}
          </SheetDescription>
        </header>
        <SubmissionEditor
          key={id}
          id={id}
          panel={{ guard, next: next && (() => onMove(index + 1)) }}
          onClose={onClose}
        />
      </SheetContent>
    </Sheet>
  );
}
