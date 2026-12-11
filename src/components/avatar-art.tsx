/**
 * The art for the built-in profile pictures: the list people pick from and how each one is drawn.
 * This file is the only place that knows what an avatar looks like, so a new art style replaces
 * this file and nothing else. Keep ids stable once people can pick them: `users/{uid}.avatar`
 * stores the id, and an id that no longer exists falls back to initials.
 *
 * No pictures yet: with an empty list everyone shows initials and Settings offers no picker.
 */

export interface AvatarSpec {
  id: string;
  /** Read by screen readers in the picker. */
  label: string;
  /** The colour behind the picture; initials tiles borrow these colours too. */
  background: string;
}

export const AVATARS: readonly AvatarSpec[] = [];

const BY_ID = new Map(AVATARS.map((spec) => [spec.id, spec]));

/** The picture for a stored avatar id, or undefined when it is unset or unknown. */
export function findAvatar(id: unknown): AvatarSpec | undefined {
  return typeof id === "string" ? BY_ID.get(id) : undefined;
}

/** One built-in profile picture, drawn to fill its container. */
export function AvatarArt(props: { spec: AvatarSpec; className?: string }) {
  void props;
  return null;
}
