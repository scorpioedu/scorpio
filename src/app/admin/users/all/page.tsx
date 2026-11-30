import { Suspense } from "react";
import { AllUsers } from "./all-users";

// The role filter is in the URL (?role=student), and reading it needs a Suspense boundary.
export default function Page() {
  return (
    <Suspense>
      <AllUsers />
    </Suspense>
  );
}
