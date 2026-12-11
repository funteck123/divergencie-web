"""TKT-0561/0562: the syllabus picture is marked with the shared annotation toolkit. Pen, highlighter, box, arrow, text, eraser, undo (button and Ctrl+Z),
Escape, Clear, marks kept after a reload, marks saved in the old format before the toolkit still show (and stay cleared once cleared), and the page scrolls
normally when drawing is off. Fake student and fake syllabus; nothing real is touched. Screenshots: U2_SHOTS or data/ops-work/agents/annot-shots."""
import json, os, re, sys, io
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session
from PIL import Image, ImageDraw

SHOTS = os.environ.get("U2_SHOTS") or os.path.join(os.path.dirname(__file__), "../../../data/ops-work/agents/annot-shots")
os.makedirs(SHOTS, exist_ok=True)
OLD_KEY = "u2.syl.draw:STU-1:phys.json:images/o.png"  # drawKey(owner, filename, image) of drawStore.ts
OLD_MARKS = [{"tool": "box", "color": "--u2-color-error", "points": [{"x": 0.05, "y": 0.8}, {"x": 0.3, "y": 0.95}]},
             {"tool": "highlight", "color": "--u2-color-accent", "points": [{"x": 0.05, "y": 0.05}, {"x": 0.5, "y": 0.05}]}]

def picture():
    im = Image.new("RGB", (1000, 600), "white"); d = ImageDraw.Draw(im)
    for k in range(12): d.text((40, 40 + k * 44), f"Candidates should be able to describe item {k}", fill="black")
    b = io.BytesIO(); im.save(b, "PNG"); return b.getvalue()

def run(label, width, touch, height=800):
    user = {"UserID": "STU-1", "UserType": "Student", "Name": "Sam", "UiPreference": "next"}
    lst = [{"filename": "phys.json", "subject": "Physics", "level": "IGCSE", "code": "0625", "cycle": "2026"}]
    syl = {"pageCount": 4, "overviewImage": "images/o.png", "tree": [{"code": "1", "title": "Motion", "depth": 0, "image": "images/m.png", "content": ""}]}
    out = {}; png = picture()
    with Session(user=user, width=width, height=height, touch=touch) as s:
        s.on(r"^/api/syllabus/syllabi/phys.json", lambda m, p, b, st: (200, syl))
        s.on(r"^/api/syllabus/syllabi", lambda m, p, b, st: (200, lst))
        pg = s.page
        # old marks, written before the page first loads (as if drawn with the old tool)
        pg.context.add_init_script("if (!localStorage.getItem('u2.seeded')) { localStorage.setItem('u2.seeded', '1'); localStorage.setItem(%s, %s); }" % (json.dumps(OLD_KEY), json.dumps(json.dumps(OLD_MARKS))))
        pg.route("**/api/syllabus/images/**", lambda r: r.fulfill(status=200, content_type="image/png", body=png))
        s.goto("/v2/syllabus")
        pg.get_by_role("button", name=re.compile("Physics")).click(timeout=60000)
        group = pg.get_by_role("group", name="Drawing tools for Physics content overview")
        canvas = group.locator(".u2-annot__canvas")
        pg.wait_for_function("document.querySelector('.u2-annot__canvas') && document.querySelector('.u2-annot__canvas').width > 0")
        marks = lambda: int(canvas.get_attribute("data-marks"))
        out["old_marks_loaded"] = marks()
        out["passive_when_off"] = canvas.evaluate("e => getComputedStyle(e).pointerEvents") == "none"
        out["no_toolbar_when_off"] = group.get_by_role("toolbar").count() == 0
        group.get_by_role("button", name="Draw on this").click()
        tb = group.get_by_role("toolbar")
        out["default_tool_pen"] = tb.get_by_role("button", name="Pen").get_attribute("aria-pressed") == "true"
        sizes = tb.locator(".u2-annot__btn").evaluate_all("els => els.map(e => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height); })")
        out["min_button_px"] = round(min(sizes))
        if touch: assert min(sizes) >= 44, sizes
        canvas.evaluate("e => e.scrollIntoView({block: 'center'})"); pg.wait_for_timeout(300)
        b = canvas.bounding_box()
        def stroke(pts):
            pg.mouse.move(b["x"] + pts[0][0], b["y"] + pts[0][1]); pg.mouse.down()
            for x, y in pts[1:]: pg.mouse.move(b["x"] + x, b["y"] + y, steps=8)
            pg.mouse.up()
        W, H = b["width"], b["height"]
        n0 = marks()
        stroke([(W * .1, H * .15), (W * .3, H * .25), (W * .5, H * .15)]); out["pen"] = marks() - n0
        tb.get_by_role("button", name="Highlighter").click(); stroke([(W * .1, H * .3), (W * .6, H * .3)]); out["highlight"] = marks() - n0 - 1
        tb.get_by_role("button", name="Box").click(); stroke([(W * .1, H * .4), (W * .4, H * .6)]); out["box"] = marks() - n0 - 2
        tb.get_by_role("button", name="Arrow").click(); stroke([(W * .5, H * .5), (W * .8, H * .7)]); out["arrow"] = marks() - n0 - 3
        tb.get_by_role("button", name="Colour Red").click()
        tb.get_by_role("button", name="Text").click(); pg.mouse.click(b["x"] + W * .55, b["y"] + H * .1)
        ta = group.get_by_label("Text on the page"); ta.wait_for(); ta.fill("my note: v = u + at")
        out["text_font_px"] = ta.evaluate("e => getComputedStyle(e).fontSize")
        if SHOTS: pg.screenshot(path=f"{SHOTS}/syllabus_{label}_text_editing.png")
        group.get_by_role("button", name="Done typing").click(); out["text"] = marks() - n0 - 4
        out["editor_closed"] = group.get_by_label("Text on the page").count() == 0
        pg.screenshot(path=f"{SHOTS}/syllabus_{label}_marks.png")
        total = marks()
        # move the text box with its grip, check the mark was kept (not duplicated)
        pg.mouse.click(b["x"] + W * .6, b["y"] + H * .12); group.get_by_label("Text on the page").wait_for()
        g = group.get_by_role("button", name="Move the text box").bounding_box()
        pg.mouse.move(g["x"] + g["width"] / 2, g["y"] + g["height"] / 2); pg.mouse.down(); pg.mouse.move(g["x"] - 40, g["y"] + 60, steps=6); pg.mouse.up()
        group.get_by_role("button", name="Done typing").click(); out["text_move_keeps_count"] = marks() == total
        # eraser removes one mark, Undo button brings it back
        tb.get_by_role("button", name="Eraser").click()
        pg.mouse.move(b["x"] + W * .1, b["y"] + H * .3); pg.mouse.down(); pg.mouse.move(b["x"] + W * .2, b["y"] + H * .3, steps=4); pg.mouse.up()
        out["erased"] = total - marks()
        tb.get_by_role("button", name="Undo").click(); out["undo_button_restores"] = marks() == total
        pg.keyboard.press("Control+z"); pg.keyboard.press("Control+z"); out["ctrl_z_undoes"] = marks() == total - 1  # first undoes the text move, second the text itself
        tb.get_by_role("button", name="Pen").click()
        # Escape closes drawing
        pg.keyboard.press("Escape"); out["escape_closes"] = group.get_by_role("toolbar").count() == 0
        out["passive_after_close"] = canvas.evaluate("e => getComputedStyle(e).pointerEvents") == "none"
        # the page scrolls normally with drawing off
        pg.set_viewport_size({"width": width, "height": 300}); pg.wait_for_timeout(300)  # a short window, so the page can scroll
        canvas.evaluate("e => e.scrollIntoView({block: 'start'})"); pg.wait_for_timeout(200)
        t0 = canvas.bounding_box()["y"]; pg.mouse.move(b["x"] + 50, 150); pg.mouse.wheel(0, 150); pg.wait_for_timeout(400)
        out["scrolls_when_off"] = canvas.bounding_box()["y"] < t0 - 20  # the picture moved up: the wheel over it scrolled the page, the canvas did not take it
        out["scroll_probe"] = [round(t0), round(canvas.bounding_box()["y"])]
        pg.set_viewport_size({"width": width, "height": height})
        pg.wait_for_timeout(600); kept = marks()
        pg.reload(); pg.get_by_role("button", name=re.compile("Physics")).click(timeout=60000)
        group = pg.get_by_role("group", name="Drawing tools for Physics content overview"); canvas = group.locator(".u2-annot__canvas")
        pg.wait_for_function("document.querySelector('.u2-annot__canvas') && document.querySelector('.u2-annot__canvas').width > 0"); pg.wait_for_timeout(600)
        out["kept_after_reload"] = [kept, int(canvas.get_attribute("data-marks"))]
        canvas.evaluate("e => e.scrollIntoView({block: 'center'})"); pg.wait_for_timeout(200)
        pg.screenshot(path=f"{SHOTS}/syllabus_{label}_after_reload.png")
        pg.get_by_role("button", name=re.compile("Motion")).first.click()
        out["other_picture_clean"] = pg.get_by_role("group", name="Drawing tools for Motion").locator(".u2-annot__canvas").get_attribute("data-marks")
        group = pg.get_by_role("group", name="Drawing tools for Physics content overview")
        group.get_by_role("button", name="Draw on this").click(); group.get_by_role("button", name="Clear all marks").click()
        out["cleared"] = int(canvas.get_attribute("data-marks"))
        group.get_by_role("button", name="Done drawing").click(); pg.wait_for_timeout(600)
        pg.reload(); pg.get_by_role("button", name=re.compile("Physics")).click(timeout=60000)
        pg.wait_for_function("document.querySelector('.u2-annot__canvas') && document.querySelector('.u2-annot__canvas').width > 0"); pg.wait_for_timeout(600)
        out["old_marks_stay_cleared"] = int(pg.locator(".u2-annot__canvas").first.get_attribute("data-marks")) == 0
        out["errors"] = s.errors[:3]; out["hscroll"] = s.hscroll()
    return out

def ok(o):
    return (o["old_marks_loaded"] == 2 and o["passive_when_off"] and o["no_toolbar_when_off"] and o["default_tool_pen"]
            and o["pen"] == 1 and o["highlight"] == 1 and o["box"] == 1 and o["arrow"] == 1 and o["text"] == 1 and o["editor_closed"]
            and o["text_move_keeps_count"] and o["erased"] == 1 and o["undo_button_restores"] and o["ctrl_z_undoes"] and o["escape_closes"] and o["passive_after_close"]
            and o["scrolls_when_off"] and o["kept_after_reload"][0] == o["kept_after_reload"][1] and o["other_picture_clean"] == "0" and o["cleared"] == 0
            and o["old_marks_stay_cleared"] and not o["errors"] and o["hscroll"] <= 0 and o["text_font_px"] == "14px")

if __name__ == "__main__":
    bad = []
    for label, width, touch, height in [("desktop", 1280, False, 800), ("pixel7", 412, True, 915)]:
        o = run(label, width, touch, height); print(label, o)
        if not ok(o): bad.append(label)
    print("PASS" if not bad else f"FAIL {bad}")
    sys.exit(1 if bad else 0)
