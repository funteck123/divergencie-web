"""TKT-0548: Ctrl+Shift+V pastes the clipboard as plain text, never a link card; Ctrl+V keeps making a card. Disposable test user, cleaned at the end.
Run: python3 ui2/testing/e2e/whiteboard_paste_journey.py"""
import os, subprocess, sys, time
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
import whiteboard_journey as W

URL = "https://classroom.google.com/c/NDg0NDQ2MzQ5N/a/XYZ"
CSV = "a,b,c\n1,2,3\n4,5,6"

def main():
    uid = f"ZZ-WB-PASTE-{int(time.time())}"; out = {}; fails = []
    host = W.BASE.split("://")[1].split("/")[0].split(":")[0]
    def check(name, ok, info=""):
        out[name] = "ok" if ok else f"FAIL {info}"; print(name, out[name], flush=True)
        if not ok: fails.append(name)
    try:
        with sync_playwright() as pw:
            br = pw.chromium.launch()
            c = br.new_context(viewport={"width": 1280, "height": 800}, permissions=["clipboard-read", "clipboard-write"])
            c.add_cookies([{"name": "dcp1_session", "value": W.mint(uid), "domain": host, "path": "/"}])
            c.add_init_script("localStorage.setItem('dcp1_user', JSON.stringify({UserID:'%s',UserType:'Student',Name:'WB Test',UiPreference:'next'}))" % uid)
            pg = c.new_page(); errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.goto(W.BASE + "/whiteboard.html", wait_until="load", timeout=120000); pg.wait_for_function("typeof ready !== 'undefined' && ready === true", timeout=60000)
            ev = pg.evaluate
            ev("window.__pastes = 0; document.addEventListener('paste', () => { window.__pastes++ }, true)")
            kinds = lambda: ev("objs.map(o => o.t)")
            last = lambda: ev("(() => { const o = objs[objs.length - 1]; return [o.t, o.s || o.url || ''] })()")
            def clip(t): ev("t => navigator.clipboard.writeText(t)", t)
            def key(k): pg.locator("#cv").focus(); pg.keyboard.press(k); pg.wait_for_timeout(700)
            # 1. plain paste of a link
            clip(URL); n0 = len(kinds()); key("Control+Shift+V")
            check("shift_paste_one_object", len(kinds()) == n0 + 1, kinds())
            check("shift_paste_is_text_with_url", last() == ["text", URL], last())
            check("shift_paste_no_card", "link" not in kinds(), kinds())
            out["paste_events_after_ctrl_shift_v"] = ev("window.__pastes")
            # 2. normal paste still makes a card (after the one second wish has lapsed)
            pg.wait_for_timeout(600); n1 = len(kinds()); key("Control+V")
            check("ctrl_v_still_makes_card", len(kinds()) == n1 + 1 and last() == ["link", URL], last())
            # 3. other text: a table-like text stays one text object with Ctrl+Shift+V, becomes a table with Ctrl+V
            clip(CSV); key("Control+Shift+V")
            check("csv_plain_stays_text", last() == ["text", CSV], last())
            pg.wait_for_timeout(600); key("Control+V")
            check("csv_ctrl_v_still_table", last()[0] == "table", last())
            # 4. a browser that sends no paste event for the shortcut: the clipboard is read instead (the paste event is held back here)
            ev("window.__hold = e => { e.stopImmediatePropagation(); e.preventDefault() }; window.addEventListener('paste', window.__hold, true)")
            clip(URL); n2 = len(kinds()); key("Control+Shift+V")
            check("fallback_reads_clipboard_once", len(kinds()) == n2 + 1 and last() == ["text", URL], [len(kinds()) - n2, last()])
            ev("window.removeEventListener('paste', window.__hold, true)")
            # 5. while typing in a text box the shortcut pastes into the box, no new object
            ev("(() => { const o = objs.filter(o => o.t === 'text')[0]; sel = [o.id]; startEdit(o) })()"); pg.wait_for_timeout(300)
            n3 = len(kinds()); clip("typed here"); pg.keyboard.press("Control+Shift+V"); pg.wait_for_timeout(700)
            inside = ev("document.getElementById('ed').innerText")
            check("in_text_box_pastes_inside", "typed here" in inside and len(kinds()) == n3, [inside[:80], len(kinds()) - n3])
            pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
            # 6. listed in the shortcuts help and the right-click menu
            ev("openHelp()"); help_text = pg.locator("#mbox").inner_text()
            check("help_lists_shortcut", "Paste as plain text" in help_text and "Ctrl+Shift+V" in help_text)
            ev("closeModal()"); ev("sel = []; ctxMenu(400, 400)")
            menu = pg.locator("#menuCtx").inner_text()
            check("context_menu_has_it", "Paste as plain text" in menu and "Ctrl+Shift+V" in menu, menu)
            check("no_page_errors", not errors, errors[:2])
            br.close()
    finally:
        code = "import { wipeUserForTests } from './lib/whiteboard/wbStore.js'; console.log(await wipeUserForTests(process.argv[1]))"
        print("cleanup", subprocess.check_output(["node", "--env-file=" + os.path.join(W.ROOT, ".env.local"), "--input-type=module", "-e", code, uid], cwd=W.ROOT, stderr=subprocess.DEVNULL, text=True).strip())
    for k, v in out.items(): print(k, v)
    total = len([v for v in out.values() if v == "ok" or str(v).startswith("FAIL")])
    print(f"{total - len(fails)} of {total} checks passed")
    assert not fails, fails

if __name__ == "__main__":
    main()
