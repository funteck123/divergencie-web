"""TKT-0557: holding the right mouse button and dragging pans the whiteboard; a plain right-click still opens the menu. Disposable test user."""
import os, sys, time
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
import whiteboard_journey as W

def main():
    uid = f"ZZ-WB-RMB-{int(time.time())}"; out = {}
    host = W.BASE.split("://")[1].split("/")[0].split(":")[0]
    try:
        with sync_playwright() as pw:
            br = pw.chromium.launch(); c = br.new_context(viewport={"width": 1000, "height": 700})
            c.add_cookies([{"name": "dcp1_session", "value": W.mint(uid), "domain": host, "path": "/"}])
            c.add_init_script("localStorage.setItem('dcp1_user', JSON.stringify({UserID:'%s',UserType:'Student',Name:'WB Test',UiPreference:'next'}))" % uid)
            pg = c.new_page(); errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.goto(W.BASE + "/whiteboard.html", wait_until="networkidle"); pg.wait_for_function("typeof ready !== 'undefined' && ready === true", timeout=60000)
            v0 = pg.evaluate("[view.x, view.y]")
            pg.mouse.move(500, 350); pg.mouse.down(button="right"); pg.mouse.move(400, 300, steps=6); pg.mouse.up(button="right"); pg.wait_for_timeout(200)
            v1 = pg.evaluate("[view.x, view.y]"); out["panned"] = [round(v1[0] - v0[0]), round(v1[1] - v0[1])]
            out["menu_after_drag"] = pg.locator("#ctx.open, .ctxm").count() if False else pg.evaluate("!!document.querySelector('#ctxm, .ctxmenu, #ctx') && [...document.querySelectorAll('#ctxm, .ctxmenu, #ctx')].some(e=>e.offsetParent!==null)")
            pg.mouse.click(600, 400, button="right"); pg.wait_for_timeout(300)
            out["menu_on_click"] = pg.evaluate("[...document.querySelectorAll('#ctxm, .ctxmenu, #ctx')].some(e=>e.offsetParent!==null) || /Add text box/.test(document.body.innerText)")
            v2 = pg.evaluate("[view.x, view.y]"); out["click_no_pan"] = v2 == v1
            out["errors"] = errors[:3]; br.close()
    finally:
        try: W.USERS = {"A": uid}; W.cleanup()
        except Exception as e: print("cleanup problem", e)
    print(out)
    assert out["panned"][0] > 50 and out["panned"][1] > 30, out
    assert not out["menu_after_drag"] and out["menu_on_click"] and out["click_no_pan"] and not out["errors"], out
    print("JOURNEY OK")
main()
