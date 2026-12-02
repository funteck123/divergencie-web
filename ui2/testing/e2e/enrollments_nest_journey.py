"""TKT-0458: one person's enrollments show as one closed line that opens. Fake data only."""
import os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session, set_group, read_group, has_level

SHOTS = os.environ.get("U2_SHOTS")
USERS = [{"UserID": "STU-1", "UserType": "Student", "Name": "Rita Many"}, {"UserID": "STU-2", "UserType": "Student", "Name": "Omar One"}]
SERVICES = [{"ServiceID": f"SVC-{i}", "Name": f"Cambridge AS Level 97{i:02d} Subject {i}", "Type": "Course", "Group": ["Student"],
             "OptionalComponents": [{"ComponentID": f"C{i}", "Batches": [{"BatchID": f"B{i}", "BatchName": "B8", "Rates": []}]}]} for i in range(1, 6)]
ENR = [{"EnrolmentID": f"ENR-{i}", "UserID": "STU-1", "ServiceID": f"SVC-{i}", "BatchID": f"B{i}", "StartDate": "2026-10-01"} for i in range(1, 6)]
ENR.append({"EnrolmentID": "ENR-9", "UserID": "STU-2", "ServiceID": "SVC-1", "BatchID": "B1"})

def run(width, touch, group):
    out = {}
    with Session(width=width, touch=touch) as s:
        s.on(r"^/api/users", lambda m, p, b, st: (200, {"users": USERS}))
        s.on(r"^/api/services", lambda m, p, b, st: (200, {"services": SERVICES}))
        s.on(r"^/api/enrollments", lambda m, p, b, st: (200, {"enrollments": ENR}))
        s.goto("/v2/management/enrollments")
        pg = s.page
        pg.get_by_role("button", name=re.compile("^Enroll a Student")).wait_for(timeout=60000)
        if group:
            set_group(pg, value=group)
            if group != "person":
                pg.get_by_role("button", name=re.compile("^▶?\\s*Batch: B8")).click()
        edits = lambda: pg.get_by_role("button", name="Edit", exact=True).count()
        line = pg.get_by_role("button", name=re.compile("Rita Many"))
        if group == "person":
            pg.get_by_role("button", name=re.compile("Person: Rita Many")).click()
            out["edit_buttons"] = edits()
        else:
            line.wait_for()
            out["closed_expanded"] = line.get_attribute("aria-expanded")
            out["edit_buttons_closed"] = edits()  # only the person with one enrollment
            out["says_5"] = pg.get_by_text("5 services").count()
            if SHOTS: pg.screenshot(path=f"{SHOTS}/nest_closed_{width}.png", full_page=True)
            line.click()
            out["open_expanded"] = line.get_attribute("aria-expanded")
            out["edit_buttons_open"] = edits()
            if SHOTS: pg.screenshot(path=f"{SHOTS}/nest_open_{width}.png", full_page=True)
            line.click()
            out["edit_buttons_reclosed"] = edits()
        out["hscroll"] = s.hscroll()
        out["errors"] = s.errors[:3]
    return out

if __name__ == "__main__":
    bad = []
    for width, touch, group in [(1280, False, None), (1280, False, "batch"), (390, True, None), (390, True, "batch"), (1280, False, "person")]:
        o = run(width, touch, group)
        print(width, group or "no grouping", o)
        if group == "person":
            ok = o["edit_buttons"] == 5
        else:
            ok = (o["closed_expanded"], o["edit_buttons_closed"], o["says_5"], o["open_expanded"], o["edit_buttons_open"], o["edit_buttons_reclosed"]) == ("false", 1, 1, "true", 6, 1)
        if not ok or o["hscroll"] or o["errors"]: bad.append((width, group))
    print("PASS" if not bad else f"FAIL {bad}")
    sys.exit(1 if bad else 0)
