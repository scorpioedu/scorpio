import { RouteLoading } from "@/components/route-loading";

export default function Loading() {
  return (
    <RouteLoading
      layout="invite"
      label="Loading invitation…"
      className="flex min-h-dvh items-center justify-center p-6"
    />
  );
}
