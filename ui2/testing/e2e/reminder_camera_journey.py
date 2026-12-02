"""TKT-0485: Copy reminder in the calendar's session and day dialogs (from the saved template), and the camera works while a dialog is open without closing it. Fake data."""
import os, re, sys, datetime
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session
import nested_group_journey as N

TPL = {"TemplateID": "TPL-1", "Name": "DivBot daily class reminder", "Body": "Hi [student name]!\n\nToday's classes (IST):\n🧪 [time]: [subject] with [teacher]\n⚛️ [time]: [subject] with [teacher]\n\nSee you!"}

def run(width):
    out = {}
    with Session(user=N.ADMIN, width=width) as s:
        s.on(r"^/api/templates", lambda m, p, b, st: (200, {"templates": [TPL]}))
        s.on(r"^/api/schedule/reschedule-requests", lambda m, p, b, st: (200, {"rescheduleRequests": []}))
        s.on(r"^/api/schedule", lambda m, p, b, st: (200, {"scheduleItems": N.SLOTS, "openPoolSlotIds": []}))
        s.on(r"^/api/enrollments", lambda m, p, b, st: (200, {"enrollments": [{"UserID": "STU-1", "ServiceID": "SVC-1", "StartDate": "2020-01-01"}]}))
        s.on(r"^/api/", lambda m, p, b, st: (200, {"services": [], "enrollments": [], "attendanceItems": []}))
        s.goto("/v2/management/schedule")
        pg = s.page
        pg.get_by_role("button", name="Calendar", exact=True).last.click()
        cell = pg.locator(".u2-cal__cell", has=pg.locator(".u2-chip")).first
        cell.wait_for(); cell.scroll_into_view_if_needed()
        cell.click(position={"x": 6, "y": 6})  # the empty corner of a day opens the whole day
        dlg = pg.get_by_role("dialog"); dlg.wait_for()
        btn = dlg.get_by_role("button", name="Copy reminder"); btn.wait_for()
        btn.click(); pg.wait_for_timeout(400)
        clip = pg.evaluate("navigator.clipboard.readText()")
        out["one_line"] = clip.count("with ") == 2 and "Hi everyone!" in clip and "[" not in clip
        # the camera over the open dialog: clickable, and the dialog stays open
        pg.locator(".u2-shotfab").click(timeout=8000)
        out["after_click"] = [pg.locator("[role=dialog]").count(), pg.locator("[role=dialog]").evaluate_all("els => els.map(e => (e.getAttribute('aria-label')||e.textContent.slice(0,25)))")]
        pg.get_by_role("dialog", name=re.compile("Report", re.I)).wait_for(timeout=15000)
        out["both_open"] = pg.locator("[role=dialog]").count() >= 2
        out["errors"] = s.errors[:3]
    return out

if __name__ == "__main__":
    bad = []
    for w in (1280, 390):
        o = run(w); print(w, o)
        if not (o["one_line"] and o["both_open"] and o["errors"] == []): bad.append(w)
    print("PASS" if not bad else f"FAIL {bad}"); sys.exit(1 if bad else 0)
