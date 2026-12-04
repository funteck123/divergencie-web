#!/usr/bin/env python3
"""TKT-0449: turn note PDFs into DC Notes (a whiteboard board of page pictures) through the real API.

Input: a CSV with columns path,title,subject,chapter,chapterNo (chapter, chapterNo and kind may be empty, kind defaults to DC Notes; made from data/ops-work/t449/final.csv after the owner's rules are applied).
For each PDF: render each page to a JPEG (pdftoppm), upload every picture to POST /api/dcnotes?asset=1&ext=jpg, then POST the board with the title and subject.
Uses the Management key of the dcp1 command line (~/.dcp1/config.json). Re-running a file replaces the same note (same id from the path).

  python3 scripts/ops/dc_notes_build.py notes.csv [--dpi 80] [--limit N] [--dry-run]
"""
import csv, hashlib, json, os, subprocess, sys, tempfile, time, urllib.request

BASE = "https://www.divergencie.co.uk"
KEY = json.load(open(os.path.expanduser("~/.dcp1/config.json")))["token"]
W = 1000  # width of every page picture on the board


def call(path, data=None, ctype="application/json", method="POST"):
    req = urllib.request.Request(BASE + path, data=data if method != "GET" else None, method=method, headers={"Authorization": "Bearer " + KEY, "Content-Type": ctype, "User-Agent": "dc-notes-build"})
    return json.load(urllib.request.urlopen(req, timeout=120))


def pages_of(pdf, dpi, out):
    subprocess.run(["pdftoppm", "-r", str(dpi), "-jpeg", "-jpegopt", "quality=72", pdf, os.path.join(out, "p")], check=True, timeout=900)
    return sorted(f for f in os.listdir(out) if f.endswith(".jpg"))


def jpeg_size(path):
    from PIL import Image
    with Image.open(path) as im:
        return im.size


def main():
    a = sys.argv[1:]
    rows = list(csv.DictReader(open(a[0], encoding="utf8")))
    dpi = int(a[a.index("--dpi") + 1]) if "--dpi" in a else 80
    limit = int(a[a.index("--limit") + 1]) if "--limit" in a else len(rows)
    dry = "--dry-run" in a
    for r in rows[:limit]:
        pdf, title, subject = r["path"], r["title"].strip(), r.get("subject", "").strip()
        chapter, chapter_no = r.get("chapter", "").strip(), r.get("chapterNo", "").strip() or None
        kind = r.get("kind", "").strip() or "DC Notes"
        course, subject_name = r.get("course", "").strip(), r.get("subjectName", "").strip()  # who may see it: the course and subject of an enrolled service (empty: Management only)
        nid = "n" + hashlib.sha1(pdf.encode()).hexdigest()[:12]
        if dry:
            print("would build", nid, "|", subject, "|", title); continue
        with tempfile.TemporaryDirectory(dir="/mnt/d/FFOutput") as tmp:
            files = pages_of(pdf, dpi, tmp)
            pages, objs = [], []
            for i, f in enumerate(files, 1):
                p = os.path.join(tmp, f); w, h = jpeg_size(p)
                aid = call("/api/dcnotes?asset=1&ext=jpg", open(p, "rb").read(), "image/jpeg")["id"]
                pid = f"p{i}"
                pages.append({"id": pid, "name": f"Page {i}"})
                objs.append({"id": f"o{i}", "t": "img", "x": 0, "y": 0, "w": W, "h": round(W * h / w), "rot": 0, "asset": aid, "pg": pid})
            board = {"id": nid, "name": title, "objs": objs, "imgs": {}, "pages": pages, "view": {"x": -100, "y": -80, "z": 1}, "grid": "dots", "updated": int(time.time() * 1000)}
            res = call("/api/dcnotes", json.dumps({"title": title, "subject": subject, "chapter": chapter, "chapterNo": chapter_no, "kind": kind, "course": course, "subjectName": subject_name, "board": board}).encode())
            # the list is a stored file and a save can occasionally read an older copy and drop a neighbour: confirm this note is listed (and retry) before moving on
            for _ in range(3):
                listed = {n["id"]: n for n in call("/api/dcnotes", method="GET")["notes"]}
                if nid in listed: break
                time.sleep(3)
                res = call("/api/dcnotes", json.dumps({"title": title, "subject": subject, "chapter": chapter, "chapterNo": chapter_no, "kind": kind, "course": course, "subjectName": subject_name, "board": board}).encode())
            print("built", nid, res, "|", title, "| listed" if nid in listed else "| NOT LISTED", flush=True)


if __name__ == "__main__":
    main()
