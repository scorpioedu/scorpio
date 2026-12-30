import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Monthly AI cost estimator",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
