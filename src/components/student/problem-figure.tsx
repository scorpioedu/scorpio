"use client";
import Image from "next/image";
import { Maximize2 } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

// Only match the exact authored stem. A teacher can edit any number or direction.
const figures = {
  cart: "A student in a physics lab uses a photogate to measure the speed of a 0.250 kg dynamics cart moving along a horizontal track. The photogate records a speed of 1.60 m/s. Calculate the translational kinetic energy of the cart.",
  crate:
    "A crate of mass 14 kg sits on a flat, horizontal warehouse floor. A worker pulls on a rope attached to the crate with a force of 65 N directed at an angle of 35 degrees above the horizontal, but the crate remains at rest due to static friction. What is the magnitude of the normal force exerted by the floor on the crate? Use g = 9.8 m/s^2.",
};
export const elevatorStem =
  "A 65 kg astronaut stands on a scale inside an elevator on Earth (where g = 9.8 m/s^2). At a certain instant, the elevator is moving downward at a speed of 4.0 m/s and is slowing down at a rate of 2.2 m/s^2. What is the apparent weight of the astronaut (the reading on the scale) at this instant?";
export function problemFigure(text: string) {
  return (Object.keys(figures) as (keyof typeof figures)[]).find(
    (key) => figures[key] === text.trim(),
  );
}
const labels = {
  cart: "A 0.250 kg cart moving toward a photogate at 1.60 m/s",
  crate: "A rope pulls a 14 kg crate with 65 N at 35° above horizontal",
  force: "The upward normal force exceeds the downward weight. Acceleration points upward.",
};
type Figure = keyof typeof labels;
export function FigureImage({ kind, className = "" }: { kind: Figure; className?: string }) {
  return (
    <span className={`relative block ${className}`}>
      {[false, true].map((dark) => (
        <Image
          key={String(dark)}
          src={`/physics/${kind}${dark ? "-dark" : ""}.svg`}
          loading="eager"
          unoptimized
          fill
          className={dark ? "hidden object-contain dark:block" : "object-contain dark:hidden"}
          alt={labels[kind]}
        />
      ))}
    </span>
  );
}
export function ProblemFigure({ kind }: { kind: Figure }) {
  return (
    <Dialog>
      <DialogTrigger
        className="group relative block w-full overflow-hidden rounded-2xl border bg-muted/40 p-3 focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={`Enlarge diagram. ${labels[kind]}`}
      >
        <FigureImage kind={kind} className={kind === "force" ? "h-44" : "h-40 sm:h-64"} />
        <Maximize2 className="absolute right-3 top-3 size-4 text-muted-foreground group-hover:text-foreground" />
      </DialogTrigger>
      <DialogContent className="sm:max-w-4xl" aria-describedby={undefined}>
        <DialogTitle className="sr-only">Diagram</DialogTitle>
        <FigureImage kind={kind} className="h-[70dvh]" />
      </DialogContent>
    </Dialog>
  );
}
