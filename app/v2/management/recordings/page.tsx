import { Suspense } from "react";
import { RecordingsAdmin } from "@/ui2/features/recordings/RecordingsAdmin";

export default function RecordingsAdminPage() {
  return (
    <Suspense>
      <RecordingsAdmin />
    </Suspense>
  );
}
