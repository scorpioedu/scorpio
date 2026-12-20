import { getServerAuthSeed } from "@/lib/server-auth-seed";
import { TeacherShell } from "./teacher-shell";

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  const initialAuth =
    process.env.NEXT_PUBLIC_PORTAL_FRONTLOADING === "on"
      ? await getServerAuthSeed("teacher")
      : null;
  return <TeacherShell initialAuth={initialAuth}>{children}</TeacherShell>;
}
