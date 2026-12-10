"use client";

import { LayoutGroup, motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/*
 * The docs sidebar, in the marketing site's format: small mono group labels, plain link names, and
 * one soft highlight behind the open page that slides to the next page when you navigate.
 */

const groups = [
  {
    label: "Scorpio",
    items: [
      { title: "About", href: "/about" },
      { title: "Research", href: "/research" },
      { title: "Sustainability", href: "/sustainability" },
    ],
  },
  {
    label: "Legal and support",
    items: [
      { title: "Schools and families", href: "/schools" },
      { title: "Privacy", href: "/privacy" },
      { title: "Terms", href: "/terms" },
      { title: "Contact", href: "/contact" },
    ],
  },
];

export function DocsSidebar({
  id = "docs-sidebar",
  onNavigate,
}: {
  /** Unique per rendered sidebar, so the desktop and phone highlights never share an animation. */
  id?: string;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const reduced = useReducedMotion();

  return (
    <LayoutGroup id={id}>
      <nav aria-label="Documentation" className="flex flex-col gap-8">
        {groups.map((group) => (
          <div key={group.label}>
            <p className="px-3 font-mono text-xs lowercase text-muted-foreground">{group.label}</p>
            <ul role="list" className="mt-2 grid list-none gap-0.5">
              {group.items.map((item) => {
                const isActive = pathname === item.href || pathname?.startsWith(item.href + "/");
                return (
                  <li key={item.href} className="relative">
                    {isActive && (
                      <motion.span
                        layoutId="active"
                        aria-hidden="true"
                        transition={
                          reduced
                            ? { duration: 0 }
                            : { type: "spring", stiffness: 500, damping: 40 }
                        }
                        className="absolute inset-0 rounded-lg bg-muted"
                      />
                    )}
                    <Link
                      href={item.href}
                      onNavigate={onNavigate}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "relative block rounded-lg px-3 py-1.5 text-[15px] tracking-[-0.01em] transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                        isActive
                          ? "font-medium text-foreground"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {item.title}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </LayoutGroup>
  );
}
