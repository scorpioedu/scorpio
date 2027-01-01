import { ReviewMetrics } from "@/components/admin/review-metrics";
import { renderToStaticMarkup } from "react-dom/server";
import { RequestRow, ReviewHistory, type AccessRequest } from "@/components/admin/access-requests";
import { ClarificationDraft } from "@/components/admin/access-review";
import { authenticatedFetch } from "@/lib/authenticated-fetch";

jest.mock("@/lib/authenticated-fetch", () => ({ authenticatedFetch: jest.fn() }));
jest.mock("@/components/admin/admin-data", () => ({ useAdminOverview: jest.fn() }));

const request: AccessRequest = {
  id: "request-1",
  name: "Example Teacher",
  email: "example@washoeschools.net",
  institution: "Reno High School",
  role: "high_school_teacher",
  pilotInterest: true,
  message: null,
  status: "pending",
  createdAt: "2026-05-03T17:00:00Z",
  reviewedAt: null,
  generatedCode: null,
};

const approved: AccessRequest = {
  ...request,
  status: "approved",
  reviewedBy: "reviewer-1",
  reviewedAt: "2026-05-03T17:44:00Z",
  reviewReason: "Confirmed with the school.",
  reviewOutcome: "insufficient",
  generatedCode: "INVITE-123",
  approvalEmailSentAt: "2026-05-03T17:45:00Z",
  canShare: true,
  canReissue: true,
};

const onReview = jest.fn();

function history(overrides: Partial<AccessRequest>) {
  return renderToStaticMarkup(
    <ReviewHistory request={{ ...approved, ...overrides }} busy={false} onReview={onReview} />,
  );
}

afterEach(() => {
  expect(onReview).not.toHaveBeenCalled();
  expect(authenticatedFetch).not.toHaveBeenCalled();
});

test("a known staff domain offers official sources but leaves every decision to the reviewer", () => {
  const html = renderToStaticMarkup(<RequestRow r={request} busy={false} onReview={onReview} />);
  expect(html).toContain("Mailbox ownership is unverified");
  expect(html).toContain("Insufficient evidence");
  expect(html).toContain("Staff listing unchecked");
  expect(html).toContain('href="https://reno.washoeschools.net/');
  expect(html).toContain('rel="noopener noreferrer"');
  expect(html).toContain('referrerPolicy="no-referrer"');
  expect(html).toContain("Review staff listing");
  expect(html.match(/<option value="unknown" selected=""/g)).toHaveLength(4);
  expect(html).toContain("Wants a pilot");
  expect(html).toContain("Decision reason");
  for (const action of ["Approve", "Approve as pilot", "Reject"]) {
    expect(html).toMatch(new RegExp('<button[^>]+disabled=""[^>]*>' + action + "</button>"));
  }
  expect(html).toContain("Ask for clarification");
  expect(html).not.toMatch(/mailto:|Reissue invite/);
});

test("unmapped schools and personal addresses retain manual review without applicant-supplied links", () => {
  const applicant = {
    ...request,
    email: "example@gmail.com",
    institution: "https://example.org/school",
    message: "<a href='https://example.org'>directory</a>",
  };
  const html = renderToStaticMarkup(<RequestRow r={applicant} busy={false} onReview={onReview} />);
  expect(html).toContain("manual review");
  expect(html).toContain("Decision reason");
  expect(html).toContain("Approve");
  expect(html).toContain("Reject");
  expect(html).not.toMatch(/<a |Review staff listing/);
});

test("clarification is an editable, copy-only draft", () => {
  const html = renderToStaticMarkup(<ClarificationDraft />);
  expect(html).toContain("<textarea");
  expect(html).toContain("Copy draft");
  expect(html).toContain("Nothing is sent or saved.");
  expect(html).not.toMatch(/mailto:|<form|>Send/);
});

test("history distinguishes manual replacement from the original automatic email", () => {
  const html = history({
    reissuedBy: "reviewer-2",
    reissuedAt: "2026-05-03T18:00:00Z",
    reissueReason: "Address corrected.",
    email: "updated@example.org",
  });
  expect(html).toContain("Approved by reviewer-1");
  expect(html).toContain("Confirmed with the school.");
  expect(html).toContain("Insufficient evidence");
  expect(html).toContain("Invite replaced by reviewer-2");
  expect(html).toContain("Address corrected.");
  expect(html).toContain("mailto:updated%40example.org");
  expect(html).toContain("Share the replacement");
  expect(html).toContain("Reissue invite");
  expect(html).not.toContain("Automatic email sent");
});

test("a redeemed, revoked or rejected invite cannot be shared or reissued", () => {
  for (const html of [
    history({ redeemedAt: "2026-05-03T18:00:00Z" }),
    history({ canShare: false, canReissue: false }),
    history({ status: "rejected" }),
  ]) {
    expect(html).not.toMatch(/INVITE-123|mailto:|Reissue invite|Copy code/);
  }
});

test("an old invite that needs replacement cannot be shared before reissue", () => {
  const html = history({ canShare: false });
  expect(html).toContain("Reissue invite");
  expect(html).not.toMatch(/INVITE-123|mailto:|Copy code/);
});

test("activation medians exclude incomplete, negative and pending intervals", () => {
  const completed = {
    ...approved,
    reviewSeconds: 8,
    redeemedAt: "2026-05-03T17:48:00Z",
    firstAssignmentAt: "2026-05-03T19:48:00Z",
  };
  const html = renderToStaticMarkup(
    <ReviewMetrics
      requests={[
        request,
        completed,
        { ...approved, status: "rejected", reviewSeconds: 12, reviewedAt: "2026-05-03T16:44:00Z" },
      ]}
    />,
  );
  for (const metric of ["44m · 1", "10s · 2", "4m · 1", "2.0h · 1"]) expect(html).toContain(metric);
  expect(
    renderToStaticMarkup(
      <ReviewMetrics requests={[{ ...completed, assignmentMetricsAvailable: false }]} />,
    ),
  ).toContain("Unavailable");
  expect(renderToStaticMarkup(<ReviewMetrics requests={[request]} />)).toBe("");
});
