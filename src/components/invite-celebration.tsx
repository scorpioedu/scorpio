"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { confetti } from "@/lib/confetti";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/ui/logo";

type Kind = "network" | "class";

const COPY: Record<Kind, { eyebrow: string; title: string; body: string }> = {
  network: {
    eyebrow: "Teacher invitation",
    title: "You're invited to use Scorpio",
    body: "The Scorpio team has given you access. Create your account to get started.",
  },
  class: {
    eyebrow: "Class invitation",
    title: "You're invited to join a class",
    body: "Your teacher has saved you a seat. Create your account and you'll land straight in the class.",
  },
};

/** One burst while the dialog opens. */
function Confetti() {
  useEffect(() => confetti(), []);
  return null;
}

export function InviteCelebration({ kind, code }: { kind: Kind; code: string }) {
  const storageKey = `scorpio-invite-celebrated:${code}`;
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!code) return;
    try {
      if (sessionStorage.getItem(storageKey)) return;
    } catch {
      // Storage blocked: show it once for this mount.
    }
    const t = setTimeout(() => {
      try {
        sessionStorage.setItem(storageKey, "1");
      } catch {}
      setOpen(true);
    }, 350);
    return () => clearTimeout(t);
  }, [code, storageKey]);

  const copy = COPY[kind];

  return (
    <CelebrationDialog
      open={open}
      onOpenChange={setOpen}
      eyebrow={copy.eyebrow}
      title={copy.title}
      body={copy.body}
      action="Get started"
    />
  );
}

/** The confetti + logo dialog shared by invite links and the pilot welcome. */
export function CelebrationDialog({
  open,
  onOpenChange,
  eyebrow,
  title,
  body,
  action,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eyebrow: string;
  title: string;
  body: React.ReactNode;
  action: string;
  children?: React.ReactNode;
}) {
  return (
    <>
      {open && <Confetti />}
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent showCloseButton={false} className="sm:max-w-md overflow-hidden p-0 gap-0">
          <div className="h-1 w-full bg-primary" />
          <div className="px-8 pt-10 pb-8 text-center">
            <motion.div
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 260, damping: 18, delay: 0.1 }}
              className="mx-auto mb-6 flex size-16 items-center justify-center rounded-full border border-primary/20 bg-accent"
            >
              <Logo size={30} className="text-primary" />
            </motion.div>
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-primary">
              {eyebrow}
            </p>
            <DialogTitle className="mt-3 text-2xl font-semibold tracking-tight">
              {title}
            </DialogTitle>
            <DialogDescription className="mx-auto mt-3 max-w-xs text-sm leading-relaxed text-muted-foreground">
              {body}
            </DialogDescription>
            {children}
            <Button className="mt-8 w-full cursor-pointer" onClick={() => onOpenChange(false)}>
              {action}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
