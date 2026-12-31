import { renderToStaticMarkup } from "react-dom/server";
import { UsageAnalytics } from "@/components/admin/usage-analytics";
import { useUsageEntries } from "@/components/admin/use-usage-entries";

jest.mock("@/components/admin/use-usage-entries", () => ({ useUsageEntries: jest.fn() }));

const snapshot = jest.mocked(useUsageEntries);
const renderReport = (organizationId: string | null) =>
  renderToStaticMarkup(<UsageAnalytics organizationId={organizationId} />);

beforeEach(() => {
  snapshot.mockReset();
});

test("without a network, no Firestore subscription or totals are shown", () => {
  const html = renderReport(null);
  expect(snapshot).not.toHaveBeenCalled();
  expect(html).toContain("Choose a network");
  expect(html).not.toContain("Estimated Spend");
});

test("loading and failed subscriptions keep totals and exports hidden until a successful snapshot", () => {
  snapshot.mockReturnValueOnce({ status: "loading" });
  const loading = renderReport("network-a");
  expect(loading).toContain("Loading usage");
  expect(loading).not.toContain("Estimated Spend");

  snapshot.mockReturnValueOnce({ status: "error" });
  const failed = renderReport("network-a");
  expect(failed).toContain('role="alert"');
  expect(failed).toContain("Retry");
  expect(failed).not.toMatch(/Estimated Spend|Export|firebase deploy|No recent usage/);

  snapshot.mockReturnValueOnce({ status: "ready", entries: [] });
  const empty = renderReport("network-b");
  expect(snapshot).toHaveBeenLastCalledWith("network-b");
  expect(empty).toContain("Estimated Spend");
  expect(empty).toContain("No recent usage");
  expect(empty).not.toContain("Retry");
});

test("a nonempty snapshot renders recent spend and token totals", () => {
  snapshot.mockReturnValueOnce({
    status: "ready",
    entries: [
      {
        id: "e1",
        type: "grading",
        costCents: 5,
        inputTokens: 500,
        outputTokens: 200,
        timestamp: new Date(0),
      },
      {
        id: "e2",
        type: "tutor",
        costCents: 7,
        inputTokens: 300,
        outputTokens: 200,
        timestamp: new Date(0),
      },
    ],
  });
  const html = renderReport("network-a");
  expect(html).toContain("$0.1200");
  expect(html).toContain("1.2k");
  expect(html).not.toContain("No recent usage");
});
