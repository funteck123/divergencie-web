import type { DcNote } from "@/ui2/queries/dcnotes";

/**
 * TKT-0593 (owner): a note's component. The notes carry no component field, so this is a list made by reading the titles: 66 titles that mention practical, a Paper 6, ATP,
 * a planning paper and the like were each read on 15 Dec 2026, and 24 of them are about a practical paper (ATP for IGCSE, Practical for AS and A Level). Every other note is
 * shown as "Theory / MCQ". A new practical note is missing from this list until it is added here by its id.
 */
export const PRACTICAL_NOTES: Record<string, "ATP" | "Practical"> = {
  "nf5a189c98797": "Practical", // 9701AS Paper 3 Practical Tips 1 - 03052025 C15
  "ne81ca0de0121": "Practical", // 9701AS Practical Paper 3 Correction 1 - 06052025 C15
  "na4a334b06dda": "Practical", // 9701AS Practical Enthalpy 1 - 14022023 B8
  "n836c532c7fe5": "Practical", // Chemistry AS Paper 3 (practical): quantitative analysis
  "n09b00f92acd5": "Practical", // ZNotes: Computer Science AS practical (9608 syllabus)
  "n235e82373807": "Practical", // 9702AS Paper 3 Practical 1 - 28032024
  "n93638be7cf52": "Practical", // 9702AS Paper 3 Practical 2 - 02042024 B8
  "n08f010097288": "Practical", // 9702AS Paper 3 Practical Past Paper Practice 2, 9702_s23_qp33 - 271020
  "n37013aa231db": "Practical", // ZNotes: Physics AS Level practical
  "n5c5ec4b64cee": "ATP", // 0610 Paper 6 Past Paper Session 1, 0610_w21_qp63 - 09102024 B14
  "n562c91131727": "ATP", // 0610 Past Paper Session 1, Paper 6, 0610_w20_qp_63 - 08102024 B14
  "nba8c8808314b": "ATP", // Biology practical: energy content of food
  "neb0e15ac3c6b": "ATP", // 0610 Paper 6 Alternative to Practical, Planning and Investigation 1 - 
  "n998db507e07a": "ATP", // 0610 Paper 6 ATP Format 1 - 07092024 B14
  "nc41be3d71a8c": "ATP", // 0610 Paper 6 ECR - 24102024 B8
  "n354f8d35ef58": "ATP", // Biology Paper 6 notes (alternative to practical)
  "neee81f50c750": "ATP", // 0620 Past Paper Session 1, Paper 6 0620_w16_qp62 - 29082024 B14
  "n1d6335f9bd94": "ATP", // 0620 Alternative to Practical Paper 6 Salt Analysis 1, Intro to paper 
  "n1602769ab6e0": "ATP", // 0620 Paper 6 Salt Analysis 2 - 09102024 C12
  "n24f6f320ab7e": "ATP", // Chemistry: practical questions and answers (tips)
  "n44afb6e249b9": "ATP", // Chemistry Paper 6 notes to study
  "n7db784e742db": "ATP", // ZNotes: IGCSE Chemistry alternative to practical
  "ne94cbbb7b5fc": "ATP", // Physics: practical electricity summary notes
  "n5093d962a0dc": "ATP", // ZNotes: IGCSE Physics alternative to practical
};

export const NOTE_DEFAULT_COMPONENT = "Theory / MCQ";
export const componentOf = (note: Pick<DcNote, "id">): string => PRACTICAL_NOTES[note.id] ?? NOTE_DEFAULT_COMPONENT;
