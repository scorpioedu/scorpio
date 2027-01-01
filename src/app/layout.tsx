import type { Metadata, Viewport } from "next";
import {
  Atkinson_Hyperlegible,
  Figtree,
  IBM_Plex_Mono,
  IBM_Plex_Sans,
  Inter,
  Lora,
  PT_Serif,
  Roboto_Mono,
} from "next/font/google";
import "./globals.css";
import { PublicAnalytics } from "@/components/public-analytics";
import { shareImages } from "@/lib/public-metadata";
import { Providers } from "@/components/providers";

// Default font for the whole app (the font-figtree class and font-sans); other fonts are opt-in in Settings.
const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin"],
  style: ["normal", "italic"],
  display: "swap",
  preload: true,
  fallback: [
    "system-ui",
    "-apple-system",
    "BlinkMacSystemFont",
    "Segoe UI",
    "Helvetica Neue",
    "Arial",
    "sans-serif",
  ],
});

const lora = Lora({
  variable: "--font-lora",
  subsets: ["latin"],
  style: ["normal", "italic"],
  display: "swap",
  preload: false,
});

const ibmPlexMono = IBM_Plex_Mono({
  variable: "--font-ibm-plex-mono",
  weight: ["100", "200", "300", "400", "500", "600", "700"],
  style: ["normal", "italic"],
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
  preload: true,
  fallback: [
    "system-ui",
    "-apple-system",
    "BlinkMacSystemFont",
    "Segoe UI",
    "Helvetica Neue",
    "Arial",
    "sans-serif",
  ],
});

const ibmPlexSans = IBM_Plex_Sans({
  variable: "--font-ibm-plex-sans",
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  display: "swap",
  preload: false, // opt-in in Settings
});

const ptSerif = PT_Serif({
  variable: "--font-pt-serif",
  weight: ["400", "700"],
  subsets: ["latin"],
  display: "swap",
  preload: false, // not used above-the-fold; lazy-load to unblock first paint
});

const atkinson = Atkinson_Hyperlegible({
  variable: "--font-atkinson",
  weight: ["400", "700"],
  style: ["normal", "italic"],
  subsets: ["latin"],
  display: "swap",
  preload: false,
  fallback: [
    "system-ui",
    "-apple-system",
    "BlinkMacSystemFont",
    "Segoe UI",
    "Helvetica Neue",
    "Arial",
    "sans-serif",
  ],
});

const robotoMono = Roboto_Mono({
  variable: "--font-roboto-mono",
  subsets: ["latin"],
  display: "swap",
  preload: false, // not used above-the-fold; lazy-load to unblock first paint
});

export const metadata: Metadata = {
  title: {
    default: "Scorpio • AP Physics",
    template: "%s • Scorpio",
  },
  description:
    "Ready-made AP Physics 1, 2, C: Mechanics and C: E&M problem sets, checked by a person and marked as students work. No AI for students unless their teacher turns it on. Run not for profit.",
  keywords: [
    "AP Physics homework",
    "AP Physics 1",
    "AP Physics 2",
    "AP Physics C: Mechanics",
    "AP Physics C: Electricity and Magnetism",
    "Auto-graded physics problems",
    "Physics teacher tool",
    "AP Physics practice problems",
    "AP Physics lessons",
    "Physics LMS",
    "Scorpio Physics",
  ],
  icons: [
    { rel: "icon", url: "/favicon.ico" },
    { rel: "icon", url: "/favicon-light.ico", media: "(prefers-color-scheme: light)" },
    { rel: "icon", url: "/favicon-dark.ico", media: "(prefers-color-scheme: dark)" },
    { rel: "icon", type: "image/svg+xml", url: "/favicon.svg" },
    { rel: "apple-touch-icon", url: "/favicon-light.ico" }, // Fallback since png is missing
  ],
  metadataBase: new URL("https://scorpioedu.org"),
  openGraph: {
    title: "Scorpio • AP Physics",
    description:
      "Ready-made AP Physics 1, 2, C: Mechanics and C: E&M problem sets, checked by a person and marked as students work. No AI for students unless their teacher turns it on. Run not for profit.",
    url: "https://scorpioedu.org",
    siteName: "Scorpio",
    images: shareImages,
    locale: "en_US",
    type: "website",
  },
  // X and other sites that read twitter:* tags get the same large share image.
  twitter: {
    card: "summary_large_image",
    title: "Scorpio • AP Physics",
    description:
      "Ready-made AP Physics 1, 2, C: Mechanics and C: E&M problem sets, checked by a person and marked as students work. Run not for profit.",
    images: shareImages,
  },
  other: {
    language: "en",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Scorpio",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#0f172a",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${figtree.variable} ${lora.variable} ${ibmPlexMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* An async app script can fail before webpack attaches its listener. Remember that
            event so the loader can retry instead of waiting for an already-fired event. */}
        {process.env.NODE_ENV === "production" && (
          <script
            dangerouslySetInnerHTML={{
              __html: `
                window.addEventListener("error", (event) => {
                  const script = event.target;
                  if (!(script instanceof HTMLScriptElement) || script.onerror) return;
                  const src = script.getAttribute("src");
                  if (!src || !src.startsWith("/_next/static/chunks/app/")) return;
                  window.__scorpioFailedChunks ??= new Map();
                  window.__scorpioFailedChunks.set(src, event);
                }, true);
              `,
            }}
          />
        )}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (() => {
                try {
                  const migrationKey = "app-font-migrated-figtree";
                  const defaultFont = "figtree";
                  const fonts = ["figtree", "inter", "ibm-plex-sans", "verdana", "roboto-mono", "pt-serif", "atkinson"];
                  let font = localStorage.getItem("app-font");

                  if (localStorage.getItem(migrationKey) !== "true") {
                    font = defaultFont;
                    localStorage.setItem("app-font", font);
                    localStorage.setItem(migrationKey, "true");
                  }

                  document.documentElement.classList.add("font-" + (fonts.includes(font) ? font : defaultFont));
                } catch {}
              })();
            `,
          }}
        />
        {/* tweakcn design-preview — dev only, never load in production */}
        {process.env.NODE_ENV === "development" && (
          <script async crossOrigin="anonymous" src="https://tweakcn.com/live-preview.min.js" />
        )}
      </head>
      <body
        suppressHydrationWarning
        className={`${inter.variable} ${ibmPlexSans.variable} ${ptSerif.variable} ${atkinson.variable} ${robotoMono.variable} antialiased bg-background text-foreground`}
      >
        <Providers>{children}</Providers>
        <PublicAnalytics />
      </body>
    </html>
  );
}
