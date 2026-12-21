import { RouteLoading } from "@/components/route-loading";
import { Suspense } from "react";
import { RecentUsers } from "./recent-users";

// The view is in the URL (?by=active), and reading it needs a Suspense boundary.
export default function Page() {
  return (
    <Suspense fallback={<RouteLoading layout="list" label="Loading recent users…" />}>
      <RecentUsers />
    </Suspense>
  );
}
