// What students use today, for the Tickets "Service Status" card and the daily alert email.
// The Question Solver answers from the website's online copies (saved question list, past papers on Hugging Face), so the old PC service is not checked for it.
// The Syllabus Viewer reads its text from the same private dataset.
import { syllabusStore } from "@/lib/syllabusStore";
import { savedCopies } from "@/lib/solverSavedProxy";
import { fileStore } from "@/lib/solverFiles";

async function check(name, probe) {
  try {
    const reason = await probe();
    return reason ? { name, up: false, reason } : { name, up: true };
  } catch (e) {
    return { name, up: false, reason: e.name === "TimeoutError" ? "Timed out" : e.message };
  }
}

export function checkServices() {
  return Promise.all([
    check("Question Solver: question list", async () => ((await savedCopies({}).library({ userType: "Management" })) ? "" : "No online copy of the list.")),
    check("Question Solver: past papers", async () => ((await fileStore.list("yearly-library")) ? "" : "Online paper store did not answer.")),
    check("Syllabus Viewer", async () => ((await syllabusStore.subjects()) ? "" : "Syllabus store did not answer.")),
  ]);
}
