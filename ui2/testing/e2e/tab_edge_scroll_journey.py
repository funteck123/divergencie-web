"""TKT-0541: resting the mouse near the right edge of the section tabs scrolls them right; the left edge scrolls back; the middle does nothing."""
import sys
from harness import Session
def run():
    out = {}
    with Session(state={}, width=1036) as s:
        pg = s.page; s.goto("/v2/management/applications")
        nav = pg.locator("nav[aria-label=Sections]"); nav.wait_for()
        box = nav.bounding_box(); y = box["y"] + box["height"] / 2
        out["scrollable"] = nav.evaluate("e => e.scrollWidth > e.clientWidth")
        pg.mouse.move(box["x"] + box["width"] / 2, y); pg.wait_for_timeout(400)
        out["middle"] = nav.evaluate("e => e.scrollLeft")
        pg.mouse.move(box["x"] + box["width"] - 12, y); pg.wait_for_timeout(900)
        out["right"] = nav.evaluate("e => e.scrollLeft")
        pg.mouse.move(box["x"] + box["width"] / 2, y); pg.wait_for_timeout(300)
        held = nav.evaluate("e => e.scrollLeft"); pg.wait_for_timeout(300)
        out["stops"] = nav.evaluate("e => e.scrollLeft") == held
        pg.mouse.move(box["x"] + 12, y); pg.wait_for_timeout(1500)
        out["left"] = nav.evaluate("e => e.scrollLeft")
    print(out)
    ok = out["scrollable"] and out["middle"] == 0 and out["right"] > 50 and out["stops"] and out["left"] < out["right"]
    print("PASS" if ok else "FAIL"); sys.exit(0 if ok else 1)
run()
