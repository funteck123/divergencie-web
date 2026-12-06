"""Owner, 6 Dec 2026: a very quiet scroll indicator. Invisible at rest, a thin thumb fades in while the page or a scroll container moves, proportional and in place, gone about a second after, and it never changes the page width.
Run (lead builds first): python3 ui2/testing/e2e/scroll_indicator_journey.py"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session

READ = """() => { const t = document.querySelector('.u2-scrollind'); if (!t) return null; const cs = getComputedStyle(t), r = t.getBoundingClientRect();
  return {op: Math.round(parseFloat(cs.opacity) * 100) / 100, h: Math.round(r.height), top: Math.round(r.top), right: Math.round(innerWidth - r.right), w: Math.round(r.width), pe: cs.pointerEvents, cw: document.documentElement.clientWidth, sw: document.documentElement.scrollWidth} }"""

def main():
    out = {}
    stu = {"UserID": "STU-1", "UserType": "Student", "Name": "Sam", "UiPreference": "next"}
    def h(m, p, b, st):
        if p.startswith("/api/mcq/library"): return 200, {}
        if p.startswith("/api/mcq/subject-meta"): return 200, {}
        if p.startswith("/api/mcq/paper-titles"): return 200, {"titles": {}, "subjects": {}}
        if p.startswith("/api/mcq/yearly-library"): return 200, {}
        return 200, {}
    with Session(user=stu, state={}, width=1100, height=700) as s:
        pg = s.page; s.on(r"^/api/mcq", h); s.goto("/v2/question-solver"); pg.wait_for_timeout(600)
        pg.evaluate("""() => { const d = document.createElement('div'); d.id = 'tall'; d.style.cssText = 'height:3200px;background:transparent'; document.getElementById('u2-main').appendChild(d);
          const b = document.createElement('div'); b.id = 'box'; b.style.cssText = 'height:300px;width:400px;overflow:auto;position:relative'; b.innerHTML = '<div style="height:1200px"></div>'; document.getElementById('u2-main').prepend(b); }""")
        pg.wait_for_timeout(200)
        out["rest"] = pg.evaluate(READ); cw0 = out["rest"]["cw"]; sw0 = out["rest"]["sw"]
        pg.mouse.move(900, 400); pg.mouse.wheel(0, 500); pg.wait_for_timeout(300)
        out["during"] = pg.evaluate(READ)
        vh = 700; total = pg.evaluate("document.documentElement.scrollHeight"); st = pg.evaluate("window.scrollY")
        exp_h = max(28, round(vh / total * vh)); exp_top = round(st / (total - vh) * (vh - exp_h))
        out["expected"] = [exp_h, exp_top, total, st]
        pg.screenshot(path="snapshots/v2-scroll-indicator.png")
        pg.wait_for_timeout(1500)
        out["after"] = pg.evaluate(READ)
        # an inner scroller
        pg.evaluate("document.getElementById('box').scrollTop = 400"); pg.wait_for_timeout(300)
        out["inner"] = pg.evaluate(READ); out["inner_box"] = pg.evaluate("(() => { const r = document.getElementById('box').getBoundingClientRect(); return [Math.round(r.top), Math.round(r.right), Math.round(r.height)] })()")
        pg.wait_for_timeout(1500); out["inner_after"] = pg.evaluate(READ)
        # a page that fits shows nothing
        pg.evaluate("document.getElementById('tall').remove(); window.scrollTo(0, 0)"); pg.wait_for_timeout(200)
        pg.evaluate("window.dispatchEvent(new Event('resize')); document.dispatchEvent(new Event('scroll'))")
        out["errors"] = s.errors[:3]
    for k, v in out.items(): print(k, v)
    r, d, a = out["rest"], out["during"], out["after"]
    assert r["op"] == 0 and r["pe"] == "none" and r["w"] == 3, out
    assert d["op"] > 0.2 and d["cw"] == cw0 and d["sw"] == sw0, out   # visible, and the page width did not change
    assert abs(d["h"] - out["expected"][0]) <= 2 and abs(d["top"] - out["expected"][1]) <= 3 and d["right"] in (4, 5, 6), out   # proportional and in place, 4 px from the edge
    assert a["op"] == 0 and a["cw"] == cw0, out
    assert out["inner"]["op"] > 0.2 and abs(out["inner"]["h"] - round(300 / 1200 * 300)) <= 2 and abs(out["inner"]["top"] - (out["inner_box"][0] + round(400 / 900 * (300 - 75)))) <= 3, out
    assert out["inner_after"]["op"] == 0 and not out["errors"], out
    print("JOURNEY OK")
main()
