"""TKT-0526: the mouse wheel scrolls every list that opens inside a side sheet or a dialog (it did nothing there; only dragging the scrollbar worked).
Each instance opens its list, rolls the wheel over it and measures scrollTop before and after. All data is fake (harness)."""
import copy, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session
import accounts_journey as A, services_journey as SV

def many_services(n=70):
    base = SV.mk_services()[0]
    out = []
    for i in range(n):
        s = copy.deepcopy(base)
        s["ServiceID"] = f"SVC-W{i}"; s["Name"] = f"Cambridge IGCSE Subject {i:02d}"
        out.append(s)
    return out

TICKETS = [{"TicketID": f"TKT-{i:04d}", "SenderUserID": "STU-1000", "Title": f"Problem {i}", "Message": f"Problem {i}", "Category": "Bug", "CreatedAt": "2026-12-01T10:00:00Z", "ClosedAt": None, "OnHold": False} for i in range(1, 61)]

def wheel_over(page, locator, dy=300):
    box = locator.bounding_box()
    page.mouse.move(box["x"] + box["width"] / 2, box["y"] + min(box["height"] / 2, 40))
    before = locator.evaluate("e => e.scrollTop")
    page.mouse.wheel(0, dy); page.wait_for_timeout(400)
    return before, locator.evaluate("e => e.scrollTop")

def main():
    out = {}
    svcs = many_services()
    with Session(state={"users": A.mk_users(), "services": svcs, "enrollments": [], "tickets": TICKETS}) as s:
        s.on(r"^/api/users", lambda m, p, b, st: (200, {"users": st["users"]}) if m == "GET" else None)
        s.on(r"^/api/services", lambda m, p, b, st: (200, {"services": st["services"]}) if m == "GET" else None)
        s.on(r"^/api/enrollments", lambda m, p, b, st: (200, {"enrollments": st["enrollments"]}) if m == "GET" else None)
        s.on(r"^/api/tickets", lambda m, p, b, st: (200, {"tickets": st["tickets"]}) if m == "GET" else None)
        s.goto("/v2/management/enrollments")
        pg = s.page
        try: pg.get_by_role("button", name=re.compile("^Enroll a Student")).wait_for(timeout=60000)
        except Exception: print("ERRS", s.errors[:5], pg.inner_text("body")[:300]); raise
        # 1. a Combobox (Service) inside the Enroll sheet
        pg.get_by_role("button", name=re.compile("^Enroll a Student")).click()
        pg.get_by_label("Service", exact=True).first.click()
        lst = pg.locator(".u2-combo__list").first; lst.wait_for()
        out["combobox_in_sheet"] = wheel_over(pg, lst)
        pg.keyboard.press("Escape"); pg.keyboard.press("Escape")
        # 2. the Filter list of a table inside a side sheet (the Management Tickets panel)
        pg.locator("header").first.get_by_role("button", name="Tickets").click()
        panel = pg.get_by_role("dialog", name="Tickets"); panel.wait_for()
        panel.get_by_role("button", name=re.compile("^Filter")).click()
        pg.locator(".u2-tt__panel").first.wait_for()
        pg.locator(".u2-tt__panel summary", has_text="Ticket #").click()
        pg.locator(".u2-tt__values").first.wait_for()
        out["filter_in_sheet"] = wheel_over(pg, pg.locator(".u2-tt__sections").first)
        out["errors"] = s.errors[:3]
    for k, v in out.items(): print(k, v)
    bad = [k for k, v in out.items() if isinstance(v, tuple) and not v[1] > v[0]]
    print("PASS" if not bad and not out["errors"] else f"FAIL {bad}")
    sys.exit(1 if bad or out["errors"] else 0)

if __name__ == "__main__":
    main()
