"""TKT-0534: DC Whiteboard top bar and bottom bar at 932x665: long board name fits, header buttons are icon only, no scrollbars, pinned tools are chosen and remembered.
Disposable test user, cleaned at the end. Run: python3 ui2/testing/e2e/whiteboard_toolbar_journey.py"""
import os, sys, time
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
import whiteboard_journey as W

def main():
    uid = f"ZZ-WB-PIN-{int(time.time())}"; out = {}
    host = W.BASE.split("://")[1].split("/")[0].split(":")[0]
    try:
        with sync_playwright() as pw:
            br = pw.chromium.launch()
            c = br.new_context(viewport={"width": 932, "height": 665})
            c.add_cookies([{"name": "dcp1_session", "value": W.mint(uid), "domain": host, "path": "/"}])
            c.add_init_script("localStorage.setItem('dcp1_user', JSON.stringify({UserID:'%s',UserType:'Student',Name:'WB Test',UiPreference:'next'}))" % uid)
            pg = c.new_page(); errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
            def load():
                pg.goto(W.BASE + "/whiteboard.html", wait_until="networkidle"); pg.wait_for_function("typeof ready !== 'undefined' && ready === true", timeout=60000)
            load()
            pg.fill("#name", "Ranyn Meeting - 05 Dec 2026")
            out["name_fits"] = pg.evaluate("(()=>{const n=document.getElementById('name');return [n.scrollWidth,n.clientWidth,n.clientWidth>=160]})()")
            out["btn_text"] = pg.evaluate("['bBoards','bShare','bSave'].concat(document.getElementById('bReport').offsetParent ? ['bReport'] : []).map(i=>document.getElementById(i).innerText.trim())")
            out["scrollbars"] = pg.evaluate("['tools','pages','props'].map(i=>getComputedStyle(document.getElementById(i)).scrollbarWidth)")
            out["tools_scroll"] = pg.evaluate("(()=>{const t=document.getElementById('tools');return [t.scrollWidth,t.clientWidth]})()")
            out["table_in_bar"] = pg.locator('#tools [data-gi]').evaluate_all("els => els.map(e=>e.title)")
            # unpin table
            pg.click("#bPinTools")
            lab = pg.locator("#flyPin label", has_text="Table")
            lab.locator("input").uncheck(); pg.wait_for_timeout(200)
            def table_in_bar(): return pg.evaluate("[...document.querySelectorAll('#tools [data-gi]')].some(b=>/Table/.test(b.title))")
            out["after_unpin"] = table_in_bar()
            out["more_has_table"] = pg.evaluate("!!document.querySelector('#flyMore [data-t=\"table\"]')")
            pg.reload(wait_until="networkidle"); pg.wait_for_function("typeof ready !== 'undefined' && ready === true", timeout=60000)
            out["after_reload"] = table_in_bar()
            out["more_after_reload"] = pg.evaluate("!!document.querySelector('#flyMore [data-t=\"table\"]')")
            pg.click("#bMoreTools"); out["more_open"] = pg.locator("#flyMore.open").count()
            pg.click("#flyMore [data-t=table]"); out["tool_after_more"] = pg.evaluate("tool")
            pg.click("#bPinTools"); pg.click("#flyPin button.pinr"); pg.wait_for_timeout(200)
            out["after_reset"] = table_in_bar()
            out["more_hidden_after_reset"] = pg.evaluate("document.getElementById('bMoreTools').hidden")
            out["errors"] = errors[:3]
            br.close()
    finally:
        try: W.USERS = {"A": uid}; W.cleanup()
        except Exception as e: print("cleanup problem", e)
    print(out)
    assert out["name_fits"][0] <= out["name_fits"][1] and out["name_fits"][2], out
    assert all(t == "" for t in out["btn_text"]), out
    assert all(s == "none" for s in out["scrollbars"]), out
    assert not out["after_unpin"] and out["more_has_table"] and not out["after_reload"] and out["more_after_reload"], out
    assert out["more_open"] == 1 and out["tool_after_more"] == "table", out
    assert out["after_reset"] and out["more_hidden_after_reset"] and not out["errors"], out
    print("JOURNEY OK")
main()
