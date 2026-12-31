import type { WarmUp } from "@/data/warm-ups";

// A public activity is a suggestion only. Never accept assignment IDs, redirects or
// instructions to publish from a request link. Welcome checks the current published sets.
const setKeys = {
  "cart-collisions": "4D",
  "torque-angle": "5B",
  "skater-momentum": "4C",
} as const satisfies Record<WarmUp["slug"], string>;

export function warmUpIntent(slug: unknown) {
  if (typeof slug !== "string" || !Object.hasOwn(setKeys, slug)) return null;
  const known = slug as WarmUp["slug"];
  return { slug: known, curriculumId: "ap-physics-1", setKey: setKeys[known] } as const;
}

export function warmUpPath(path: "/request-access" | "/demos/teacher", slug?: WarmUp["slug"]) {
  return slug ? `${path}?warmUp=${slug}` : path;
}
