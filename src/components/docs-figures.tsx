import type { ReactNode } from "react";
import Image from "next/image";
import {
  ArrowDown,
  ArrowRight,
  Check,
  CreditCard,
  Lightbulb,
  MonitorSmartphone,
  Server,
  ToggleRight,
  Wifi,
} from "lucide-react";

import { GeminiLogo, GoogleCloudLogo, ResendLogo, VercelLogo } from "@/components/ui/brand-logos";
import { ClaudeLogo } from "@/components/ui/claude-logo";
import { CompassLogo } from "@/components/ui/compass-logo";
import { activeProviderInfo } from "@/lib/ai/provider-info";
import { cn } from "@/lib/utils";

/**
 * Diagrams and images for the docs pages. They are plain markup (no canvas, no client code), follow
 * the theme, and stack on a phone. Anything that names the AI provider reads the provider switch,
 * so a diagram never shows Claude while Gemini is what runs, or the other way round.
 */

/** A bordered frame with an optional caption under it. */
export function DocFigure({
  caption,
  children,
  className,
}: {
  caption?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <figure className={cn("my-5", className)}>
      <div className="rounded-xl border border-border/50 p-4 sm:p-5">{children}</div>
      {caption && (
        <figcaption className="mt-2 text-xs leading-relaxed text-muted-foreground/80">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}

/**
 * A product screenshot that follows the theme: `name` is a pair of files in
 * public/screenshots/docs, `<name>-light.png` and `<name>-dark.png` (3200 x 1800, captured from the
 * running app and cropped, never retouched).
 */
export function DocImage({
  name,
  alt,
  caption,
}: {
  name: string;
  alt: string;
  caption?: ReactNode;
}) {
  const shared = {
    alt,
    width: 3200,
    height: 1800,
    sizes: "(min-width: 1024px) 720px, 100vw",
  };
  const frame = "h-auto w-full rounded-xl border border-border/50";
  return (
    <figure className="my-5">
      <Image
        {...shared}
        src={`/screenshots/docs/${name}-light.png`}
        className={cn(frame, "dark:hidden")}
      />
      <Image
        {...shared}
        src={`/screenshots/docs/${name}-dark.png`}
        className={cn(frame, "hidden dark:block")}
      />
      {caption && (
        <figcaption className="mt-2 text-xs leading-relaxed text-muted-foreground/80">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}

function Badge({ children, dashed = false }: { children: ReactNode; dashed?: boolean }) {
  return (
    <span
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-full border bg-background text-foreground",
        dashed ? "border-dashed border-border" : "border-border",
      )}
    >
      {children}
    </span>
  );
}

/** Arrow between two steps: points right in a row, down when the row has stacked. */
function Arrow() {
  return (
    <span className="flex shrink-0 items-center justify-center text-muted-foreground/60">
      <ArrowRight className="hidden size-4 sm:block" aria-hidden="true" />
      <ArrowDown className="size-4 sm:hidden" aria-hidden="true" />
    </span>
  );
}

interface Step {
  icon: ReactNode;
  title: string;
  text: string;
}

/** Steps in a line with arrows between them. */
export function FlowSteps({ steps }: { steps: Step[] }) {
  return (
    <ol className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-start">
      {steps.map((step, i) => (
        <li key={step.title} className="contents">
          {i > 0 && (
            <span className="sm:mt-3">
              <Arrow />
            </span>
          )}
          <div className="flex min-w-0 flex-1 items-start gap-3 sm:flex-col sm:items-center sm:text-center">
            <Badge>{step.icon}</Badge>
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-medium text-foreground">{step.title}</p>
              <p className="text-xs leading-relaxed text-muted-foreground">{step.text}</p>
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

function AiMark({ className }: { className?: string }) {
  return activeProviderInfo().id === "claude" ? (
    <ClaudeLogo className={cn("text-[#D97757]", className)} />
  ) : (
    <GeminiLogo className={className} />
  );
}

/**
 * The route data takes: you, the website, storage, and the three services that get a part of it
 * only when needed. The words match DataFlow (src/components/data-flow.tsx); change them together.
 */
export function DataFlowDiagram() {
  const provider = activeProviderInfo();
  const sometimes = [
    {
      icon: <AiMark className="size-4" />,
      title: provider.company,
      when: "Only when AI is used",
      text: "The question and typed text, with emails, phone numbers and known names masked.",
    },
    {
      icon: <ResendLogo className="size-3.5" />,
      title: "Resend",
      when: "When Scorpio emails you",
      text: "Your email address and the text of that message.",
    },
    {
      icon: <CreditCard className="size-4" aria-hidden="true" />,
      title: "Polar",
      when: "When a teacher buys AI credits",
      text: "The payment. Students never pay.",
    },
  ];

  return (
    <DocFigure caption="Solid arrows are the path everything takes. The dashed boxes get a part of it, and only when that thing happens.">
      <FlowSteps
        steps={[
          {
            icon: <MonitorSmartphone className="size-4" aria-hidden="true" />,
            title: "You",
            text: "Type an answer, upload work or open a lesson.",
          },
          {
            icon: <VercelLogo className="size-3.5" />,
            title: "Scorpio on Vercel",
            text: "Runs the website and passes your work on. Nothing is stored here.",
          },
          {
            icon: <GoogleCloudLogo className="size-4" />,
            title: "Google Cloud, United States",
            text: "Where accounts and schoolwork are stored. The only place.",
          },
        ]}
      />
      <div className="mt-5 border-t border-dashed border-border/70 pt-4">
        <p className="mb-3 text-xs font-medium text-foreground">
          Sent on from Scorpio, only when needed
        </p>
        <ul className="grid gap-3 sm:grid-cols-3">
          {sometimes.map((item) => (
            <li
              key={item.title}
              className="space-y-1.5 rounded-lg border border-dashed border-border/70 p-3"
            >
              <div className="flex items-center gap-2">
                <span className="flex size-6 items-center justify-center text-foreground">
                  {item.icon}
                </span>
                <span className="text-sm font-medium text-foreground">{item.title}</span>
              </div>
              <p className="text-xs font-medium text-muted-foreground">{item.when}</p>
              <p className="text-xs leading-relaxed text-muted-foreground">{item.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </DocFigure>
  );
}

/** One AI hint, from the student's device to the data center and back. */
export function HintJourney() {
  const provider = activeProviderInfo();
  return (
    <DocFigure caption="Energy figures are estimates. The rest of this page explains where each one comes from.">
      <FlowSteps
        steps={[
          {
            icon: <MonitorSmartphone className="size-4" aria-hidden="true" />,
            title: "Your device",
            text: "Sends the question. About 0.005 Wh.",
          },
          {
            icon: <Wifi className="size-4" aria-hidden="true" />,
            title: "The network",
            text: "Carries it to Scorpio and on to the data center.",
          },
          {
            icon: <Server className="size-4" aria-hidden="true" />,
            title: "The data center",
            text: `${provider.model} writes the hint. We assume about ${provider.footprint.hintWh} Wh, plus cooling.`,
          },
          {
            icon: <Lightbulb className="size-4" aria-hidden="true" />,
            title: "Your hint",
            text: "Comes back the same way, usually in a few seconds.",
          },
        ]}
      />
    </DocFigure>
  );
}

/** The four constraint layers a question passes through before Raise replies. */
export function LayerStack({ layers }: { layers: { term: string; description: string }[] }) {
  return (
    <DocFigure caption="Every layer is applied when the question is asked. The model itself is not retrained.">
      <div className="mx-auto flex max-w-md flex-col items-stretch gap-2">
        <p className="rounded-full border border-border px-4 py-2 text-center text-sm font-medium text-foreground">
          A student&apos;s question
        </p>
        <span className="flex justify-center text-muted-foreground/60">
          <ArrowDown className="size-4" aria-hidden="true" />
        </span>
        <ol className="overflow-hidden rounded-lg border border-border/70">
          {layers.map((layer, i) => (
            <li
              key={layer.term}
              className={cn(
                "flex items-start gap-3 px-4 py-3",
                i > 0 && "border-t border-border/50",
              )}
            >
              <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/15 font-mono text-xs font-medium text-primary">
                {i + 1}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">
                  {layer.term.replace(/^\d+\.\s*/, "")}
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">{layer.description}</p>
              </div>
            </li>
          ))}
        </ol>
        <span className="flex justify-center text-muted-foreground/60">
          <ArrowDown className="size-4" aria-hidden="true" />
        </span>
        <p className="rounded-full border border-border px-4 py-2 text-center text-sm font-medium text-foreground">
          A hint or a question back, never the answer
        </p>
      </div>
    </DocFigure>
  );
}

/** What always works with no AI, beside what needs a teacher to switch AI on. */
export function AiChoice() {
  const always = [
    "A lesson for every topic",
    "Practice with each answer marked at once",
    "Review of what you missed",
    "Courses, assignments and the gradebook",
  ];
  const optIn = [
    "Raise: hints and questions for students",
    "AI-drafted problems for teachers",
    "AI-drafted grades, checked by the teacher first",
  ];
  return (
    <DocFigure>
      <div className="grid gap-5 sm:grid-cols-2 sm:gap-0 sm:divide-x sm:divide-border/50">
        <div className="space-y-3 sm:pr-5">
          <div className="flex items-center gap-2">
            <CompassLogo className="size-5 text-foreground" />
            <p className="text-sm font-medium text-foreground">Always there, no AI</p>
          </div>
          <ul className="space-y-1.5">
            {always.map((item) => (
              <li key={item} className="flex items-start gap-2 text-sm text-muted-foreground">
                <Check
                  className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-3 sm:pl-5">
          <div className="flex items-center gap-2">
            <AiMark className="size-5" />
            <p className="text-sm font-medium text-foreground">Only if a teacher turns it on</p>
          </div>
          <ul className="space-y-1.5">
            {optIn.map((item) => (
              <li key={item} className="flex items-start gap-2 text-sm text-muted-foreground">
                <ToggleRight
                  className="mt-0.5 size-4 shrink-0 text-muted-foreground/70"
                  aria-hidden="true"
                />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </DocFigure>
  );
}
