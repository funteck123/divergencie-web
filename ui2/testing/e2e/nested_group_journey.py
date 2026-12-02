"""TKT-0480 / TKT-0481: reschedule requests grouped by account type, then by person; Make default keeps both levels; agenda columns line up; slot form is compact. Fake data."""
import os, re, sys, datetime
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session, set_group, read_group, has_level, _group_panel

SHOTS = os.environ.get("U2_SHOTS")
ADMIN = {"UserID": "MGT-1", "UserType": "Management", "Name": "Admin", "UiPreference": "next"}
TOMORROW = (datetime.date.today() + datetime.timedelta(days=1)).isoformat()
SLOTS = [{"ScheduleID": f"S{i}", "ServiceID": "SVC-1", "OccuranceID": f"O{i}", "ServiceName": n, "Date": TOMORROW, "Time": f"1{i}:00", "Duration": 1, "Facilitator": f, "Timezone": "Asia/Kolkata", "ServiceGroup": "Student"}
         for i, (n, f) in enumerate([("Cambridge AS Level 9701 Chemistry", "Mohammad Shahid Akhtar"), ("IGCSE Physics", "Hanim Mir")])]
REQS = [{"RescheduleRequestID": f"R{i}", "ScheduleItemID": "S0", "RequestedBy": w, "RequesterName": n, "RequesterType": t, "RequestedDate": TOMORROW, "RequestedTime": "18:00", "Status": "Pending", "Slot": SLOTS[0]}
        for i, (w, n, t) in enumerate([("TCH-1", "Khadija", "Teacher"), ("STU-1", "Manya", "Student"), ("STU-1", "Manya", "Student"), ("STU-2", "Zed", "Student")])]

def run(width, touch):
    out = {}
    with Session(user=ADMIN, width=width, touch=touch) as s:
        s.on(r"^/api/schedule/reschedule-requests", lambda m, p, b, st: (200, {"rescheduleRequests": REQS}))
        s.on(r"^/api/schedule", lambda m, p, b, st: (200, {"scheduleItems": SLOTS, "openPoolSlotIds": []}))
        s.on(r"^/api/enrollments", lambda m, p, b, st: (200, {"enrollments": [{"UserID": "STU-1", "ServiceID": "SVC-1", "StartDate": "2020-01-01"}]}))
        s.on(r"^/api/", lambda m, p, b, st: (200, {"services": [], "enrollments": [], "attendanceItems": []}))
        pg = s.page
        s.goto("/v2/management/schedule")
        box = pg.locator("section.u2-box", has=pg.get_by_role("heading", name=re.compile("Pending Reschedule")))
        box.wait_for(timeout=180000)
        set_group(s.page, box, label="Account type")
        set_group(s.page, box, label="Requested by", level=2)
        out["third_offered"] = has_level(s.page, box, 3) == 1
        top = lambda: box.locator('.u2-group__head[data-level="0"]').all_inner_texts()
        out["level1"] = [t.replace("▶", "").strip() for t in top()]
        box.get_by_role("button", name=re.compile("Account type: Student")).click()
        out["level2"] = [t.replace("▶", "").strip() for t in box.locator('.u2-group__head[data-level="1"]').all_inner_texts()]
        box.get_by_role("button", name=re.compile("Requested by: Manya")).click()
        out["leaf_rows"] = box.get_by_role("button", name="Approve").count()
        panel = _group_panel(s.page, box); panel.get_by_role("button", name="Make default").click(); pg.keyboard.press("Escape"); panel.wait_for(state="hidden")
        if SHOTS: box.screenshot(path=f"{SHOTS}/nested_{width}.png")
        pg.reload(); box.wait_for(timeout=60000); pg.wait_for_timeout(800)
        out["default_kept"] = (read_group(s.page, box), read_group(s.page, box, 2))
        out["no_long_text"] = pg.get_by_text("Open pool: any Trial").count() == 0
        rows = pg.locator(".u2-agenda__row")
        rows.first.wait_for()
        lefts = [[rows.nth(i).locator(":scope > *").nth(k).bounding_box()["x"] for k in (2, 3, 4)] for i in range(2)]
        out["agenda_aligned"] = width < 800 or all(abs(a - b) < 1 for a, b in zip(*lefts))
        if SHOTS: pg.screenshot(path=f"{SHOTS}/schedule_{width}.png", full_page=True)
        out["hscroll"] = s.hscroll(); out["errors"] = s.errors[:3]
    return out

if __name__ == "__main__":
    bad = []
    for width, touch in [(1282, False), (390, True)]:
        o = run(width, touch); print(width, o)
        ok = (o["third_offered"] and len(o["level1"]) == 2 and any("Student" in x and "(3)" in x for x in o["level1"]) and any("Manya (2)" in " ".join(x.split()) for x in o["level2"]) and o["leaf_rows"] == 2
              and o["default_kept"] == ("type", "by") and o["no_long_text"] and o["agenda_aligned"] and not o["hscroll"] and not o["errors"])
        if not ok: bad.append(width)
    print("PASS" if not bad else f"FAIL {bad}")
    sys.exit(1 if bad else 0)
