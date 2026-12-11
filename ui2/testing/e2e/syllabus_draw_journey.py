"""TKT-0464: draw on a syllabus picture; the marks stay after reload, undo and clear work, and the page scrolls normally when not drawing. Fake data."""
import os, re, sys, io
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session
from PIL import Image, ImageDraw

SHOTS = os.environ.get("U2_SHOTS")
def picture():
    im = Image.new("RGB", (1000, 600), "white"); d = ImageDraw.Draw(im)
    for k in range(12): d.text((40, 40 + k * 44), f"Candidates should be able to describe item {k}", fill="black")
    b = io.BytesIO(); im.save(b, "PNG"); return b.getvalue()

def run(width, touch):
    user = {"UserID": "STU-1", "UserType": "Student", "Name": "Sam", "UiPreference": "next"}
    lst = [{"filename": "phys.json", "subject": "Physics", "level": "IGCSE", "code": "0625", "cycle": "2026"}]
    syl = {"pageCount": 4, "overviewImage": "images/o.png", "tree": [{"code": "1", "title": "Motion", "depth": 0, "image": "images/m.png", "content": ""}]}
    out = {}; png = picture()
    with Session(user=user, width=width, touch=touch) as s:
        s.on(r"^/api/syllabus/syllabi/phys.json", lambda m, p, b, st: (200, syl))
        s.on(r"^/api/syllabus/syllabi", lambda m, p, b, st: (200, lst))
        pg = s.page
        s.goto("/v2/syllabus")
        pg.route("**/api/syllabus/images/**", lambda r: r.fulfill(status=200, content_type="image/png", body=png))
        pg.get_by_role("button", name=re.compile("Physics")).click(timeout=60000)
        group = pg.get_by_role("group", name="Drawing tools for Physics content overview")  # the toggle; the toolbar appears inside it while drawing (shared toolkit, TKT-0561)
        bar = group
        canvas = group.locator(".u2-annot__canvas")
        pg.wait_for_function("document.querySelector('.u2-annot__canvas') && document.querySelector('.u2-annot__canvas').width > 0")
        out["passive_when_off"] = canvas.evaluate("e => getComputedStyle(e).pointerEvents") == "none"
        bar.get_by_role("button", name="Draw on this").click()
        canvas.evaluate("e => e.scrollIntoView({block: 'center'})"); pg.wait_for_timeout(300); b = canvas.bounding_box()
        def stroke(y):
            pg.mouse.move(b["x"] + 20, b["y"] + y); pg.mouse.down(); pg.mouse.move(b["x"] + 200, b["y"] + y, steps=8); pg.mouse.up()
        stroke(30); stroke(60); stroke(90)
        out["drawn"] = canvas.get_attribute("data-marks")
        pg.keyboard.press("Control+z"); out["after_ctrl_z"] = canvas.get_attribute("data-marks")
        out["ink"] = canvas.evaluate("c => { const d = c.getContext('2d').getImageData(0,0,c.width,c.height).data; let n=0; for (let i=3;i<d.length;i+=4) if (d[i]) n++; return n }") > 200
        if SHOTS: pg.screenshot(path=f"{SHOTS}/syl_{width}.png")
        # TKT-0555/0556: the eraser takes away only the mark it touches, and Undo brings it back
        bar.get_by_role("button", name="Eraser").click()
        pg.mouse.move(b["x"] + 100, b["y"] + 30); pg.mouse.down(); pg.mouse.move(b["x"] + 110, b["y"] + 30, steps=3); pg.mouse.up()
        out["after_erase"] = canvas.get_attribute("data-marks")
        bar.get_by_role("button", name="Undo").click(); out["after_undo_erase"] = canvas.get_attribute("data-marks")
        pg.mouse.move(b["x"] + 100, b["y"] + 400); pg.mouse.down(); pg.mouse.move(b["x"] + 120, b["y"] + 400, steps=3); pg.mouse.up()
        out["erase_empty_keeps"] = canvas.get_attribute("data-marks")
        bar.get_by_role("button", name="Done drawing").click()
        pg.reload(); pg.get_by_role("button", name=re.compile("Physics")).click(timeout=60000)
        canvas = group.locator(".u2-annot__canvas")
        pg.wait_for_function("document.querySelector('.u2-annot__canvas') && document.querySelector('.u2-annot__canvas').width > 0"); pg.wait_for_timeout(500)
        out["kept_after_reload"] = canvas.get_attribute("data-marks")
        pg.get_by_role("button", name=re.compile("Motion")).first.click()
        topic = pg.get_by_role("group", name="Drawing tools for Motion").locator(".u2-annot__canvas"); out["other_picture_clean"] = topic.get_attribute("data-marks")
        bar = group
        bar.get_by_role("button", name="Draw on this").click(); bar.get_by_role("button", name="Clear").click()
        out["cleared"] = canvas.get_attribute("data-marks")
        out["errors"] = s.errors[:3]; out["hscroll"] = s.hscroll()
    return out

if __name__ == "__main__":
    bad = []
    for width, touch in [(1282, False), (390, True)]:
        o = run(width, touch); print(width, o)
        if not (o["passive_when_off"] and o["drawn"] == "3" and o["after_ctrl_z"] == "2" and o["after_erase"] == "1" and o["after_undo_erase"] == "2" and o["erase_empty_keeps"] == "2" and o["ink"] and o["kept_after_reload"] == "2" and o["other_picture_clean"] == "0" and o["cleared"] == "0" and not o["errors"] and not o["hscroll"]): bad.append(width)
    print("PASS" if not bad else f"FAIL {bad}")
    sys.exit(1 if bad else 0)
