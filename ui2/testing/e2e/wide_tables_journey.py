"""TKT-0564: in a window too narrow for the Accounts table, a sideways scrollbar is drawn inside the window, ID and name stay put, and the last column can be reached.
A window wide enough draws no bar. All data is fake (harness). Run: python3 ui2/testing/e2e/wide_tables_journey.py"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session
import accounts_journey as A

JS = """() => { const b = document.querySelector('.u2-table__wrap'), r = b.getBoundingClientRect(), row = b.querySelector('tbody tr[data-row-id], tbody tr:not(.u2-table__spacer)');
  const x = i => Math.round(row.children[i].getBoundingClientRect().left - r.left), last = b.querySelector('thead th:last-child').getBoundingClientRect();
  return { wide: b.dataset.wide === '1', bar: b.offsetHeight - b.clientHeight - 2, bottom_in_window: r.bottom <= innerHeight + 1, side_bar: b.offsetWidth - b.clientWidth - 2,
    id_x: x(1), name_x: x(2), on_top: [...b.querySelectorAll('thead th, tbody tr[data-row-id] td, tbody tr:not(.u2-table__spacer) td')].filter(c => c.cellIndex < 3).slice(0, 9).every(c => { const k = c.getBoundingClientRect(), hit = document.elementFromPoint(k.left + k.width / 2, k.top + k.height / 2); return !hit || c.contains(hit) }), last_reachable: last.right <= r.right + 1, page: document.documentElement.scrollWidth - document.documentElement.clientWidth } }"""

def main():
    out = {}
    with Session(state={"users": A.mk_users()}, scrollbars=True) as s:
        s.on(r"^/api/users", A.users_handler)
        s.goto("/v2/management/accounts"); p = s.page; p.get_by_role("table").wait_for(timeout=60000)
        p.set_viewport_size({"width": 1700, "height": 864}); p.wait_for_timeout(500); out["big"] = p.evaluate(JS)
        p.set_viewport_size({"width": 1026, "height": 732}); p.wait_for_timeout(500); out["narrow"] = p.evaluate(JS)
        p.screenshot(path="snapshots/tkt0564-narrow.png")
        p.evaluate("document.querySelector('.u2-table__wrap').scrollLeft = 9999"); p.wait_for_timeout(300); out["scrolled"] = p.evaluate(JS)
        p.screenshot(path="snapshots/tkt0564-narrow-scrolled.png")
        p.set_viewport_size({"width": 1700, "height": 864}); p.wait_for_timeout(500); out["big_again"] = p.evaluate(JS)
        out["errors"] = s.errors[:3]
    for k, v in out.items(): print(k, v)
    b, n, c, a = out["big"], out["narrow"], out["scrolled"], out["big_again"]
    assert not b["wide"] and b["bar"] == 0 and not a["wide"] and a["bar"] == 0, "no bar when the table fits"
    assert n["wide"] and n["bar"] >= 6 and n["side_bar"] == 0 and n["bottom_in_window"] and not n["last_reachable"], n
    assert c["on_top"] and c["id_x"] == n["id_x"] and c["name_x"] == n["name_x"] and c["last_reachable"] and c["page"] <= 0, c
    assert not out["errors"], out["errors"]
    print("JOURNEY OK")

if __name__ == "__main__":
    main()
