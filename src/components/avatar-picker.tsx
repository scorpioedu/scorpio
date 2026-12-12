"use client";

import { AVATARS, AvatarArt, findAvatar } from "@/components/avatar-art";
import { UserAvatar } from "@/components/user-avatar";
import { INITIALS_AVATAR } from "@/lib/avatars";
import { updateUserProfile } from "@/lib/firebase";
import { toast } from "@/lib/toast";

const OPTION =
  "grid size-11 cursor-pointer place-items-center overflow-hidden rounded-full outline-none ring-offset-2 ring-offset-background transition-shadow hover:ring-2 hover:ring-border focus-visible:ring-2 focus-visible:ring-ring aria-pressed:ring-2 aria-pressed:ring-primary";

/**
 * The choices themselves: the person's initials, then every built-in picture, with the current one
 * ringed. A click saves at once and the choice shows wherever their avatar appears.
 */
export function AvatarOptions({
  uid,
  value,
  name,
  email,
  onSaved,
}: {
  uid: string;
  /** The stored `users/{uid}.avatar` value. */
  value?: string | null;
  /** For the initials option. */
  name?: string | null;
  email?: string | null;
  onSaved?: () => void;
}) {
  // Until they pick a picture, everyone has their initials.
  const selected = findAvatar(value)?.id ?? INITIALS_AVATAR;

  // The profile listener reflects a local write at once, so there is no pending state to keep.
  const choose = async (id: string) => {
    if (id === value) return;
    try {
      await updateUserProfile(uid, { avatar: id });
      onSaved?.();
    } catch (error) {
      console.error("Error saving profile picture:", error);
      toast.error("Couldn't save that. Try again.");
    }
  };

  return (
    <div className="flex flex-wrap gap-3">
      <button
        type="button"
        aria-label="Use your initials"
        aria-pressed={selected === INITIALS_AVATAR}
        onClick={() => choose(INITIALS_AVATAR)}
        className={OPTION}
      >
        <UserAvatar uid={uid} name={name} email={email} className="size-full font-bold" />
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
  );
}

/** Settings: the profile picture section. Hidden while there are no built-in pictures. */
export function AvatarPicker({
  uid,
  value,
  name,
  email,
  seenBy,
}: {
  uid: string;
  value?: string | null;
  name?: string | null;
  email?: string | null;
  /** Who else sees it, for the line under the choices: "Your teacher" or "Your students". */
  seenBy?: string;
}) {
  if (AVATARS.length === 0) return null;
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-medium">Profile picture</h3>
      <div className="rounded-xl border border-border/50 p-3">
        <AvatarOptions uid={uid} value={value} name={name} email={email} />
      </div>
      {seenBy && (
        <p className="text-xs text-muted-foreground">{seenBy} will see it next to your name.</p>
      )}
    </section>
  );
}
