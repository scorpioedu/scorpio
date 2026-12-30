import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { FREE_MONTHLY_CENTS, MIN_DEPOSIT_CENTS } from "../functions/src/budget-policy";
import { metadata as pricing } from "@/app/pricing/layout";
import { LessonNav } from "@/components/lessons/lesson-nav";
import { PlanCards } from "@/components/landing/plan-cards";
import { creditAmount } from "@/lib/public-pricing";
import { publicPageMetadata, shareImages } from "@/lib/public-metadata";

jest.mock("@/components/lessons/lesson-topic", () => ({
  readTopics: () => new Set(),
  subscribeRead: () => () => {},
}));

describe("public sharing", () => {
  it("keeps the original Scorpio preview image", () => {
    expect(shareImages).toEqual([
      { url: "/og-image.jpg", width: 1200, height: 630, alt: "Scorpio" },
    ]);
    const bytes = readFileSync(join(process.cwd(), "public", shareImages[0].url));
    expect(bytes.readUInt16BE(0)).toBe(0xffd8);
  });

  it("keeps page-specific descriptions with the shared image on Open Graph and X", () => {
    const description = "How Scorpio works";
    const result = publicPageMetadata({
      title: "Features",
      path: "/features",
      description,
    });
    const shared = { description, images: shareImages };
    expect(result.openGraph).toMatchObject({ ...shared, url: "/features" });
    expect(result.twitter).toMatchObject({ ...shared, card: "summary_large_image" });
    expect(result.alternates?.canonical).toBe("/features");
  });
});

it("keeps monthly credit and top-ups in sync with the charging policy", () => {
  const cards = renderToStaticMarkup(<PlanCards />);
  const monthly = creditAmount(FREE_MONTHLY_CENTS);
  expect(creditAmount(150)).toBe("$1.50");
  expect(cards).toContain(monthly);
  expect(cards).toContain(`Top up from ${creditAmount(MIN_DEPOSIT_CENTS)}`);
  expect(pricing.description).toContain(monthly);
  expect(pricing.twitter?.images).toEqual(shareImages);
  expect(pricing.openGraph?.images).toEqual(shareImages);
});

it("keeps the active section, practice link and course switching in the lesson contents", () => {
  const html = renderToStaticMarkup(
    <LessonNav
      curriculumId="ap-physics-2"
      courses={[{ name: "AP Physics 2", href: "/lessons/ap-physics-2" }]}
      courseName="AP Physics 2"
      courseHref="/lessons/ap-physics-2"
      units={[{ unit: 13, title: "Geometric optics", href: "/unit-13" }]}
      unit={13}
      topics={[{ id: "13.4", title: "Images formed by lenses", href: "/lenses" }]}
      active="13.4"
      minutes={7}
      sections={[
        { id: "lesson-overview", title: "Ray diagram" },
        { id: "guide-explanation", title: "Explanation" },
        { id: "lesson-practice", title: "Practice problems" },
      ]}
    />,
  );
  expect(html).toContain('aria-current="location"');
  expect(html).toContain('href="#lesson-overview"');
  expect(html).toContain('href="#guide-explanation"');
  expect(html).toContain('href="#lesson-practice"');
  expect(html).toContain('href="/lenses"');
  expect(html).toContain("Choose another course");
  expect(html).toContain("Choose another unit");
});
