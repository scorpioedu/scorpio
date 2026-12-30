import { Check } from "lucide-react";
import styles from "./halftone-illustration.module.css";

// Layers for each print share a coordinate system so the dots stay aligned as it scales.
const layers = {
  microscope: ["microscope"],
  book: ["book", "page"],
  sprout: ["sheets", "sprout"],
  plane: ["plane"],
  assembly: ["axle", "gear", "collar"],
  pencil: ["pencil"],
  laurel: ["laurel"],
};

export function HalftoneIllustration({
  kind,
  className = "",
}: {
  kind: keyof typeof layers;
  className?: string;
}) {
  return (
    <span aria-hidden="true" className={`${styles.print} ${styles[kind]} ${className}`}>
      {kind === "plane" && (
        <svg className="absolute inset-0 text-accent-foreground" viewBox="0 0 490 320" fill="none">
          <path
            d="M4 286C130 313 99 211 62 247S109 314 156 261"
            stroke="currentColor"
            strokeWidth="5"
            strokeDasharray="1 14"
            strokeLinecap="round"
          />
        </svg>
      )}
      {layers[kind].map((layer) => (
        <span
          key={layer}
          className={styles.layer}
          style={{ maskImage: `url(/landing/illustrations/${layer}.svg)` }}
        />
      ))}
      {kind === "laurel" && (
        <Check
          className="absolute inset-0 m-auto size-1/3 text-accent-foreground"
          strokeWidth={3}
        />
      )}
    </span>
  );
}
