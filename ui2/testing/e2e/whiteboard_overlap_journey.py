"""TKT-0539 / TKT-0540: at widths 1036, 932, 800, 360 the bottom tool bar, page tabs and zoom controls never overlap; the header has no Report button; the Back button is a bordered pill as tall as Boards.
Same row (centres and bottoms within 2 px) above 700 px; below that tabs and zoom sit on a second row. Disposable test user. Run: python3 ui2/testing/e2e/whiteboard_overlap_journey.py"""
import os, sys, time
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
import whiteboard_journey as W

JS = """() => {
 const q = s => document.querySelector(s), vis = e => { if (!e) return null; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return (cs.display === 'none' || cs.visibility === 'hidden' || r.width === 0) ? null : r };
 const z = q('#zoom'), items = {tools: q('#tools'), pages: q('#pages'), zoom: z, fab: q('#fabReport'), mm: q('#mm')};
 const R = {}; for (const k in items) { const r = vis(items[k]); R[k] = r && [r.left, r.top, r.right, r.bottom].map(Math.round) }
 const hit = (a, b) => a && b && a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
 const names = Object.keys(R), pairs = [];
 for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) if (hit(R[names[i]], R[names[j]])) pairs.push(names[i] + '/' + names[j]);
 const back = q('#back'), boards = q('#bBoards'), rep = q('#bReport');
 return {R, pairs, report_visible: !!vis(rep), back_h: back.getBoundingClientRect().height, boards_h: boards.getBoundingClientRect().height,
   back_border: getComputedStyle(back).borderTopWidth, back_radius: getComputedStyle(back).borderTopLeftRadius, tools_in_view: R.tools && R.tools[0] >= 0 && R.tools[2] <= innerWidth, vw: innerWidth}
}"""

def main():
    uid = f"ZZ-WB-OV-{int(time.time())}"; res = {}
    host = W.BASE.split("://")[1].split("/")[0].split(":")[0]
    try:
        with sync_playwright() as pw:
            br = pw.chromium.launch(); errors = []
            for w, h in ((1280, 800), (1036, 732), (932, 665), (800, 600), (600, 700), (360, 700)):
                c = br.new_context(viewport={"width": w, "height": h})
                c.add_cookies([{"name": "dcp1_session", "value": W.mint(uid), "domain": host, "path": "/"}])
                c.add_init_script("localStorage.setItem('dcp1_user', JSON.stringify({UserID:'%s',UserType:'Student',Name:'WB Test',UiPreference:'next'}))" % uid)
                pg = c.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))
                pg.goto(W.BASE + "/whiteboard.html", wait_until="networkidle"); pg.wait_for_function("typeof ready !== 'undefined' && ready === true", timeout=60000)
                pg.wait_for_timeout(600); pg.evaluate("closeGallery()")  # a returning person lands on the gallery; the bars measured here are the board's
                pg.evaluate("S.map = true; applyMap()")
                for i in range(4): pg.evaluate("CMDS.find(c => c.id === 'newpage').fn()")
                pg.wait_for_timeout(200)
                res[w] = pg.evaluate(JS); c.close()
            br.close(); res["errors"] = errors[:3]
    finally:
        try: W.USERS = {"A": uid}; W.cleanup()
        except Exception as e: print("cleanup problem", e)
    for k, v in res.items(): print(k, v)
    for w in (1280, 1036, 932, 800, 600, 360):
        r = res[w]
        if w > 700:
            t, pgs, z = r['R']['tools'], r['R']['pages'], r['R']['zoom']
            cy = lambda a: (a[1] + a[3]) / 2
            assert abs(cy(t) - cy(pgs)) <= 2 and abs(cy(t) - cy(z)) <= 2, ('centres', w, t, pgs, z)
            assert abs(t[3] - pgs[3]) <= 2 and abs(t[3] - z[3]) <= 2, ('bottoms', w, t, pgs, z)
        assert not r["pairs"], (w, r["pairs"], r["R"])
        assert not r["report_visible"], w
        assert r["back_border"] == "1px" and abs(r["back_h"] - r["boards_h"]) < 1, (w, r)
        assert r["tools_in_view"], (w, r)
    assert not res["errors"], res["errors"]
    print("JOURNEY OK")
main()
