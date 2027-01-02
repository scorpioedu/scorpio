import { expect, type Locator } from "@playwright/test";

// Layout bounds alone miss highlights clipped by a parent at the page gutter.
export async function expectHomeRowSpacing(row: Locator) {
  await row.hover();
  const { gaps, edgesVisible } = await row.evaluate((link) => {
    const bounds = link.getBoundingClientRect();
    const children = Array.from(link.children)
      .map((child) => child.getBoundingClientRect())
      .filter((rect) => rect.width > 0);
    const y = bounds.top + bounds.height / 2;
    return {
      gaps: [children[0].left - bounds.left, bounds.right - children[children.length - 1].right],
      edgesVisible: [bounds.left + 2, bounds.right - 2].every((x) =>
        link.contains(document.elementFromPoint(x, y)),
      ),
    };
  });
  expect(edgesVisible).toBe(true);
  expect(Math.min(...gaps)).toBeGreaterThanOrEqual(8);
}
