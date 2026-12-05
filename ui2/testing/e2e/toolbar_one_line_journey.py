"""TKT-0485 to 0495: at 820 px every Management page keeps Filter and Group by on the same line as its search (one toolbar line), the section tabs are one scrolling line with the open tab in view, and nothing scrolls sideways. Fake data."""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session
import accounts_journey as A, services_journey as SV, schedule_journey as SJ, billing_journey as B, pipeline_journey as PJ

PAGES = ["accounts", "services", "schedule", "enrollments", "billing", "recordings", "tickets", "notifications", "applications", "pipeline"]
JS = """() => {
  const nav = document.querySelector('nav[aria-label="Sections"]'); const tabs = [...nav.querySelectorAll('a')];
  const curEl = nav.querySelector('[aria-current=page]'); const cur = curEl ? curEl.getBoundingClientRect() : null; /* TKT-0520: Tickets is no tab, its page has no open tab */ const nb = nav.getBoundingClientRect();
  const out = { oneLineTabs: new Set(tabs.map(t => Math.round(t.getBoundingClientRect().top))).size === 1, currentInView: !cur || (cur.left >= nb.left - 1 && cur.right <= nb.right + 1), hscroll: document.documentElement.scrollWidth - document.documentElement.clientWidth, apart: [] };
  for (const slot of document.querySelectorAll('.u2-tools-slot')) {
    if (!slot.children.length) continue;
    const bar = slot.parentElement; const kids = [...bar.children].filter(k => k.getBoundingClientRect().height > 0 && !(k.matches('.u2-tools-slot') && !k.children.length));
    const tops = kids.map(k => { const r = k.getBoundingClientRect(); return Math.round(r.top + r.height / 2); });
    if (Math.max(...tops) - Math.min(...tops) > 20) out.apart.push(bar.innerText.replace(/\\n/g, ' | ').slice(0, 90));
  }
  out.slots = [...document.querySelectorAll('.u2-tools-slot')].filter(s => s.children.length).length;
  return out; }"""

def main():
    bad = []
    with Session(state={"users": A.mk_users(), "services": SV.mk_services(), "items": SJ.mk_items(), "att": [], "requests": [], "enrollments": [{"EnrolmentID": "E1", "UserID": "STU-1001", "ServiceID": "SVC-1"}]}, width=820, height=585) as s:
        s.on(r"^/api/users", lambda m, p, b, st: (200, {"users": st["users"]}) if m == "GET" else None)
        s.on(r"^/api/services", lambda m, p, b, st: (200, {"services": st["services"]}) if m == "GET" else None)
        s.on(r"^/api/enrollments", lambda m, p, b, st: (200, {"enrollments": st["enrollments"]}) if m == "GET" else None)
        s.on(r"^/api/(schedule|attendance)", SJ.handler)
        s.state["invoices"] = B.mk_invoices(); s.state["paychecks"] = B.mk_paychecks()
        s.on(r"^/api/(invoices|paychecks|payment-details)", B.handler)
        s.state.update({k: v for k, v in PJ.mk_state().items() if k not in s.state})
        s.on(r"^/api/(leads|schedule/requests|convert|trial-enroll|interview|regforms|register-settings)", PJ.handler)
        for pg in PAGES:
            s.goto(f"/v2/management/{pg}"); s.page.wait_for_timeout(1200)
            o = s.page.evaluate(JS); print(pg, o)
            s.page.screenshot(path=f"snapshots/toolbar_{pg}.png")
            if o["apart"] or not o["oneLineTabs"] or not o["currentInView"] or o["hscroll"] > 0: bad.append(pg)
    print("PASS" if not bad else f"FAIL {bad}"); return 1 if bad else 0
if __name__ == "__main__": sys.exit(main())
