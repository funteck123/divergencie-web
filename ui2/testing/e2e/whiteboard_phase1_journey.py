"""TKT-0535 phase 1: Microsoft-style keys and settings added to the DC Whiteboard (nothing replaced). Disposable test user, cleaned at the end.
Run: python3 ui2/testing/e2e/whiteboard_phase1_journey.py"""
import os, sys, time, math
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
import whiteboard_journey as W

def main():
    uid = f"ZZ-WB-P1-{int(time.time())}"; out = {}
    host = W.BASE.split("://")[1].split("/")[0].split(":")[0]
    try:
        with sync_playwright() as pw:
            br = pw.chromium.launch()
            c = br.new_context(viewport={"width": 1280, "height": 800})
            c.add_cookies([{"name": "dcp1_session", "value": W.mint(uid), "domain": host, "path": "/"}])
            c.add_init_script("localStorage.setItem('dcp1_user', JSON.stringify({UserID:'%s',UserType:'Student',Name:'WB Test',UiPreference:'next'}))" % uid)
            pg = c.new_page(); errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.goto(W.BASE + "/whiteboard.html", wait_until="networkidle"); pg.wait_for_function("typeof ready !== 'undefined' && ready === true", timeout=60000)
            box = pg.locator("#cv").bounding_box(); bx, by = box["x"], box["y"]
            def ev(js): return pg.evaluate(js)
            # pens: Alt+W then 1/2/3 (Alt held)
            pg.keyboard.down("Alt"); pg.keyboard.press("w")
            out["altw_tool"] = ev("tool")
            res = []
            for n in "123":
                pg.keyboard.press(n); res.append(ev("[tool, S.color]"))
            pg.keyboard.up("Alt"); out["pens"] = res
            # double arrow toggle
            pg.keyboard.press("Alt+Shift+A"); a1 = ev("[tool, S.ha, S.hb]")
            pg.keyboard.press("Alt+Shift+A"); a2 = ev("[tool, S.ha, S.hb]"); out["double"] = [a1, a2]
            # ruler + straight stroke
            pg.keyboard.press("Alt+r"); out["ruler_on"] = ev("R.on && document.getElementById('ruler').classList.contains('on')")
            pg.evaluate("setTool('pen'); S.ink = false")
            sx, sy = bx + 420 - 200, by + 300 + 20
            pg.mouse.move(sx, sy); pg.mouse.down()
            for i in range(1, 11): pg.mouse.move(sx + i * 40, sy + (60 if i % 2 else 100), steps=2)
            pg.mouse.up(); pg.wait_for_timeout(200)
            ys = ev("(()=>{const o=objs.filter(o=>o.t==='pen').pop();return o?o.p.map(q=>Math.round(q[1])):null})()")
            out["ruled_ys"] = ys
            pg.keyboard.press("Alt+r"); out["ruler_off"] = not ev("R.on")
            # beautify: circle stroke -> shape
            pg.evaluate("setTool('pen'); S.ink = false; sel = []")
            cx, cy, r = bx + 800, by + 400, 80
            pg.mouse.move(cx + r, cy); pg.mouse.down()
            for i in range(1, 41): pg.mouse.move(cx + r * math.cos(i / 40 * 2 * math.pi), cy + r * math.sin(i / 40 * 2 * math.pi))
            pg.mouse.up(); pg.wait_for_timeout(200)
            pg.evaluate("sel = [objs.filter(o => o.t === 'pen').pop().id]; setTool('select'); sel = [objs.filter(o => o.t === 'pen').pop().id]; draw()")
            pg.keyboard.press("Alt+b"); pg.wait_for_timeout(200)
            out["beautify"] = ev("objs.some(o => o.t === 'shape' && o.k === 'ellipse')")
            # unlock all via right-click
            pg.evaluate("objs.length = 0; handleText('Lock me', [200, 200]); objs[0].lock = true; sel = []; draw()")
            pg.mouse.click(bx + 900, by + 150, button="right"); pg.wait_for_timeout(200)
            item = pg.locator("#menuCtx").get_by_text("Unlock all", exact=True)
            out["unlock_item"] = item.count() == 1
            out["menu_keeps"] = pg.locator("#menuCtx").get_by_text("Select all", exact=True).count() == 1
            item.click(); pg.wait_for_timeout(200)
            out["unlocked"] = ev("!objs.some(o => o.lock)")
            # alt text on image
            pg.evaluate("objs.length = 0; place({id: uid(), t: 'img', x: 100, y: 100, w: 120, h: 90, src: 'none.png'}); sel = [objs[0].id]; props(); draw()")
            btn = pg.locator('#props button[title^="Edit alt text"]'); out["alt_btn"] = btn.count() == 1
            btn.click(); pg.wait_for_timeout(200)
            pg.locator("#mbox input[type=text]").fill("A red bike"); pg.locator("#askOk").click(); pg.wait_for_timeout(200)
            out["alt_saved"] = ev("objs[0].alt")
            # ctrl+click multi-select, arrow pan, shift+arrow zoom
            pg.evaluate("objs.length = 0; handleText('One', [300, 300]); handleText('Two', [300, 420]); sel = []; draw(); setTool('select')")
            p1 = pg.evaluate("(()=>{const o=objs[0];return [o.x+5,o.y+5,view.z,view.x,view.y]})()")
            p2 = pg.evaluate("(()=>{const o=objs[1];return [o.x+5,o.y+5]})()")
            def scr(p): return pg.evaluate("(p)=>{const r=cv.getBoundingClientRect();return [r.left+(p[0]-view.x)*view.z, r.top+(p[1]-view.y)*view.z]}", p)
            a = scr(p1); b = scr(p2)
            pg.mouse.click(a[0], a[1]); pg.keyboard.down("Control"); pg.mouse.click(b[0], b[1]); pg.keyboard.up("Control")
            out["ctrl_multi"] = ev("sel.length")
            pg.evaluate("sel = []; draw()"); pg.mouse.click(bx + 1100, by + 700)
            vx = ev("view.x"); pg.keyboard.press("ArrowRight"); out["pan"] = ev("view.x") > vx
            z = ev("view.z"); pg.keyboard.press("Shift+ArrowUp"); out["zoom"] = ev("view.z") > z
            # settings and templates
            pg.evaluate("openSettings()"); pg.check("#setTplNew"); pg.select_option("#setGrid", "lines"); pg.evaluate("closeModal()")
            out["prefs"] = ev("[S.tplNew, S.defGrid]")
            pg.evaluate("persist(false).then(newBoard)"); pg.wait_for_timeout(600)
            out["tpl_open"] = pg.locator("#tplBlank").count() == 1
            out["grid_new"] = ev("S.grid")
            pg.click("#tplBlank"); pg.wait_for_timeout(500)
            out["blank_closed"] = pg.locator("#tplBlank").count() == 0
            pg.evaluate("openSettings()"); pg.click("#setReset"); pg.evaluate("closeModal()")
            out["reset"] = ev("[S.tplNew, S.defGrid]")
            # help + palette list the new keys
            out["cmds"] = ev("['pen1','pen2','pen3','ms-arrow2','ruler','beautify','unlockall','alt'].every(i => CMDS.some(c => c.id === i))")
            pg.keyboard.press("Shift+?"); pg.wait_for_timeout(200)
            h = pg.locator("#mbox").inner_text(); out["help"] = all(w in h for w in ["Ruler", "Pen 1", "Double-headed arrow", "Turn selected pen stroke"])
            out["errors"] = errors[:3]
            br.close()
    finally:
        try: W.USERS = {"A": uid}; W.cleanup()
        except Exception as e: print("cleanup problem", e)
    print(out)
    assert out["altw_tool"] == "pen" and [r[1] for r in out["pens"]] == ["#202124", "#EA4335", "#4285F4"], out
    assert out["double"][0] == ["arrow", "arrow", "arrow"] and out["double"][1][1] == "none", out
    assert out["ruler_on"] and out["ruler_off"] and out["ruled_ys"] and len(set(out["ruled_ys"])) == 1, out
    assert out["beautify"] and out["unlock_item"] and out["menu_keeps"] and out["unlocked"], out
    assert out["alt_btn"] and out["alt_saved"] == "A red bike" and out["ctrl_multi"] == 2 and out["pan"] and out["zoom"], out
    assert out["prefs"] == [True, "lines"] and out["tpl_open"] and out["grid_new"] == "lines" and out["blank_closed"], out
    assert out["reset"] == [False, "dots"] and out["cmds"] and out["help"] and not out["errors"], out
    print("JOURNEY OK")
main()
