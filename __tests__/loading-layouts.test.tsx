import { renderToStaticMarkup } from "react-dom/server";
import { usePathname } from "next/navigation";
import { TeacherTableLoading } from "@/components/teacher/table-loading";
import { PortalLoading } from "@/components/portal-loading";
import { FormSkeleton } from "@/components/auth/form-skeleton";
import { RouteLoading, type LoadingLayout } from "@/components/route-loading";

jest.mock("next/navigation", () => ({ usePathname: jest.fn() }));

describe("Loading placeholders", () => {
  it.each([
    ["/teacher", "teacher", "dashboard"],
    ["/student/assignments", "student", "list"],
    ["/student/study/practice", "student", "practice"],
    ["/student/study/progress", "student", "report"],
    ["/teacher/submission/grade", "teacher", "editor"],
    ["/admin/analytics", "admin", "report"],
  ] as const)("matches %s to its page layout", (path, portal, layout: LoadingLayout) => {
    jest.mocked(usePathname).mockReturnValue(path);
    const label = "Loading " + (path.split("/")[2] || portal) + "…";
    expect(renderToStaticMarkup(<PortalLoading portal={portal} />)).toEqual(
      renderToStaticMarkup(
        <RouteLoading label={label} layout={layout} heading={portal !== "admin"} />,
      ),
    );
  });

  it.each(["grades", "assignments"])(
    "keeps the teacher %s columns in the shell fallback",
    (section) => {
      jest.mocked(usePathname).mockReturnValue("/teacher/" + section);
      const markup = renderToStaticMarkup(<PortalLoading portal="teacher" />);
      expect(markup).toEqual(
        renderToStaticMarkup(<TeacherTableLoading gradebook={section === "grades"} />),
      );
      expect(markup).toContain(`aria-label="Loading ${section}…"`);
      expect(markup).not.toMatch(/<(button|input|a)\b/);
    },
  );

  it("keeps the account check inert and omits navigation from full-screen routes", () => {
    jest.mocked(usePathname).mockReturnValue("/student/tutor");
    const html = renderToStaticMarkup(<PortalLoading portal="student" withShell />);
    expect(html).toEqual(renderToStaticMarkup(<PortalLoading portal="student" />));
    expect(html).not.toMatch(/<(button|input|a)\b/);
    expect(html).toContain('role="status"');
    expect(html).toContain("motion-safe:");
  });

  it("uses one named status for a whole form", () => {
    const html = renderToStaticMarkup(<FormSkeleton fields={4} label="Loading signup form…" />);
    expect(html.match(/role="status"/g)).toHaveLength(1);
    expect(html).toContain('aria-label="Loading signup form…"');
    expect(html).not.toContain("<input");
  });
});
