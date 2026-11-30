"""Put a copy of the recording catalogue (data/youtube/video_dataset.csv, gitignored) where the Management Recordings tab can read it: POST /api/recordings/dataset.
Run after the catalogue changes. Dry run by default; --post sends it. Keys are a hash of the Drive id, so no Drive link leaves the machine."""
import csv, hashlib, json, os, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

def row(r):
    t = lambda k: "" if (r.get(k) or "").strip() in ("", "None") else r[k].strip()
    return {"key": hashlib.sha1((t("driveId") or t("fileName")).encode()).hexdigest()[:16],
            "title": t("processedYouTubeTitle") or t("titleProposal") or t("currentName") or t("fileName"),
            "curriculum": t("level"), "subject": t("subject"), "code": t("subjectCode"), "component": t("component"), "chapterNo": t("chapter"),
            "chapter": t("chapterTitle"), "date": t("recordedDate") or t("date"), "batch": t("batchFromBoard") or t("batch"), "instructor": t("instructor"),
            "category": t("category"), "youtubeId": t("youtubeId"), "hold": t("holdReason"),
            "duplicate": bool(t("duplicateOf")), "processed": bool(t("processedVideoPath")), "ready": t("readyToPost") == "yes"}

def main():
    rows = [row(r) for r in csv.DictReader(open(os.path.join(ROOT, "data/youtube/video_dataset.csv"), encoding="utf8"))]
    print(f"{len(rows)} catalogue rows, {sum(bool(r['youtubeId']) for r in rows)} on YouTube")
    if "--post" not in sys.argv:
        print("dry run: nothing sent (add --post)")
        return
    c = json.load(open(os.path.expanduser("~/.dcp1/config.json")))
    q = urllib.request.Request(c["baseUrl"].rstrip("/") + "/api/recordings/dataset", data=json.dumps({"rows": rows}).encode(), method="POST",
                               headers={"Authorization": "Bearer " + c["token"], "Content-Type": "application/json"})
    print(json.load(urllib.request.urlopen(q, timeout=90)))

if __name__ == "__main__":
    main()
