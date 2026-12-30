import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { ReachingHands } from "./reaching-hands";

const columns: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: "Product",
    links: [
      { label: "Features", href: "/features" },
      { label: "Pricing", href: "/pricing" },
      { label: "Demos", href: "/demos" },
      { label: "Request access", href: "/request-access" },
      { label: "Sign in", href: "/login" },
    ],
  },
  {
    title: "Learn",
    links: [
      { label: "Free lessons", href: "/lessons" },
      { label: "Teacher resources", href: "/teachers/resources" },
      { label: "Research", href: "/research" },
    ],
  },
  {
    title: "Scorpio",
    links: [
      { label: "About", href: "/about" },
      { label: "Schools", href: "/schools" },
      { label: "Sustainability", href: "/sustainability" },
      { label: "Contact", href: "/contact" },
      { label: "GitHub", href: "https://github.com/RushilMahadevu/scorpio" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy", href: "/privacy" },
      { label: "Terms", href: "/terms" },
    ],
  },
];

/** The marketing footer, shared by the home page, Demos, Pricing, Features and Lessons. */
export function SiteFooter({ reveal = false }: { reveal?: boolean }) {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto max-w-6xl px-5 pt-16 sm:px-8 sm:pt-24">
        <div
          {...(reveal ? { "data-scroll-reveal": "" } : {})}
          className="grid gap-12 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,3fr)]"
        >
          <div className="max-w-xs">
            <span className="flex items-center gap-2">
              <Logo size={22} aria-hidden="true" />
              <span className="font-inter text-lg font-black tracking-tight">Scorpio</span>
            </span>
            <p className="mt-5 text-pretty text-[15px] leading-relaxed text-muted-foreground">
              Free AP Physics courses, marked as students work.
            </p>
            <a
              href="mailto:rushil@scorpioedu.org"
              className="mt-4 inline-block text-[15px] transition-colors hover:text-primary"
            >
              rushil@scorpioedu.org
            </a>
          </div>

          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-8 gap-y-10 sm:grid-cols-4">
            {columns.map((col) => (
              <div key={col.title}>
                <p className="font-mono text-xs lowercase text-muted-foreground">{col.title}</p>
                <ul role="list" className="mt-4 grid gap-2.5 text-[15px]">
                  {col.links.map(({ label, href }) => (
                    <li key={href}>
                      <Link
                        href={href}
                        {...(href.startsWith("http")
                          ? { target: "_blank", rel: "noopener noreferrer" }
                          : {})}
                        className="text-foreground/80 transition-colors hover:text-foreground"
                      >
                        {label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div
          {...(reveal ? { "data-scroll-reveal": "" } : {})}
          className="mt-12 border-t border-border/60 pt-6 sm:mt-16"
        >
          <p className="font-mono text-xs text-muted-foreground">
            © {new Date().getFullYear()} Scorpio. Built by Rushil Mahadevu, a high school junior.
            Not for profit.
          </p>
        </div>
      </div>
      <div id="reason" className="mx-auto mt-12 max-w-[90rem] scroll-mt-20 pb-12 sm:mt-16 sm:pb-20">
        <ReachingHands />
        <p className="mt-6 text-center text-[clamp(1.75rem,9.1vw,7.1rem)] font-medium leading-[0.95] tracking-[-0.048em] text-foreground sm:mt-10">
          To reason is human.
        </p>
      </div>
    </footer>
  );
}
