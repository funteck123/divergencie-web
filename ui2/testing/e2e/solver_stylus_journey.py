"""TKT-0563: a stylus on the handwriting pad, simulated through Chrome's input protocol (pen pointer events with pressure, palm as touch). No tablet is used.
Run: U2_BASE=http://localhost:3111 python3 ui2/testing/e2e/solver_stylus_journey.py"""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session
from solver_handwriting_journey import IMG, GRADED, ink_pixels

def run():
    steps = []
    def step(name, ok, note=""):
        steps.append((name, bool(ok))); print(("PASS " if ok else "FAIL ") + name, note, flush=True)
    stu = {"UserID": "STU-1", "UserType": "Student", "Name": "Sam", "UiPreference": "next"}
    paper = {"questions": [{"questionNumber": "1", "image": IMG}], "answers": [{"questionNumber": "1", "image": IMG}]}
    def h(m, p, b, st):
        if p.startswith("/api/mcq/library"): return 200, {"CIE": {"Physics": {"Paper 4 Theory": [{"qpId": "qp4", "msId": "ms4", "title": "1 Motion Q"}]}}}
        if p.startswith("/api/mcq/subject-meta"): return 200, {"CIE": {"Physics": {"mcqComponent": "Paper 2 MCQ"}}}
        if p.startswith("/api/solver-titles"): return 200, {"titles": {"qp4": "1 Motion Q"}, "subjects": {}}
        if p.startswith("/api/mcq/digitize-structured"): return 200, paper
        return 200, {}
    with Session(user=stu, state={}, width=820, height=1180, touch=True) as s:  # a tablet held upright
        pg = s.page; pg.on("dialog", lambda d: d.accept())
        s.on(r"^/api/(mcq|solver-titles)", h)
        s.goto("/v2/question-solver")
        pg.get_by_role("combobox").first.wait_for(timeout=60000)
        pg.get_by_role("combobox").nth(2).click(); pg.get_by_role("option", name="Paper 4 Theory", exact=True).click()
        pg.get_by_role("button", name=re.compile("Fetch this paper|Load|Start", re.I)).first.click()
        pg.get_by_role("button", name="Test Mode").click()
        card = pg.locator("article[aria-label='Question 1']"); card.wait_for()
        card.get_by_role("button", name="Handwrite").click()
        sheet = pg.get_by_test_id("handwriting-sheet-1"); sheet.wait_for()
        sheet.evaluate("e => window.scrollBy({ top: e.getBoundingClientRect().top - 200, behavior: 'instant' })"); pg.wait_for_timeout(500)
        pg.evaluate("() => { window.__types = new Set(); window.__pressure = []; document.addEventListener('pointerdown', e => { window.__types.add(e.pointerType); if (e.pointerType === 'pen') window.__pressure.push(e.pressure); }, true); }")
        cdp = pg.context.new_cdp_session(pg)
        box = sheet.bounding_box()
        at = lambda x, y: (box["x"] + box["width"] * x, box["y"] + box["height"] * y)
        def pen(kind, p, force=0.6):
            down = kind != "mouseReleased"
            cdp.send("Input.dispatchMouseEvent", {"type": kind, "x": p[0], "y": p[1], "button": "left", "buttons": 1 if down else 0, "clickCount": 1, "pointerType": "pen", "force": force if down else 0, "tiltX": 35, "tiltY": 10})
        def stroke(y, x0=0.1, x1=0.6):
            pen("mousePressed", at(x0, y))
            for i in range(1, 21): pen("mouseMoved", at(x0 + (x1 - x0) * i / 20, y), 0.3 + i / 40)
            pen("mouseReleased", at(x1, y)); pg.wait_for_timeout(300)
        fingers = {}
        def touch(kind, i, p=None):
            if p is None: fingers.pop(i, None)
            else: fingers[i] = {"x": p[0], "y": p[1], "id": i, "radiusX": 25, "radiusY": 30}
            cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [fingers[k] for k in fingers] if kind != "touchEnd" else list(fingers.values())})
        marks = lambda: pg.evaluate("() => +document.querySelector('[data-testid=\"handwriting-sheet-1\"] canvas').dataset.marks")
        def clear():
            card.get_by_role("button", name="Clear").click(); pg.wait_for_timeout(300)
            if marks(): pg.get_by_role("button", name=re.compile("^Clear")).last.click(); pg.wait_for_timeout(300)

        y_scroll = pg.evaluate("() => scrollY")
        stroke(0.15)
        types = pg.evaluate("() => [...window.__types]"); pr = pg.evaluate("() => window.__pressure")
        step("the browser sees the input as a pen, with pressure", types == ["pen"] and pr and pr[0] > 0, f"{types} pressure {pr[:1]}")
        step("a pen stroke draws one mark", marks() == 1 and ink_pixels(pg) > 100, f"marks {marks()}, pixels {ink_pixels(pg)}")
        stroke(0.6, 0.1, 0.2); pen("mousePressed", at(0.5, 0.3)); 
        for i in range(1, 21): pen("mouseMoved", at(0.5, 0.3 + i / 50))
        pen("mouseReleased", at(0.5, 0.7)); pg.wait_for_timeout(300)
        step("a long downward pen stroke draws and the page does not scroll", marks() == 3 and pg.evaluate("() => scrollY") == y_scroll, f"marks {marks()}")
        clear()
        # palm lands WHILE the pen is writing
        pen("mousePressed", at(0.1, 0.2))
        touch("touchStart", 7, at(0.8, 0.5))
        for i in range(1, 11): pen("mouseMoved", at(0.1 + i / 25, 0.2))
        touch("touchMove", 7, at(0.82, 0.54)); pen("mouseReleased", at(0.5, 0.2)); touch("touchEnd", 7); pg.wait_for_timeout(300)
        step("palm landing during a pen stroke leaves no mark", marks() == 1, f"marks {marks()}")
        # palm rests on the sheet BETWEEN strokes (after the pen has been seen)
        touch("touchStart", 8, at(0.75, 0.6)); touch("touchMove", 8, at(0.8, 0.65)); touch("touchEnd", 8); pg.wait_for_timeout(300)
        step("palm between pen strokes leaves no mark", marks() == 1, f"marks {marks()}")
        # palm is ALREADY resting when the pen writes
        before = marks(); touch("touchStart", 9, at(0.75, 0.7)); stroke(0.35)
        step("with the palm resting first, the pen stroke is still drawn", marks() == before + 1, f"marks {marks()}")
        touch("touchMove", 9, at(0.78, 0.74)); touch("touchEnd", 9); pg.wait_for_timeout(300)
        step("and the resting palm adds nothing", marks() == before + 1, f"marks {marks()}")
        card.get_by_role("button", name="Eraser").click()
        pen("mousePressed", at(0.3, 0.12)); 
        for i in range(1, 21): pen("mouseMoved", at(0.3, 0.12 + i / 80))
        pen("mouseReleased", at(0.3, 0.37)); pg.wait_for_timeout(300)
        step("the pen erases with the eraser tool", marks() == 0, f"marks {marks()}")
        card.get_by_role("button", name="Pen").click(); stroke(0.25)
        pg.screenshot(path="snapshots/solver-stylus-tablet.png")
        step("no page or console errors", not s.errors, str(s.errors[:2]))
    return steps

if __name__ == "__main__":
    steps = run(); bad = [n for n, ok in steps if not ok]
    print(f"stylus: {len(steps) - len(bad)} of {len(steps)} steps passed", "JOURNEY OK" if not bad else "FAILED: " + "; ".join(bad)); sys.exit(1 if bad else 0)
