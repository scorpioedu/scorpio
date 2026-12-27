import { CourseGrid } from "@/components/landing/course-grid";
import { HomeHeader, HomeScrollReveal } from "@/components/landing/home-interactions";
import reveal from "@/components/landing/home-reveal.module.css";
import { LandingHero } from "@/components/landing/LandingHero";
import { SiteFooter } from "@/components/landing/site-footer";
import { ColumnGuides } from "@/components/landing/line-art";
import { FreeForever } from "@/components/landing/split-sections";
import { WorkflowRows } from "@/components/landing/workflow-rows";
import { LandingFAQ } from "@/components/landing-faq";
import { LoadingScreen } from "@/components/loading-screen";

export default function Home() {
  return (
    <div
      id="home-page"
      className={`${reveal.scope} ${reveal.journey} relative isolate min-h-screen bg-background`}
    >
      <LoadingScreen />
      <HomeHeader />

      <main className="relative isolate overflow-x-clip [&>section]:scroll-mt-20">
        <ColumnGuides />
        <HomeScrollReveal />
        <LandingHero />

        <WorkflowRows />

        <CourseGrid />

        <FreeForever />

        {/* Free, AI and its cost are answered in the section above. */}
        <LandingFAQ minimal omit={["02", "06", "07"]} />
      </main>

      <SiteFooter reveal />
    </div>
  );
}
