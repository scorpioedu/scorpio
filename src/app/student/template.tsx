// Re-mounted on every page change, so each page fades in (see .page-enter in globals.css).
// A flex column so full-screen pages (assignment view, Raise) still fill the height.
export default function Template({ children }: { children: React.ReactNode }) {
  // Home row highlights extend into the padded page gutter. Full-screen tools still clip.
  return (
    <div className="page-enter flex min-h-0 flex-1 flex-col overflow-clip has-[[data-student-home]]:overflow-visible">
      {children}
    </div>
  );
}
