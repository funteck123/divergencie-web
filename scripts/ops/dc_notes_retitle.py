#!/usr/bin/env python3
"""Sets the title of lecture notes made by dc_notes_build_images.py to the exact file name of the whiteboard export (without .png), as the owner asked (7 Dec 2026).

Input: the same CSV the notes were built from; --titles map.json overrides the title for boards whose own heading differs from the file name. Rows with a generic 'Whiteboard ...' file name are changed only when the title map names them; skipped rows (duplicate, blank, ...) keep their title.
Each note is read back (board), its name and index title changed, and posted again under the same id; subject, chapter and pictures are unchanged.
  python3 scripts/ops/dc_notes_retitle.py rows.csv [--dry-run]
"""
import csv, hashlib, json, os, re, sys, time, urllib.request

BASE = "https://www.divergencie.co.uk"
KEY = json.load(open(os.path.expanduser("~/.dcp1/config.json")))["token"]


def call(path, data=None, method="POST"):
    req = urllib.request.Request(BASE + path, data=data if method != "GET" else None, method=method, headers={"Authorization": "Bearer " + KEY, "Content-Type": "application/json", "User-Agent": "dc-notes-retitle"})
    return json.load(urllib.request.urlopen(req, timeout=120))


def main():
    rows = list(csv.DictReader(open(sys.argv[1], encoding="utf8")))
    dry = "--dry-run" in sys.argv
    # --titles map.json: {file name: the exact title written inside the picture}; it wins over the file name
    over = json.load(open(sys.argv[sys.argv.index("--titles") + 1], encoding="utf8")) if "--titles" in sys.argv else {}
    index = {n["id"]: n for n in call("/api/dcnotes", method="GET")["notes"]}
    done = skipped = 0
    for r in rows:
        f = r["file"]
        # a generic "Whiteboard ..." file has no name of its own: it is retitled only when the title map gives one
        if (f.lower().startswith("whiteboard") and f not in over) or r.get("flag", "").lower().startswith(("skip", "duplicate")):
            continue
        nid = "n" + hashlib.sha1(("wbpng:" + f).encode()).hexdigest()[:12]
        n = index.get(nid)
        if not n: skipped += 1; continue
        title = over.get(f) or re.sub(r" \(\d+\)$", "", os.path.splitext(f)[0])  # a "(1)" copy suffix is not part of the name
        title = " ".join(title.split())  # a double space in a file name is not part of the title
        if n["title"] == title: continue
        if dry: print("would retitle", nid, "|", n["title"], "->", title); done += 1; continue
        board = call(f"/api/dcnotes?id={nid}", method="GET")
        board["name"] = title
        body = json.dumps({"title": title, "subject": n["subject"], "chapter": n["chapter"], "chapterNo": n.get("chapterNo"), "kind": n.get("kind") or "DC Notes", "course": r["course"], "subjectName": r["subjectName"], "board": board}).encode()
        call("/api/dcnotes", body)
        for _ in range(3):
            now = {x["id"]: x for x in call("/api/dcnotes", method="GET")["notes"]}
            if nid in now and now[nid]["title"] == title: break
            time.sleep(3); call("/api/dcnotes", body)
        print("retitled", nid, "|", title, "| ok" if now.get(nid, {}).get("title") == title else "| NOT UPDATED", flush=True); done += 1
    print("done", done, "not found", skipped)


if __name__ == "__main__":
    main()
