"""TKT-0469: one mouse notch zooms by about 10%, touchpad pinch stays smooth, wheel settings work and are kept, right-click on empty board offers only what applies. Fake data."""
import os, sys, re
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session, BASE

SHOTS = os.environ.get("U2_SHOTS")

def run():
    user = {"UserID": "STU-1", "UserType": "Student", "Name": "Test Student", "UiPreference": "next"}
    out = {}
    with Session(user=user, width=1366) as s:
        s.on(r"^/api/", lambda m, p, b, st: (200, []))
        pg = s.page
        pg.goto(BASE + "/whiteboard.html", wait_until="networkidle")
        zoom = lambda: int(pg.locator("#zl").inner_text().rstrip("%"))
        wheel = lambda dy, ctrl=True: pg.evaluate("([dy, ctrl]) => document.getElementById('cv').dispatchEvent(new WheelEvent('wheel', {deltaY: dy, ctrlKey: ctrl, clientX: 700, clientY: 400, bubbles: true, cancelable: true}))", [dy, ctrl])
        out["start"] = zoom(); wheel(100); pg.wait_for_timeout(200); out["one_notch_out"] = zoom(); wheel(-100); pg.wait_for_timeout(200); out["back"] = zoom()
        wheel(-4); pg.wait_for_timeout(200); out["pinch_step"] = zoom()
        pg.locator("#bMore").click(); pg.get_by_role("menuitem", name="Settings…").click()
        pg.get_by_label("Mouse wheel zooms (without Ctrl)").check()
        pg.get_by_label("Zoom speed", exact=True).fill("2")
        if SHOTS: pg.screenshot(path=f"{SHOTS}/wb_settings.png")
        pg.get_by_role("button", name="Done").click()
        before = zoom(); wheel(100, ctrl=False); pg.wait_for_timeout(200); out["wheel_alone_zooms"] = (before, zoom())
        pg.reload(wait_until="networkidle")
        out["kept"] = pg.evaluate("JSON.parse(localStorage.getItem('wb_prefs'))")
        pg.mouse.click(700, 400, button="right")
        items = pg.locator("#menuCtx [role=menuitem]").evaluate_all("els => els.map(e => e.getAttribute('aria-label'))")
        out["empty_menu"] = items
        if SHOTS: pg.screenshot(path=f"{SHOTS}/wb_menu.png")
        pg.keyboard.press("Escape")
        out["errors"] = s.errors[:3]
    return out

if __name__ == "__main__":
    o = run(); print(o)
    ok = (o["start"] == 100 and 89 <= o["one_notch_out"] <= 92 and 99 <= o["back"] <= 101 and 103 <= o["pinch_step"] <= 106
          and o["wheel_alone_zooms"][1] < o["wheel_alone_zooms"][0] and o["wheel_alone_zooms"][1] >= o["wheel_alone_zooms"][0] * 0.78
          and o["kept"]["wheelZoom"] is True and o["kept"]["zoomSpeed"] == 2 and "Cut" not in o["empty_menu"] and "Select all" in o["empty_menu"] and not o["errors"])
    print("PASS" if ok else "FAIL")
    sys.exit(0 if ok else 1)
