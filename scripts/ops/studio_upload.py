#!/usr/bin/env python3
"""Upload class recordings through the YouTube Studio web page, with no API quota limit and no AI: it replays the recorded steps of the upload dialog
by moving the pointer and typing, through the Windows desktop driver `mxw` (mx-cursor). Written 3 Dec 2026 after a real upload was walked through by hand.

Where the data comes from
  default      the same list the API uploader uses: ready recordings of data/youtube/video_dataset (title and description already built, 100 character
               titles checked), not yet on YouTube
  --csv FILE   your own list: columns  file,title,description   (file may be a /mnt/d/... path or a D:\\... path; description may be empty)

What it does for each video (all clicks are on named, recorded spots of the 1920x1080 screen, Edge window on the left, see FLOW below)
  Create > Upload videos > Select files > types the file path > title > description > Next x3 > Unlisted > Save > "Publish anyway" if asked >
  copies the video link, reads the video id from the clipboard, closes the dialog, writes the id to the ledger and dataset (so the API uploader never repeats it).

Rules it keeps
  - never clicks unless the foreground window is the one it expects (mxw --expect); if you or a popup take the focus it waits and retries, then stops
  - a Simple PrayerTime reminder popup is dismissed with its OK button, as the standing rule allows
  - unlisted only, "not made for kids", the title and description exactly as listed; stops at the first problem and says which step
  - human pace: pointer moves first, short random pauses, text typed in short pieces
  - no screenshots are saved, nothing is sent anywhere except to YouTube Studio in your own signed-in Edge

Run (from the repo root):  python3 scripts/ops/studio_upload.py --dry-run
                           python3 scripts/ops/studio_upload.py --limit 2
                           python3 scripts/ops/studio_upload.py --csv my_videos.csv
Before the first run: Edge open, signed in to YouTube, window at the left (x 0 to 1292) as when this was recorded; do not touch the mouse or keyboard while it runs.
If the layout is different, change the numbers in FLOW (they are the only place coordinates live).
"""
import csv, hashlib, json, os, random, re, subprocess, sys, time, types

# the API uploader module needs Google keys at import time; this script only reuses its list and save functions
if "youtube_upload" not in sys.modules:
    sys.modules["youtube_upload"] = types.ModuleType("youtube_upload")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import youtube_upload_ready as yr  # noqa: E402

LOG = "data/ops-work/studio-queue/run.log"

# Recorded 3 Dec 2026 on a 1920x1080 screen, Edge at the left (x 0..1292), page zoom as it was. (x, y) in screen pixels.
FLOW = {
    "taskbar_edge": (890, 1050),
    "studio_url": "studio.youtube.com",
    "create": (1211, 119),
    "upload_videos": (1190, 148),
    "select_files": (646, 622),
    "title": (560, 285),
    "description": (545, 420),
    "next": (912, 963),
    "unlisted_radio": (416, 403),
    "save": (912, 963),
    "still_checking_got_it": (737, 611),      # left edge of the white Got it button (its text is at 751): white here means the "still checking your content" popup is open. NOT yet tested with the popup open
    "publish_anyway": (680, 611),
    "copy_link": (765, 604),
    "close_published": (770, 717),
    "prayer_ok": (1126, 526),
    "prayer_panel_ok": (972, 786),
}
EDGE, STUDIO, OPEN = "Edge", "Studio", "Open"


# ---------- small pure helpers (tested in test_studio_upload.py) ----------
def win_path(p):
    """/mnt/d/a/b.mp4 -> D:\\a\\b.mp4 ; a Windows path is returned unchanged."""
    m = re.match(r"^/mnt/([a-zA-Z])/(.*)$", p)
    return f"{m.group(1).upper()}:\\" + m.group(2).replace("/", "\\") if m else p


def chunks(text, size=24):
    """Short pieces, cut at spaces where possible, so the text is typed at a human pace. Joined back they equal the text."""
    out, cur = [], ""
    for word in re.findall(r"\S+\s*|\s+", text):
        if cur and len(cur) + len(word) > size:
            out.append(cur); cur = ""
        cur += word
        while len(cur) > size * 2:
            out.append(cur[:size * 2]); cur = cur[size * 2:]
    if cur:
        out.append(cur)
    return out


def parse_pixel(line):
    """'905,963: #2D2D2D' -> (45, 45, 45)"""
    m = re.search(r"#([0-9A-Fa-f]{6})", line)
    return tuple(int(m.group(1)[i:i + 2], 16) for i in (0, 2, 4)) if m else None


def video_id(clip):
    m = re.search(r"youtu\.be/([A-Za-z0-9_-]{11})\b", clip or "")
    return m.group(1) if m else None


def is_light(rgb, floor=215):
    return bool(rgb) and min(rgb) >= floor


# ---------- driver ----------
class Stop(Exception):
    pass


def log(msg):
    os.makedirs(os.path.dirname(LOG), exist_ok=True)
    line = time.strftime("%Y-%m-%d %H:%M:%S ") + msg
    print(line, flush=True)
    open(LOG, "a", encoding="utf8").write(line + "\n")


def pause(a=0.8, b=1.8):
    time.sleep(random.uniform(a, b))


def mxw(*args):
    p = subprocess.run(["mxw", *args], capture_output=True, text=True)
    if p.returncode == 3:
        raise Stop("mxw is locked (mxw lock): stopping")
    return p.returncode, (p.stdout + p.stderr).strip()


def foreground():
    _, out = mxw("status")
    m = re.search(r"foreground '(.*?)'(?: \||$)", out)
    return m.group(1) if m else ""


def pixel(x, y):
    return parse_pixel(mxw("pixel", str(x), str(y))[1])


def clear_prayer_popups():
    """A prayer reminder popup takes the focus now and then: OK on it (owner's standing rule), a few times because they queue."""
    for _ in range(12):
        fg = foreground()
        if "reminder" not in fg.lower() and "prayertime" not in fg.lower():
            return
        mxw("move", *map(str, FLOW["prayer_ok"])); pause(0.8, 1.4)
        mxw("click", "left", *map(str, FLOW["prayer_ok"])); pause(1.5, 2.5)
        if "prayertime" in foreground().lower():
            mxw("move", *map(str, FLOW["prayer_panel_ok"])); pause(0.8, 1.4)
            mxw("click", "left", *map(str, FLOW["prayer_panel_ok"])); pause(1.5, 2.5)


def focus(expect, wait=90):
    """Wait until the foreground window contains `expect`. After 10 seconds off target, click the Edge taskbar icon once per 20 seconds (only for Edge)."""
    t0, clicked = time.time(), 0
    while time.time() - t0 < wait:
        fg = foreground()
        if expect.lower() in fg.lower():
            return True
        clear_prayer_popups()
        if expect in (EDGE, STUDIO) and time.time() - t0 > 10 + 20 * clicked:
            mxw("move", *map(str, FLOW["taskbar_edge"])); pause(0.8, 1.3)
            mxw("click", "left", *map(str, FLOW["taskbar_edge"])); clicked += 1
        time.sleep(2)
    raise Stop(f"the window '{expect}' did not come to the front within {wait} s (it is '{foreground()}')")


def click(name_or_xy, expect=STUDIO, label=""):
    x, y = FLOW[name_or_xy] if isinstance(name_or_xy, str) else name_or_xy
    for attempt in range(3):
        focus(expect)
        mxw("move", str(x), str(y)); pause(0.7, 1.4)
        rc, out = mxw("--expect", expect, "click", "left", str(x), str(y))
        if rc == 0:
            pause(1.3, 2.3)
            return
        if rc == 7:
            time.sleep(3); continue
        raise Stop(f"click failed at step '{label or name_or_xy}': {out}")
    raise Stop(f"the focus kept leaving '{expect}' at step '{label or name_or_xy}'")


def key(k, expect=STUDIO):
    focus(expect)
    rc, out = mxw("--expect", expect, "key", k)
    if rc != 0:
        raise Stop(f"key {k} failed: {out}")
    pause(0.5, 1.1)


def type_text(text, expect=STUDIO):
    for line_no, line in enumerate(text.split("\n")):
        if line_no:
            key("enter", expect)
        for piece in chunks(line):
            focus(expect)
            rc, out = mxw("--expect", expect, "type", piece)
            if rc != 0:
                raise Stop(f"typing failed: {out}")
            pause(0.35, 0.9)


def read_clipboard():
    p = subprocess.run(["powershell.exe", "-NoProfile", "-Command", "Get-Clipboard"], capture_output=True, text=True)
    return p.stdout.replace("\r", "").strip()


def clear_clipboard():
    subprocess.run(["powershell.exe", "-NoProfile", "-Command", "Set-Clipboard -Value ' '"], capture_output=True)


# ---------- one video ----------
def upload_one(item):
    click("create", label="Create"); pause()
    click("upload_videos", label="Upload videos")
    click("select_files", label="Select files")
    focus(OPEN, 25)                                  # the Windows file picker; its File name box already has the cursor
    type_text(win_path(item["file"]), OPEN)
    key("enter", OPEN)
    focus(STUDIO, 40); pause(5, 8)                   # the dialog opens with the filename as title and starts uploading
    click("title", label="Title"); key("ctrl+a"); type_text(item["title"])
    if item.get("description"):
        click("description", label="Description"); type_text(item["description"])
    for n in (1, 2, 3):
        # Next is dark until the upload is far enough on; on the last page it turns into Save once Unlisted is chosen
        click("next", label=f"Next {n}")
        if n == 3:
            break
    click("unlisted_radio", label="Unlisted")
    t0 = time.time()
    while not is_light(pixel(*FLOW["save"])):        # Save turns white when the upload has finished
        if time.time() - t0 > 3 * 3600:
            raise Stop("Save did not become available within 3 hours")
        time.sleep(15)
    click("save", label="Save"); pause(2, 3)
    if is_light(pixel(*FLOW["still_checking_got_it"])):
        click("publish_anyway", label="Publish anyway")
    vid = None
    for _ in range(6):                               # the "Video published" dialog shows the link; copy it and read it back
        pause(2.5, 4)
        clear_clipboard()
        click("copy_link", label="Copy link")
        vid = video_id(read_clipboard())
        if vid:
            break
    if not vid:
        raise Stop("could not read the video link after publishing (the video may still be published: check Studio)")
    click("close_published", label="Close")
    return vid


# ---------- list and record ----------
def md5(path):
    h = hashlib.md5()
    with open(path, "rb") as f:
        for b in iter(lambda: f.read(1 << 22), b""):
            h.update(b)
    return h.hexdigest()


def dataset_items(ds="data/youtube/video_dataset", lp="data/youtube/ledger.json"):
    ledger = json.load(open(lp)) if os.path.exists(lp) else {}
    rows = list(csv.DictReader(open(ds + ".csv", newline="", encoding="utf8")))
    out = []
    for r in yr.pending(rows, ledger):
        title = yr.fit_title(r["processedYouTubeTitle"])
        if not title:
            raise Stop("title over 100 characters and cannot be shortened safely: " + r["processedYouTubeTitle"])
        out.append({"file": r["processedVideoPath"], "title": title, "description": r["processedYouTubeDescription"], "md5": r["processedMd5"]})
    return out


def csv_items(path):
    out = []
    for r in csv.DictReader(open(path, newline="", encoding="utf8")):
        if not r.get("file") or not r.get("title"):
            raise Stop(f"{path}: every row needs file and title")
        if len(r["title"]) > 100:
            raise Stop("title over 100 characters: " + r["title"])
        out.append({"file": r["file"], "title": r["title"], "description": r.get("description", ""), "md5": ""})
    return out


def record(item, vid, ds="data/youtube/video_dataset", lp="data/youtube/ledger.json"):
    """Write the id where the API uploader looks, so it never uploads the same file again."""
    local = item["file"] if os.path.exists(item["file"]) else None
    sum_ = item.get("md5") or (md5(local) if local else "")
    ledger = json.load(open(lp)) if os.path.exists(lp) else {}
    ledger[f"md5:{sum_}"] = {"youtubeId": vid, "title": item["title"], "privacyStatus": "unlisted", "localFile": os.path.basename(item["file"]), "uploadedAt": time.strftime("%Y-%m-%dT%H:%M:%S"), "via": "studio-gui"}
    json.dump(ledger, open(lp, "w"), indent=1)
    rows = list(csv.DictReader(open(ds + ".csv", newline="", encoding="utf8")))
    js = json.load(open(ds + ".json", encoding="utf8"))
    items = js if isinstance(js, list) else js.get("videos", js.get("rows", []))
    for r in rows:
        if r.get("processedMd5") == sum_ and sum_:
            r["youtubeId"], r["youtubePrivacy"], r["youtubeLink"] = vid, "unlisted", f"https://www.youtube.com/watch?v={vid}"
    yr.save(ds, rows, js, items)


def main():
    a = sys.argv[1:]
    opt = lambda n, d=None: a[a.index(n) + 1] if n in a else d
    dry = "--dry-run" in a
    limit = int(opt("--limit", 10 ** 6))
    if "--record" in a:                              # --record FILE TITLE ID : write down a video that was uploaded by hand
        i = a.index("--record"); record({"file": a[i + 1], "title": a[i + 2], "description": ""}, a[i + 3]); print("recorded"); return
    items = csv_items(opt("--csv")) if opt("--csv") else dataset_items()
    todo = items[:limit]
    log(f"{len(items)} videos in the list, this run does {len(todo)}" + (" (dry run, nothing is clicked)" if dry else ""))
    for it in todo:
        if not os.path.exists(it["file"]) and not re.match(r"^[A-Za-z]:\\", it["file"]):
            raise SystemExit("MISSING FILE, stopping: " + it["file"])
        log(f"  {it['title']}  <-  {win_path(it['file'])}")
    if dry or not todo:
        return
    rc, out = mxw("status")
    if "1920x1080" not in out:
        raise SystemExit("the screen is not 1920x1080, the recorded spots would be wrong: " + out)
    focus(EDGE, 60)
    key("ctrl+t", EDGE); pause(1.2, 2); type_text(FLOW["studio_url"], EDGE); pause(); key("enter", EDGE)   # a NEW tab: the owner's tabs are left alone
    focus(STUDIO, 60); pause(5, 8)
    done = 0
    try:
        for it in todo:
            log("uploading: " + it["title"])
            vid = upload_one(it)
            record(it, vid)
            done += 1
            log(f"  done: https://youtu.be/{vid}")
    except Stop as e:
        log("STOPPED: " + str(e))
        sys.exit(1)
    log(f"finished: {done} uploaded")


if __name__ == "__main__":
    main()
