"use client";

import * as React from "react";
import { Check, Copy } from "lucide-react";
import { SwapIcon, SwapText } from "@/components/motion/swap";
import { Button } from "@/components/ui/button";
import { useCopy } from "@/hooks/use-copy";

/** The inside of a copy control: icon and label swap to a check and "Copied". */
export function CopyLabel({
  copied,
  label = "Copy",
  copiedLabel = "Copied",
  icon,
  iconOnly = false,
  iconClassName,
}: {
  copied: boolean;
  label?: string;
  copiedLabel?: string;
  /** The resting icon. Default: copy. */
  icon?: React.ReactNode;
  iconOnly?: boolean;
  iconClassName?: string;
}) {
  return (
    <>
      <SwapIcon value={copied ? "copied" : "copy"} className={iconClassName}>
        {copied ? <Check /> : (icon ?? <Copy />)}
      </SwapIcon>
      {!iconOnly && <SwapText>{copied ? copiedLabel : label}</SwapText>}
      <span className="sr-only" aria-live="polite">
        {copied && iconOnly ? copiedLabel : ""}
      </span>
    </>
  );
}

type CopyButtonProps = Omit<React.ComponentProps<typeof Button>, "asChild" | "children"> & {
  /** Visible label, or the accessible name when `iconOnly`. */
  label?: string;
  copiedLabel?: string;
  icon?: React.ReactNode;
  iconOnly?: boolean;
  iconClassName?: string;
  /** Shown in a toast when the copy fails. */
  error?: string;
} & (
    | { text: string | (() => string); onCopy?: never }
    /** Copies by itself and says whether it worked. */
    | { text?: never; onCopy: () => Promise<boolean> }
  );

/** A button that copies text and says so on itself, only once the copy really worked. */
export function CopyButton({
  text,
  onCopy,
  label = "Copy",
  copiedLabel = "Copied",
  icon,
  iconOnly = false,
  iconClassName,
  error,
  onClick,
  ...props
}: CopyButtonProps) {
  const { copied, copy, markCopied } = useCopy({ error });
  return (
    <Button
      type="button"
      aria-label={iconOnly ? label : undefined}
      {...props}
      onClick={async (event) => {
        onClick?.(event);
        if (onCopy) {
          if (await onCopy()) markCopied();
        } else if (text !== undefined) {
          await copy(typeof text === "function" ? text() : text);
        }
      }}
    >
      <CopyLabel
        copied={copied}
        label={label}
        copiedLabel={copiedLabel}
        icon={icon}
        iconOnly={iconOnly}
        iconClassName={iconClassName}
      />
    </Button>
  );
}
