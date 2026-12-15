import { renderToStaticMarkup } from "react-dom/server";

jest.mock("@/components/landing/site-header", () => ({ SiteHeader: () => null }));
jest.mock("@/components/landing/site-footer", () => ({ SiteFooter: () => null }));
jest.mock("@/components/landing/split-kit", () => ({ PrimaryPill: () => null }));

import { JsonLd } from "@/components/lessons/lessons-ui";

function parseJsonLd(data: unknown): Record<string, unknown> {
  const html = renderToStaticMarkup(<JsonLd data={data} />);
  const match = html.match(/<script type="application\/ld\+json">([\s\S]*)<\/script>/);
  expect(match).not.toBeNull();
  return JSON.parse(match![1]) as Record<string, unknown>;
}

describe("JsonLd", () => {
  it("keeps a single object root unchanged", () => {
    const out = parseJsonLd({
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: "Lessons",
    });
    expect(out).toEqual({
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: "Lessons",
    });
  });

  it("wraps multiple entities into a root @graph object with @context", () => {
    const out = parseJsonLd([
      {
        "@context": "https://schema.org",
        "@type": "Course",
        name: "AP Physics 1 lessons",
      },
      {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [],
      },
    ]);
    expect(Array.isArray(out)).toBe(false);
    expect(out["@context"]).toBe("https://schema.org");
    expect(out["@graph"]).toEqual([
      { "@type": "Course", name: "AP Physics 1 lessons" },
      { "@type": "BreadcrumbList", itemListElement: [] },
    ]);
  });

  it("unwraps a single-item array to an object root", () => {
    const out = parseJsonLd([
      {
        "@context": "https://schema.org",
        "@type": "Course",
        name: "AP Physics 1 lessons",
      },
    ]);
    expect(out).toEqual({
      "@context": "https://schema.org",
      "@type": "Course",
      name: "AP Physics 1 lessons",
    });
  });

  it("renders nothing for an empty array", () => {
    expect(renderToStaticMarkup(<JsonLd data={[]} />)).toBe("");
  });
});
