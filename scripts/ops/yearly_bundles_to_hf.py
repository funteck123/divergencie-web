#!/usr/bin/env python3
"""Job 50: one bundle per yearly past paper in the private Hugging Face dataset, so the website can load, show and grade a yearly
paper with the solver PC off. Same family of file as the topical bundles (structured/<qpId>.json, see structured_bundle_sync.py).

Each bundle is built from the PC's OWN answer: POST http://localhost:5178/api/yearly-digitize {paperId} (disk cache, mark fixes and
the hand-fixed splits included), so it equals what the PC returns today. Pictures are re-encoded PNG -> WebP (1100 px wide at most,
16000 px high at most, WebP's own limit is 16383).

Files:   structured/yearly/<fileKey>.json   one bundle (fileKey = paperId with every character outside A-Za-z0-9_.- replaced by _)
         structured/yearly/index.json       { version, papers: { paperId: { fileKey, kind, board, subject, component, title, questions, bytes } } }

Bundle, kind "structured" (theory, practical, maths, english ...):
  { kind, paperId, board, subject, component, title, format:"webp", maxWidth,
    questions:[{questionNumber, image, w, h}], answers:[{questionNumber, image, w, h, marks}],   (marks = FINAL mark, 0 = ungradable)
    grading:{ "<questionNumber>": { marks, rubric, taskText } } }
  grading.marks is the mark total the PC's grader would use for that question (0 = the PC answers "ungradable"); rubric is the index in
  answers of the picture the PC shows the grader (the next block for a short English heading block), taskText the question text
  (3000 characters at most) the PC gives the grader. Worked out by prototypes/mcq-digitizer/yearlyMarks.mjs (shared with gradeYearlyQuestion in server.mjs) through scripts/ops/yearly_marks_cli.mjs.
Bundle, kind "mcq" (A-D multiple choice):
  { kind, paperId, board, subject, component, title, format, questions:[{questionNumber, optionLetters, correctAnswer, image, w, h}],
    unmatchedAnswerKey, ambiguousAnswerKey }   (the PC reply, pictures re-encoded)

  python3 scripts/ops/yearly_bundles_to_hf.py --dry-run --sample 7        build into data/ops-work/pc-free/yearly-bundles/, upload nothing, print counts
  python3 scripts/ops/yearly_bundles_to_hf.py --sample 7                  build and upload the sample (7 papers per group)
  python3 scripts/ops/yearly_bundles_to_hf.py --paper 0625_m16_22 ...     named papers
  python3 scripts/ops/yearly_bundles_to_hf.py --all                       every paper with a question paper and mark scheme (safe to stop and run again)

Resumes: a paper already in the remote index (with a file of the same size) is skipped. Never deletes anything in the dataset or on this machine
(local staging files are removed only after the commit that holds them succeeded). Needs HF_TOKEN (write) in .env.local, never printed."""
import argparse, base64, io, json, os, re, sys, time, urllib.request, urllib.error
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
LIB = os.path.join(ROOT, "data", "mcq-digitizer", "yearly-library", "yearly-papers.json")
OUT = os.path.join(ROOT, "data", "ops-work", "pc-free", "yearly-bundles")
PC = os.environ.get("SOLVER_LOCAL", "http://localhost:5178")
REPO = "Funteck123/dc-solver-pictures"
PREFIX = "structured/yearly"
MAX_W, MAX_H, QUALITY = 1100, 16000, 75
MCQ_COMPONENTS = {"Paper 2: Multiple Choice (Extended)", "Paper 1: Multiple Choice (AS Level)"}  # YEARLY_MCQ_COMPONENTS in server.mjs



def load_env():
    env = {}
    for line in open(os.path.join(ROOT, ".env.local")):
        m = re.match(r"^([A-Z0-9_]+)=(.*)$", line.strip())
        if m: env[m.group(1)] = m.group(2).strip().strip('"').strip("'")
    return env


def file_key(paper_id): return re.sub(r"[^A-Za-z0-9_.-]", "_", paper_id)


def webp_uri(uri):
    head, b64 = uri.split(",", 1)
    im = Image.open(io.BytesIO(base64.b64decode(b64))).convert("RGB")
    if im.width > MAX_W: im = im.resize((MAX_W, max(1, round(im.height * MAX_W / im.width))))
    if im.height > MAX_H: im = im.resize((max(1, round(im.width * MAX_H / im.height)), MAX_H))
    buf = io.BytesIO(); im.save(buf, "WEBP", quality=QUALITY)
    return "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode(), im.width, im.height


def pc_digitize(paper_id):
    req = urllib.request.Request(PC + "/api/yearly-digitize", data=json.dumps({"paperId": paper_id}).encode(), headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=600) as r: return json.loads(r.read())
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"PC answered {e.code}: {e.read()[:150].decode('utf8', 'replace')}")


def grading_for(paper, reply):
    """Per question: marks, rubric index and task text, from prototypes/mcq-digitizer/yearlyMarks.mjs (the PC grader's own rules), run by node."""
    import subprocess
    r = subprocess.run(["node", os.path.join(ROOT, "scripts", "ops", "yearly_marks_cli.mjs")], input=json.dumps({"paper": paper, "digitized": reply}).encode(), capture_output=True, timeout=120)
    if r.returncode != 0: raise RuntimeError("marks helper failed: " + r.stderr.decode("utf8", "replace")[:200])
    return json.loads(r.stdout)


def build(paper, reply):
    kind = "mcq" if paper["component"] in MCQ_COMPONENTS else "structured"
    meta = {"kind": kind, "paperId": paper["paperId"], "board": paper["board"], "subject": paper["subject"], "component": paper["component"], "title": paper.get("title"), "format": "webp", "maxWidth": MAX_W}
    qs = []
    for q in reply.get("questions") or []:
        if not q.get("image"): raise RuntimeError(f"question {q.get('questionNumber')} has no picture")
        uri, w, h = webp_uri(q["image"])
        item = {"questionNumber": q["questionNumber"], "image": uri, "w": w, "h": h}
        if kind == "mcq": item |= {"optionLetters": q.get("optionLetters"), "correctAnswer": q.get("correctAnswer")}
        qs.append(item)
    if not qs: raise RuntimeError("no questions")
    if kind == "mcq":
        return {**meta, "questions": qs, "unmatchedAnswerKey": reply.get("unmatchedAnswerKey", []), "ambiguousAnswerKey": reply.get("ambiguousAnswerKey", [])}
    grading = grading_for(paper, reply)
    ans = []
    for a in reply.get("answers") or []:
        # marks = the FINAL mark the PC grader would use for this question (0 = it would answer "ungradable"), not the raw column read from the scheme
        item = {"questionNumber": a["questionNumber"], "marks": (grading.get(str(a["questionNumber"])) or {}).get("marks", 0)}
        if a.get("image"): item["image"], item["w"], item["h"] = webp_uri(a["image"])
        ans.append(item)
    return {**meta, "questions": qs, "answers": ans, "grading": grading}


def papers_all():
    lib = json.load(open(LIB))
    for board, subs in lib.items():
        for subject, comps in subs.items():
            for comp, ps in comps.items():
                for p in ps:
                    if p.get("qpPath") and p.get("msPath") and (comp in MCQ_COMPONENTS or not re.search(r"Examiner Report|ZNotes|Sample|Example", comp)):
                        yield p


def sample(allp, per):
    """per papers from each of IGCSE Physics, IGCSE Mathematics, A Levels Physics, spread over their components (round robin)."""
    groups = [("IGCSE", "Physics"), ("IGCSE", "Mathematics"), ("A Levels", "Physics")]
    chosen = []
    for b, s in groups:
        by = {}
        for p in allp:
            if p["board"] == b and p["subject"] == s: by.setdefault(p["component"], []).append(p)
        comps = sorted(by); i = 0; got = []
        while len(got) < per and any(by.values()):
            c = comps[i % len(comps)]; i += 1
            if by[c]: got.append(by[c].pop(len(by[c]) // 2))
        chosen += got
    return chosen


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--paper", nargs="*"); ap.add_argument("--all", action="store_true"); ap.add_argument("--sample", type=int, help="N papers from each of IGCSE Physics, IGCSE Mathematics, A Levels Physics")
    ap.add_argument("--limit", type=int); ap.add_argument("--dry-run", action="store_true"); ap.add_argument("--batch", type=int, default=200)
    ap.add_argument("--workers", type=int, default=1, help="papers built at the same time (the PC runs python per uncached paper; 3 is gentle)")
    ap.add_argument("--force", action="store_true", help="rebuild papers that are already in the remote index")
    a = ap.parse_args()
    if not (a.paper or a.all or a.sample): ap.error("choose --paper, --all or --sample")
    allp = list(papers_all())
    todo = allp if a.all else sample(list(allp), a.sample) if a.sample else [p for p in allp if p["paperId"] in a.paper]
    keys = {}
    for p in allp: keys.setdefault(file_key(p["paperId"]), []).append(p["paperId"])
    clash = {k: v for k, v in keys.items() if len(v) > 1}
    if clash: raise SystemExit(f"two paper ids share a file key: {list(clash.items())[:3]}")
    api = None; remote_index = {"version": 1, "papers": {}}; remote_size = {}
    if not a.dry_run:
        from huggingface_hub import HfApi
        api = HfApi(token=load_env()["HF_TOKEN"])
        try:
            remote_size = {f.path.split("/")[-1]: f.size for f in api.list_repo_tree(REPO, path_in_repo=PREFIX, repo_type="dataset") if hasattr(f, "size")}
            p = api.hf_hub_download(REPO, f"{PREFIX}/index.json", repo_type="dataset", local_dir=os.path.join(OUT, "_remote"), force_download=True)
            remote_index = json.load(open(p))
        except Exception as e: print(f"  no remote index yet ({type(e).__name__})")
    if not a.force: todo = [p for p in todo if p["paperId"] not in remote_index["papers"]]
    if a.limit: todo = todo[: a.limit]
    print(f"{len(todo)} paper(s) to build", flush=True)
    os.makedirs(OUT, exist_ok=True)
    index = remote_index; batch = []; failed = {}; done = skipped = 0; total = 0; t0 = time.time()
    def push():
        nonlocal batch, skipped
        if not batch: return
        if a.dry_run: batch = []; return
        from huggingface_hub import CommitOperationAdd
        index["updatedAt"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        ip = os.path.join(OUT, "index.json"); json.dump(index, open(ip, "w"), separators=(",", ":"))
        ops = [CommitOperationAdd(path_in_repo=f"{PREFIX}/{k}.json", path_or_fileobj=os.path.join(OUT, f"{k}.json")) for k in batch]
        ops.append(CommitOperationAdd(path_in_repo=f"{PREFIX}/index.json", path_or_fileobj=ip))
        for attempt in range(4):
            try:
                api.create_commit(REPO, ops, repo_type="dataset", commit_message=f"yearly bundles +{len(batch)}");
                for k in batch: os.remove(os.path.join(OUT, f"{k}.json"))
                print(f"  committed {len(batch)} bundle(s)", flush=True); batch = []; return
            except Exception as ex:
                print(f"  upload retry {attempt + 1}: {type(ex).__name__}", flush=True); time.sleep(10 * (attempt + 1))
        for k in batch: failed[k] = "upload failed"
        batch = []
    LOG = os.path.join(ROOT, "data", "ops-work", "pc-free", "job50-progress.log")
    state = {"built": 0, "fail": 0, "mb": 0.0, "paused": 0}
    import threading
    def logger():
        while not stop.is_set():
            with open(LOG, "a") as f: f.write(f"{time.strftime('%H:%M:%S')} built {state['built']} failed {state['fail']} MB {state['mb']:.0f} of {len(todo)} to do; load {os.getloadavg()[0]:.1f}; pauses {state['paused']}\n")
            stop.wait(300)
    stop = threading.Event(); threading.Thread(target=logger, daemon=True).start()
    def work(p):
        while os.getloadavg()[0] > 6:   # the PC crashed once under load: wait until it calms down
            state["paused"] += 1; time.sleep(30)
        try:
            b = build(p, pc_digitize(p["paperId"]))
            return p, b, json.dumps(b, separators=(",", ":")).encode(), None
        except Exception as e:
            return p, None, None, f"{type(e).__name__}: {str(e)[:120]}"
    from concurrent.futures import ThreadPoolExecutor
    pool = ThreadPoolExecutor(max_workers=max(1, a.workers))
    def results():
        # at most workers*4 papers are in flight, so memory stays small
        import itertools
        it = iter(todo); pending = []
        for p in itertools.islice(it, a.workers * 4): pending.append(pool.submit(work, p))
        while pending:
            r = pending.pop(0).result(); yield r
            nxt = next(it, None)
            if nxt is not None: pending.append(pool.submit(work, nxt))
    for p, b, data, err in results():
        pid = p["paperId"]; k = file_key(pid)
        if err:
            failed[pid] = err; state["fail"] += 1; print(f"  FAILED {pid}: {err}", flush=True); continue
        if remote_size.get(f"{k}.json") == len(data) and pid in index["papers"]: skipped += 1; continue
        open(os.path.join(OUT, f"{k}.json"), "wb").write(data)
        graded = [v for v in (b.get("grading") or {}).values() if v["marks"]]
        index["papers"][pid] = {"fileKey": k, "kind": b["kind"], "board": b["board"], "subject": b["subject"], "component": b["component"], "title": b.get("title"),
                                "questions": len(b["questions"]), "bytes": len(data), **({"gradable": len(graded)} if b["kind"] == "structured" else {})}
        batch.append(k); done += 1; total += len(data); state['built'] = done; state['mb'] = total / 1e6
        if done % 10 == 0: print(f"  {done} built, {total / 1e6:.0f} MB, {time.time() - t0:.0f}s", flush=True)
        if len(batch) >= a.batch: push()
    push(); stop.set()
    with open(LOG, 'a') as f: f.write(f"{time.strftime('%H:%M:%S')} finished: built {done}, failed {len(failed)}\n")
    print(f"done: built {done} ({total / 1e6:.1f} MB, avg {total / max(done, 1) / 1e6:.2f} MB), skipped {skipped}, failed {len(failed)}: {dict(list(failed.items())[:8])}", flush=True)
    json.dump(failed, open(os.path.join(OUT, "failed.json"), "w"), indent=1)
    if a.dry_run and done:
        ex = json.load(open(os.path.join(OUT, f"{file_key(todo[0]['paperId'])}.json")))
        print("example keys:", list(ex.keys()), "size", os.path.getsize(os.path.join(OUT, f"{file_key(todo[0]['paperId'])}.json")))


if __name__ == "__main__":
    main()
