"use client";

// How a class works, chosen in one place the same way everywhere (Get started, New class, Class
// settings): online, or on paper. The paper choice says plainly that it locks the class to
// worksheets (src/lib/class-mode.ts).
import { Lock, MonitorSmartphone, Printer } from "lucide-react";
import { ONLINE_TEXT, PAPER_LOCK_TEXT, PAPER_SWITCH_TEXT } from "@/lib/class-mode";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";

const CHOICES = [
  { value: "online", title: "On Scorpio", text: ONLINE_TEXT, Icon: MonitorSmartphone },
  { value: "paper", title: "On paper", text: PAPER_LOCK_TEXT, Icon: Printer },
] as const;

export function ClassModeChoice({
  id,
  onPaper,
  onChange,
  disabled,
  note = true,
}: {
  id: string;
  onPaper: boolean;
  onChange: (onPaper: boolean) => void;
  disabled?: boolean;
  /** The line under the choices saying it can be changed later. */
  note?: boolean;
}) {
  return (
    <div className="space-y-2">
      <RadioGroup
        aria-label="How students do the work"
        value={onPaper ? "paper" : "online"}
        onValueChange={(v) => onChange(v === "paper")}
        disabled={disabled}
        className="grid gap-2 sm:grid-cols-2"
      >
        {CHOICES.map(({ value, title, text, Icon }) => {
          const chosen = (value === "paper") === onPaper;
          return (
            <label
              key={value}
              htmlFor={`${id}-${value}`}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors",
                chosen ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50",
                disabled && "cursor-not-allowed opacity-60",
              )}
            >
              <RadioGroupItem id={`${id}-${value}`} value={value} className="mt-0.5" />
              <span className="min-w-0 space-y-1">
                <span className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                  <Icon className="size-4 text-muted-foreground" aria-hidden />
                  {title}
                  {value === "paper" && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-border px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                      <Lock className="size-3" aria-hidden /> Worksheets only
                    </span>
                  )}
                </span>
                <span className="block text-xs leading-relaxed text-muted-foreground">{text}</span>
              </span>
            </label>
          );
        })}
      </RadioGroup>
      {note && <p className="text-xs text-muted-foreground">{PAPER_SWITCH_TEXT}</p>}
    </div>
  );
}
