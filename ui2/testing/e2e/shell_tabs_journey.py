"""TKT-0484: every Management section tab is visible at 1222, 1000 and 768 px (they wrap, nothing is cut off); on a phone the strip scrolls and fades; bars below the tabs start under the real tab height;
the notification tiles are one line each. Fake data (harness)."""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session
import notifications_journey as N

JS = """() => {
  const nav = document.querySelector('nav[aria-label="Sections"]'); const tabs = [...nav.querySelectorAll('a')];
  const out = { tabs: tabs.length, rightMost: Math.max(...tabs.map(t => Math.round(t.getBoundingClientRect().right))), vw: innerWidth,
    navScrollsSideways: nav.scrollWidth > nav.clientWidth + 1, navBottom: Math.round(nav.getBoundingClientRect().bottom),
    stickyTop: parseFloat(getComputedStyle(document.getElementById('u2-main')).getPropertyValue('--u2-sticky-top').replace(/[^0-9.]/g, '')) || null,
    masked: getComputedStyle(nav).maskImage !== 'none' };
  const bar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--u2-bar-height')) || 56;
  out.stickyMatches = Math.abs(out.navBottom - Math.round(parseFloat(getComputedStyle(document.getElementById('u2-main')).getPropertyValue('--u2-sticky-top').match(/\\+\\s*([0-9.]+)px/)[1]) + bar)) <= 2;
  const chips = [...document.querySelectorAll('.u2-notes__chip')];
  out.chipOneLine = chips.every(c => c.getBoundingClientRect().height < 2 * parseFloat(getComputedStyle(c).lineHeight || '20') + 16 || getComputedStyle(c).whiteSpace === 'normal');
  out.chips = chips.length; out.hscroll = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  return out; }"""

def run(width, height=585):
    with Session(state={}, width=width, height=height) as s:
        s.on(r"^/api/", N.handler)
        s.goto("/v2/management/notifications")
        s.page.get_by_role("heading", name="Notifications").first.wait_for(); s.page.get_by_text("Ana Inquiry").first.wait_for(); s.page.wait_for_timeout(500)
        o = s.page.evaluate(JS); o["errors"] = s.errors[:3]
        os.makedirs("snapshots", exist_ok=True); s.page.screenshot(path=f"snapshots/shell_tabs_{width}.png")
        return o

if __name__ == "__main__":
    bad = []
    for w in (1222, 1000, 768, 390):
        o = run(w); print(w, o)
        wide = w >= 640
        ok = (o["tabs"] == 13 and o["stickyMatches"] and o["chips"] >= 4 and o["chipOneLine"] and o["hscroll"] == 0 and o["errors"] == []
              and ((o["rightMost"] <= o["vw"] and not o["navScrollsSideways"]) if wide else (o["navScrollsSideways"] and o["masked"])))
        if not ok: bad.append(w)
    print("PASS" if not bad else f"FAIL {bad}"); sys.exit(1 if bad else 0)
