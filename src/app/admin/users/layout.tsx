import { AdminUsersProvider } from "@/components/admin/admin-data";

export default function AdminUsersLayout({ children }: { children: React.ReactNode }) {
  return <AdminUsersProvider>{children}</AdminUsersProvider>;
}
