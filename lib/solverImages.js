// TKT-0455 step 2: one question or mark scheme picture from the cloud copies, so "View my answers" and the teacher check need no PC.
// Same reply as the PC's GET question-image: { image: "data:image/...;base64,..." }. Topical (structured) papers come from their bundle in the private Hugging Face
// dataset; multiple-choice worksheets from their saved copy in the solver cache. null = not found here (the caller then asks the PC, as before).
import { getSharedGrading } from "./solverGrading.js";
import { loadCachedPaper } from "./solverCache.js";

const asked = (v) => String(v ?? "");

/** @param {{ paperId: string, questionNumber: string, kind: "qp" | "ms" }} ask @param {{ store?: any, cachedPaper?: (id: string) => Promise<any> }} [deps] */
export async function cloudQuestionImage({ paperId, questionNumber, kind }, { store = getSharedGrading().store, cachedPaper = loadCachedPaper } = {}) {
  if (!paperId || !questionNumber) return null;
  try {
    const index = await store.loadIndex();
    if (index && index[paperId]) {
      const bundle = await store.loadBundle(paperId);
      const item = ((kind === "ms" ? bundle.answers : bundle.questions) || []).find((q) => asked(q.questionNumber) === asked(questionNumber));
      if (item && item.image) return { image: item.image };
    }
  } catch { /* no bundle: try the saved worksheet */ }
  try { // a yearly paper (TKT-0455 step 3): its bundle holds a picture per question and per mark scheme block
    const bundle = await store.loadYearlyBundle(paperId);
    if (bundle) {
      const item = ((kind === "ms" ? bundle.answers : bundle.questions) || []).find((q) => asked(q.questionNumber) === asked(questionNumber));
      if (item && item.image) return { image: item.image };
    }
  } catch { /* no yearly bundle */ }
  if (kind === "qp") {
    try {
      const paper = await cachedPaper(paperId);
      const item = (paper?.questions || []).find((q) => asked(q.questionNumber) === asked(questionNumber));
      if (item && item.image) return { image: item.image };
    } catch { /* not saved */ }
  }
  return null;
}
