"use client";
// The polite checks of beui.dev/components/blocks/signup-form: a field is flagged only once it has
// been left, and the message clears the moment it is fixed. Plus its length-weighted strength meter.

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import * as React from "react";
import { EASE_OUT, SPRING_LAYOUT } from "@/lib/ease";
import { cn } from "@/lib/utils";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Firebase refuses shorter passwords. */
export const MIN_PASSWORD = 6;

export type Field = "name" | "email" | "password";

/** The message for a field, or "" when it is fine. */
export function fieldProblem(field: Field, value: string): string {
  if (field === "name") return value.trim() ? "" : "Enter your name.";
  if (field === "email") {
    if (!value.trim()) return "Enter your email.";
    return EMAIL.test(value.trim()) ? "" : "That doesn’t look like an email address.";
  }
  if (!value) return "Choose a password.";
  return value.length < MIN_PASSWORD ? `Use at least ${MIN_PASSWORD} characters.` : "";
}

/** Which fields have been left, so only those show their problem. */
export function useLeftFields() {
  const [left, setLeft] = React.useState<ReadonlySet<Field>>(new Set());
  const leave = React.useCallback(
    (field: Field) => setLeft((cur) => (cur.has(field) ? cur : new Set(cur).add(field))),
    [],
  );
  const leaveAll = React.useCallback(() => setLeft(new Set(["name", "email", "password"])), []);
  return { left, leave, leaveAll };
}

/** The line under a field. Reserved space would push the form around, so it animates in. */
export function FieldError({ id, message }: { id: string; message: string }) {
  const reduce = useReducedMotion() ?? false;
  return (
    <AnimatePresence initial={false}>
      {message ? (
        <motion.p
          id={id}
          role="alert"
          initial={reduce ? { opacity: 0 } : { opacity: 0, height: 0, y: -4 }}
          animate={{ opacity: 1, height: "auto", y: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0, y: -4 }}
          transition={{ duration: 0.18, ease: EASE_OUT }}
          className="overflow-hidden text-xs text-destructive"
        >
          {message}
        </motion.p>
      ) : null}
    </AnimatePresence>
  );
}

/**
 * Strength 0–4, mostly from length (as NIST advises), with a little for using three kinds of
 * character. 0 means too short to use.
 */
export function passwordStrength(password: string): number {
  if (password.length < MIN_PASSWORD) return 0;
  let score = 1;
  if (password.length >= 12) score += 1;
  if (password.length >= 16) score += 1;
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((p) => p.test(password)).length;
  if (kinds >= 3) score += 1;
  return Math.min(score, 4);
}

const LABELS = ["Too short", "Weak", "Fair", "Good", "Strong"];
const COLORS = [
  "bg-destructive",
  "bg-destructive",
  "bg-amber-500",
  "bg-amber-400",
  "bg-emerald-500",
];

export function PasswordStrength({ password }: { password: string }) {
  const reduce = useReducedMotion() ?? false;
  const strength = passwordStrength(password);
  return (
    <AnimatePresence initial={false}>
      {password ? (
        <motion.div
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: EASE_OUT }}
          className="flex flex-col gap-1.5"
        >
          <div className="flex gap-1.5" aria-hidden>
            {[0, 1, 2, 3].map((index) => (
              <span
                key={index}
                className="h-1 flex-1 overflow-hidden rounded-full bg-muted-foreground/20"
              >
                <motion.span
                  initial={false}
                  animate={{ scaleX: index < strength ? 1 : 0 }}
                  transition={reduce ? { duration: 0 } : SPRING_LAYOUT}
                  className={cn("block h-full w-full origin-left rounded-full", COLORS[strength])}
                />
              </span>
            ))}
          </div>
          <p aria-live="polite" className="text-xs text-muted-foreground">
            Password strength: {LABELS[strength]}
            {strength > 0 && strength < 3 ? ". A longer one is stronger." : ""}
          </p>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
