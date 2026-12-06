#!/usr/bin/env python3
"""Lecture notes from whiteboard-export pictures: one note per picture, through the real API.

Input: a CSV with columns file,title,subject,chapter,chapterNo,kind,course,subjectName,flag (made by the checked classification in data/ops-work/lecture-notes/).
Rows whose flag starts with "duplicate" or "skip" are not uploaded. Each picture is shrunk (width 1800, JPEG) and uploaded with POST /api/dcnotes?asset=1&ext=jpg, then the board is posted with the title and subject.
Re-running a file replaces the same note (the id comes from the file name). Uses the Management key of the dcp1 command line (~/.dcp1/config.json).

  python3 scripts/ops/dc_notes_build_images.py rows.csv [--dir /mnt/c/Users/Funteck/Downloads] [--limit N] [--dry-run]
"""
import csv, hashlib, io, json, os, sys, time, urllib.request
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
BASE = "https://www.divergencie.co.uk"
KEY = json.load(open(os.path.expanduser("~/.dcp1/config.json")))["token"]
W = 1000  # width of the picture on the board, as in dc_notes_build.py


def call(path, data=None, ctype="application/json", method="POST"):
    req = urllib.request.Request(BASE + path, data=data if method != "GET" else None, method=method, headers={"Authorization": "Bearer " + KEY, "Content-Type": ctype, "User-Agent": "dc-notes-build"})
    return json.load(urllib.request.urlopen(req, timeout=120))


def shrink(path):
    with Image.open(path) as im:
        im = im.convert("RGB"); w, h = im.size
        s = min(1.0, 1800 / w)
        im = im.resize((max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS)
        for q in (74, 62, 50):
            b = io.BytesIO(); im.save(b, "JPEG", quality=q, optimize=True)
            if b.tell() < 3_500_000: break
        return b.getvalue(), im.size


def main():
    a = sys.argv[1:]
    rows = list(csv.DictReader(open(a[0], encoding="utf8")))
    src = a[a.index("--dir") + 1] if "--dir" in a else "/mnt/c/Users/Funteck/Downloads"
    limit = int(a[a.index("--limit") + 1]) if "--limit" in a else len(rows)
    dry = "--dry-run" in a
    todo = [r for r in rows if not r.get("flag", "").lower().startswith(("duplicate", "skip"))][:limit]
    print(len(rows), "rows,", len(todo), "to upload", flush=True)
    done = {n["id"] for n in call("/api/dcnotes", method="GET")["notes"]} if not dry else set()
    for r in todo:
        f = r["file"]; nid = "n" + hashlib.sha1(("wbpng:" + f).encode()).hexdigest()[:12]
        if nid in done: print("exists", nid, f); continue
        if dry: print("would build", nid, "|", r["subject"], "|", r["chapter"], "|", r["title"]); continue
        data, (w, h) = shrink(os.path.join(src, f))
        aid = call("/api/dcnotes?asset=1&ext=jpg", data, "image/jpeg")["id"]
        board = {"id": nid, "name": r["title"], "objs": [{"id": "o1", "t": "img", "x": 0, "y": 0, "w": W, "h": round(W * h / w), "rot": 0, "asset": aid, "pg": "p1"}], "imgs": {}, "pages": [{"id": "p1", "name": "Page 1"}], "view": {"x": -100, "y": -80, "z": 1}, "grid": "dots", "updated": int(time.time() * 1000)}
        body = json.dumps({"title": r["title"], "subject": r["subject"], "chapter": r["chapter"], "chapterNo": r.get("chapterNo") or None, "kind": r.get("kind", "").strip() or "DC Notes", "course": r["course"], "subjectName": r["subjectName"], "board": board}).encode()
        res = call("/api/dcnotes", body)
        for _ in range(3):  # the list is a stored file: confirm this note is listed, retry if a neighbour's save overwrote it
            listed = {n["id"] for n in call("/api/dcnotes", method="GET")["notes"]}
            if nid in listed: break
            time.sleep(3); res = call("/api/dcnotes", body)
        print("built", nid, "|", r["title"], "| listed" if nid in listed else "| NOT LISTED", flush=True)


if __name__ == "__main__":
    main()
