"use client";

import { AVATARS, AvatarArt } from "@/components/avatar-art";
import { updateUserProfile } from "@/lib/firebase";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

const OPTION =
  "grid size-11 cursor-pointer place-items-center overflow-hidden rounded-full outline-none ring-offset-2 ring-offset-background transition-shadow hover:ring-2 hover:ring-border focus-visible:ring-2 focus-visible:ring-ring aria-pressed:ring-2 aria-pressed:ring-primary";

/**
 * Settings: pick one of the built-in profile pictures, or go back to initials. The choice saves as
 * soon as it is clicked and shows wherever the person's avatar appears.
 */
export function AvatarPicker({
  uid,
  value,
  seenBy,
}: {
  uid: string;
  value?: string | null;
  /** Who else sees it, for the line under the choices: "Your teacher" or "Your students". */
  seenBy?: string;
}) {
  const selected = value || null;
  if (AVATARS.length === 0) return null;

  // The profile listener reflects a local write at once, so there is no pending state to keep.
  const choose = async (id: string | null) => {
    if (id === selected) return;
    try {
      await updateUserProfile(uid, { avatar: id });
    } catch (error) {
      console.error("Error saving profile picture:", error);
      toast.error("Couldn't save that. Try again.");
    }
  };

  return (
    <section className="space-y-2">
      <h3 className="text-sm font-medium">Profile picture</h3>
      <div className="flex flex-wrap gap-3 rounded-xl border border-border/50 p-3">
        <button
          type="button"
          aria-label="Use your initials"
          aria-pressed={selected === null}
          onClick={() => choose(null)}
          className={cn(OPTION, "bg-primary/10 text-xs font-semibold text-primary")}
        >
          Aa
        </button>
        {AVATARS.map((spec) => (
          <button
            key={spec.id}
            type="button"
            aria-label={spec.label}
            aria-pressed={selected === spec.id}
            onClick={() => choose(spec.id)}
            className={OPTION}
          >
            <AvatarArt spec={spec} />
          </button>
        ))}
      </div>
      {seenBy && (
        <p className="text-xs text-muted-foreground">{seenBy} will see it next to your name.</p>
      )}
    </section>
  );
}
