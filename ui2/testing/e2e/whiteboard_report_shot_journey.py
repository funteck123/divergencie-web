"""TKT-0533: the screenshot taken for a report from the DC Whiteboard shows the whole screen (toolbars and panels), not only the board canvas. Disposable test user, cleaned at the end."""
import base64, os, sys, time
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
import whiteboard_journey as W

def main():
    uid = f"ZZ-WB-SH-{int(time.time())}"; out = {}
    host = W.BASE.split("://")[1].split("/")[0].split(":")[0]
    try:
        with sync_playwright() as pw:
            br = pw.chromium.launch()
            c = br.new_context(viewport={"width": 1280, "height": 800})
            c.add_cookies([{"name": "dcp1_session", "value": W.mint(uid), "domain": host, "path": "/"}])
            c.add_init_script("localStorage.setItem('dcp1_user', JSON.stringify({UserID:'%s',UserType:'Student',Name:'WB Test',UiPreference:'next'}))" % uid)
            pg = c.new_page(); errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.goto(W.BASE + "/whiteboard.html", wait_until="networkidle"); pg.wait_for_function("typeof ready !== 'undefined' && ready === true", timeout=60000)
            pg.evaluate("tool='pen'"); box = pg.locator("#cv").bounding_box()
            pg.mouse.move(box["x"] + 400, box["y"] + 300); pg.mouse.down()
            for i in range(1, 8): pg.mouse.move(box["x"] + 400 + i * 30, box["y"] + 300 + (i % 3) * 25)
            pg.mouse.up()
            pg.click("#fabReport"); pg.wait_for_selector("#reportFrame", timeout=30000)
            shot = pg.evaluate("JSON.parse(sessionStorage.getItem('u2.report')).shot")
            out["has_shot"] = bool(shot) and shot.startswith("data:image/jpeg")
            if out["has_shot"]:
                os.makedirs("snapshots", exist_ok=True); open("snapshots/v2-whiteboard-report-shot.jpg", "wb").write(base64.b64decode(shot.split(",", 1)[1]))
                from PIL import Image
                im = Image.open("snapshots/v2-whiteboard-report-shot.jpg"); out["shot_size"] = im.size
                out["whole_screen"] = abs(im.size[0] - 1280 * min(1, 1.5)) < 40 and abs(im.size[1] - 800) < 40
            out["errors"] = errors[:3]; br.close()
    finally:
        try: W.USERS = {"A": uid}; W.cleanup()
        except Exception as e: print("cleanup problem", e)
    print(out)
    assert out.get("has_shot") and out.get("whole_screen") and not out["errors"], out
    print("JOURNEY OK")
main()
