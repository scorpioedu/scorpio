"use client";

import { useState } from "react";
import { AdminHeader } from "@/components/admin/admin-shell";
import { AccessRequests } from "@/components/admin/access-requests";
import { TeacherInviteCodes } from "@/components/admin/teacher-invite-codes";

export default function AdminAccessPage() {
  const [requestsRevision, refreshRequests] = useState(0);
  const [codesRevision, refreshCodes] = useState(0);
  return (
    <>
      <AdminHeader
        title="Access requests"
        description="Check professional affiliation and decide each request yourself."
      />
      <AccessRequests
        revision={requestsRevision}
        onCodesChanged={() => refreshCodes((n) => n + 1)}
      />
      <div className="mt-12">
        <TeacherInviteCodes
          revision={codesRevision}
          onRevoked={() => refreshRequests((n) => n + 1)}
        />
      </div>
    </>
  );
}
