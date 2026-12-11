"use client";
// The toast island of beui.dev/components/motion/animated-toast-stack, drawn from lib/toast.ts and
// fixed to the top centre. Unlike the original it wraps long messages instead of cutting them off,
// has a warning status, and closes a toast before running its action.

import { AnimatePresence, motion, type PanInfo, useReducedMotion } from "framer-motion";
import { AlertCircle, Bell, Check, Info, type LucideIcon, TriangleAlert, X } from "lucide-react";
import {
  type ReactNode,
  type Ref,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { EASE_OUT } from "@/lib/ease";
import { type Toast, type ToastStatus, toastStore } from "@/lib/toast";
import { cn } from "@/lib/utils";

// The island blooms out of a dot this size and folds back into one.
const DOT = 40;
// One radius, never animated: the browser clamps it to half the height, so the dot, the pill and
// the card all fall out of the size spring.
const RADIUS = 20;
// The card and the open list share one width, so swapping between them only moves the height.
const CARD = "w-[22rem] max-w-[calc(100vw-2rem)]";
/** The longest message that fits the one-line pill. Longer ones open as a card and wrap. */
const PILL_CHARS = 38;
const MAX_VISIBLE = 4;
// Closing waits a beat, so a shell resizing under the pointer never flaps.
const COLLAPSE_DELAY = 120;
const ISLAND_SPRING = { type: "spring", duration: 0.45, bounce: 0.08 } as const;
const FOLD = { duration: 0.25, ease: EASE_OUT } as const;
const FADE = { duration: 0.12, ease: EASE_OUT } as const;
// New content blooms in once the shell is most of the way open, so it is never seen half clipped.
const CONTENT_IN = {
  default: ISLAND_SPRING,
  opacity: { duration: 0.18, delay: 0.05, ease: EASE_OUT },
  filter: { duration: 0.22, delay: 0.05, ease: EASE_OUT },
} as const;
const CONTENT_OUT = { duration: 0.1, ease: EASE_OUT } as const;
// A swipe this far (px) or this fast (px/s) dismisses.
const SWIPE_DISTANCE = 72;
const SWIPE_SPEED = 520;

const swiped = (info: PanInfo) =>
  Math.abs(info.offset.x) > SWIPE_DISTANCE || Math.abs(info.velocity.x) > SWIPE_SPEED;

const STATUS: Record<ToastStatus, { icon: LucideIcon; color: string }> = {
  neutral: { icon: Bell, color: "text-muted-foreground" },
  info: { icon: Info, color: "text-primary" },
  success: { icon: Check, color: "text-emerald-600 dark:text-emerald-400" },
  warning: { icon: TriangleAlert, color: "text-amber-600 dark:text-amber-400" },
  error: { icon: AlertCircle, color: "text-destructive" },
};

const EMPTY: readonly Toast[] = [];

export function Toaster() {
  const toasts = useSyncExternalStore(toastStore.subscribe, toastStore.get, () => EMPTY);
  const [target, setTarget] = useState<Element | null>(null);
  // Mounted only in the browser, so the server and the first client render agree.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setTarget(document.body), []);

  if (!target) return null;
  const visible = toasts.slice(-MAX_VISIBLE);
  return createPortal(
    <div
      className={cn(
        // Above dialogs and menus, so a toast fired from one shows.
        "pointer-events-none fixed left-1/2 top-4 z-[200] flex -translate-x-1/2 justify-center print:hidden",
        CARD,
      )}
    >
      {/* One island cannot announce each toast, so a hidden live region reads every one. */}
      <div className="sr-only" aria-live="polite" aria-atomic="false">
        {toasts.map((t) => (
          <p key={t.id}>
            {t.title}
            {t.description ? `. ${t.description}` : null}
          </p>
        ))}
      </div>
      <AnimatePresence>
        {visible.length > 0 ? <Island key="island" toasts={visible} /> : null}
      </AnimatePresence>
    </div>,
    target,
  );
}

/** The natural size of what the island shows, so the shell can spring to it without scaling text. */
function useContentSize<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const next = { width: element.offsetWidth, height: element.offsetHeight };
      setSize((current) =>
        current?.width === next.width && current.height === next.height ? current : next,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}

function Island({ toasts }: { toasts: readonly Toast[] }) {
  const reduce = useReducedMotion() ?? false;
  const [sizer, size] = useContentSize<HTMLDivElement>();
  const shell = useRef<HTMLElement>(null);
  const newest = toasts[toasts.length - 1];
  const others = toasts.length - 1;
  const compact = !newest.description && !newest.action && newest.title.length <= PILL_CHARS;

  // The island opens into the full list while it is hovered or focused, or after a tap on a touch
  // screen, and holds every countdown while open or while the tab is in the background.
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [tapped, setTapped] = useState(false);
  const open = hovered || focused || tapped;
  const collapse = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Set when a swipe throws away the last toast: the island leaves that way.
  const [flung, setFlung] = useState<-1 | 0 | 1>(0);

  useEffect(() => {
    const sync = () => (open || document.hidden ? toastStore.hold() : toastStore.release());
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [open]);

  useEffect(
    () => () => {
      if (collapse.current) clearTimeout(collapse.current);
      toastStore.release();
    },
    [],
  );

  useEffect(() => {
    const element = shell.current;
    if (!element) return;
    // A press on a toast is not a press outside the dialog or menu below it, so it must not close
    // that. Radix listens on the document; stop the press before it gets there.
    const keep = (event: Event) => event.stopPropagation();
    element.addEventListener("pointerdown", keep);
    return () => element.removeEventListener("pointerdown", keep);
  }, []);

  // A tap anywhere else closes what a tap opened.
  useEffect(() => {
    if (!tapped) return;
    const onDown = (event: PointerEvent) => {
      if (!shell.current?.contains(event.target as Node)) setTapped(false);
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [tapped]);

  const cancelCollapse = () => {
    if (collapse.current) clearTimeout(collapse.current);
  };

  return (
    <motion.section
      ref={shell}
      aria-label="Notifications"
      // Reachable from the keyboard even as a pill with nothing to press.
      tabIndex={0}
      initial={
        reduce
          ? { opacity: 0 }
          : { opacity: 0, width: DOT, height: DOT, y: -16, filter: "blur(6px)" }
      }
      animate={{
        opacity: 1,
        x: 0,
        y: 0,
        filter: "blur(0px)",
        ...(size ? { width: size.width, height: size.height } : {}),
      }}
      // Folds back into the dot, or flies off the way it was swiped.
      exit={
        reduce
          ? { opacity: 0, transition: FADE }
          : flung
            ? { opacity: 0, x: flung * 160, filter: "blur(4px)", transition: FOLD }
            : { opacity: 0, width: DOT, height: DOT, y: -10, filter: "blur(6px)", transition: FOLD }
      }
      transition={
        reduce
          ? { width: { duration: 0 }, height: { duration: 0 }, default: FADE }
          : {
              default: ISLAND_SPRING,
              opacity: { duration: 0.18, ease: EASE_OUT },
              filter: { duration: 0.24, ease: EASE_OUT },
            }
      }
      drag={open ? false : "x"}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.2}
      onDragEnd={(_, info) => {
        if (!swiped(info)) return;
        if (toasts.length === 1) setFlung(info.offset.x < 0 ? -1 : 1);
        toastStore.dismiss(newest.id);
      }}
      onTap={(event) => {
        const pointer = (event as PointerEvent).pointerType;
        if (pointer !== "touch" && pointer !== "pen") return;
        // A tap on a toast's own button is that button's.
        if (event.target instanceof Element && event.target.closest("button")) return;
        setTapped((current) => !current);
      }}
      onPointerEnter={(event) => {
        if (event.pointerType === "touch") return;
        cancelCollapse();
        setHovered(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "touch") return;
        cancelCollapse();
        collapse.current = setTimeout(() => setHovered(false), COLLAPSE_DELAY);
      }}
      // Keyboard focus opens the list. A mouse press focuses too, but hover already has it open.
      onFocus={(event) => {
        if (event.target.matches(":focus-visible")) setFocused(true);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        setHovered(false);
        setTapped(false);
        (document.activeElement as HTMLElement | null)?.blur();
      }}
      style={{ borderRadius: RADIUS }}
      // A ring, not a border: the shell's box stays exactly the content's size, so leaving content
      // is pinned where it was drawn.
      className="pointer-events-auto relative flex touch-pan-y items-start justify-center overflow-hidden bg-popover text-popover-foreground shadow-[0_12px_32px_-8px_rgb(0_0_0/0.45)] ring-1 ring-border outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {/* w-max keeps this at the natural size of what is shown; the shell springs toward it. */}
      <div ref={sizer} className="w-max shrink-0">
        <AnimatePresence mode="popLayout" initial={false} anchorX="left" anchorY="top">
          {open || !compact ? (
            // The card and the open list are one stack: the newest toast's row stays mounted while
            // the others fade in around it.
            <Slot key="stack" reduce={reduce} className={CARD}>
              <ol className="relative divide-y divide-border">
                <AnimatePresence initial={false} mode="popLayout" anchorY="top">
                  {(open ? [...toasts].reverse() : [newest]).map((t) => (
                    <Row
                      key={t.id}
                      toast={t}
                      others={open ? 0 : others}
                      swipe={open}
                      reduce={reduce}
                    />
                  ))}
                </AnimatePresence>
              </ol>
            </Slot>
          ) : (
            <Slot key={`${newest.id}-pill`} reduce={reduce}>
              <div className="flex h-10 items-center gap-2 pl-1.5 pr-3.5">
                <Chip status={newest.status} />
                <span className="whitespace-nowrap text-sm font-medium">{newest.title}</span>
                <Count others={others} />
              </div>
            </Slot>
          )}
        </AnimatePresence>
      </div>
    </motion.section>
  );
}

/** What the island shows: it unfurls out of the edge and is sucked back into it. */
function Slot({
  ref,
  reduce,
  className,
  children,
}: {
  // popLayout measures and pins the outgoing slot through this ref.
  ref?: Ref<HTMLDivElement>;
  reduce: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <motion.div
      ref={ref}
      initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: -4, filter: "blur(4px)" }}
      animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }}
      // Out fast and blur-free, before the resizing shell can clip it.
      exit={
        reduce
          ? { opacity: 0, transition: FADE }
          : { opacity: 0, scale: 0.97, transition: CONTENT_OUT }
      }
      transition={reduce ? FADE : CONTENT_IN}
      style={{ transformOrigin: "top center" }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

function Chip({ status, className }: { status: ToastStatus; className?: string }) {
  const { icon: Icon, color } = STATUS[status];
  return (
    <span
      className={cn(
        // A foreground tint, not bg-muted: muted is close to the surface colour in dark mode.
        "flex size-7 shrink-0 items-center justify-center rounded-full bg-foreground/[0.06]",
        color,
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden />
    </span>
  );
}

function Count({ others }: { others: number }) {
  if (others < 1) return null;
  return (
    <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-foreground/[0.06] px-1.5 text-[11px] font-medium tabular-nums text-muted-foreground">
      <span aria-hidden>+{others}</span>
      <span className="sr-only">{others} more</span>
    </span>
  );
}

/** One toast in the card or the open list: its own close, and in the list a swipe of its own. */
function Row({
  ref,
  toast,
  others,
  swipe,
  reduce,
}: {
  ref?: Ref<HTMLLIElement>;
  toast: Toast;
  /** The collapsed card counts the toasts waiting behind it. */
  others: number;
  swipe: boolean;
  reduce: boolean;
}) {
  const [flung, setFlung] = useState<-1 | 0 | 1>(0);
  const { action } = toast;
  return (
    <motion.li
      ref={ref}
      layout="position"
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, x: 0, y: 0 }}
      exit={
        reduce || !flung
          ? { opacity: 0, transition: FADE }
          : { opacity: 0, x: flung * 160, transition: FOLD }
      }
      transition={reduce ? FADE : CONTENT_IN}
      drag={swipe ? "x" : false}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.2}
      onDragEnd={(_, info) => {
        if (!swipe || !swiped(info)) return;
        setFlung(info.offset.x < 0 ? -1 : 1);
        toastStore.dismiss(toast.id);
      }}
      className="relative flex items-start gap-3 bg-popover p-3"
    >
      <Chip status={toast.status} />
      <div className="min-w-0 flex-1 py-1">
        <div className="flex min-w-0 items-start gap-1.5">
          <span className="min-w-0 break-words text-sm font-medium leading-5">{toast.title}</span>
          <Count others={others} />
        </div>
        {toast.description ? (
          <p className="mt-0.5 break-words text-xs leading-4 text-muted-foreground">
            {toast.description}
          </p>
        ) : null}
        {action ? (
          <button
            type="button"
            onClick={() => {
              // Closed first, so a second click cannot run Undo twice.
              toastStore.dismiss(toast.id);
              void action.onClick();
            }}
            className="mt-2 inline-flex h-7 cursor-pointer items-center rounded-full bg-foreground/[0.08] px-3 text-xs font-medium outline-none transition-colors hover:bg-foreground/[0.14] focus-visible:ring-2 focus-visible:ring-ring"
          >
            {action.label}
          </button>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => toastStore.dismiss(toast.id)}
        aria-label="Dismiss"
        className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X aria-hidden className="size-3.5" />
      </button>
    </motion.li>
  );
}
