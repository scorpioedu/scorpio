"use client";

import * as React from "react";
import { scopeDiagram } from "@/lib/diagram/ink";
import { lessonFigure } from "@/lib/diagram/lesson";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Maximize2,
  ZoomIn,
  ZoomOut,
  Copy,
  FileCode,
  Image as ImageIcon,
  Share2,
} from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { CheckIcon as AnimatedCheck } from "@animateicons/react/lucide/check-icon";
import { DownloadIcon as AnimatedDownload } from "@animateicons/react/lucide/download-icon";
import { toast } from "@/lib/toast";
import { render } from "@/lib/diagram";
import {
  exportFilename,
  exportSvg,
  type ExportedSvg,
  type ExportTheme,
  LIGHT_THEME,
  rasterSize,
  svgDataUrl,
} from "@/lib/diagram/export";
import { isSafeSvg } from "@/lib/diagram/safe";
import { shareCardSvg } from "@/lib/diagram/share-card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/**
 * Whether the diagrams below offer "Copy image" and the downloads. Off unless a surface turns it on
 * (the course guides do); a diagram's own `exportable` prop wins. It is a context so that ```dg
 * blocks drawn by the Markdown renderer inside such a surface get the control too.
 */
const DiagramExportContext = React.createContext(false);

export function DiagramExport({
  enabled = true,
  children,
}: {
  enabled?: boolean;
  children: React.ReactNode;
}) {
  return <DiagramExportContext.Provider value={enabled}>{children}</DiagramExportContext.Provider>;
}

export interface DiagramProps {
  /** Opt in only for the primary lesson illustration. Never enabled by export permissions. */
  guided?: boolean;
  source: string;
  /**
   * Show the image menu (copy, PNG, SVG). Default: off, or what the nearest <DiagramExport> says.
   * Keep it off where the diagram is part of a question a student is answering.
   */
  exportable?: boolean;
  /** Adds "Download share image": a 1200 x 630 card with this title, course and the diagram. */
  share?: { title: string; course: string; topic?: string };
}

/** A diagram written in the diagram language (a ```dg block). Draws nothing it cannot draw correctly. */
export function Diagram(props: DiagramProps) {
  // A topic change must never leave the next illustration on the previous step.
  return <DiagramView key={props.source} {...props} />;
}

function DiagramView({ source, exportable, share, guided }: DiagramProps) {
  const inherited = React.useContext(DiagramExportContext);
  const canExport = exportable ?? inherited;
  const result = React.useMemo(() => render(source), [source]);
  const guide = React.useMemo(
    () => (guided ? lessonFigure(source, result) : null),
    [guided, source, result],
  );
  const figure = React.useRef<HTMLElement>(null);
  const [index, setIndex] = React.useState(0);
  const [zoomed, setZoomed] = React.useState(false);
  const step = guide?.steps[index];
  const id = React.useId();
  const picture = React.useMemo(() => {
    if (!result.ok || !result.svg || !isSafeSvg(result.svg)) return null;
    const highlight = (svg: string) =>
      step
        ? svg.replace(
            `<g data-dg-part="${step.part}">`,
            `<g data-dg-part="${step.part}" data-current="">`,
          )
        : svg;
    const inline = guide?.compactSvg && isSafeSvg(guide.compactSvg) ? guide.compactSvg : result.svg;
    return {
      inline: scopeDiagram(highlight(inline), id),
      expanded: scopeDiagram(highlight(result.svg), id + "-expanded"),
    };
  }, [result, step, id, guide]);

  if (!picture)
    return (
      <div className="not-prose my-3 rounded-md border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
        Diagram not available
      </div>
    );

  const title = guide?.title ?? "Diagram";
  const forceTitle =
    step?.part.startsWith("force-") && step.title.match(/^([^_]+)_([a-zA-Z0-9]+)$/);
  // Opaque paper keeps the on-screen background, masked labels and exported image identical.
  const paper =
    "bg-[var(--dg-bg)] text-foreground [--dg-accent:var(--accent-foreground)] [--dg-bg:color-mix(in_oklab,var(--muted)_40%,var(--background))] print:text-black print:[--dg-bg:white] print:[--dg-accent:#6546ce] print:[--dg-force:black]";
  // Print all paths at their original weights, independent of the current step.
  const trace =
    step &&
    "not-print:motion-safe:[&_[data-dg-part]]:transition-opacity not-print:[&_[data-dg-part]:not([data-current])]:opacity-65 not-print:[&_[data-dg-part]:not([data-current])]:[--dg-accent:currentColor] not-print:[&_[data-current]]:text-accent-foreground not-print:[&_[data-current]]:[--dg-force:currentColor] not-print:[&_[data-current]_line]:[stroke-width:2.4] not-print:[&_[data-current]_polyline]:[stroke-width:3]";
  const walkthrough = step && guide && (
    <div className="flex items-start gap-3 border-t bg-background px-3 py-4 text-sm sm:gap-4 sm:px-5 sm:text-base print:hidden">
      <span
        aria-hidden
        className="grid size-7 shrink-0 place-items-center rounded-full bg-accent text-sm font-medium text-accent-foreground"
      >
        {index + 1}
      </span>
      <div className="min-w-0 flex-1 leading-relaxed" aria-live="polite" aria-atomic="true">
        <span className="sr-only">
          Step {index + 1} of {guide.steps.length}.{" "}
        </span>
        <div className="font-semibold">
          {forceTitle ? (
            <>
              {forceTitle[1]}
              <sub>{forceTitle[2]}</sub>
            </>
          ) : (
            step.title
          )}
        </div>
        <div className="mt-1 text-muted-foreground">{step.detail}</div>
      </div>
      {guide.steps.length > 1 && (
        <div className="flex shrink-0 flex-col gap-1 self-center sm:flex-row">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-11"
            aria-label="Previous diagram step"
            disabled={index === 0}
            onClick={() => setIndex(index - 1)}
          >
            <ChevronLeft />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="outline"
            className="size-11"
            aria-label={
              index === guide.steps.length - 1 ? "Restart diagram steps" : "Next diagram step"
            }
            onClick={() => setIndex((index + 1) % guide.steps.length)}
          >
            {index === guide.steps.length - 1 ? <RotateCcw /> : <ChevronRight />}
          </Button>
        </div>
      )}
    </div>
  );
  return (
    <figure
      ref={figure}
      className={cn(
        "not-prose relative my-4 min-w-0 overflow-hidden rounded-2xl border sm:rounded-3xl print:break-inside-avoid",
        paper,
      )}
      aria-label={result.alt}
    >
      <div className="flex min-h-11 items-center justify-end gap-0.5 px-1 pt-1 sm:px-2 print:hidden">
        {guide && (
          <span className="mr-auto flex items-center gap-2 pl-3 text-sm font-medium">
            <span aria-hidden className="size-1.5 rounded-full bg-accent-foreground" />
            {title}
          </span>
        )}
        {canExport && (
          <DiagramImageMenu
            figure={figure}
            svg={result.svg}
            alt={result.alt}
            source={source}
            share={share}
          />
        )}
        <Dialog
          onOpenChange={(open) => {
            if (!open) setZoomed(false);
          }}
        >
          <DialogTrigger asChild>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-11 text-muted-foreground"
              aria-label="Enlarge diagram"
            >
              <Maximize2 />
            </Button>
          </DialogTrigger>
          <DialogContent
            aria-describedby={undefined}
            className="flex max-h-[94dvh] max-w-[96vw] flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl"
          >
            <div className="flex items-center justify-between gap-2 py-2 pr-14 pl-5">
              <DialogTitle>{title}</DialogTitle>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={zoomed ? "Fit diagram" : "Zoom in"}
                className="size-11"
                onClick={() => setZoomed(!zoomed)}
              >
                {zoomed ? <ZoomOut /> : <ZoomIn />}
              </Button>
            </div>
            <div className="min-h-0 overflow-auto">
              <div
                tabIndex={0}
                role="region"
                aria-label="Diagram detail"
                className={cn(
                  "overflow-auto px-3 py-5 outline-offset-[-3px] focus-visible:outline-2 focus-visible:outline-ring",
                  paper,
                )}
              >
                <div
                  className={cn(
                    "flex justify-center [&>svg]:w-full",
                    zoomed ? "w-[max(200%,42rem)]" : "[&>svg]:max-h-[60dvh]",
                    trace,
                  )}
                  dangerouslySetInnerHTML={{ __html: picture.expanded }}
                />
              </div>
              {walkthrough}
            </div>
          </DialogContent>
        </Dialog>
      </div>
      <div
        aria-hidden="true"
        className={cn(
          "flex justify-center px-2 pb-5 sm:px-6 [&>svg]:h-auto [&>svg]:max-h-[54dvh] print:[&>svg]:max-h-none",
          guided && "[&>svg]:w-full [&>svg]:max-w-2xl sm:[&>svg]:max-h-[22rem] [&>svg]:font-sans",
          trace,
        )}
        dangerouslySetInnerHTML={{ __html: picture.inline }}
      />
      {guide && guide.measures.length > 0 && (
        <dl className="grid grid-cols-3 gap-2 border-t px-2 py-3 text-center text-xs tabular-nums sm:text-sm">
          {guide.measures.map(({ name, value }) => (
            <div
              key={name}
              className="flex flex-col items-center justify-center gap-1 sm:flex-row sm:gap-2"
            >
              <dt className="text-muted-foreground print:text-black">{name}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {walkthrough}
    </figure>
  );
}

function DiagramImageMenu({
  figure,
  svg,
  alt,
  source,
  share,
}: {
  figure: React.RefObject<HTMLElement | null>;
  svg: string;
  alt: string;
  source: string;
  share?: DiagramProps["share"];
}) {
  const [copied, setCopied] = React.useState(false);
  const name = alt || "diagram";

  const picture = (): ExportedSvg | undefined =>
    exportSvg(svg, figure.current ? readTheme(figure.current) : LIGHT_THEME);

  const copy = async () => {
    const pic = picture();
    if (!pic) return;
    try {
      await copyPng(pic);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
      toast.success("Image copied");
    } catch {
      toast.error("Could not copy the image. Try Download PNG instead.");
    }
  };
  const png = async (pic: ExportedSvg | undefined, filename: string) => {
    if (!pic) return;
    try {
      saveBlob(await rasterise(pic), filename);
    } catch {
      toast.error("Could not make the image. Try Download SVG instead.");
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Save or copy this diagram as an image"
          title="Save image"
          className="flex size-11 cursor-pointer items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-accent"
        >
          {copied ? (
            <ClickIcon icon={AnimatedCheck} className="size-4" aria-hidden />
          ) : (
            <ClickIcon icon={AnimatedDownload} className="size-4" aria-hidden />
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => void copy()}>
          <Copy aria-hidden /> Copy image
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void png(picture(), exportFilename(name, "png"))}>
          <ImageIcon aria-hidden /> Download PNG
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => {
            const pic = picture();
            if (pic)
              saveBlob(
                new Blob([pic.svg], { type: "image/svg+xml;charset=utf-8" }),
                exportFilename(name, "svg"),
              );
          }}
        >
          <FileCode aria-hidden /> Download SVG
        </DropdownMenuItem>
        {share && (
          <DropdownMenuItem
            onSelect={() =>
              void png(
                shareCardSvg(
                  { ...share, picture: { diagram: source } },
                  figure.current ? readTheme(figure.current) : LIGHT_THEME,
                ),
                exportFilename(`${share.title} share`, "png"),
              )
            }
          >
            <Share2 aria-hidden /> Download share image
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ---- the browser half of the export: colours off the page, SVG -> canvas -> PNG ----

/**
 * Any CSS colour (the theme uses oklch) as #rrggbb, by letting a canvas paint it. A saved file may
 * be opened by something that only reads the old colour forms.
 */
function toHex(color: string, fallback: string): string {
  try {
    const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    if (!ctx || !color.trim()) return fallback;
    ctx.fillStyle = "#010203";
    ctx.fillStyle = color.trim();
    if (ctx.fillStyle === "#010203" && !/^#010203$/i.test(color.trim())) return fallback;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    if (a === 0) return fallback; // "transparent": no colour to speak of
    return `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
  } catch {
    return fallback;
  }
}

/** The colours the diagram is drawn in right now (light or dark theme, the user's accent). */
function readTheme(figure: HTMLElement): ExportTheme {
  const cs = getComputedStyle(figure);
  const fg = toHex(cs.color, LIGHT_THEME.fg);
  const force = cs.getPropertyValue("--dg-force");
  return {
    fg,
    bg: toHex(cs.backgroundColor, LIGHT_THEME.bg),
    accent: toHex(cs.getPropertyValue("--dg-accent"), LIGHT_THEME.accent),
    force: force.trim() ? toHex(force, fg) : fg,
  };
}

function rasterise(pic: ExportedSvg): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const size = rasterSize(pic.width, pic.height);
      const canvas = document.createElement("canvas");
      canvas.width = size.width;
      canvas.height = size.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("no canvas"));
      ctx.drawImage(img, 0, 0, size.width, size.height);
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no image"))), "image/png");
    };
    img.onerror = () => reject(new Error("the picture could not be loaded"));
    img.src = svgDataUrl(pic.svg);
  });
}

async function copyPng(pic: ExportedSvg): Promise<void> {
  if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined")
    throw new Error("no image clipboard");
  // Handing over the promise (not the finished blob) keeps the write inside the click, as Safari requires.
  await navigator.clipboard.write([new ClipboardItem({ "image/png": rasterise(pic) })]);
}

function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
