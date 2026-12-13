"use client";

import { useState } from "react";
import { AVATARS, AvatarArt, findAvatar } from "@/components/avatar-art";
import { INITIALS_AVATAR, initialsOf } from "@/lib/avatars";
import { cn } from "@/lib/utils";

/**
 * The tile colour behind someone's initials: one of the pictures' background colours, always the
 * same one for the same person, so initials sit naturally beside the pictures.
 */
export function tileColorFor(uid: string): string | undefined {
  if (AVATARS.length === 0) return undefined;
  let hash = 0;
  for (let i = 0; i < uid.length; i++) hash = (hash * 31 + uid.charCodeAt(i)) >>> 0;
  return AVATARS[hash % AVATARS.length].background;
}

/**
 * A person's profile picture, used everywhere one is shown. It draws the built-in avatar they
 * picked; until they pick one it draws their initials (admin accounts may show their legacy Google
 * photo instead, via `photoURL`). If they chose initials, it always draws their initials. With `uid` the
 * initials sit on that person's own tile colour; without it they use the accent tint. Size, corner
 * shape and the accent-tint colours come from `className`; the default is a 36px circle.
 */
export function UserAvatar({
  avatar,
  uid,
  name,
  email,
  fallback,
  photoURL,
  className,
}: {
  /** The stored `users/{uid}.avatar` value. */
  avatar?: string | null;
  /** The person's id, for the colour of their initials tile. */
  uid?: string;
  name?: string | null;
  email?: string | null;
  /** Used for the initials when there is neither a name nor an email. */
  fallback?: string;
  /**
   * Deprecated: the Google sign-in photo. Pass it only for admin accounts; it shows only when no
   * avatar has been picked at all.
   */
  photoURL?: string | null;
  className?: string;
}) {
  const [brokenPhoto, setBrokenPhoto] = useState<string | null>(null);
  const spec = findAvatar(avatar);
  const photo =
    !spec && avatar !== INITIALS_AVATAR && photoURL && brokenPhoto !== photoURL ? photoURL : null;
  const tint = !spec && !photo && uid ? tileColorFor(uid) : undefined;
  return (
    <span
      aria-hidden="true"
      data-slot="user-avatar"
      className={cn(
        "grid size-9 shrink-0 place-items-center overflow-hidden rounded-full text-xs font-semibold",
        !spec && !photo && "bg-primary/10 text-primary",
        className,
        // A picture fills the box, so a border meant for the initials would only frame it oddly.
        (spec || photo || tint) && "border-0",
        tint && "font-bold",
      )}
      style={tint ? { backgroundColor: tint, color: "#1E1A2B" } : undefined}
    >
      {spec ? (
        <AvatarArt spec={spec} />
      ) : photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photo}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setBrokenPhoto(photo)}
          className="size-full object-cover"
        />
      ) : (
        initialsOf(name, email, fallback)
      )}
    </span>
  );
}
