import type { Result } from "./index";
import { fmt } from "./kit";
import { renderRay } from "./ray";
import { parse } from "./parse";
import { plain } from "./svg";

// The author chooses which facts to show. Only the main lesson figure opts into this layer.
// Part IDs are set by the renderer alongside the actual geometry, never inferred from prose.
const titles: Record<string, string> = {
  plot: "Graph",
  scene: "Physical setup",
  fbd: "Free-body diagram",
  rigid: "Rigid body",
  bars: "Bar chart",
  motion: "Motion diagram",
  circuit: "Circuit diagram",
  field: "Field diagram",
  ray: "Ray diagram",
  wave: "Wave diagram",
  pv: "Pressure–volume diagram",
  levels: "Energy levels",
};

type Step = { part: string; title: string; detail: string };
type LessonFigure = {
  title: string;
  compactSvg?: string;
  steps: Step[];
  measures: { name: string; value: string }[];
};

export function lessonFigure(source: string, result: Result): LessonFigure {
  const { doc } = parse(source);
  const guide: LessonFigure = {
    title: (doc && titles[doc.kind]) || "Diagram",
    steps: [],
    measures: [],
  };
  if (!doc || !result.ok || result.warnings.some((w) => w.kind === "physics")) return guide;
  if (doc.kind === "ray" && doc.head.args.includes("setup")) return guide;
  const step = (part: string, title: string, detail: string) => {
    if (result.svg.includes(`data-dg-part="${part}"`)) guide.steps.push({ part, title, detail });
  };
  const { ray, pv, forces, levels } = result;
  if (ray?.kind === "refraction") {
    step(
      "incident",
      "Find the normal",
      ray.theta1 === 0
        ? "The incident ray follows the normal, perpendicular to the boundary. Its angle of incidence is zero."
        : "Measure the incoming angle from the dashed line perpendicular to the boundary.",
    );
    step(
      "reflected",
      "Trace the reflection",
      ray.tir
        ? "All the light reflects back into the first medium. The angle of reflection equals the angle of incidence."
        : "The reflected ray stays in the first medium. Both angles are measured from the normal and are equal.",
    );
    step(
      "refracted",
      "Trace the transmitted ray",
      ray.theta2 === 90
        ? "At the critical angle, the refracted ray runs along the boundary, 90° from the normal."
        : ray.theta2 === ray.theta1 || ray.n1 === ray.n2
          ? "Light crosses the boundary without changing direction."
          : ray.n2 > ray.n1
            ? "Light slows down in the second medium and bends toward the normal."
            : "Light speeds up in the second medium and bends away from the normal.",
    );
  } else if (ray && ray.f !== null) {
    const mirror = ray.kind === "mirror";
    const action = mirror ? "reflects" : "refracts";
    step(
      "incident",
      "Follow the parallel ray",
      ray.f > 0
        ? `This ray travels parallel to the axis, then ${action} through the focal point F.`
        : `This ray travels parallel to the axis, then ${action} away from it. Its backward extension passes through F.`,
    );
    step(
      "center",
      mirror ? "Look at the vertex" : "Trace the central ray",
      mirror
        ? "At the mirror’s vertex, the axis is the normal. The ray reflects at the same angle to the axis."
        : "A ray through the optical center of a thin lens continues in a straight line.",
    );
    step(
      "focal",
      "Find the outgoing parallel ray",
      ray.f > 0
        ? "The incident ray lies along a line through the focal point on the object side. It leaves parallel to the axis."
        : "Aim the incoming ray toward the focal point beyond the element. It leaves parallel to the axis.",
    );
    if (
      guide.steps.length &&
      doc.head.kv.num === "all" &&
      doc.cmds[0]?.kv.h &&
      ray.hi !== null &&
      result.visible.some((s) => s.includes("h_{i}"))
    ) {
      const unit = doc.head.kv.unit ? " " + doc.head.kv.unit : "";
      guide.compactSvg = renderRay(doc, [], [], "lesson").svg;
      guide.measures = [
        { name: "Focal length", value: fmt(ray.f) + unit },
        { name: "Object height", value: fmt(ray.ho) + unit },
        { name: "Image height", value: fmt(ray.hi) + unit },
      ];
    }
  }
  forces?.forEach((force, i) => {
    const dir = new Map([
      [0, "right"],
      [90, "up"],
      [180, "left"],
      [270, "down"],
    ]).get(force.deg);
    step(
      `force-${i}`,
      `Trace ${plain(force.label)}`,
      `The arrow points ${dir ?? `${force.deg}° counterclockwise from the positive horizontal axis`}. Which object exerts this force?`,
    );
  });
  pv?.processes.forEach((p, i) => {
    const a = pv.states[p.from],
      b = pv.states[p.to];
    if (!p.consistent || !a || !b) return;
    step(
      `process-${i}`,
      `From ${p.from} to ${p.to}`,
      a.V === b.V
        ? "The volume stays constant, so the gas does no pressure–volume work."
        : a.V < b.V
          ? "The gas expands. The work it does is positive."
          : "The gas is compressed. The work it does is negative.",
    );
  });
  levels?.transitions.forEach((t, i) => {
    const emission = t.type === "emission";
    const path = t.from && t.to ? ` · ${plain(t.from)} → ${plain(t.to)}` : "";
    step(
      `transition-${i}`,
      (emission ? "Photon emission" : "Photon absorption") + path,
      emission
        ? "The system moves to a lower energy level. The emitted photon carries away the energy difference."
        : "The system absorbs a photon whose energy matches the gap between the two levels.",
    );
  });
  return guide;
}
