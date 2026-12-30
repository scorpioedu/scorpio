import { redirect } from "next/navigation";

export default function ToGradePage() {
  redirect("/teacher/grades?class=all&pending=1");
}
