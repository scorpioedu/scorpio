import type { Metadata } from "next";

export const shareImages = [{ url: "/og-image.jpg", width: 1200, height: 630, alt: "Scorpio" }];

// Next replaces the entire nested object when a route supplies its own metadata.
// Always supply the same art and page URL alongside the page's title and description.
export function publicPageMetadata({
  title,
  description,
  path,
  ...rest
}: {
  title: string;
  description: string;
  path: string;
  keywords?: string[];
}): Metadata {
  const social = { title: `${title} • Scorpio`, description, images: shareImages };
  return {
    ...rest,
    title,
    description,
    alternates: { canonical: path },
    openGraph: { ...social, url: path, type: "website", siteName: "Scorpio", locale: "en_US" },
    twitter: { ...social, card: "summary_large_image" },
  };
}
