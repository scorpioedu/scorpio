import { redirect } from "next/navigation";

export default function AdminUsersIndex() {
  redirect("/admin/users/recent");
}
