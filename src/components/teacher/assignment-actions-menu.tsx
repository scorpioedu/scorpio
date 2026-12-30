"use client";

// The ⋯ menu used wherever an assignment appears: open, edit problems, duplicate, archive or restore,
// and (only once archived) delete permanently.
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { deleteDoc, doc } from "firebase/firestore";
import { Archive, ArchiveRestore, Copy, Trash2, TextCursorInput } from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { EllipsisIcon as AnimatedEllipsis } from "@animateicons/react/lucide/ellipsis-icon";
import { ExternalLinkIcon as AnimatedExternalLink } from "@animateicons/react/lucide/external-link-icon";
import { PencilIcon as AnimatedPencil } from "@animateicons/react/lucide/pencil-icon";
import { toast } from "@/lib/toast";
import { db } from "@/lib/firebase";
import {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetTitle,
  SheetDescription,
  SheetClose,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { assignmentHref, duplicateAssignment, updateAssignment } from "@/lib/assignment-actions";
import { invalidateTeacherAssignments } from "@/lib/teacher-portal-cache";
import { undoToast } from "@/lib/undo-toast";

export function AssignmentActionsMenu({
  id,
  title,
  archived = false,
  onChanged,
  onDeleted,
  hideOpen = false,
  extraItems,
  mobile,
  align = "end",
}: {
  id: string;
  title: string;
  archived?: boolean;
  /** Called after archive or restore (and after their Undo) with the new state. */
  onChanged?: (archived: boolean) => void;
  onDeleted?: () => void;
  hideOpen?: boolean;
  extraItems?: React.ReactNode;
  mobile?: {
    description: string;
    controls: React.ReactNode;
    rename: (name: string) => Promise<void>;
  };
  align?: "start" | "end";
}) {
  const router = useRouter();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [savingTitle, setSavingTitle] = useState(false);
  const action =
    "flex w-full min-h-[52px] items-center gap-3 rounded-lg text-left text-base hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring [&_svg]:size-5 [&_svg]:text-muted-foreground";

  const setArchived = async (next: boolean) => {
    try {
      await updateAssignment(id, { archived: next });
      onChanged?.(next);
      undoToast(
        next ? `"${title}" archived. Students no longer see it.` : `"${title}" restored.`,
        async () => {
          await updateAssignment(id, { archived: !next });
          onChanged?.(!next);
        },
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not change the assignment");
    }
  };

  const duplicate = async () => {
    try {
      const copy = await duplicateAssignment(id);
      router.push(`/teacher/create?fork=true&copy=${encodeURIComponent(copy)}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not duplicate this assignment");
    }
  };

  const remove = async () => {
    try {
      await deleteDoc(doc(db, "assignments", id));
      invalidateTeacherAssignments();
      toast.success(`"${title}" deleted.`);
      onDeleted?.();
    } catch {
      toast.error("Could not delete this assignment.");
    }
  };

  return (
    <>
      {mobile ? (
        <Sheet
          onOpenChange={(open) => {
            if (!open) setRenaming(false);
          }}
        >
          <SheetTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-11"
              aria-label={`Actions for ${title}`}
            >
              <ClickIcon icon={AnimatedEllipsis} />
            </Button>
          </SheetTrigger>
          <SheetContent
            side="bottom"
            className="max-h-[92dvh] gap-0 overflow-y-auto rounded-t-3xl px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]"
          >
            <div aria-hidden className="mx-auto mb-4 h-1 w-10 rounded-full bg-border" />
            <SheetTitle className="pr-10 text-xl leading-tight [overflow-wrap:anywhere]">
              {title}
            </SheetTitle>
            <SheetDescription className="mt-1 mb-4 [overflow-wrap:anywhere]">
              {mobile.description}
            </SheetDescription>
            <div className="border-y py-1">{mobile.controls}</div>
            <div className="border-b py-2">
              <SheetClose asChild>
                <Link className={action} href={assignmentHref(id)}>
                  <ClickIcon icon={AnimatedExternalLink} />
                  Open assignment
                </Link>
              </SheetClose>
              <SheetClose asChild>
                <Link className={action} href={assignmentHref(id, "problems")}>
                  <ClickIcon icon={AnimatedPencil} />
                  Edit problems
                </Link>
              </SheetClose>
              {renaming ? (
                <form
                  className="space-y-2 py-2"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    const name = String(
                      new FormData(event.currentTarget).get("title") ?? "",
                    ).trim();
                    if (!name || savingTitle) return;
                    setSavingTitle(true);
                    try {
                      if (name !== title) await mobile.rename(name);
                      setRenaming(false);
                    } catch {
                      // The parent displays the error. Keep the draft open for another try.
                    } finally {
                      setSavingTitle(false);
                    }
                  }}
                >
                  <Input
                    name="title"
                    aria-label="Assignment title"
                    defaultValue={title}
                    maxLength={200}
                    required
                    autoFocus
                    disabled={savingTitle}
                    className="h-11 text-base"
                  />
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-11"
                      onClick={() => setRenaming(false)}
                      disabled={savingTitle}
                    >
                      Cancel
                    </Button>
                    <Button type="submit" className="h-11" disabled={savingTitle}>
                      Save name
                    </Button>
                  </div>
                </form>
              ) : (
                <button className={action} type="button" onClick={() => setRenaming(true)}>
                  <TextCursorInput />
                  Rename
                </button>
              )}
              <SheetClose className={action} onClick={duplicate}>
                <Copy />
                Duplicate
              </SheetClose>
            </div>
            <SheetClose className={action} onClick={() => setArchived(!archived)}>
              {archived ? (
                <>
                  <ArchiveRestore />
                  Restore
                </>
              ) : (
                <>
                  <Archive />
                  Archive
                </>
              )}
            </SheetClose>
            {archived && (
              <button
                className={action + " text-destructive"}
                type="button"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 />
                Delete permanently
              </button>
            )}
          </SheetContent>
        </Sheet>
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${title}`}>
              <ClickIcon icon={AnimatedEllipsis} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align={align} className="w-52">
            {!hideOpen && (
              <DropdownMenuItem asChild>
                <Link href={assignmentHref(id)}>
                  <ClickIcon icon={AnimatedExternalLink} /> Open
                </Link>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem asChild>
              <Link href={assignmentHref(id, "problems")}>
                <ClickIcon icon={AnimatedPencil} /> Edit problems
              </Link>
            </DropdownMenuItem>
            {extraItems}
            <DropdownMenuItem onSelect={duplicate}>
              <Copy /> Duplicate
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {archived ? (
              <>
                <DropdownMenuItem onSelect={() => setArchived(false)}>
                  <ArchiveRestore /> Restore
                </DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onSelect={() => setConfirmDelete(true)}>
                  <Trash2 /> Delete permanently
                </DropdownMenuItem>
              </>
            ) : (
              <DropdownMenuItem onSelect={() => setArchived(true)}>
                <Archive /> Archive
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete "${title}" permanently?`}
        description="This deletes the assignment, every student submission and uploaded file. It cannot be undone. Archiving already hides it from students."
        confirmText="Delete permanently"
        onConfirm={remove}
      />
    </>
  );
}
