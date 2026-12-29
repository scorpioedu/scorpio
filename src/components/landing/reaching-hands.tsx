"use client";

import { useEffect, useRef } from "react";
import styles from "./reaching-hands.module.css";

function HalftoneArtwork({ variant }: { variant: "hands" | "free" }) {
  const free = variant === "free";
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const artwork = ref.current;
    if (
      !artwork ||
      !("IntersectionObserver" in window) ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        artwork.dataset.state = "visible";
        observer.disconnect();
      },
      { threshold: 0.2 },
    );
    artwork.dataset.state = "waiting";
    observer.observe(artwork);
    return () => {
      observer.disconnect();
      delete artwork.dataset.state;
    };
  }, []);

  return (
    <div
      ref={ref}
      data-halftone={variant}
      className={`${styles.artwork} ${free ? styles.freeWord : styles.hands}`}
      aria-hidden="true"
    >
      <div className={styles.ink} />
      {!free && (
        <svg className={styles.star} viewBox="0 0 20 24" fill="currentColor">
          <path d="M10 0C11.3 9 12 10.6 20 12C12 13.4 11.3 15 10 24C8.7 15 8 13.4 0 12C8 10.6 8.7 9 10 0Z" />
        </svg>
      )}
    </div>
  );
}

export function ReachingHands() {
  return <HalftoneArtwork variant="hands" />;
}

export function HalftoneFree() {
  return <HalftoneArtwork variant="free" />;
}
