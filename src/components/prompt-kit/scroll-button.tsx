"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ClickIcon } from "@/components/ui/click-icon";
import { ArrowDownIcon as AnimatedArrowDown } from "@animateicons/react/lucide/arrow-down-icon";
import { Button } from "@/components/ui/button";
import { EASE_OUT } from "@/lib/ease";
import { cn } from "@/lib/utils";

const JUMP_IN = { duration: 0.2, ease: EASE_OUT } as const;
const JUMP_OUT = { duration: 0.14, ease: EASE_OUT } as const;

export interface ScrollButtonProps extends React.ComponentProps<typeof Button> {
  containerRef?: React.RefObject<HTMLElement | null>;
}

export const ScrollButton = React.forwardRef<HTMLButtonElement, ScrollButtonProps>(
  ({ className, containerRef, onClick, ...props }, ref) => {
    const [visible, setVisible] = React.useState(false);
    const reduced = useReducedMotion();

    React.useEffect(() => {
      const el = containerRef?.current;
      if (!el) return;

      const checkScroll = () => {
        const { scrollTop, scrollHeight, clientHeight } = el;
        setVisible(scrollHeight - scrollTop - clientHeight > 120);
      };

      checkScroll();
      el.addEventListener("scroll", checkScroll, { passive: true });
      const observer =
        typeof ResizeObserver !== "undefined" ? new ResizeObserver(checkScroll) : null;
      observer?.observe(el);
      return () => {
        el.removeEventListener("scroll", checkScroll);
        observer?.disconnect();
      };
    }, [containerRef]);

    const scrollToBottom = (e: React.MouseEvent<HTMLButtonElement>) => {
      if (containerRef?.current) {
        containerRef.current.scrollTo({
          top: containerRef.current.scrollHeight,
          behavior: "smooth",
        });
      } else {
        window.scrollTo({
          top: document.body.scrollHeight,
          behavior: "smooth",
        });
      }
      onClick?.(e);
    };

    return (
      <AnimatePresence>
        {visible && (
          <motion.div
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0, transition: JUMP_IN }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 6, transition: JUMP_OUT }}
          >
            <Button
              aria-label="Scroll to bottom"
              ref={ref}
              size="icon"
              variant="outline"
              className={cn(
                "size-8 rounded-full border-border/80 bg-background shadow-sm hover:bg-muted transition-colors cursor-pointer",
                className,
              )}
              onClick={scrollToBottom}
              {...props}
            >
              <ClickIcon icon={AnimatedArrowDown} className="size-4" />
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    );
  },
);
ScrollButton.displayName = "ScrollButton";
