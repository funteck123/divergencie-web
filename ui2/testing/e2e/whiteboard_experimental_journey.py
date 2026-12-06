"""TKT-0541: Settings > Experimental tools. Off by default: no font control for a selected text object. On, saved and after a reload: the font control is there.
Disposable test user. Run: python3 ui2/testing/e2e/whiteboard_experimental_journey.py"""
import os, sys, time
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
import whiteboard_journey as W

def main():
    uid = f"ZZ-WB-EXP-{int(time.time())}"; out = {}
    host = W.BASE.split("://")[1].split("/")[0].split(":")[0]
    try:
        with sync_playwright() as pw:
            br = pw.chromium.launch()
            c = br.new_context(viewport={"width": 1280, "height": 800})
            c.add_cookies([{"name": "dcp1_session", "value": W.mint(uid), "domain": host, "path": "/"}])
            c.add_init_script("localStorage.setItem('dcp1_user', JSON.stringify({UserID:'%s',UserType:'Student',Name:'WB Test',UiPreference:'next'}))" % uid)
            pg = c.new_page(); errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
            def load():
                pg.goto(W.BASE + "/whiteboard.html", wait_until="networkidle"); pg.wait_for_function("typeof ready !== 'undefined' && ready === true", timeout=60000)
            def font_ctl():
                pg.evaluate("objs.length = 0; handleText('Hello', [300, 300]); sel = [objs[0].id]; props(); draw()")
                return pg.evaluate("[...document.querySelectorAll('#props select')].some(s => /font/i.test(s.getAttribute('aria-label') || s.title || '') || [...s.options].some(o => o.value === 'serif'))"), pg.evaluate("document.getElementById('props').innerText.includes('Size') || document.querySelectorAll('#props select').length")
            load()
            out["default_off"] = pg.evaluate("experimental('font')") is False
            out["font_off"], out["size_still"] = font_ctl()
            out["new_text_font"] = pg.evaluate("objs[0].ff || 'sans'")
            pg.evaluate("openSettings()"); out["setting_present"] = pg.locator("#setExp").count() == 1
            pg.check("#setExp"); pg.evaluate("closeModal()")
            out["font_on_now"], _ = font_ctl()
            load()
            out["persisted"] = pg.evaluate("experimental('font')")
            out["font_on_after_reload"], _ = font_ctl()
            pg.evaluate("openSettings()"); pg.click("#setReset"); pg.evaluate("closeModal()")
            out["reset_off"], _ = font_ctl()
            out["errors"] = errors[:3]
            br.close()
    finally:
        try: W.USERS = {"A": uid}; W.cleanup()
        except Exception as e: print("cleanup problem", e)
    print(out)
    assert out["default_off"] and not out["font_off"] and out["size_still"] and out["new_text_font"] == "sans" and out["setting_present"], out
    assert out["font_on_now"] and out["persisted"] and out["font_on_after_reload"] and not out["reset_off"] and not out["errors"], out
    print("JOURNEY OK")
main()
