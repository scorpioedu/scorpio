"use client";

import { useRouter, useSearchParams } from "next/navigation";
import SubmissionEditor from "./submission-editor";

export default function GradeSubmissionPage() {
  const search = useSearchParams();
  const router = useRouter();
  const id = search.get("id") ?? "";
  return (
    <SubmissionEditor
      key={id}
      id={id}
      requestedQuestion={search.get("question")}
      onClose={() => {
        if (window.history.length > 1) router.back();
        else router.replace("/teacher/grades?layout=sheet");
      }}
    />
  );
}
