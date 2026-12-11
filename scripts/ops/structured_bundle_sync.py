#!/usr/bin/env python3
"""TKT-0455: one bundle file per topical theory/practical paper, kept in a private Hugging Face dataset so grading and the pictures
work with the PC off.

A bundle holds the question pictures and the mark-scheme pictures of ONE paper (WebP, 1100 px wide at most, as data URIs), so a
worksheet loads with a single request. Files go to  structured/<qpId>.json  and  structured/index.json  lists them.

  python3 scripts/ops/structured_bundle_sync.py --limit 3 --dry-run     build 3 bundles into data/ops-work/structured-bundles/, upload nothing
  python3 scripts/ops/structured_bundle_sync.py --paper <qpId> ...      selected papers
  python3 scripts/ops/structured_bundle_sync.py --all                   every paper not yet in the repo (safe to stop and run again)

Needs HF_TOKEN in .env.local (a write token). Never prints it. Reads data/mcq-digitizer/structured-library/ only; writes nothing else.
"""
import argparse, base64, io, json, os, re, sys, time
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
LIB = os.path.join(ROOT, "data", "mcq-digitizer", "structured-library")
OUT = os.path.join(ROOT, "data", "ops-work", "structured-bundles")
REPO = "Funteck123/dc-solver-pictures"
MAX_W, QUALITY = 1100, 75


def load_env():
    env = {}
    for line in open(os.path.join(ROOT, ".env.local")):
        m = re.match(r"^([A-Z0-9_]+)=(.*)$", line.strip())
        if m: env[m.group(1)] = m.group(2).strip().strip('"')
    return env


def webp_uri(path):
    im = Image.open(path).convert("RGB")
    if im.width > MAX_W: im = im.resize((MAX_W, round(im.height * MAX_W / im.width)))
    buf = io.BytesIO(); im.save(buf, "WEBP", quality=QUALITY)
    return "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode(), im.size


def bundle(e):
    """Returns (bundle dict, problems list). A picture that is missing or cannot be read is a problem and the paper is not bundled."""
    problems, qs, ans = [], [], []
    for q in e["questions"]:
        p = os.path.join(ROOT, q["imagePath"])
        try: uri, size = webp_uri(p)
        except Exception as ex: problems.append(f"question {q['questionNumber']}: {type(ex).__name__}"); continue
        qs.append({"questionNumber": q["questionNumber"], "image": uri, "w": size[0], "h": size[1]})
    for a in e["answers"]:
        item = {"questionNumber": a["questionNumber"], "text": a.get("text", ""), "marks": a.get("marks"), "corrupted": bool(a.get("corrupted"))}
        if a.get("imagePath"):
            try: item["image"], (item["w"], item["h"]) = webp_uri(os.path.join(ROOT, a["imagePath"]))
            except Exception as ex: problems.append(f"mark scheme {a['questionNumber']}: {type(ex).__name__}")
        ans.append(item)
    meta = {k: e.get(k) for k in ("board", "subject", "component", "title", "qpId", "msId")}
    return {**meta, "questions": qs, "answers": ans, "format": "webp", "maxWidth": MAX_W}, problems


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--paper", nargs="*"); ap.add_argument("--all", action="store_true"); ap.add_argument("--limit", type=int)
    ap.add_argument("--dry-run", action="store_true"); ap.add_argument("--batch", type=int, default=25)
    a = ap.parse_args()
    if not (a.paper or a.all or a.limit): ap.error("choose --paper, --all or --limit")
    db = json.load(open(os.path.join(LIB, "database.json")))
    todo = [e for e in db if (not a.paper or e["qpId"] in a.paper)]
    api = None
    if not a.dry_run:
        from huggingface_hub import HfApi
        api = HfApi(token=load_env()["HF_TOKEN"])
        have = {f for f in api.list_repo_files(REPO, repo_type="dataset") if f.startswith("structured/")}
        todo = [e for e in todo if f"structured/{e['qpId']}.json" not in have]
    if a.limit: todo = todo[: a.limit]
    print(f"{len(todo)} paper(s) to bundle", flush=True)
    os.makedirs(OUT, exist_ok=True)
    idx_path = os.path.join(OUT, "index.json")
    index = json.load(open(idx_path)) if os.path.exists(idx_path) else {"version": 1, "papers": {}}
    batch, failed, t0, done, total = [], [], time.time(), 0, 0

    def push():
        nonlocal batch
        if not batch or a.dry_run: batch = []; return
        index["updatedAt"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        json.dump(index, open(idx_path, "w"), separators=(",", ":"))
        from huggingface_hub import CommitOperationAdd
        ops = [CommitOperationAdd(path_in_repo=f"structured/{q}.json", path_or_fileobj=os.path.join(OUT, f"{q}.json")) for q in batch]
        ops.append(CommitOperationAdd(path_in_repo="structured/index.json", path_or_fileobj=idx_path))
        ok = False
        for attempt in range(4):
            try: api.create_commit(REPO, ops, repo_type="dataset", commit_message=f"structured bundles {done}"); ok = True; break
            except Exception as ex:
                print(f"  upload retry {attempt + 1}: {type(ex).__name__}", flush=True); time.sleep(10 * (attempt + 1))
        if ok:
            for q in batch: os.remove(os.path.join(OUT, f"{q}.json"))
        else: failed.extend(batch)
        batch = []

    for e in todo:
        b, problems = bundle(e)
        if problems or not b["questions"]: failed.append(e["qpId"]); print(f"  NOT bundled {e['title'][:60]}: {problems[:2] or 'no questions'}", flush=True); continue
        data = json.dumps(b, separators=(",", ":")).encode()
        open(os.path.join(OUT, f"{e['qpId']}.json"), "wb").write(data)
        index["papers"][e["qpId"]] = {k: b[k] for k in ("board", "subject", "component", "title", "qpId", "msId")} | {"questions": len(b["questions"]), "bytes": len(data)}
        batch.append(e["qpId"]); done += 1; total += len(data)
        if done % 10 == 0: print(f"  {done} bundled, {total / 1e6:.0f} MB, {time.time() - t0:.0f}s", flush=True)
        if len(batch) >= a.batch: push()
    push()
    print(f"done: bundled {done}, {total / 1e6:.1f} MB; not bundled {len(failed)}: {failed[:8]}", flush=True)


if __name__ == "__main__":
    main()
