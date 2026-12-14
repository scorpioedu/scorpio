"use client";

import * as React from "react";
import { findRarePrefixedUnit, parseQuantity } from "../../../functions/src/units";

interface NumericUnitHintProps {
  value: string;
}

/**
 * Quiet, non-spoiler unit parse preview beneath numeric student inputs. Confirms how the
 * deterministic unit parser reads the student's unit (and catches rare-prefix typos like "ks" or
 * unrecognized units) before submission, without ever inspecting or revealing the answer key.
 */
export function NumericUnitHint({ value }: NumericUnitHintProps) {
  const hint = React.useMemo(() => {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = parseQuantity(trimmed);
    if (!parsed) return null;
    if (parsed.unit && parsed.unitText) {
      const rare = findRarePrefixedUnit(parsed.unitText);
      if (rare) {
        return {
          tone: "warn" as const,
          text: `Unit read as "${parsed.unitText}" ("${rare}" is an unusual unit — double-check spelling).`,
        };
      }
      return {
        tone: "ok" as const,
        text: `Unit read: ${parsed.unitText}`,
      };
    }
    if (parsed.trailingText) {
      return {
        tone: "warn" as const,
        text: `Unit "${parsed.trailingText}" wasn't recognized — try spaces or * (e.g. kg*m/s or N*s).`,
      };
    }
    return null;
  }, [value]);

  if (!hint) return null;

  return (
    <p
      role="status"
      aria-live="polite"
      className={
        hint.tone === "warn"
          ? "text-xs text-amber-700 dark:text-amber-400"
          : "text-xs text-muted-foreground"
      }
    >
      {hint.text}
    </p>
  );
}
