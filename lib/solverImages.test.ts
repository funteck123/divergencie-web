import { describe, expect, it } from "vitest";
import { cloudQuestionImage } from "./solverImages.js";

const bundle = { questions: [{ questionNumber: "1", image: "data:image/png;base64,Q1" }], answers: [{ questionNumber: "1", image: "data:image/png;base64,A1", marks: 3 }] };
const store = (index: Record<string, unknown>) => ({ loadIndex: async () => index, loadBundle: async () => bundle, loadYearlyBundle: async () => null });
const mcq = { questions: [{ questionNumber: "4", image: "data:image/avif;base64,M4" }] };

describe("question pictures from the cloud (TKT-0455)", () => {
  it("a topical paper's question and mark scheme picture come from its bundle", async () => {
    const deps = { store: store({ P1: {} }), cachedPaper: async () => null };
    expect(await cloudQuestionImage({ paperId: "P1", questionNumber: "1", kind: "qp" }, deps)).toEqual({ image: "data:image/png;base64,Q1" });
    expect(await cloudQuestionImage({ paperId: "P1", questionNumber: "1", kind: "ms" }, deps)).toEqual({ image: "data:image/png;base64,A1" });
    expect(await cloudQuestionImage({ paperId: "P1", questionNumber: "9", kind: "qp" }, deps)).toBeNull();
  });
  it("a multiple-choice worksheet's question picture comes from its saved copy, and it has no mark scheme picture", async () => {
    const deps = { store: store({}), cachedPaper: async () => mcq };
    expect(await cloudQuestionImage({ paperId: "M1", questionNumber: "4", kind: "qp" }, deps)).toEqual({ image: "data:image/avif;base64,M4" });
    expect(await cloudQuestionImage({ paperId: "M1", questionNumber: "4", kind: "ms" }, deps)).toBeNull();
  });
  it("returns null (the PC is asked) when nothing is found or the cloud is unreachable", async () => {
    const broken = { loadIndex: async () => { throw new Error("down"); }, loadBundle: async () => bundle };
    expect(await cloudQuestionImage({ paperId: "X", questionNumber: "1", kind: "qp" }, { store: broken, cachedPaper: async () => { throw new Error("down"); } })).toBeNull();
    expect(await cloudQuestionImage({ paperId: "", questionNumber: "1", kind: "qp" })).toBeNull();
  });
});
