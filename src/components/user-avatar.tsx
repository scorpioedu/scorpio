import { AvatarArt, findAvatar } from "@/components/avatar-art";
import { initialsOf } from "@/lib/avatars";
import { cn } from "@/lib/utils";

/**
 * A person's profile picture, used everywhere one is shown. It draws the built-in avatar they
 * picked, or their initials when they have not picked one. Size, corner shape and the initials'
 * colours come from `className`; the default is a 36px circle in the accent tint.
 */
export function UserAvatar({
  avatar,
  name,
  email,
  fallback,
  className,
}: {
  /** The stored `users/{uid}.avatar` value. */
  avatar?: string | null;
  name?: string | null;
  email?: string | null;
  /** Used for the initials when there is neither a name nor an email. */
  fallback?: string;
  className?: string;
}) {
  const spec = findAvatar(avatar);
  return (
    <span
      aria-hidden="true"
      data-slot="user-avatar"
      className={cn(
        "grid size-9 shrink-0 place-items-center overflow-hidden rounded-full text-xs font-semibold",
        !spec && "bg-primary/10 text-primary",
        className,
        // A picture fills the box, so a border meant for the initials would only frame it oddly.
        spec && "border-0",
      )}
    >
      {spec ? <AvatarArt spec={spec} /> : initialsOf(name, email, fallback)}
    </span>
  );
}
