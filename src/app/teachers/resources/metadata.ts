import type { Metadata } from "next";
import { activityPath, library, type WarmUp } from "@/data/warm-ups";

export function resourceMetadata(item?: WarmUp): Metadata {
  const title = item ? `${item.title} | AP Physics 1 ${item.topic}` : "Free AP Physics 1 warm-ups";
  const description = item
    ? `${item.vote} Project this five-minute question or print a student sheet. Includes a teacher guide with follow-up questions.`
    : "Project or print five-minute questions on collisions, torque and momentum. Each includes a student sheet, a teacher guide and a simulation. No account required.";
  const url = item ? activityPath(item) : library;
  const images = [
    { url: `/warm-ups/${item?.slug ?? "library"}.png`, width: 1200, height: 630, alt: title },
  ];
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}
