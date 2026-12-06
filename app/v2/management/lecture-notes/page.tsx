import { Suspense } from "react";
import { LectureNotesAdmin } from "@/ui2/features/lecturenotes/LectureNotesAdmin";

export default function LectureNotesAdminPage() {
  return (
    <Suspense>
      <LectureNotesAdmin />
    </Suspense>
  );
}
