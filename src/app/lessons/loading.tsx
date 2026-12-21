import { RouteLoading } from "@/components/route-loading";

export default function Loading() {
  return (
    <RouteLoading
      layout="list"
      label="Loading lessons…"
      heading
      className="mx-auto max-w-6xl px-5 py-10 sm:px-8"
    />
  );
}
