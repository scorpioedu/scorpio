import { cn } from "@/lib/utils";

/**
 * The art for the built-in profile pictures: the list people pick from and how each one is drawn.
 * This file is the only place that knows what an avatar looks like, so a new art style replaces
 * this file and nothing else. Keep ids stable once people can pick them: `users/{uid}.avatar`
 * stores the id, and an id that no longer exists falls back to initials.
 *
 * This set is fifteen pixel portraits: head and shoulders on a 16 by 16 grid.
 */

export type AvatarHair =
  | "short"
  | "long"
  | "bun"
  | "curly"
  | "swoop"
  | "pony"
  | "buzz"
  | "scarf"
  | "afro"
  | "bob"
  | "mohawk"
  | "cap"
  | "pigtails";

export interface AvatarSpec {
  id: string;
  /** Read by screen readers in the picker. */
  label: string;
  hair: AvatarHair;
  /** Also the colour of the headscarf or cap. */
  hairColor: string;
  skin: string;
  background: string;
  shirt: string;
  glasses?: boolean;
  beard?: boolean;
}

const person = (
  n: number,
  label: string,
  hair: AvatarHair,
  hairColor: string,
  skin: string,
  background: string,
  shirt: string,
  extra: Pick<AvatarSpec, "glasses" | "beard"> = {},
): AvatarSpec => ({
  id: `pixel-${String(n).padStart(2, "0")}`,
  label,
  hair,
  hairColor,
  skin,
  background,
  shirt,
  ...extra,
});

/**
 * Fifteen people, each on its own background colour so a class list is easy to scan. With the
 * initials option that makes sixteen choices: two full rows of eight in the Settings picker.
 */
export const AVATARS: readonly AvatarSpec[] = [
  person(1, "Swept blonde hair", "swoop", "#F2D45C", "#FFDFC4", "#F9C6D8", "#F7F3E8"),
  person(2, "Curly dark hair", "curly", "#2C1B10", "#8D5524", "#CECBF6", "#F0997B"),
  person(3, "Long brown hair", "long", "#6B3E1E", "#E0AC69", "#9FE1CB", "#534AB7"),
  person(4, "Short red hair and glasses", "short", "#C0452B", "#FFDFC4", "#B5D4F4", "#27500A", {
    glasses: true,
  }),
  person(5, "Purple headscarf", "scarf", "#7F77DD", "#C68642", "#FAC775", "#3C3489"),
  person(6, "Dark hair in a bun", "bun", "#2C1B10", "#F1C27D", "#F5C4B3", "#1D9E75"),
  person(7, "Close-cropped dark hair", "buzz", "#2C1B10", "#5C3A21", "#C0DD97", "#F7F3E8"),
  person(8, "Teal ponytail and glasses", "pony", "#3AA6A0", "#E0AC69", "#F4C0D1", "#2C2C2A", {
    glasses: true,
  }),
  person(9, "Big dark afro", "afro", "#2C1B10", "#C68642", "#FBE38A", "#D85A30"),
  person(10, "Short grey hair", "short", "#D3D1C7", "#F1C27D", "#C9D6E8", "#0C447C"),
  person(11, "Black bob", "bob", "#1E1A2B", "#FFDFC4", "#E3C6F5", "#D4537E"),
  person(12, "Pink mohawk", "mohawk", "#E0559A", "#E0AC69", "#8FD9D6", "#2C2C2A"),
  person(13, "Blue cap", "cap", "#185FA5", "#8D5524", "#FFC9A3", "#F7F3E8"),
  person(14, "Auburn pigtails", "pigtails", "#A4502A", "#FFDFC4", "#BFE8B0", "#7F77DD"),
  person(15, "Short dark hair and a beard", "short", "#2C1B10", "#C68642", "#EAD9B8", "#993C1D", {
    beard: true,
  }),
];

const BY_ID = new Map(AVATARS.map((spec) => [spec.id, spec]));

/** The picture for a stored avatar id, or undefined when it is unset or unknown. */
export function findAvatar(id: unknown): AvatarSpec | undefined {
  return typeof id === "string" ? BY_ID.get(id) : undefined;
}

type Cell = readonly [col: number, row: number];

const row = (r: number, from: number, to: number): Cell[] =>
  Array.from({ length: to - from + 1 }, (_, i) => [from + i, r] as const);
const col = (c: number, from: number, to: number): Cell[] =>
  Array.from({ length: to - from + 1 }, (_, i) => [c, from + i] as const);

const CROP: Cell[] = [...row(2, 5, 10), ...row(3, 4, 11), ...row(4, 4, 11)];
const FRINGE: Cell[] = [...CROP, [4, 5], [5, 5], [10, 5], [11, 5], [4, 6], [11, 6]];

/** Which cells of the 16 by 16 grid each hairstyle fills. */
const HAIR: Record<AvatarHair, Cell[]> = {
  short: FRINGE,
  long: [...FRINGE, ...col(3, 4, 13), ...col(12, 4, 13), ...col(4, 7, 13), ...col(11, 7, 13)],
  bun: [...FRINGE, ...row(0, 7, 8), ...row(1, 6, 9)],
  curly: [
    ...row(1, 5, 10),
    ...row(2, 4, 11),
    ...row(3, 3, 12),
    ...row(4, 3, 12),
    ...[5, 6].flatMap((r) => [3, 4, 11, 12].map((c) => [c, r] as const)),
    [3, 7],
    [12, 7],
  ],
  swoop: [...CROP, ...row(5, 4, 8), ...row(6, 4, 6), ...col(3, 4, 8), [4, 7]],
  pony: [...FRINGE, ...col(12, 4, 6), ...col(13, 5, 9), ...col(12, 8, 10)],
  buzz: [...row(3, 5, 10), ...row(4, 4, 11)],
  afro: [
    ...row(0, 5, 10),
    ...row(1, 4, 11),
    ...row(2, 3, 12),
    ...row(3, 2, 13),
    ...row(4, 2, 13),
    ...[5, 6, 7].flatMap((r) => [2, 3, 4, 11, 12, 13].map((c) => [c, r] as const)),
    [2, 8],
    [3, 8],
    [12, 8],
    [13, 8],
  ],
  bob: [...FRINGE, ...col(3, 4, 9), ...col(12, 4, 9), ...col(4, 7, 9), ...col(11, 7, 9)],
  mohawk: [...row(0, 7, 8), ...row(1, 7, 8), ...row(2, 6, 9), ...row(3, 6, 9), ...row(4, 7, 8)],
  cap: [...row(1, 6, 9), ...row(2, 5, 10), ...row(3, 4, 11), ...row(4, 4, 13)],
  pigtails: [...FRINGE, ...col(2, 6, 9), ...col(3, 5, 9), ...col(12, 5, 9), ...col(13, 6, 9)],
  scarf: [
    ...CROP,
    ...col(3, 4, 12),
    ...col(4, 5, 12),
    ...col(11, 5, 12),
    ...col(12, 4, 12),
    ...row(12, 5, 10),
    [5, 5],
    [10, 5],
    [5, 11],
    [10, 11],
  ],
};

const INK = "#1E1A2B";
const DARK_SKIN = new Set(["#8D5524", "#5C3A21"]);

/** The colour of every filled cell, keyed "col,row"; later layers paint over earlier ones. */
function paint(spec: AvatarSpec): Map<string, string> {
  const cells = new Map<string, string>();
  const put = (list: Cell[], colour: string) => {
    for (const [c, r] of list) cells.set(`${c},${r}`, colour);
  };
  put([...row(13, 4, 11), ...row(14, 3, 12), ...row(15, 3, 12)], spec.shirt);
  put(row(12, 7, 8), spec.skin);
  for (let r = 4; r <= 11; r++) put(row(r, 5, 10), spec.skin);
  put([...col(4, 5, 10), ...col(11, 5, 10)], spec.skin);
  put(HAIR[spec.hair], spec.hairColor);
  put(
    [
      [6, 7],
      [9, 7],
    ],
    INK,
  );
  put(row(10, 7, 8), DARK_SKIN.has(spec.skin) ? "#F2B5A8" : "#A8453A");
  if (spec.beard) {
    put(
      [...row(11, 5, 10), ...[4, 5, 10, 11].flatMap((c) => [[c, 9] as const, [c, 10] as const])],
      spec.hairColor,
    );
    put(
      [
        [6, 10],
        [9, 10],
      ],
      spec.hairColor,
    );
  }
  if (spec.glasses) {
    put(
      [
        [5, 7],
        [7, 7],
        [8, 7],
        [10, 7],
      ],
      INK,
    );
    put(
      [
        [6, 7],
        [9, 7],
      ],
      "#DFF1FF",
    );
  }
  return cells;
}

const PAINTED = new Map(AVATARS.map((spec) => [spec.id, [...paint(spec)]]));

/** A soft tint over one cell: hair shine, blush and the shadow under the chin. */
function Tint({ at, fill, opacity }: { at: Cell; fill: string; opacity: number }) {
  return <rect x={at[0]} y={at[1]} width="1" height="1" fill={fill} opacity={opacity} />;
}

/** One built-in profile picture, drawn to fill its container. */
export function AvatarArt({ spec, className }: { spec: AvatarSpec; className?: string }) {
  const cells = PAINTED.get(spec.id) ?? [...paint(spec)];
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      shapeRendering="crispEdges"
      className={cn("size-full", className)}
    >
      <rect width="16" height="16" fill={spec.background} />
      {cells.map(([key, fill]) => {
        const [x, y] = key.split(",");
        return <rect key={key} x={x} y={y} width="1" height="1" fill={fill} />;
      })}
      <Tint at={[6, 3]} fill="#fff" opacity={0.3} />
      <Tint at={[7, 3]} fill="#fff" opacity={0.3} />
      <Tint at={[7, 12]} fill="#000" opacity={0.15} />
      <Tint at={[8, 12]} fill="#000" opacity={0.15} />
      {!spec.glasses && !spec.beard && (
        <>
          <Tint at={[5, 9]} fill="#FF5A7A" opacity={0.3} />
          <Tint at={[10, 9]} fill="#FF5A7A" opacity={0.3} />
        </>
      )}
    </svg>
  );
}
