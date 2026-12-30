"use client";

// The class switcher used in every teacher page header. Reads and writes the shared selected class.
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ALL_CLASSES, useSelectedClass } from "@/contexts/selected-class-context";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function ClassPicker({
  allowAll = false,
  onBeforeChange,
  className,
}: {
  allowAll?: boolean;
  /** Lets a page with unsaved edits ask first: call `change()` to go ahead. */
  onBeforeChange?: (change: () => void) => void;
  className?: string;
}) {
  const { classes, classesError, classId, setClassId } = useSelectedClass({ allowAll });
  const change = (id: string) =>
    onBeforeChange ? onBeforeChange(() => setClassId(id)) : setClassId(id);
  if (!classes && classesError)
    return <span className="text-sm text-muted-foreground">Classes unavailable</span>;
  if (!classes) return <Skeleton className={cn("h-9 w-56 max-w-full rounded-full", className)} />;
  if (classes.length === 0) return null;
  return (
    <Select value={classId} onValueChange={change}>
      <SelectTrigger
        aria-label="Class"
        className={cn(
          "w-56 min-w-0 max-w-full cursor-pointer *:data-[slot=select-value]:block *:data-[slot=select-value]:truncate",
          className,
        )}
      >
        <SelectValue placeholder="Choose a class" />
      </SelectTrigger>
      <SelectContent>
        {allowAll && <SelectItem value={ALL_CLASSES}>All classes</SelectItem>}
        {classes.map((c) => (
          <SelectItem key={c.id} value={c.id}>
            {c.name}
            {c.period ? ` · ${c.period}` : ""}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
