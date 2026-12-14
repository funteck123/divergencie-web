import { describe, expect, it, vi } from "vitest";
import { topicalPdf } from "./solverTopicalPdf.js";

const ID = "14XDKcQOkMsZCpH1YMv-bWYXyy9v6f_mO";
const pdf = () => new Response("%PDF-1.4", { status: 200 });

describe("worksheet PDFs from the dataset (TKT-0455)", () => {
  it("streams the file with the PC's download name, through the signed address", async () => {
    const store = { open: vi.fn(async () => ({ url: "https://cdn.example/x" })) };
    const r = await topicalPdf(`?fileId=${ID}&filename=Ch1%20%3CQP%3E`, { store, fetchImpl: (async () => pdf()) as never });
    expect(store.open).toHaveBeenCalledWith(`files/topical/${ID}.pdf`);
    expect(r?.headers["Content-Disposition"]).toBe('attachment; filename="Ch1 _QP_.pdf"');
    expect(await new Response(r?.body).text()).toBe("%PDF-1.4");
  });
  it("returns null (the PC is asked) for a bad id, a missing file or a failed download", async () => {
    const store = { open: vi.fn(async () => null) };
    expect(await topicalPdf("?fileId=../../etc", { store })).toBeNull();
    expect(store.open).not.toHaveBeenCalled();
    expect(await topicalPdf(`?fileId=${ID}`, { store })).toBeNull();
    expect(await topicalPdf(`?fileId=${ID}`, { store: { open: async () => ({ url: "u" }) }, fetchImpl: (async () => new Response("no", { status: 500 })) as never })).toBeNull();
  });
});
