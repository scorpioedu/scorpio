"use client";

import dynamic from "next/dynamic";
import { useTopBarSlot } from "@/components/top-bar-slot";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight } from "lucide-react";
import { EASE_OUT } from "@/lib/ease";
import { NotificationsInbox } from "@/components/notifications-inbox";
import { useNotifications } from "@/hooks/use-notifications";
import { useDelayedIconHover } from "@/hooks/use-delayed-icon-hover";
import { MenuIcon } from "@animateicons/react/lucide/menu-icon";
import { PanelLeftCloseIcon } from "@animateicons/react/lucide/panel-left-close-icon";
import { PanelLeftOpenIcon } from "@animateicons/react/lucide/panel-left-open-icon";
import { XIcon } from "@animateicons/react/lucide/x-icon";
import type { AnimatedIcon } from "@/components/nav-animated-icons";
import { CompassLogo } from "@/components/ui/compass-logo";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAuth } from "@/contexts/auth-context";
import { UserAvatar } from "@/components/user-avatar";
import {
  AnimatedSidebar,
  AnimatedSidebarClose,
  AnimatedSidebarContent,
  AnimatedSidebarFooter,
  AnimatedSidebarGroup,
  AnimatedSidebarGroupContent,
  AnimatedSidebarGroupLabel,
  AnimatedSidebarHeader,
  AnimatedSidebarMenu,
  AnimatedSidebarMenuButton,
  type AnimatedSidebarMenuButtonProps,
  AnimatedSidebarMenuItem,
  AnimatedSidebarMenuSub,
  AnimatedSidebarMenuSubButton,
  AnimatedSidebarMenuSubItem,
  AnimatedSidebarProvider,
  AnimatedSidebarRail,
  AnimatedSidebarTrigger,
  useAnimatedSidebar,
  useRailTooltip,
  useSidebarReducedMotion,
} from "@/components/motion/animated-sidebar";

const SettingsDialog = dynamic(() =>
  import("@/components/settings-dialog").then((module) => module.SettingsDialog),
);

/** In a tagged workspace the open page's pill (the row's first span) and text take the accent. */
const TAGGED_ROW =
  "aria-[current=page]:text-primary dark:aria-[current=page]:text-accent-foreground aria-[current=page]:[&>span:first-child]:bg-primary/12";

interface NavLink {
  href: string;
  prefetch?: boolean;
  label: string;
  icon: AnimatedIcon;
  badge?: string;
  /** Other route prefixes that also mark this item active (pages grouped under it). */
  match?: string[];
  /** Pages listed under this item. The item then folds open instead of linking. */
  children?: NavChild[];
}

interface NavChild {
  href: string;
  prefetch?: boolean;
  label: string;
  /** Other route prefixes that also mark this child active. */
  match?: string[];
}

type NavItem = NavLink;

export interface NavSection {
  /** Omit for an unlabeled group. */
  label?: string;
  items: NavItem[];
  /** "bottom" pins the group to the bottom of the nav, above the profile footer. */
  placement?: "bottom";
}

/**
 * The clear look (see components/chrome-look.ts): a thin, lightly blurred see-through panel, and a
 * current page marked by a soft ring-free tint instead of an outlined box.
 */
const CLEAR_PANEL = cn(
  "h-dvh border-border/30 bg-background/40 backdrop-blur-md",
  "[&_[data-slot=sidebar-active]]:bg-foreground/[0.055]",
);

const ROOT_ROUTES = new Set(["/teacher", "/student", "/admin"]);

function routeMatches(path: string, href: string): boolean {
  if (ROOT_ROUTES.has(href)) return path === href;
  return path === href || path.startsWith(href + "/");
}

function isNavLinkActive(item: NavLink | NavChild, path: string | null): boolean {
  if (!path) return false;
  const own = [item.href, ...(item.match ?? [])].some((href) => routeMatches(path, href));
  if (own) return true;
  return "children" in item && !!item.children?.some((child) => isNavLinkActive(child, path));
}

/**
 * The name of the page showing at `path`: the open child page if there is one, otherwise the nav
 * item it belongs to. Null when the path is not in the nav.
 */
export function activeNavLabel(sections: NavSection[], path: string | null): string | null {
  for (const section of sections) {
    for (const item of section.items) {
      if (!isNavLinkActive(item, path)) continue;
      const child = item.children?.find((c) => isNavLinkActive(c, path));
      return child?.label ?? item.label;
    }
  }
  return null;
}

export interface AppSidebarProps {
  roleLabel: string;
  roleIcon?: React.ComponentType<{ className?: string }>;
  navSections: NavSection[];
  /** A small label beside the wordmark, for workspaces that need telling apart (admin). */
  tag?: string;
  isCollapsed: boolean;
  onToggle: () => void;
  sample?: {
    activeHref: string;
    onSelect: (href: string) => void;
  };
  /** The page's top bar has the collapse button, so the footer leaves it out. */
  collapseInTopBar?: boolean;
  /** No fill of its own: the page's surface shows through, with a hairline edge (desktop only). */
  clear?: boolean;
}

/**
 * A sidebar row whose icon plays its animation when the row is clicked. The row, not
 * the icon, is the trigger, so the whole button reacts.
 */
function NavMenuButton({
  icon: Icon,
  onClick,
  onMouseEnter,
  onMouseLeave,
  ...props
}: Omit<AnimatedSidebarMenuButtonProps, "icon"> & {
  icon: AnimatedIcon;
  ref?: React.Ref<HTMLButtonElement | HTMLAnchorElement>;
}) {
  const { ref, triggerProps } = useDelayedIconHover();
  return (
    <AnimatedSidebarMenuButton
      {...props}
      icon={<Icon ref={ref} size={20} />}
      onClick={onClick}
      onMouseEnter={(event) => {
        onMouseEnter?.(event);
        triggerProps.onMouseEnter();
      }}
      onMouseLeave={(event) => {
        onMouseLeave?.(event);
        triggerProps.onMouseLeave();
      }}
    />
  );
}

/** The collapse/expand button in the sidebar footer. */
function CollapseTrigger({ isCollapsed }: { isCollapsed: boolean }) {
  const { ref, triggerProps } = useDelayedIconHover();
  const Icon = isCollapsed ? PanelLeftOpenIcon : PanelLeftCloseIcon;
  return (
    <AnimatedSidebarTrigger
      {...triggerProps}
      className="size-9 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
      aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
    >
      <Icon ref={ref} size={18} />
    </AnimatedSidebarTrigger>
  );
}

/** The menu button in the mobile top bar. */
function MobileMenuTrigger() {
  const { ref, triggerProps } = useDelayedIconHover();
  return (
    <AnimatedSidebarTrigger
      {...triggerProps}
      className="size-11 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
      aria-label="Open sidebar"
    >
      <MenuIcon ref={ref} size={20} />
    </AnimatedSidebarTrigger>
  );
}

/** The close button at the top of the mobile drawer. */
function MobileCloseButton() {
  const { ref, triggerProps } = useDelayedIconHover();
  return (
    <AnimatedSidebarClose
      {...triggerProps}
      className="ml-auto size-11 text-muted-foreground hover:text-foreground hover:bg-muted md:hidden"
    >
      <XIcon ref={ref} size={18} aria-hidden="true" />
    </AnimatedSidebarClose>
  );
}

/**
 * The profile row in the sidebar footer, which opens Settings. Folded to the icon rail it is just
 * the avatar, named in a tooltip. The Settings code loads the first time it is opened.
 */
function ProfileSettingsButton({
  avatar,
  uid,
  fallback,
  displayName,
  photoURL,
  name,
  email,
  isCollapsed,
}: {
  avatar?: string | null;
  uid?: string;
  /** The role label, for the initials when there is no name or email. */
  fallback: string;
  /** The person's own name, if any; `name` may be the role label instead. */
  displayName: string;
  photoURL?: string;
  name: string;
  email: string;
  isCollapsed: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const { isMobile, reduce } = useAnimatedSidebar();
  const collapsed = isCollapsed && !isMobile;
  const tip = useRailTooltip(collapsed);
  const labelTransition = reduce
    ? { duration: 0.12 }
    : collapsed
      ? { duration: 0.12, ease: EASE_OUT }
      : { duration: 0.2, delay: 0.08, ease: EASE_OUT };

  return (
    <>
      <Tooltip {...tip}>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={`Settings for ${name}`}
            onClick={() => {
              setLoaded(true);
              setOpen(true);
            }}
            className="group/profile flex w-full cursor-pointer items-center gap-3 overflow-hidden rounded-xl px-[7px] py-1.5 text-left transition-colors hover:bg-foreground/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <UserAvatar
              avatar={avatar}
              uid={uid}
              name={displayName}
              email={email}
              fallback={fallback}
              photoURL={photoURL}
              className="rounded-xl border border-primary/20 font-bold"
            />
            <motion.span
              initial={false}
              animate={{
                opacity: collapsed ? 0 : 1,
                x: collapsed ? -4 : 0,
              }}
              transition={labelTransition}
              aria-hidden={collapsed}
              className={cn("min-w-0 flex-1", collapsed && "pointer-events-none")}
            >
              <span className="block truncate text-sm font-semibold leading-tight text-foreground">
                {name}
              </span>
              {email && (
                <span className="block truncate text-xs text-muted-foreground">{email}</span>
              )}
            </motion.span>
            <motion.span
              initial={false}
              animate={{
                opacity: collapsed ? 0 : 1,
                x: collapsed ? -4 : 0,
              }}
              transition={labelTransition}
              aria-hidden="true"
              className={cn("shrink-0", collapsed && "pointer-events-none")}
            >
              <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover/profile:translate-x-0.5" />
            </motion.span>
          </button>
        </TooltipTrigger>
        <TooltipContent side="right" sideOffset={10}>
          Settings
          <span className="block opacity-70">{name}</span>
        </TooltipContent>
      </Tooltip>
      {loaded && <SettingsDialog open={open} onOpenChange={setOpen} />}
    </>
  );
}

function SidebarFooterSection({
  roleLabel,
  isCollapsed,
  collapseInTopBar,
}: {
  roleLabel: string;
  isCollapsed: boolean;
  collapseInTopBar?: boolean;
}) {
  const { profile, user, seed } = useAuth();
  const displayProfile = profile ?? seed?.profile;
  const uid = user?.uid ?? seed?.uid;
  const legacyName = (profile as { name?: string } | null)?.name ?? seed?.profile.name;
  const displayName = displayProfile?.displayName || legacyName || user?.displayName || "";
  const email = user?.email || displayProfile?.email || "";
  // Google photos are deprecated: only the admin workspace still shows one.
  const photoURL = roleLabel === "Admin" ? user?.photoURL || profile?.photoURL || "" : "";

  return (
    <AnimatedSidebarFooter className="gap-2.5 border-t border-border/30 p-3">
      {/* With the collapse button in the top bar, the profile row itself opens Settings. */}
      {collapseInTopBar ? (
        <ProfileSettingsButton
          avatar={displayProfile?.avatar}
          uid={uid}
          fallback={roleLabel}
          displayName={displayName}
          photoURL={photoURL}
          name={displayName || roleLabel}
          email={email}
          isCollapsed={isCollapsed}
        />
      ) : (
        <>
          {/* User profile card */}
          <div className="flex items-center gap-3 rounded-xl p-1.5 transition-colors hover:bg-muted/40 group-data-[state=collapsed]/sidebar:justify-center">
            <UserAvatar
              avatar={displayProfile?.avatar}
              uid={uid}
              name={displayName}
              email={email}
              fallback={roleLabel}
              photoURL={photoURL}
              className="rounded-xl border border-primary/20 font-bold"
            />
            <div className="min-w-0 flex-1 group-data-[state=collapsed]/sidebar:hidden">
              <p className="truncate text-sm font-semibold text-foreground leading-tight">
                {displayName || roleLabel}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {email || `${roleLabel.toLowerCase()}@scorpio.edu`}
              </p>
            </div>
          </div>

          {/* Control row: Settings & Collapse Toggle */}
          <div className="flex items-center justify-between pt-1 border-t border-border/20 group-data-[state=collapsed]/sidebar:flex-col group-data-[state=collapsed]/sidebar:gap-2">
            <div className="flex items-center gap-1 group-data-[state=collapsed]/sidebar:flex-col">
              <SettingsDialog />
            </div>
            <CollapseTrigger isCollapsed={isCollapsed} />
          </div>
        </>
      )}
    </AnimatedSidebarFooter>
  );
}

export function AppSidebar({
  roleLabel,
  roleIcon: RoleIcon,
  navSections,
  tag,
  isCollapsed,
  onToggle,
  sample,
  collapseInTopBar,
  clear,
}: AppSidebarProps) {
  const pathname = usePathname();
  const slot = useTopBarSlot();
  const currentPath = sample ? sample.activeHref : pathname;
  const reduce = useSidebarReducedMotion();
  const { notifications, loading, refresh, setRead, markAllRead } = useNotifications({
    enabled: !sample,
  });
  // Groups the user folded open or shut. Until they do, a group is open while one of its pages
  // is showing, so it unfolds by itself when you land on it.
  const [toggledGroups, setToggledGroups] = useState<Record<string, boolean>>({});

  return (
    <AnimatedSidebarProvider
      open={!isCollapsed}
      keyboardShortcut={!sample}
      onOpenChange={(nextOpen) => {
        if (nextOpen === isCollapsed) {
          onToggle();
        }
      }}
      className="flex-col md:flex-row min-h-0 shrink-0 w-full md:w-auto"
    >
      {/* Mobile top navigation header */}
      <div className="md:hidden flex h-14 w-full items-center justify-between px-4 border-b border-border/40 bg-background/80 backdrop-blur-md sticky top-0 z-30 shrink-0">
        <div className="flex min-w-0 items-center gap-2.5">
          <CompassLogo className="size-6 shrink-0 text-foreground" />
          {!sample && (
            <span className="truncate text-base font-semibold tracking-tight">
              {activeNavLabel(navSections, currentPath) ?? roleLabel}
            </span>
          )}
        </div>
        <div className="-mr-2 flex shrink-0 items-center gap-1">
          {!sample && <div ref={slot?.setMobileSupport} />}
          {!sample && (
            <NotificationsInbox
              notifications={notifications}
              loading={loading}
              onOpen={refresh}
              onToggleRead={setRead}
              onMarkAllRead={markAllRead}
              side="bottom"
              align="end"
            />
          )}
          <MobileMenuTrigger />
        </div>
      </div>

      {/* Main Animated Sidebar */}
      <AnimatedSidebar
        ariaLabel={`${roleLabel} workspace`}
        mobileSide={sample ? "left" : "right"}
        collapsible="icon"
        className="min-h-0"
        panelClassName={
          sample
            ? "static h-full border-border/40 bg-card"
            : clear
              ? CLEAR_PANEL
              : "h-dvh border-border/40 bg-card/60 backdrop-blur-xl"
        }
      >
        {/* Minimal, clean top header without slop; height locked to AppTopBar (60px) */}
        <AnimatedSidebarHeader className="relative flex h-15 shrink-0 flex-row items-center justify-between gap-2 px-[22px] py-0">
          <div className="flex min-w-0 items-center gap-2">
            {/* Expanded: crisp CompassLogo; Collapsed: crossfades smoothly in place into the Notification Bell */}
            <div className="relative size-8 shrink-0 text-foreground">
              <motion.div
                initial={false}
                animate={{
                  opacity: isCollapsed && !sample ? 0 : 1,
                  scale: isCollapsed && !sample ? 0.72 : 1,
                }}
                transition={{ duration: reduce ? 0.1 : 0.18, ease: EASE_OUT }}
                aria-hidden={isCollapsed && !sample}
                className={cn(
                  "absolute inset-0 flex items-center justify-center",
                  isCollapsed && !sample && "pointer-events-none",
                )}
              >
                <CompassLogo className="size-6 text-foreground" />
              </motion.div>
              <AnimatePresence initial={false}>
                {isCollapsed && !sample && (
                  <motion.div
                    key="collapsed-bell"
                    initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.72 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.72 }}
                    transition={{ duration: reduce ? 0.1 : 0.18, ease: EASE_OUT }}
                    className="absolute inset-0 flex items-center justify-center"
                  >
                    <NotificationsInbox
                      notifications={notifications}
                      loading={loading}
                      onOpen={refresh}
                      onToggleRead={setRead}
                      onMarkAllRead={markAllRead}
                      side="right"
                      align="start"
                      showTooltip
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            {!sample && (
              <span className="font-inter text-[17px] font-black tracking-tight md:hidden">
                Scorpio
              </span>
            )}
            {tag && (
              <motion.span
                initial={false}
                animate={{
                  opacity: isCollapsed ? 0 : 1,
                  x: isCollapsed ? -4 : 0,
                }}
                transition={
                  reduce
                    ? { duration: 0.12 }
                    : isCollapsed
                      ? { duration: 0.12, ease: EASE_OUT }
                      : { duration: 0.2, delay: 0.08, ease: EASE_OUT }
                }
                aria-hidden={isCollapsed}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary dark:text-accent-foreground",
                  isCollapsed && "pointer-events-none",
                )}
              >
                {RoleIcon && <RoleIcon className="size-3 shrink-0" aria-hidden="true" />}
                {tag}
              </motion.span>
            )}
          </div>
          <div className="pointer-events-none absolute inset-y-0 right-4 hidden items-center md:flex">
            <AnimatePresence initial={false}>
              {!isCollapsed && !sample && (
                <motion.div
                  key="sidebar-bell"
                  variants={{
                    hidden: reduce ? { opacity: 0 } : { opacity: 0, scale: 0.85, x: 4 },
                    visible: reduce
                      ? { opacity: 1, transition: { duration: 0.12 } }
                      : {
                          opacity: 1,
                          scale: 1,
                          x: 0,
                          transition: { duration: 0.18, delay: 0.08, ease: EASE_OUT },
                        },
                    exit: reduce
                      ? { opacity: 0, transition: { duration: 0.1 } }
                      : {
                          opacity: 0,
                          scale: 0.85,
                          x: 4,
                          transition: { duration: 0.1, ease: EASE_OUT },
                        },
                  }}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="pointer-events-auto"
                >
                  <NotificationsInbox
                    notifications={notifications}
                    loading={loading}
                    onOpen={refresh}
                    onToggleRead={setRead}
                    onMarkAllRead={markAllRead}
                    side="bottom"
                    align="start"
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <MobileCloseButton />
        </AnimatedSidebarHeader>

        <AnimatedSidebarContent className="px-2.5 py-2">
          {navSections.map((section, sectionIndex) => (
            <AnimatedSidebarGroup
              key={section.label ?? `section-${sectionIndex}`}
              className={section.placement === "bottom" ? "mt-auto py-1" : "py-1"}
            >
              {section.label && (
                <AnimatedSidebarGroupLabel>{section.label}</AnimatedSidebarGroupLabel>
              )}
              <AnimatedSidebarGroupContent>
                <AnimatedSidebarMenu pillClassName={clear ? "bg-foreground/[0.04]" : undefined}>
                  {section.items.map((item) => {
                    const isActive = isNavLinkActive(item, currentPath);

                    if (item.children?.length) {
                      const isOpen = toggledGroups[item.href] ?? isActive;
                      return (
                        <AnimatedSidebarMenuItem key={item.href}>
                          <NavMenuButton
                            isActive={isActive}
                            ariaExpanded={isOpen}
                            icon={item.icon}
                            onSelect={() =>
                              setToggledGroups((current) => ({ ...current, [item.href]: !isOpen }))
                            }
                          >
                            {item.label}
                          </NavMenuButton>
                          <AnimatedSidebarMenuSub open={isOpen}>
                            {item.children.map((child) => (
                              <AnimatedSidebarMenuSubItem key={child.href}>
                                <AnimatedSidebarMenuSubButton
                                  href={sample ? undefined : child.href}
                                  prefetch={child.prefetch}
                                  isActive={isNavLinkActive(child, currentPath)}
                                  onSelect={sample ? () => sample.onSelect(child.href) : undefined}
                                  className={cn(
                                    "text-sm",
                                    clear &&
                                      (isNavLinkActive(child, currentPath)
                                        ? "bg-foreground/[0.05] font-medium text-foreground"
                                        : "hover:bg-foreground/[0.04]"),
                                  )}
                                >
                                  {child.label}
                                </AnimatedSidebarMenuSubButton>
                              </AnimatedSidebarMenuSubItem>
                            ))}
                          </AnimatedSidebarMenuSub>
                        </AnimatedSidebarMenuItem>
                      );
                    }

                    return (
                      <AnimatedSidebarMenuItem key={item.href}>
                        <NavMenuButton
                          href={sample ? undefined : item.href}
                          prefetch={item.prefetch}
                          isActive={isActive}
                          className={cn(
                            !clear && tag && TAGGED_ROW,
                            !sample &&
                              "max-md:min-h-12 max-md:text-base max-md:aria-[current=page]:text-accent-foreground max-md:[&_[data-slot=sidebar-active]]:bg-primary/10",
                          )}
                          onSelect={sample ? () => sample.onSelect(item.href) : undefined}
                          icon={item.icon}
                          badge={
                            item.badge ? (
                              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                                {item.badge}
                              </span>
                            ) : undefined
                          }
                        >
                          {item.label}
                        </NavMenuButton>
                      </AnimatedSidebarMenuItem>
                    );
                  })}
                </AnimatedSidebarMenu>
              </AnimatedSidebarGroupContent>
            </AnimatedSidebarGroup>
          ))}
        </AnimatedSidebarContent>

        {sample ? (
          <AnimatedSidebarFooter className="gap-2.5 border-t border-border/30 p-3">
            <div className="flex items-center gap-3 rounded-xl p-1.5 transition-colors hover:bg-muted/40 group-data-[state=collapsed]/sidebar:justify-center">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-primary/20 bg-primary/10 text-xs font-bold text-primary">
                MC
              </span>
              <div className="min-w-0 flex-1 group-data-[state=collapsed]/sidebar:hidden">
                <p className="truncate text-sm font-semibold text-foreground leading-tight">
                  Dr. Maya Chen
                </p>
                <p className="truncate text-xs text-muted-foreground">Sample teacher</p>
              </div>
            </div>

            <div className="hidden items-center justify-end border-t border-border/20 pt-1 md:flex group-data-[state=collapsed]/sidebar:justify-center">
              <CollapseTrigger isCollapsed={isCollapsed} />
            </div>
          </AnimatedSidebarFooter>
        ) : (
          <SidebarFooterSection
            roleLabel={roleLabel}
            isCollapsed={isCollapsed}
            collapseInTopBar={collapseInTopBar}
          />
        )}

        <AnimatedSidebarRail />
      </AnimatedSidebar>
    </AnimatedSidebarProvider>
  );
}
