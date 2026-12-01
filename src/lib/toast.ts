// App-wide toasts: call `toast.success(...)` from anywhere; components/ui/toaster.tsx draws them.

export type ToastStatus = "neutral" | "info" | "success" | "warning" | "error";

export interface ToastOptions {
  description?: string;
  /** Milliseconds on screen. Longer text gets longer by default. */
  duration?: number;
  /** One button under the text. Pressing it closes the toast first, so it runs once. */
  action?: { label: string; onClick: () => unknown };
}

export interface Toast extends ToastOptions {
  id: string;
  title: string;
  status: ToastStatus;
}

const MIN_DURATION = 4000;
const MAX_DURATION = 10_000;
/** Older toasts drop off past this many. */
const LIMIT = 8;

/** Four seconds, plus reading time for long text. */
export function toastDuration(text: string): number {
  return Math.min(MAX_DURATION, Math.max(MIN_DURATION, text.length * 70));
}

type Countdown = {
  remaining: number;
  startedAt: number;
  timer: ReturnType<typeof setTimeout> | null;
};

let toasts: readonly Toast[] = [];
let held = false;
let nextId = 0;
const listeners = new Set<() => void>();
const countdowns = new Map<string, Countdown>();

function set(next: readonly Toast[]) {
  toasts = next;
  for (const [id, entry] of countdowns) {
    if (next.some((t) => t.id === id)) continue;
    if (entry.timer) clearTimeout(entry.timer);
    countdowns.delete(id);
  }
  listeners.forEach((listener) => listener());
}

function run(id: string, entry: Countdown) {
  entry.startedAt = Date.now();
  entry.timer = setTimeout(() => dismiss(id), entry.remaining);
}

function dismiss(id: string) {
  set(toasts.filter((t) => t.id !== id));
}

function show(status: ToastStatus, title: string, options: ToastOptions = {}): string {
  const id = `toast-${nextId++}`;
  const entry: Countdown = {
    remaining: options.duration ?? toastDuration(`${title} ${options.description ?? ""}`),
    startedAt: 0,
    timer: null,
  };
  set([...toasts, { ...options, id, title, status }].slice(-LIMIT));
  countdowns.set(id, entry);
  // One that arrives while the stack is held waits its full time.
  if (!held) run(id, entry);
  return id;
}

/** What the Toaster reads and drives. Everything else uses `toast`. */
export const toastStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  get: () => toasts,
  dismiss,
  /** Stop every countdown, while someone is reading the stack or the tab is hidden. */
  hold() {
    if (held) return;
    held = true;
    for (const entry of countdowns.values()) {
      if (!entry.timer) continue;
      clearTimeout(entry.timer);
      entry.timer = null;
      entry.remaining = Math.max(0, entry.remaining - (Date.now() - entry.startedAt));
    }
  },
  /** Restart them with the time each had left. */
  release() {
    if (!held) return;
    held = false;
    for (const [id, entry] of countdowns) if (!entry.timer) run(id, entry);
  },
};

export const toast = Object.assign(
  (title: string, options?: ToastOptions) => show("neutral", title, options),
  {
    success: (title: string, options?: ToastOptions) => show("success", title, options),
    error: (title: string, options?: ToastOptions) => show("error", title, options),
    info: (title: string, options?: ToastOptions) => show("info", title, options),
    warning: (title: string, options?: ToastOptions) => show("warning", title, options),
    dismiss,
  },
);
