"""TKT-0358 / TKT-0467: the Recording Library as a course: course page (a square per lesson), chapter page, lesson page with Up next, watched marks (button and 80 per cent).
Fake data (harness); the YouTube player is replaced by a stub page so nothing leaves the machine."""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session
import portals_journey as P

USER = {"UserID": "STU-1", "UserType": "Student", "Name": "Sam", "UiPreference": "next"}
def rec(i, title, subj, code, comp, chno, ch, date, mins, batch=""):
    return {"RecordingID": f"vid{i:08d}", "YouTubeId": f"vid{i:08d}", "Title": title, "Level": "A Level", "Subject": subj, "SubjectCode": code, "Component": comp, "ChapterNo": chno, "ChapterName": ch, "Date": date, "Batch": batch, "DurationMin": mins}
PURE, STATS = "Pure Mathematics 1", "Probability and Statistics 1"
RECS = [
    rec(1, "Quadratics 3", "Mathematics", "9709", PURE, 1, "Quadratics", "2023-03-06", 33.3, "B8"),
    rec(2, "Quadratics 4", "Mathematics", "9709", PURE, 1, "Quadratics", "2023-03-13", 70.3, "B8"),
    rec(3, "Functions 1", "Mathematics", "9709", PURE, 2, "Functions", "2023-03-19", 99.0, "B8"),
    rec(4, "Representation of data 2", "Mathematics", "9709", STATS, 1, "Representation of data", "2023-03-16", 71.8),
    rec(5, "Physical quantities and units 1", "Physics", "9702", "", 1, "Physical quantities and units", "2022-11-15", 62.0),
    rec(6, "Waves Practice 2", "Physics", "9702", "", 7, "Waves", "2023-02-24", 45.5),
]

STUB = """<html><body>player stub<script>
addEventListener('message', e => { if (String(e.data).includes('listening') && location.href.includes('vid00000002')) parent.postMessage(JSON.stringify({event:'infoDelivery', info:{currentTime: 90, duration: 100}}), '*'); });
</script></body></html>"""

def run(width, out, label):
    base = P.handler_for(USER, "student"); marks = {}
    def h(method, path, body, st):
        if path.startswith("/api/recordings/progress"):
            if method == "POST":
                if body["watched"]: marks[body["id"]] = "t"
                else: marks.pop(body["id"], None)
                return 200, {"saved": True, "watched": marks}
            return 200, {"watched": marks}
        if path.startswith("/api/recordings"): return 200, {"recordings": RECS}
        return base(method, path, body, st)
    with Session(user=USER, state={}, width=width, height=900) as s:
        pg = s.page
        pg.route(re.compile(r"https://www\.youtube-nocookie\.com/.*"), lambda r: r.fulfill(status=200, content_type="text/html", body=STUB))
        s.on(r"^/api/", h)
        r = {}
        s.goto("/v2/recordings")
        pg.get_by_role("heading", name="Recording Library").wait_for(timeout=60000)
        pg.get_by_role("button", name=re.compile("Pure Mathematics 1")).first.click()
        pg.locator(".u2-rec__units").wait_for()
        r["units"] = pg.locator(".u2-rec__unitname").all_inner_texts()
        r["squares"] = pg.locator(".u2-rec__units .u2-rec__square").count()
        r["no_player_on_course_page"] = pg.locator("iframe").count() == 0
        pg.locator(".u2-rec__unitname").first.click()
        r["chapter_page"] = (pg.locator(".u2-rec__item").count(), "unit=" in pg.url)
        pg.locator(".u2-rec__item").first.click(); pg.locator("iframe").wait_for()
        title = lambda: pg.locator(".u2-rec__player .u2-rec__title").inner_text()
        r["lesson"] = (title(), "v=vid00000001" in pg.url)
        r["prev_disabled_at_first"] = pg.get_by_role("button", name="Previous lesson").is_disabled()
        pg.get_by_role("button", name="Mark as watched").click()
        pg.get_by_role("button", name="Watched ✓").wait_for(); r["button_saves"] = "vid00000001" in marks
        pg.get_by_role("button", name="Next lesson").click()
        r["next"] = title()
        for _ in range(30):
            if "vid00000002" in marks: break
            pg.wait_for_timeout(500)
        r["eighty_percent_saves"] = "vid00000002" in marks
        pg.go_back(); pg.wait_for_timeout(600); r["back_goes_to_previous_lesson"] = title()
        pg.go_back(); pg.wait_for_timeout(600); r["back_again_is_chapter_page"] = pg.locator("iframe").count() == 0 and "unit=" in pg.url
        pg.go_back(); pg.wait_for_timeout(600)
        r["course_squares_watched"] = pg.locator('.u2-rec__units .u2-rec__square[data-done="true"]').count()
        pg.get_by_label("Search this course").fill("functions"); pg.wait_for_timeout(400)
        r["search_items"] = pg.locator(".u2-rec__item").count()
        pg.get_by_label("Search this course").fill("zzzz"); pg.wait_for_timeout(400)
        r["no_match"] = pg.get_by_text("No recordings match").count()
        r["hscroll"] = s.hscroll(); r["errors"] = s.errors
        pg.get_by_role("button", name="Clear search").click(); pg.wait_for_timeout(300)
        os.makedirs("snapshots/t467", exist_ok=True)
        pg.screenshot(path=f"snapshots/t467/course_{width}.png")
        pg.locator(".u2-rec__units .u2-rec__square").first.click(); pg.locator("iframe").wait_for(); pg.wait_for_timeout(500)
        pg.screenshot(path=f"snapshots/t467/lesson_{width}.png")
        out[label] = r

def main():
    out = {}
    run(1280, out, "desktop"); run(390, out, "phone")
    print(json.dumps(out, indent=1, ensure_ascii=False))
    bad = []
    for k, r in out.items():
        ok = (r["squares"] == 3 and r["no_player_on_course_page"] and r["chapter_page"] == (2, True) and r["lesson"] == ("Quadratics 3", True) and r["prev_disabled_at_first"] and r["button_saves"]
              and r["next"] == "Quadratics 4" and r["eighty_percent_saves"] and r["back_goes_to_previous_lesson"] == "Quadratics 3" and r["back_again_is_chapter_page"] and r["course_squares_watched"] == 2
              and r["search_items"] == 1 and r["no_match"] == 1 and not r["hscroll"] and not r["errors"])
        if not ok: bad.append(k)
    print("PASS" if not bad else f"FAIL {bad}")
    sys.exit(1 if bad else 0)
if __name__ == "__main__": main()
