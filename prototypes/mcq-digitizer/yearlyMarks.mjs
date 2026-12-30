// Job 50: the mark total and the pictures the grader uses for ONE question of a yearly paper. Moved out of gradeYearlyQuestion (server.mjs) unchanged,
// so the PC and the exporter that builds the website's yearly bundles (scripts/ops/yearly_bundles_to_hf.py) use the very same rules.
// Pure: no files, no network. `paper` is the yearly library entry ({ component, board, ... }), `digitized` the (mark-fixed) digitize result.

// A Level Maths 9709: the fixed total of each paper.
export const MATHS_9709_TOTALS = {
  "Paper 1: Pure Mathematics 1": 75, "Paper 2: Pure Mathematics 2": 50, "Paper 3: Pure Mathematics 3": 75,
  "Paper 4: Mechanics": 50, "Paper 5: Probability & Statistics 1": 50, "Paper 6: Probability & Statistics 2": 50,
};

/**
 * @returns {{ ungradable: true } | { ungradable: false, marks: number, rubricIndex: number, rubricImage: string, taskText: string, hasProseMarks: boolean, question: object, answer: object }}
 * rubricIndex is the position in digitized.answers of the block whose picture is shown to the grader.
 */
export function yearlyGradingFor(paper, digitized, questionNumber) {
  const answer = (digitized.answers || []).find((a) => String(a.questionNumber) === questionNumber);
  // Official yearly mark schemes list marks as bare numbers in a table, so
  // the answer block's own bracket count reads 0. Try, in order: that count;
  // the scheme's own "Max total for Exercise N : X marks" line (English); the
  // "[N]" marks printed in the question paper (Physics/Chemistry/Maths
  // Theory: per-paper totals match the real totals, 80/80/130); then the
  // question paper's prose "up to N marks for ..." (English writing tasks,
  // where content and language marks are stated separately).
  const question = (digitized.questions || []).find((q) => String(q.questionNumber) === questionNumber);
  const maxTotal = /Max(?:imum)?\s+(?:overall\s+)?total\s+for\s+exercises?\s*\d+\s*:?\s*(\d+)\s*marks?/i.exec((answer && answer.text) || "");
  const totalTag = (t) => { const m = /\[\s*Total\s*:?\s*(\d+)/i.exec(t || ""); return m ? Number(m[1]) : 0; };
  const proseMarks = ((question && question.text) || "").match(/up to (\d+) marks?/gi);
  // A Level Paper 3 is always 40 marks. Its MS marks column is often read
  // as 0, a partial sum or a doubled sum, so trust a figure only when the
  // whole paper adds up to 40: QP first, then MS, else refuse to grade.
  const paper3Marks = () => {
    const sum = (list, key) => list.reduce((s, x) => s + (x[key] || 0), 0);
    const qs = digitized.questions || [];
    const as = digitized.answers || [];
    if (question && qs.length && sum(qs, "marks") === 40 && qs.every((q) => q.marks > 0)) return question.marks;
    if (answer && as.length && sum(as, "marks") === 40 && as.every((a) => a.marks > 0)) return answer.marks;
    return 0;
  };
  // A Level Maths: trust the question paper marks only when the paper adds up to its fixed total, else refuse (never the MS marks).
  const mathsMarks = () => {
    const total = MATHS_9709_TOTALS[paper.component];
    const qs = digitized.questions || [];
    const sum = qs.reduce((t, x) => t + (x.marks || 0), 0);
    return question && total && qs.length && sum === total && qs.every((q) => q.marks > 0) ? question.marks : 0;
  };
  const marks = /Advanced Practical Skills/.test(paper.component)
    ? paper3Marks()
    : MATHS_9709_TOTALS[paper.component] && paper.board === "A Levels"
    ? mathsMarks()
    : (answer && answer.marks)
    || (maxTotal && Number(maxTotal[1]))
    || totalTag(answer && answer.text)
    || (question && question.marks)
    || totalTag(question && question.text)
    || (proseMarks ? proseMarks.reduce((sum, m) => sum + Number(/\d+/.exec(m)[0]), 0) : 0);
  if (!answer || !marks || !answer.image) return { ungradable: true };
  // A scheme block that is only a heading (English Exercise 6 shares
  // Exercise 7's criteria table, "apply to both exercises") carries no
  // rubric of its own: grade against the next block's image instead.
  let rubricIndex = digitized.answers.indexOf(answer);
  // Only for writing tasks (the question paper states "up to N marks for
  // ..."): short scheme blocks elsewhere, like Listening's one-line answer
  // lists, are real answers and must not be swapped for a neighbour's.
  if (proseMarks && ((answer.text || "").trim().length < 150)) {
    const next = digitized.answers[rubricIndex + 1];
    if (next && next.image) rubricIndex += 1;
  }
  const rubricImage = digitized.answers[rubricIndex].image;
  const taskText = ((question && question.text) || "").replace(/\s+\n/g, "\n").trim().slice(0, 3000);
  return { ungradable: false, marks, rubricIndex, rubricImage, taskText, hasProseMarks: Boolean(proseMarks), question, answer };
}
