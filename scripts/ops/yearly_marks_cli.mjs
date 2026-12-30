// Reads { paper, digitized } as JSON on stdin and prints { "<questionNumber>": { marks, rubric, taskText } } for every question,
// using prototypes/mcq-digitizer/yearlyMarks.mjs (the very rules the PC grader uses). marks 0 = the PC answers "ungradable".
// Used by scripts/ops/yearly_bundles_to_hf.py.
import { detectQuestionTypeGuidance, buildGuidanceInstructions } from "../../prototypes/mcq-digitizer/questionGuidance.mjs";
import { yearlyGradingFor } from "../../prototypes/mcq-digitizer/yearlyMarks.mjs";
let raw = "";
for await (const c of process.stdin) raw += c;
const { paper, digitized } = JSON.parse(raw);
const out = {};
for (const q of digitized.questions || []) {
  const n = String(q.questionNumber);
  const g = yearlyGradingFor(paper, digitized, n);
  if (g.ungradable) { out[n] = { marks: 0, rubric: null, taskText: "", guidance: null }; continue; }
  // the same extra marking text the PC adds to the grader's prompt (null when the question type has none)
  const guide = detectQuestionTypeGuidance(paper.subject, paper.component, g.taskText);
  out[n] = { marks: g.marks, rubric: g.rubricIndex, taskText: g.taskText, guidance: guide ? buildGuidanceInstructions(guide) : null };
}
process.stdout.write(JSON.stringify(out));
