#!/usr/bin/env python3
"""TKT-0563 / TKT-0455: copy the yearly and solved paper files (PDFs, listening audio) to the private Hugging Face dataset the website already reads,
so they open with the PC off. Safe to run again: files already there are skipped. Needs HF_TOKEN. Usage: python3 scripts/ops/solver_files_to_hf.py [--dry-run]

Where a file goes (the website uses the same rule, lib/solverFilePaths): /mnt/e/CIE/x -> files/cie/x ; <repo>/x -> files/repo/x."""
import json, os, sys, time
from huggingface_hub import CommitOperationAdd, HfApi

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
REPO_ID, BATCH = "Funteck123/dc-solver-pictures", 250
LISTS = {"files/index/yearly-papers.json": "data/mcq-digitizer/yearly-library/yearly-papers.json", "files/index/solved-library.json": "data/mcq-digitizer/solved-library/solved-library.json"}

def target(path):
    for prefix, folder in (("/mnt/e/CIE/", "files/cie/"), (ROOT + "/", "files/repo/")):
        if path.startswith(prefix): return folder + path[len(prefix):]
    return None

def files_in(node, out):
    if isinstance(node, dict):
        for v in node.values(): files_in(v, out)
    elif isinstance(node, list):
        for v in node: files_in(v, out)
    elif isinstance(node, str) and node.lower().endswith((".pdf", ".mp3")):
        out.add(node if os.path.isabs(node) else os.path.join(ROOT, node))
    return out

def main():
    paths = set()
    for local in LISTS.values():
        files_in(json.load(open(os.path.join(ROOT, local))), paths)
    plan = {target(p): p for p in sorted(paths) if os.path.isfile(p) and target(p)}
    skipped = [p for p in paths if not (os.path.isfile(p) and target(p))]
    api = HfApi(token=os.environ["HF_TOKEN"])
    there = set(api.list_repo_files(REPO_ID, repo_type="dataset"))
    todo = [(t, p) for t, p in plan.items() if t not in there]
    size = sum(os.path.getsize(p) for _, p in todo)
    print(f"files {len(plan)} | already there {len(plan) - len(todo)} | to upload {len(todo)} ({size / 1e9:.2f} GB) | not found or outside the known folders {len(skipped)}", flush=True)
    if "--dry-run" in sys.argv: return
    done = 0
    for i in range(0, len(todo), BATCH):
        part = todo[i:i + BATCH]
        for attempt in range(5):
            try:
                api.create_commit(REPO_ID, repo_type="dataset", commit_message=f"solver files {i + 1}-{i + len(part)}", operations=[CommitOperationAdd(path_in_repo=t, path_or_fileobj=p) for t, p in part])
                break
            except Exception as e:  # a rate limit or a dropped connection: wait and send the same batch again
                if attempt == 4: raise
                print("retry", attempt + 1, str(e)[:200], flush=True); time.sleep(120 * (attempt + 1))
        done += len(part); print(f"{time.strftime('%H:%M:%S')} uploaded {done} of {len(todo)}", flush=True)
    api.create_commit(REPO_ID, repo_type="dataset", commit_message="solver file lists", operations=[CommitOperationAdd(path_in_repo=t, path_or_fileobj=os.path.join(ROOT, p)) for t, p in LISTS.items()])
    there = set(api.list_repo_files(REPO_ID, repo_type="dataset"))
    print(f"check: {sum(t in there for t in plan)} of {len(plan)} files and {sum(t in there for t in LISTS)} of {len(LISTS)} lists are in the dataset", flush=True)

if __name__ == "__main__":
    main()
