import { RouteLoading } from "@/components/route-loading";

export default function Loading() {
  return (
    <RouteLoading
      layout="dashboard"
      label="Opening the teacher dashboard…"
      heading
      className="mx-auto max-w-7xl p-5"
    />
  );
}
