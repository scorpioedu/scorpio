import { RouteLoading } from "@/components/route-loading";
import { Suspense } from "react";
import { Metadata } from "next";
import PrintClient from "./page-client";

export const metadata: Metadata = {
  title: "Print",
};

export default function Page() {
  // The client reads ?course= and ?set= (useSearchParams needs a Suspense boundary).
  return (
    <Suspense fallback={<RouteLoading layout="reader" label="Loading worksheet…" />}>
      <PrintClient />
    </Suspense>
  );
}
