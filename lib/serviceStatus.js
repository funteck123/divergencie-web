// What students use today, for the Tickets "Service Status" card and the daily alert email.
// The Question Solver answers from the website's online copies (saved question list, past papers on Hugging Face), so the old PC service is not checked for it.
// The Syllabus Viewer still runs behind a tunnel on the PC.
import { getSyllabusViewerUrl } from "@/lib/mcqConfig";
import { savedCopies } from "@/lib/solverSavedProxy";
import { fileStore } from "@/lib/solverFiles";

const CHECK_TIMEOUT_MS = 15000;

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
    check("Syllabus Viewer", async () => {
      const url = await getSyllabusViewerUrl();
      if (!url) return "No address configured.";
      const res = await fetch(`${url}/`, { signal: AbortSignal.timeout(CHECK_TIMEOUT_MS) });
      return res.ok ? "" : `HTTP ${res.status}`;
    }),
  ]);
}
