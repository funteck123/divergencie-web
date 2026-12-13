"""TKT-0558: the whiteboard opens on a gallery of the person's boards when there are several; a card opens its board; search filters; New board works; Escape closes.
Disposable test user, cleaned at the end. Run: python3 ui2/testing/e2e/whiteboard_gallery_journey.py"""
import os, sys, time
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
import whiteboard_journey as W

ON_TOP = "(() => { const f = document.getElementById('fabReport'); if (!f) return false; const r = f.getBoundingClientRect(); return r.width > 30 && f.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); })()"

def camera(pg, out, key):
    for label, size in (("desktop", {"width": 1100, "height": 720}), ("phone", {"width": 390, "height": 800})):
        pg.set_viewport_size(size); pg.wait_for_timeout(300); out[f"camera_{key}_{label}"] = pg.evaluate(ON_TOP)
        pg.screenshot(path=f"snapshots/whiteboard-camera-{key}-{label}.png")
    pg.set_viewport_size({"width": 1100, "height": 720}); pg.wait_for_timeout(300)

def main():
    uid = f"ZZ-WB-GAL-{int(time.time())}"; out = {}
    host = W.BASE.split("://")[1].split("/")[0].split(":")[0]
    try:
        with sync_playwright() as pw:
            br = pw.chromium.launch()
            c = br.new_context(viewport={"width": 1100, "height": 720})
            c.add_cookies([{"name": "dcp1_session", "value": W.mint(uid), "domain": host, "path": "/"}])
            c.add_init_script("localStorage.setItem('dcp1_user', JSON.stringify({UserID:'%s',UserType:'Student',Name:'WB Test',UiPreference:'next'}))" % uid)
            pg = c.new_page(); errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
            ready = "typeof ready !== 'undefined' && ready === true"
            pg.goto(W.BASE + "/whiteboard.html", wait_until="networkidle"); pg.wait_for_function(ready, timeout=60000)
            out["alone_no_gallery"] = not pg.evaluate("document.body.classList.contains('gal')")
            for n in ("Alpha board", "Beta board"):
                pg.evaluate("persist(false).then(() => newBoard())"); pg.wait_for_timeout(300)
                pg.fill("#name", n); pg.evaluate("dirty = true; persist(true)"); pg.wait_for_timeout(500)
            pg.goto(W.BASE + "/whiteboard.html", wait_until="networkidle"); pg.wait_for_function(ready, timeout=60000); pg.wait_for_timeout(1500)
            out["gallery_open"] = pg.evaluate("document.body.classList.contains('gal')")
            out["cards"] = pg.locator("#galG .gc").count()
            out["names"] = pg.locator("#galG .gc b").all_inner_texts()
            pg.screenshot(path="snapshots/whiteboard-gallery.png")
            camera(pg, out, "gallery")
            pg.fill("#galQ", "alpha")
            try: pg.wait_for_function("document.querySelectorAll('#galG .gc').length === 1", timeout=15000)
            except Exception: pass
            out["filtered"] = pg.locator("#galG .gc").count()
            pg.locator("#galG .gc").first.click()
            try: pg.wait_for_function("!document.body.classList.contains('gal')", timeout=8000)
            except Exception: pass
            out["closed_after_open"] = not pg.evaluate("document.body.classList.contains('gal')")
            out["board_name"] = pg.input_value("#name")
            camera(pg, out, "drawing")
            pg.click("#bBoards"); pg.click("#bGal"); pg.wait_for_timeout(300)
            out["reopened"] = pg.evaluate("document.body.classList.contains('gal')")
            pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
            out["escape_closes"] = not pg.evaluate("document.body.classList.contains('gal')")
            pg.evaluate("openGallery()"); pg.click("#galNew")
            try: pg.wait_for_function("!document.body.classList.contains('gal')", timeout=8000)
            except Exception: pass
            pg.wait_for_timeout(500)
            out["new_board"] = (not pg.evaluate("document.body.classList.contains('gal')")) and pg.input_value("#name") == "Untitled board"
            pg.goto(W.BASE + "/whiteboard.html#" + pg.evaluate("board.id"), wait_until="networkidle"); pg.wait_for_function(ready, timeout=60000); pg.wait_for_timeout(800)
            out["named_board_skips_gallery"] = not pg.evaluate("document.body.classList.contains('gal')")
            out["errors"] = errors[:3]
            br.close()
    finally:
        try: W.USERS = {"A": uid}; W.cleanup()
        except Exception as e: print("cleanup problem", e)
    print(out)
    assert out["alone_no_gallery"] and out["gallery_open"] and out["cards"] >= 3 and out["filtered"] == 1, out
    assert out["closed_after_open"] and out["board_name"] == "Alpha board" and out["reopened"] and out["escape_closes"], out
    assert all(out[f"camera_{k}_{v}"] for k in ("gallery", "drawing") for v in ("desktop", "phone")), out
    assert out["new_board"] and out["named_board_skips_gallery"] and not out["errors"], out
    print("JOURNEY OK")
main()
