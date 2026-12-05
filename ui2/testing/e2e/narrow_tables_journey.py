"""TKT-0527: a narrower screen keeps every value. Services (tree) and Enrollments (table) show the same values in a row at 1280, 949, 768 and 390 px,
and nothing scrolls sideways at the page level. A value counts when its cell is drawn (not display:none). All data is fake (harness)."""
import os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session
import accounts_journey as A, services_journey as SV

ENR = [{"EnrolmentID": "E1", "UserID": "STU-1000", "ServiceID": "SVC-1", "BatchID": "B1", "RateID": "R1", "Currency": "INR", "StartDate": "2026-01-10", "EndDate": ""}]

# the values of the first service row: each direct cell of the line that is drawn and has text
SERVICE_JS = """() => { const line = document.querySelector('.u2-tree__service .u2-svcline'); if (!line) return null;
  const drawn = [...line.children].filter(c => c.getClientRects().length > 0 && c.querySelector('button') === null && (c.innerText || '').trim() !== '');
  return { n: drawn.length, texts: drawn.map(c => c.innerText.trim().replace(/\\s+/g, ' ')), hidden: [...line.children].filter(c => getComputedStyle(c).display === 'none' && (c.innerText || c.textContent || '').trim() !== '').length,
    page: document.documentElement.scrollWidth - document.documentElement.clientWidth }; }"""
# the values of the first enrollment row: table cells, or the card's text lines on a phone, found in the page text
ENROLL_JS = """() => { const t = document.querySelector('.u2-table, .u2-cards'); if (!t) return null;
  const row = t.querySelector('tbody tr[data-row-id], .u2-cards__item'); if (!row) return null;
  const text = row.innerText.replace(/\\s+/g, ' ');
  return { text, page: document.documentElement.scrollWidth - document.documentElement.clientWidth }; }"""

def run(width):
    out = {}
    with Session(state={"users": A.mk_users(), "services": SV.mk_services(), "enrollments": ENR}, width=width, height=900) as s:
        s.on(r"^/api/users", lambda m, p, b, st: (200, {"users": st["users"]}) if m == "GET" else None)
        s.on(r"^/api/services", lambda m, p, b, st: (200, {"services": st["services"]}) if m == "GET" else None)
        s.on(r"^/api/enrollments", lambda m, p, b, st: (200, {"enrollments": st["enrollments"]}) if m == "GET" else None)
        pg = s.page
        s.goto("/v2/management/services")
        pg.get_by_role("tab", name=re.compile("^Student")).wait_for(timeout=60000)
        for _ in range(4):  # open the type nodes of the tree until a service line shows
            if pg.locator(".u2-tree__service").count(): break
            tg = pg.locator(".u2-tree__node > .u2-tree__toggle[aria-expanded=false]")
            if tg.count(): tg.first.click(); pg.wait_for_timeout(200)
        pg.locator(".u2-tree__service").first.wait_for(timeout=30000)
        out["services"] = pg.evaluate(SERVICE_JS)
        os.makedirs("snapshots", exist_ok=True)
        pg.screenshot(path=f"snapshots/v2-narrow-services-{width}.png")
        s.goto("/v2/management/enrollments")
        pg.locator(".u2-table, .u2-cards").first.wait_for(timeout=60000)
        out["enroll"] = pg.evaluate(ENROLL_JS)
        pg.screenshot(path=f"snapshots/v2-narrow-enrollments-{width}.png")
        out["errors"] = s.errors[:3]
    return out

def main():
    res = {w: run(w) for w in (1280, 949, 768, 390)}
    for w, o in res.items(): print(w, o)
    base = res[1280]
    bad = []
    for w, o in res.items():
        sv = o["services"]
        if not sv or sv["n"] != base["services"]["n"] or sv["texts"] != base["services"]["texts"] or sv["hidden"]: bad.append((w, "services values"))
        if sv and sv["page"] > 0: bad.append((w, "services page scrolls sideways"))
        for word in ("Zara Malik", "Cambridge IGCSE 0625 Physics", "INR 5000", "10/01/2026"):
            if not o["enroll"] or word not in o["enroll"]["text"]: bad.append((w, f"enrollments value {word}"))
        if o["enroll"] and o["enroll"]["page"] > 0: bad.append((w, "enrollments page scrolls sideways"))
        if o["errors"]: bad.append((w, "errors"))
    print("PASS" if not bad else f"FAIL {bad}")
    sys.exit(1 if bad else 0)

if __name__ == "__main__":
    main()
