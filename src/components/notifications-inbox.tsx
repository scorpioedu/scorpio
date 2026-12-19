"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type Ref } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { IconHandle } from "@animateicons/react";
import { BellIcon } from "@animateicons/react/lucide/bell-icon";
import { Bell, Check, ChevronRight, CircleDot } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDelayedIconHover } from "@/hooks/use-delayed-icon-hover";
import { EASE_OUT, SPRING_SWAP } from "@/lib/ease";
import { type AppNotification, formatNotificationTime } from "@/lib/notifications";
import { cn } from "@/lib/utils";

const subscribeNoop = () => () => {};

/**
 * Notification bell + Scorpio-styled inbox popover with a soft background blur scrim.
 * Accepts live notifications from a parent hook/provider; shows a quiet empty state when none exist.
 */
export function NotificationsInbox({
  notifications = [],
  loading = false,
  onToggleRead,
  onMarkAllRead,
  onOpen,
  align = "start",
  disableNavigation = false,
  className,
}: {
  notifications?: AppNotification[];
  loading?: boolean;
  onToggleRead?: (id: string, read: boolean) => void;
  onMarkAllRead?: () => void;
  onOpen?: () => void;
  align?: "start" | "end";
  disableNavigation?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const reduce = useReducedMotion() ?? false;
  const isClient = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );

  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [activeItem, setActiveItem] = useState<AppNotification | null>(null);
  const [triggerRect, setTriggerRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const { ref: bellIconRef, triggerProps: bellTriggerProps } = useDelayedIconHover(0);
  const { ref: elevatedBellIconRef, triggerProps: elevatedBellTriggerProps } =
    useDelayedIconHover(0);

  const isRead = (item: AppNotification) => Boolean(item.readAt);
  const unreadCount = notifications.filter((item) => !isRead(item)).length;
  const visibleItems =
    filter === "unread" ? notifications.filter((item) => !isRead(item)) : notifications;

  const prevUnreadCount = useRef(unreadCount);
  useEffect(() => {
    const increased = unreadCount > prevUnreadCount.current;
    prevUnreadCount.current = unreadCount;
    if (!increased || reduce) return;
    bellIconRef.current?.stopAnimation();
    const frame = requestAnimationFrame(() => bellIconRef.current?.startAnimation());
    return () => cancelAnimationFrame(frame);
  }, [unreadCount, reduce, bellIconRef]);

  useEffect(() => {
    if (!open) return;
    const syncRect = () => {
      const r = triggerRef.current?.getBoundingClientRect();
      if (r) setTriggerRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    };
    const observer =
      typeof ResizeObserver !== "undefined" && triggerRef.current
        ? new ResizeObserver(syncRect)
        : null;
    if (observer && triggerRef.current) observer.observe(triggerRef.current);
    window.addEventListener("resize", syncRect);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", syncRect);
    };
  }, [open]);

  const handleOpenChange = (next: boolean) => {
    if (next) {
      const r = triggerRef.current?.getBoundingClientRect();
      setTriggerRect(r ? { top: r.top, left: r.left, width: r.width, height: r.height } : null);
      onOpen?.();
    }
    setOpen(next);
  };

  const handleMarkAllRead = () => {
    onMarkAllRead?.();
    if (filter === "unread") {
      setFilter("all");
    }
  };

  const opensDialog = (item: AppNotification) =>
    item.kind === "support_reply" || Boolean(item.body && !item.href);

  const handleItemClick = (item: AppNotification) => {
    if (!isRead(item)) {
      onToggleRead?.(item.id, true);
    }
    if (opensDialog(item)) {
      setOpen(false);
      setActiveItem(item);
      return;
    }
    if (item.href && !disableNavigation) {
      setOpen(false);
      router.push(item.href);
    }
  };

  const renderBellFace = (iconRef: Ref<IconHandle>) => (
    <span className="relative grid size-[18px] shrink-0 place-items-center">
      <BellIcon ref={iconRef} size={18} />
      <AnimatePresence initial={false}>
        {unreadCount > 0 && (
          <motion.span
            key="bell-dot"
            aria-hidden="true"
            initial={reduce ? { opacity: 0 } : { scale: 0.25, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={
              reduce
                ? { opacity: 0, transition: { duration: 0.1 } }
                : { scale: 0.25, opacity: 0, transition: { duration: 0.16, ease: EASE_OUT } }
            }
            transition={reduce ? { duration: 0.12 } : SPRING_SWAP}
            className="pointer-events-none absolute top-[1px] right-[1px] size-1.5 rounded-full bg-primary ring-2 ring-background"
          />
        )}
      </AnimatePresence>
    </span>
  );

  return (
    <>
      {isClient &&
        createPortal(
          <AnimatePresence>
            {open && (
              <>
                <motion.div
                  key="notifications-scrim"
                  aria-hidden="true"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: reduce ? 0.1 : 0.18, ease: EASE_OUT }}
                  className="fixed inset-0 z-40 bg-background/40 backdrop-blur-[3px]"
                />
                {triggerRect && (
                  <motion.button
                    key="notifications-elevated-bell"
                    type="button"
                    {...elevatedBellTriggerProps}
                    aria-label="Close notifications"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: reduce ? 0.08 : 0.14, ease: EASE_OUT }}
                    onClick={() => setOpen(false)}
                    style={{
                      top: triggerRect.top,
                      left: triggerRect.left,
                      width: triggerRect.width,
                      height: triggerRect.height,
                    }}
                    className="fixed z-50 grid cursor-pointer place-items-center rounded-lg border border-border/80 bg-popover/95 text-foreground shadow-sm transition-colors hover:bg-muted/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {renderBellFace(elevatedBellIconRef)}
                  </motion.button>
                )}
              </>
            )}
          </AnimatePresence>,
          document.body,
        )}

      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger asChild>
          <button
            ref={triggerRef}
            type="button"
            {...bellTriggerProps}
            aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
            className={cn(
              "relative grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              className,
            )}
          >
            {renderBellFace(bellIconRef)}
          </button>
        </PopoverTrigger>

        <PopoverContent
          align={align}
          sideOffset={10}
          className="w-[min(25rem,calc(100vw-1rem))] overflow-hidden rounded-2xl border border-border bg-popover p-0 text-popover-foreground shadow-2xl dark:ring-1 dark:ring-white/10"
        >
          <Tabs
            value={filter}
            onValueChange={(next) => setFilter(next as "all" | "unread")}
            variant="underline"
            className="gap-0"
          >
            {/* Header */}
            <div className="border-b border-border/60 px-4 pt-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-baseline gap-2">
                  <h2 className="text-sm font-semibold tracking-tight text-foreground">
                    Notifications
                  </h2>
                  {unreadCount > 0 && (
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {unreadCount} unread
                    </span>
                  )}
                </div>

                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="cursor-pointer text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Mark all read
                  </button>
                )}
              </div>

              <TabsList className="mt-2 h-auto w-full justify-start gap-5 rounded-none bg-transparent p-0">
                <TabsTrigger
                  value="all"
                  className="flex-none rounded-none px-0 py-2 text-xs font-medium"
                >
                  All
                </TabsTrigger>
                <TabsTrigger
                  value="unread"
                  className="group flex-none gap-1.5 rounded-none px-0 py-2 text-xs font-medium"
                >
                  <span>Unread</span>
                  {unreadCount > 0 && (
                    <span className="rounded-full bg-muted px-1.5 py-px text-[10px] font-semibold tabular-nums text-muted-foreground transition-colors group-data-[state=active]:bg-primary/12 group-data-[state=active]:text-primary">
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  )}
                </TabsTrigger>
              </TabsList>
            </div>

            {/* Feed */}
            <div className="max-h-[min(24rem,60vh)] overflow-y-auto">
              {loading && visibleItems.length === 0 ? (
                <ul className="divide-y divide-border/50" aria-label="Loading notifications">
                  {[0, 1, 2].map((index) => (
                    <li key={index} className="flex items-start gap-3 px-4 py-3.5">
                      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-muted" />
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="h-3.5 w-3/5 animate-pulse rounded bg-muted" />
                        <div className="h-3 w-4/5 animate-pulse rounded bg-muted/70" />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : visibleItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-11 text-center">
                  <span className="mb-3 grid size-10 place-items-center rounded-full border border-border/60 bg-muted/40 text-muted-foreground">
                    <Bell className="size-4" aria-hidden="true" />
                  </span>
                  <p className="text-sm font-medium text-foreground">
                    {filter === "unread" ? "Nothing unread" : "No notifications yet"}
                  </p>
                  <p className="mt-1 max-w-[17rem] text-xs leading-relaxed text-muted-foreground">
                    {filter === "unread"
                      ? "You're caught up on recent activity."
                      : "Assignment updates, feedback, and class activity will show up here."}
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-border/50">
                  {visibleItems.map((item) => {
                    const read = isRead(item);
                    const hasDetail = opensDialog(item);
                    const canNavigate = Boolean(item.href && !disableNavigation);
                    const interactive = canNavigate || hasDetail || !read;
                    return (
                      <li
                        key={item.id}
                        className={cn(
                          "reveal-item group relative flex items-start gap-3 px-4 py-3.5 transition-colors",
                          interactive && "hover:bg-muted/45",
                        )}
                      >
                        <button
                          type="button"
                          disabled={!interactive}
                          onClick={() => handleItemClick(item)}
                          aria-label={item.title}
                          className={cn(
                            "absolute inset-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                            interactive ? "cursor-pointer" : "cursor-default",
                          )}
                        />

                        <motion.span
                          aria-hidden="true"
                          initial={false}
                          animate={{
                            scale: read ? 0 : 1,
                            opacity: read ? 0 : 1,
                          }}
                          transition={
                            reduce ? { duration: 0.1 } : { duration: 0.18, ease: EASE_OUT }
                          }
                          className="pointer-events-none relative mt-2 size-1.5 shrink-0 rounded-full bg-primary"
                        />

                        <div className="pointer-events-none relative min-w-0 flex-1 space-y-1">
                          <div className="flex items-baseline justify-between gap-3">
                            <p
                              className={cn(
                                "truncate text-sm leading-snug transition-colors",
                                read
                                  ? "font-normal text-muted-foreground"
                                  : "font-medium text-foreground",
                              )}
                            >
                              {item.title}
                            </p>
                            <span className="shrink-0 text-[11px] text-muted-foreground/80 tabular-nums">
                              {formatNotificationTime(item.createdAt)}
                            </span>
                          </div>

                          {(item.detail || onToggleRead || canNavigate || hasDetail) && (
                            <div className="flex items-center justify-between gap-3">
                              <p className="min-w-0 flex-1 truncate text-xs leading-relaxed text-muted-foreground">
                                {item.detail ?? ""}
                              </p>

                              <div className="flex shrink-0 items-center gap-1">
                                {onToggleRead && (
                                  <button
                                    type="button"
                                    onClick={() => onToggleRead(item.id, !read)}
                                    title={read ? "Mark as unread" : "Mark as read"}
                                    aria-label={
                                      read
                                        ? `Mark "${item.title}" as unread`
                                        : `Mark "${item.title}" as read`
                                    }
                                    className="pointer-events-auto relative z-10 grid size-6 cursor-pointer place-items-center rounded-md text-muted-foreground opacity-0 transition-all hover:bg-foreground/[0.08] hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover:opacity-100 group-focus-within:opacity-100 max-md:opacity-100"
                                  >
                                    {read ? (
                                      <CircleDot className="size-3.5" aria-hidden="true" />
                                    ) : (
                                      <Check className="size-3.5" aria-hidden="true" />
                                    )}
                                  </button>
                                )}

                                {(canNavigate || hasDetail) && (
                                  <ChevronRight
                                    aria-hidden="true"
                                    className="size-3.5 text-muted-foreground/45 transition-transform group-hover:translate-x-0.5 group-hover:text-muted-foreground"
                                  />
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </Tabs>
        </PopoverContent>
      </Popover>

      <Dialog open={activeItem !== null} onOpenChange={(next) => !next && setActiveItem(null)}>
        <DialogContent className="sm:max-w-md">
          {activeItem && (
            <>
              <DialogHeader>
                <DialogTitle className="text-base">{activeItem.title}</DialogTitle>
                <DialogDescription className="text-xs">
                  {activeItem.kind === "support_reply"
                    ? `The Scorpio team · ${formatNotificationTime(activeItem.createdAt)}`
                    : formatNotificationTime(activeItem.createdAt)}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3">
                {activeItem.quote && (
                  <div className="rounded-xl border border-border/60 bg-muted/45 px-3.5 py-2.5">
                    <p className="mb-1 text-[11px] font-medium text-muted-foreground">You wrote</p>
                    <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-muted-foreground">
                      {activeItem.quote}
                    </p>
                  </div>
                )}

                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
                  {activeItem.body ?? activeItem.detail}
                </p>
              </div>

              <DialogFooter>
                <Button size="sm" onClick={() => setActiveItem(null)}>
                  Got it
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
