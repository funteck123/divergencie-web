"""TKT-0461: My Info in named blocks, no value running into the next one; a ticket raised while impersonating says so. Fake data only."""
import os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session

SHOTS = os.environ.get("U2_SHOTS")
STUDENT = {"UserID": "STU-9001", "UserType": "Student", "Name": "Test Student With A Long Name", "UiPreference": "next", "Status": "Active", "Course": "AS Level", "Batch": "B8", "Timezone": "Asia/Kolkata",
           "Currency": "INR", "WhatsAppNumber": "+919999999999", "ParentWhatsAppNumber": "9999999999", "Email": "averyveryveryverylongaddress1234@exampleexample.com", "School": "", "Location": "India",
           "TimesheetURL": "https://example.com/t", "ProgressTrackerURL": "https://example.com/p"}

def info(width, touch):
    with Session(user=STUDENT, width=width, touch=touch) as s:
        s.on(r"^/api/me", lambda m, p, b, st: (200, {"user": STUDENT, "enrollments": [], "services": [], "guides": [], "scheduleItems": []}))
        s.on(r"^/api/resource-toggles", lambda m, p, b, st: (200, {"toggles": {}}))
        s.goto("/v2/student")
        pg = s.page
        pg.get_by_role("heading", name="My Info").wait_for(timeout=180000)
        names = [n.title() for n in pg.locator(".u2-info__name").all_inner_texts()]  # TKT-0501: the names are shown in capitals by CSS
        spill = pg.evaluate("""() => [...document.querySelectorAll('.u2-info dd, .u2-info dt')].filter(e => { const g = e.closest('.u2-info__group').getBoundingClientRect(), r = e.getBoundingClientRect(); return e.scrollWidth > e.clientWidth + 1 || r.right > g.right + 1 }).length""")
        if SHOTS: pg.screenshot(path=f"{SHOTS}/my_info_{width}.png")
        return {"blocks": names, "values": pg.locator(".u2-info dd").count(), "spilling": spill, "hscroll": s.hscroll(), "errors": s.errors[:3]}

def sender():
    ticket = {"TicketID": "TKT-1", "SenderUserID": "MGT-0001", "ImpersonatedUserID": "STU-9001", "Title": "Panel is crowded", "Category": "IT", "Message": "", "CreatedAt": "2026-11-30T12:00:00Z"}
    with Session() as s:
        s.on(r"^/api/users", lambda m, p, b, st: (200, {"users": [STUDENT, {"UserID": "MGT-0001", "UserType": "Management", "Name": "Test Admin"}]}))
        s.on(r"^/api/tickets", lambda m, p, b, st: (200, {"tickets": [ticket]}))
        s.goto("/v2/management/tickets")
        s.page.get_by_role("button", name="Panel is crowded").wait_for(timeout=180000)
        if SHOTS: s.page.screenshot(path=f"{SHOTS}/sender.png")
        return {"says": s.page.get_by_text(re.compile("Test Admin.*impersonating Test Student")).count(), "errors": s.errors[:3]}

if __name__ == "__main__":
    bad = []
    for width, touch in [(1280, False), (390, True)]:
        o = info(width, touch); print(width, o)
        if o["blocks"] != ["Account", "Study", "Contact", "Region", "Links"] or o["spilling"] or o["hscroll"] or o["errors"] or o["values"] != 15: bad.append(width)
    o = sender(); print("sender", o)
    if o["says"] < 1 or o["errors"]: bad.append("sender")
    print("PASS" if not bad else f"FAIL {bad}")
    sys.exit(1 if bad else 0)
