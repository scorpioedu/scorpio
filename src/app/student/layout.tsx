import { getServerAuthSeed } from "@/lib/server-auth-seed";
import { StudentShell } from "./student-shell";

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const initialAuth =
    process.env.NEXT_PUBLIC_PORTAL_FRONTLOADING === "on"
      ? await getServerAuthSeed("student")
      : null;
  return <StudentShell initialAuth={initialAuth}>{children}</StudentShell>;
}
