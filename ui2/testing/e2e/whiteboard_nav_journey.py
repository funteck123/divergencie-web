"""Owner's order, 14 Dec 2026: dashboard -> gallery -> board; Back -> gallery; Back -> dashboard. Checked with the page's Back button and the browser's.
Disposable test user, cleaned at the end. Run: python3 ui2/testing/e2e/whiteboard_nav_journey.py"""
import os, sys, time
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
import whiteboard_journey as W

def main():
    uid = f"ZZ-WB-NAV-{int(time.time())}"; out = {}
    host = W.BASE.split("://")[1].split("/")[0].split(":")[0]
    try:
        with sync_playwright() as pw:
            br = pw.chromium.launch()
            c = br.new_context(viewport={"width": 1100, "height": 720})
            c.add_cookies([{"name": "dcp1_session", "value": W.mint(uid), "domain": host, "path": "/"}])
            c.add_init_script("localStorage.setItem('dcp1_user', JSON.stringify({UserID:'%s',UserType:'Student',Name:'WB Test',UiPreference:'next'}))" % uid)
            pg = c.new_page(); errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
            ready = "typeof ready !== 'undefined' && ready === true"
            gal = lambda: pg.evaluate("document.body.classList.contains('gal')")
            home = W.BASE + "/v2"
            def from_dashboard():
                pg.goto(home, wait_until="domcontentloaded"); pg.wait_for_timeout(1500)
                pg.evaluate("() => { const a = document.createElement('a'); a.href = '/whiteboard.html'; a.id = 'zzwb'; a.textContent = 'wb'; a.style.cssText = 'position:fixed;top:0;left:0;z-index:99999;background:white'; document.body.appendChild(a) }")
                pg.click("#zzwb"); pg.wait_for_url("**/whiteboard.html**"); pg.wait_for_function(ready, timeout=60000); pg.wait_for_timeout(1500)
            def open_card():
                pg.locator("#galG .gc").first.click(); pg.wait_for_function("!document.body.classList.contains('gal')"); pg.wait_for_timeout(600)
            def on_gallery(): pg.wait_for_function("document.body.classList.contains('gal')", timeout=8000); return "whiteboard.html" in pg.url and "#" not in pg.url
            def left(): pg.wait_for_url(lambda u: "whiteboard" not in u, timeout=20000); return True
            # first visit ever: nothing to choose, a blank board; its Back still goes to the gallery
            from_dashboard(); out["first_visit_board"] = not gal() and "#" in pg.url
            pg.click("#back"); out["first_back_to_gallery"] = on_gallery()
            # one saved board: the dashboard link opens the gallery
            from_dashboard(); out["dashboard_opens_gallery"] = gal() and "#" not in pg.url
            open_card(); out["card_opens_board"] = "#" in pg.url
            pg.click("#back"); out["page_back_board_to_gallery"] = on_gallery()
            pg.click("#back"); out["page_back_gallery_to_dashboard"] = left()
            from_dashboard(); open_card()
            pg.go_back(); out["browser_back_board_to_gallery"] = on_gallery()
            pg.go_back(); out["browser_back_gallery_to_dashboard"] = left()
            from_dashboard(); pg.click("#galNew"); pg.wait_for_function("!document.body.classList.contains('gal')"); pg.wait_for_timeout(600)
            pg.go_back(); out["new_board_back_to_gallery"] = on_gallery()
            open_card(); pg.reload(wait_until="networkidle"); pg.wait_for_function(ready, timeout=60000); pg.wait_for_timeout(800)
            out["reload_stays_on_board"] = not gal() and "#" in pg.url
            pg.click("#back"); out["after_reload_back_to_gallery"] = on_gallery()
            pg.go_back(); out["then_dashboard"] = left()
            out["errors"] = errors[:3]
            br.close()
    finally:
        try: W.USERS = {"A": uid}; W.cleanup()
        except Exception as e: print("cleanup problem", e)
    print(out)
    assert all(v for k, v in out.items() if k != "errors") and not out["errors"], out
    print("JOURNEY OK")
main()
