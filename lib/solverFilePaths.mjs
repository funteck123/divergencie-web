// Where a paper file on the solver PC sits in the Hugging Face dataset. Must agree with scripts/ops/solver_files_to_hf.py (tested against the real lists).
export function datasetPath(localPath) {
  const p = String(localPath || "");
  if (!p || p.split("/").includes("..")) return null;
  if (p.startsWith("/mnt/e/CIE/")) return "files/cie/" + p.slice("/mnt/e/CIE/".length);
  const inRepo = p.startsWith("/") ? p.indexOf("/data/mcq-digitizer/") : p.startsWith("data/mcq-digitizer/") ? -1 : -2;
  if (inRepo === -1) return p.startsWith("/") ? null : "files/repo/" + p;
  return inRepo >= 0 ? "files/repo/" + p.slice(inRepo + 1) : null;
}
