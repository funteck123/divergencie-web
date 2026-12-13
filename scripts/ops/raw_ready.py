#!/usr/bin/env python3
"""Marks recordings that were NOT processed as ready to post, so youtube_upload_ready.py uploads the original file with the right title (owner, 9 Dec 2026: no cutting,
no cropping, no face or name checks: trimming is done later on YouTube).

Picks the next N rows of one subject and chapter, in recording-date order, that have a local file, are not on YouTube, are not duplicates and are not already ready.
Title and description follow the processed ones: "<level> <subject> <code> | Ch <n> <chapter> | <lesson>", lesson = the dataset topic.

  python3 scripts/ops/raw_ready.py --level IGCSE --subject Physics --chapter 1 [--limit 6] [--dry-run]
"""
import csv, hashlib, json, os, re, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import youtube_upload_ready as yr


def md5(path):
    h = hashlib.md5()
    with open(path, "rb") as f:
        for b in iter(lambda: f.read(1 << 22), b""):
            h.update(b)
    return h.hexdigest()


def main():
    a = sys.argv[1:]
    opt = lambda n, d=None: a[a.index(n) + 1] if n in a else d
    level, subject, chap, limit, dry = opt("--level"), opt("--subject"), opt("--chapter"), int(opt("--limit", 6)), "--dry-run" in a
    ds = opt("--dataset", "data/youtube/video_dataset")
    rows = list(csv.DictReader(open(ds + ".csv", newline="", encoding="utf8")))
    js = json.load(open(ds + ".json", encoding="utf8"))
    items = js if isinstance(js, list) else js.get("videos", js.get("rows", []))
    ledger = json.load(open("data/youtube/ledger.json")) if os.path.exists("data/youtube/ledger.json") else {}
    pick = []
    for r in rows:
        path = r.get("filePath") or ""
        if r.get("level") != level or r.get("subject") != subject or not str(r.get("chapter", "")).split(".")[0].split(" ")[0] == str(chap): continue
        if r.get("youtubeId") or r.get("duplicateOf") or r.get("upload") not in ("True", "true", "yes", True) or r.get("readyToPost") == "yes": continue
        if not path.startswith("/mnt/") or not os.path.isfile(path): continue
        if os.path.getsize(path) <= 3e7: continue  # daily_upload.py refuses files of 30 MB or less, and one refused file stops the whole day's batch
        pick.append(r)
    pick.sort(key=lambda r: (r.get("date") or r.get("recordedDate") or "9999", r.get("fileName", "")))
    pick = pick[:limit]
    code = lambda r: r.get("subjectCode") or ""
    for r in pick:
        date = r.get("date") or r.get("recordedDate") or ""
        lesson = (r.get("topic") or r.get("titleProposal") or "").strip()
        title = f"{r['level']} {r['subject']} {code(r)} | Ch {chap} {r.get('chapterTitle', '')} | {lesson}"
        when = time.strftime("%-d %b %Y", time.strptime(date, "%Y-%m-%d")) if re.match(r"\d{4}-\d{2}-\d{2}$", date) else ""
        dur = float(r.get("durationMin") or 0)
        desc = f"DivergenCIE class recording. {r['level']} {r['subject']} ({code(r)}). Chapter {chap}: {r.get('chapterTitle', '')}. Lesson: {lesson}." + (f" Recorded: {when}." if when else "") + (f" Duration: {round(dur)} min." if dur else "")
        print(("would mark" if dry else "marking"), "|", date or "undated", "|", title, "|", round(os.path.getsize(r["filePath"]) / 1e6), "MB", flush=True)
        if dry: continue
        r["processedVideoPath"], r["processedMd5"] = r["filePath"], md5(r["filePath"])
        r["processedYouTubeTitle"], r["processedYouTubeDescription"] = title, desc
        r["processedDurationMin"], r["processedSizeMB"] = r.get("durationMin", ""), round(os.path.getsize(r["filePath"]) / 1e6, 1)
        r["readyToPost"], r["processedAt"], r["processingNote"] = "yes", time.strftime("%Y-%m-%d"), "original file, no trimming (owner 9 Dec 2026)"
    if pick and not dry:
        yr.save(ds, rows, js, items)
        # the JSON copy of the dataset must carry the same ready fields (youtube_upload_ready.save only copies the YouTube fields back)
        keys = ("processedVideoPath", "processedMd5", "processedYouTubeTitle", "processedYouTubeDescription", "processedDurationMin", "processedSizeMB", "readyToPost", "processedAt", "processingNote")
        byfile = {yr.row_key(r): r for r in pick}
        for it in items:
            src = byfile.get(os.path.basename(it.get("filePath") or it.get("localPaths") or ""))
            if src: it.update({k: src[k] for k in keys})
        json.dump(js, open(ds + ".json", "w", encoding="utf8"), indent=1)
    print(len(pick), "rows", "would be marked" if dry else "marked ready")


if __name__ == "__main__":
    main()
