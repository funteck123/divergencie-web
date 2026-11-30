"""Management Recordings tab: totals, by-chapter table, all-recordings table, search and view kept in the address. Fake data."""
import os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session

SHOTS = os.environ.get("U2_SHOTS")
ADMIN = {"UserID": "MGT-1", "UserType": "Management", "Name": "Admin", "UiPreference": "next"}
def d(key, yt="", ch="Motion, forces and energy", dup=False, proc=False, subj="Physics", code="0625"):
    return {"key": key, "title": f"Lesson {key}", "curriculum": "IGCSE", "subject": subj, "code": code, "component": "", "chapterNo": "1" if ch else "", "chapter": ch, "date": "2023-05-01", "batch": "B14", "instructor": "T", "category": "class", "youtubeId": yt, "hold": "", "duplicate": dup, "processed": proc, "ready": proc}
ROWS = [d("a", "aaaaaaaaaaa", proc=True), d("b"), d("c", dup=True), d("e", ch=""), d("f", ch="Waves", subj="Mathematics", code="0580")]
LIB = [{"RecordingID": x, "YouTubeId": x, "Title": f"Portal {x}", "Level": "IGCSE", "Subject": "Physics", "SubjectCode": "0625", "ChapterNo": 1, "ChapterName": "Motion forces and energy", "Date": "", "Batch": "", "DurationMin": 5, "Hidden": h} for x, h in (("aaaaaaaaaaa", False), ("ooooooooooo", True))]

def run(width, touch):
    out = {}
    with Session(user=ADMIN, width=width, touch=touch) as s:
        s.on(r"^/api/recordings/dataset", lambda m, p, b, st: (200, {"updated": "2026-12-01T00:00:00Z", "rows": ROWS}))
        s.on(r"^/api/recordings", lambda m, p, b, st: (200, {"recordings": LIB}))
        s.on(r"^/api/", lambda m, p, b, st: (200, {}))
        pg = s.page
        s.goto("/v2/management/recordings")
        pg.get_by_role("heading", name="Recordings", exact=True).wait_for(timeout=180000)
        pg.locator(".u2-rec__stats").wait_for()
        out["tab"] = pg.get_by_role("link", name="Recordings").count() >= 1
        out["totals"] = dict(zip(pg.locator(".u2-rec__stat dt").all_inner_texts(), pg.locator(".u2-rec__stat dd").all_inner_texts()))
        pg.get_by_text("Motion, forces and energy").first.wait_for()
        out["chapter_lines"] = pg.get_by_text("(not set)").count() >= 1
        if SHOTS: pg.screenshot(path=f"{SHOTS}/admin_chapters_{width}.png", full_page=True)
        pg.get_by_role("button", name="All recordings").click()
        pg.get_by_text("Portal ooooooooooo").first.wait_for()
        out["url_view"] = "view=all" in pg.url
        out["states"] = [pg.get_by_text(t, exact=True).count() >= 1 for t in ("Visible", "Hidden", "Not in portal")]
        pg.get_by_label("Search recordings").fill("0580"); pg.wait_for_timeout(500)
        out["search"] = (pg.get_by_text("Lesson f").count() >= 1, pg.get_by_text("Lesson b", exact=True).count() == 0, "q=0580" in pg.url)
        if SHOTS: pg.screenshot(path=f"{SHOTS}/admin_all_{width}.png", full_page=True)
        out["hscroll"] = s.hscroll(); out["errors"] = s.errors[:3]
    return out

if __name__ == "__main__":
    bad = []
    for width, touch in [(1440, False), (390, True)]:
        o = run(width, touch); print(width, o)
        ok = (o["tab"] and o["totals"].get("Recordings") == "6" and o["totals"].get("Without duplicates") == "5" and o["totals"].get("On YouTube") == "2" and o["totals"].get("Hidden") == "1"
              and o["chapter_lines"] and o["url_view"] and all(o["states"]) and all(o["search"]) and not o["hscroll"] and not o["errors"])
        if not ok: bad.append(width)
    print("PASS" if not bad else f"FAIL {bad}")
    sys.exit(1 if bad else 0)
