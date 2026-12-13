import { existsSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { createFileStore } from "./solverFiles.js";
import { datasetPath } from "./solverFilePaths.mjs";
import { libraryHas } from "./solverYearlyAccess.js";

const YEARLY = { IGCSE: { Physics: { "Paper 4: Theory (Extended)": [{ paperId: "p1", title: "P1", qpPath: "/mnt/e/CIE/IGCSE/Physics/q.pdf", msPath: "/home/x/data/mcq-digitizer/yearly-library/m.pdf" }], "Paper 1: not offered": [{ paperId: "p2", qpPath: "/mnt/e/CIE/n.pdf" }] } } };
const SOLVED = { IGCSE: { Physics: { "Solved": [{ solvedId: "s1", title: "S", kind: "k", pages: 2, path: "/mnt/e/CIE/s.pdf" }] } } };
const store = (seen: string[] = []) => createFileStore({
  env: { HF_READ_TOKEN: "t" },
  fetchImpl: (async (url: string) => {
    seen.push(url);
    if (url.endsWith("yearly-papers.json")) return Response.json(YEARLY);
    if (url.endsWith("solved-library.json")) return Response.json(SOLVED);
    if (url.includes("missing")) return new Response("", { status: 404 });
    return new Response(null, { status: 302, headers: { location: "https://cdn.example/signed" } });
  }) as typeof fetch,
});

describe("solver files from the dataset", () => {
  it("gives the browser no path on the PC, and leaves out components that are not offered", async () => {
    const all = JSON.stringify([await store().list("yearly-library"), await store().list("solved-library")]);
    expect(all).not.toMatch(/mnt|home|p2/);
    expect(all).toContain('"qpPath":true');
    expect(all).toContain('"solvedId":"s1"');
  });
  it("takes the file from the list entry and returns the signed address, without sending the token on", async () => {
    const seen: string[] = [];
    const s = store(seen);
    expect(await s.fileFor("yearly-pdf", "p1", "ms")).toBe("files/repo/data/mcq-digitizer/yearly-library/m.pdf");
    expect(await s.fileFor("yearly-pdf", "p2", "qp")).toBeNull();
    expect(await s.open("files/cie/s.pdf")).toEqual({ url: "https://cdn.example/signed" });
    expect(seen).not.toContain("https://cdn.example/signed");
    expect(await s.open("files/cie/missing.pdf")).toBeNull();
  });
  it("finds a solved paper by its id in the course check", () => expect(libraryHas(SOLVED, "s1")).toBe(true));
  it("refuses paths outside the two known folders", () => {
    for (const p of ["/etc/passwd", "/mnt/e/CIE/../x.pdf", "other/x.pdf", "", undefined]) expect(datasetPath(p)).toBeNull();
  });
  const real = "data/mcq-digitizer/yearly-library/yearly-papers.json";
  it.skipIf(!existsSync(real))("maps every file in the real lists to the same place as the upload script", () => {
    const py = JSON.parse(execFileSync("python3", ["-c", "import json,sys,importlib.util as u\ns=u.spec_from_file_location('m','scripts/ops/solver_files_to_hf.py');m=u.module_from_spec(s);s.loader.exec_module(m)\np=set()\n[m.files_in(json.load(open(f)),p) for f in m.LISTS.values()]\njson.dump({x:m.target(x) for x in p},sys.stdout)"], { maxBuffer: 1 << 26 }).toString());
    const different = Object.entries(py).filter(([local, target]) => datasetPath(local) !== target);
    expect(Object.keys(py).length).toBeGreaterThan(7000);
    expect(different).toEqual([]);
    expect(readFileSync(real, "utf8").length).toBeGreaterThan(0);
  });
});
