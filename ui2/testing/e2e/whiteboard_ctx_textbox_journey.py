"""TKT-0550: right-click on empty board offers Add text box: a text object at the click, open for typing; on an object the menu has no such item.
Disposable test user, cleaned at the end. Run: U2_BASE=http://localhost:3222 python3 ui2/testing/e2e/whiteboard_ctx_textbox_journey.py"""
import os, subprocess, sys, time
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
import whiteboard_journey as W

def main():
    uid = f"ZZ-WB-CTX-{int(time.time())}"; out = {}; fails = []
    host = W.BASE.split("://")[1].split("/")[0].split(":")[0]
    def check(name, ok, info=""):
        out[name] = "ok" if ok else f"FAIL {info}"; print(name, out[name], flush=True)
        if not ok: fails.append(name)
    try:
        with sync_playwright() as pw:
            br = pw.chromium.launch(); c = br.new_context(viewport={"width": 1280, "height": 800})
            c.add_cookies([{"name": "dcp1_session", "value": W.mint(uid), "domain": host, "path": "/"}])
            c.add_init_script("localStorage.setItem('dcp1_user', JSON.stringify({UserID:'%s',UserType:'Student',Name:'WB Test',UiPreference:'next'}))" % uid)
            pg = c.new_page(); errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.goto(W.BASE + "/whiteboard.html", wait_until="load", timeout=120000); pg.wait_for_function("typeof ready !== 'undefined' && ready === true", timeout=60000)
            ev = pg.evaluate; box = pg.locator("#cv").bounding_box()
            cx, cy = box["x"] + 500, box["y"] + 300
            n0 = ev("objs.length")
            pg.mouse.click(cx, cy, button="right"); pg.wait_for_timeout(300)
            menu = pg.locator("#menuCtx")
            check("menu_has_add_text_box", "Add text box" in menu.inner_text(), menu.inner_text())
            menu.get_by_text("Add text box").click(); pg.wait_for_timeout(500)
            check("one_text_object", ev("objs.length") == n0 + 1 and ev("objs[objs.length-1].t") == "text", ev("objs.map(o=>o.t)"))
            wx, wy = ev("(() => { const o = objs[objs.length-1]; return [o.x, o.y] })()")
            exp = ev("s2w(%f, %f)" % (500, 300))
            check("at_the_click", abs(wx - exp[0]) < 3 and abs(wy - exp[1]) < 3, [wx, wy, exp])
            check("in_edit_mode", ev("!!editing && editing.o === objs[objs.length-1]") and ev("document.activeElement === document.getElementById('ed')"))
            pg.keyboard.type("hello"); pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
            check("typed_text_kept", ev("objs[objs.length-1].s") == "hello", ev("objs[objs.length-1].s"))
            # on an object the menu has no Add text box
            ev("sel = [objs[objs.length-1].id]; draw()")
            ox, oy = ev("(() => { const o = objs[objs.length-1]; const b = o.t === 'text' ? [o.x, o.y, o.w, o.h] : [o.x, o.y, o.w, o.h]; return [(o.x + 4 - view.x) * view.z, (o.y + o.h / 2 - view.y) * view.z + 48] })()")
            pg.mouse.click(box["x"] + ox, oy, button="right"); pg.wait_for_timeout(300)
            check("object_menu_unchanged", "Add text box" not in menu.inner_text() and "Cut" in menu.inner_text(), menu.inner_text()[:120])
            pg.keyboard.press("Escape")
            check("no_page_errors", not errors, errors[:2]); br.close()
    finally:
        code = "import { wipeUserForTests } from './lib/whiteboard/wbStore.js'; console.log(await wipeUserForTests(process.argv[1]))"
        try: print("cleanup", subprocess.check_output(["node", "--env-file=" + os.path.join(W.ROOT, ".env.local"), "--input-type=module", "-e", code, uid], cwd=W.ROOT, stderr=subprocess.DEVNULL, text=True).strip())
        except Exception as e: print("cleanup problem", e)
    print(f"{len(out) - len(fails)} of {len(out)} checks passed"); assert not fails, fails

if __name__ == "__main__":
    main()
