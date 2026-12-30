// Job 50: per-question-type marking guidance. Moved unchanged out of server.mjs so the website bundle exporter (scripts/ops/yearly_bundles_to_hf.py)
// can store the same guidance text the PC gives the grader. Pure: no files, no network.
export const QUESTION_TYPE_GUIDANCE = [
  {
    id: "esl-email-writing",
    // Real, confirmed wording from actual 0510 past papers (e.g.
    // 0510_m19_qp_22 Exercise 5: "Write an email to your friend about
    // the party..."). "write a message" covers the syllabus's other
    // real phrasing for the same task type.
    match: (subject, component, taskText) =>
      subject === "English as a Second Language" &&
      component === "Paper 2: Reading and Writing (Extended)" &&
      /\bwrite an? (email|message)\b/i.test(taskText || ""),
    criteria: [
      "Simile", "Metaphor", "Participle", "Gerund",
      "Variety of sentence type and length", "Variety of punctuation",
      "Variety of vocabulary", "Phrasal verb", "Linking word",
      "Organisation and paragraphing", "Call to action", "Adjective",
      "Sound words", "Imagery", "Idioms",
    ],
  },
];

export function detectQuestionTypeGuidance(subject, component, taskText) {
  return QUESTION_TYPE_GUIDANCE.find((g) => g.match(subject, component, taskText)) || null;
}

export function buildGuidanceInstructions(guidance) {
  return `\n\nADDITIONAL MARKING GUIDANCE for this question type (human-supplied, apply IN ADDITION to everything above -- this never changes marksAwarded/marksAvailable, it is separate craft feedback): check the student's answer for each of the following writing devices/techniques. For each one, decide if it is genuinely present (quoting the exact word/phrase that shows it) or absent. Fill the "styleChecklist" field in your JSON response with one entry per item below, in this order:\n${guidance.criteria.map((c) => `- ${c}`).join("\n")}\nEach styleChecklist entry: {"device": "<the item name, exactly as listed>", "present": <true/false>, "evidence": "<if present: the exact word/phrase from the student's answer that shows it. If absent: empty string>"}.`;
}
