"""TKT-0533: the DC Whiteboard has a Text box tool (boxed text) and a Download item in the right-click menu of a selection. Disposable test user, cleaned at the end
(same method as whiteboard_journey.py). Run with the server's environment: python3 ui2/testing/e2e/whiteboard_textbox_download_journey.py"""
import os, sys, time
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
import whiteboard_journey as W

def main():
    uid = f"ZZ-WB-TB-{int(time.time())}"; out = {}
    host = W.BASE.split("://")[1].split("/")[0].split(":")[0]
    try:
        with sync_playwright() as pw:
            br = pw.chromium.launch()
            c = br.new_context(viewport={"width": 1280, "height": 800}, accept_downloads=True)
            c.add_cookies([{"name": "dcp1_session", "value": W.mint(uid), "domain": host, "path": "/"}])
            c.add_init_script("localStorage.setItem('dcp1_user', JSON.stringify({UserID:'%s',UserType:'Student',Name:'WB Test',UiPreference:'next'}))" % uid)
            pg = c.new_page(); errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.goto(W.BASE + "/whiteboard.html", wait_until="networkidle"); pg.wait_for_function("typeof ready !== 'undefined' && ready === true", timeout=60000)
            out["textbox_in_palette"] = pg.evaluate("TOOLGROUPS.some(g => g !== '-' && g.some(t => t[0] === 'textbox'))")
            box = pg.locator("#cv").bounding_box()
            pg.evaluate("setTool('textbox')"); pg.mouse.click(box["x"] + 500, box["y"] + 300); pg.wait_for_timeout(300)
            pg.keyboard.type("Boxed words"); pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
            made = pg.evaluate("objs.filter(o => o.t === 'shape' && o.k === 'rect' && o.s === 'Boxed words').map(o => [o.w, o.h, o.fill, o.sw])")
            out["textbox_made"] = made
            pg.evaluate("sel = objs.filter(o => o.s === 'Boxed words').map(o => o.id); draw()")
            pg.mouse.click(box["x"] + 500, box["y"] + 300, button="right"); pg.wait_for_timeout(300)
            item = pg.locator("#menuCtx").get_by_text("Download", exact=True)
            out["download_item"] = item.count() == 1
            with pg.expect_download(timeout=20000) as d: item.click()
            out["downloaded"] = d.value.suggested_filename
            out["errors"] = errors[:3]
            br.close()
    finally:
        try: W.USERS = {"A": uid}; W.cleanup()
        except Exception as e: print("cleanup problem", e)
    print(out)
    assert out["textbox_in_palette"] and out["textbox_made"] and out["download_item"] and out["downloaded"].endswith(".png") and not out["errors"], out
    print("JOURNEY OK")
main()
