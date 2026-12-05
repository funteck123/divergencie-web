"""TKT-0515, 0517, 0518, 0519: state dot, Pause/Resume, End with confirm, admin note, bulk pause. All data is fake (harness)."""
import os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session
import accounts_journey as A, services_journey as SV

def handler(method, path, body, st):
    if not path.startswith("/api/enrollments"):
        return None
    es = st["enrollments"]
    if method == "GET": return 200, {"enrollments": es}
    if method == "PATCH":
        e = next(x for x in es if x["EnrolmentID"] == body["enrolmentId"])
        if "pausedAt" in body: e["PausedAt"] = body["pausedAt"]
        if "endDate" in body: e["EndDate"] = body["endDate"]
        if "adminNote" in body: e["AdminNote"] = body["adminNote"]
        return 200, {"enrollment": e}
    return None

def main():
    out = {}
    users = [u for u in A.mk_users() if u["UserType"] == "Student"][:3]
    es = [{"EnrolmentID": f"ENR-{i+1}", "UserID": u["UserID"], "ServiceID": "SVC-1", "BatchID": "B1", "RateID": "R1", "Currency": "INR", "StartDate": "2026-01-10", "EndDate": ""} for i, u in enumerate(users)]
    with Session(state={"users": A.mk_users(), "services": SV.mk_services(), "enrollments": es}, width=942, height=665) as s:
        s.on(r"^/api/users", lambda m, p, b, st: (200, {"users": st["users"]}) if m == "GET" else None)
        s.on(r"^/api/services", lambda m, p, b, st: (200, {"services": st["services"]}) if m == "GET" else None)
        s.on(r"^/api/enrollments", handler)
        s.goto("/v2/management/enrollments")
        pg = s.page
        rows = pg.locator("tbody tr", has=pg.get_by_role("button", name="Edit", exact=True))
        rows.first.wait_for(timeout=60000)
        out["dot_active"] = pg.locator(".u2-estate--active, .u2-estate:not(.u2-estate--paused):not(.u2-estate--ended)").count() >= 3
        # Pause then Resume
        rows.first.get_by_role("button", name="Pause").click()
        pg.get_by_text(re.compile("^Enrollment paused")).wait_for()
        out["dot_paused"] = rows.first.locator(".u2-estate--paused").count() == 1
        rows.first.get_by_role("button", name="Resume").click()
        pg.get_by_text("Enrollment resumed.").wait_for()
        out["dot_back_active"] = rows.first.locator(".u2-estate--paused").count() == 0
        # End with confirm
        rows.first.get_by_role("button", name="End", exact=True).click()
        pg.get_by_role("button", name="Yes, end").click()
        pg.get_by_text("Enrollment ended.").wait_for()
        out["dot_ended"] = pg.locator(".u2-estate--ended").count() == 1
        out["ended_has_no_pause"] = pg.locator(".u2-estate--ended").first.locator("xpath=ancestor::tr").get_by_role("button", name="Pause").count() == 0
        # Note
        rows.nth(1).get_by_role("button", name="Edit").click()
        pg.get_by_label("Note (Management only)").fill("Paid by cash, check in January")
        pg.get_by_role("button", name="Save", exact=True).click()
        pg.get_by_text("Enrollment saved.").wait_for()
        out["note_mark"] = pg.locator(".u2-enote").first.get_attribute("title")
        # Bulk pause of the two live rows
        pg.get_by_role("checkbox", name="Select all rows").check()
        out["bulk_selected"] = pg.get_by_text(re.compile("^3 selected")).count() == 1
        out["service_col_px"] = pg.evaluate("(() => { const th = [...document.querySelectorAll('thead th')].find(e => /Service/.test(e.textContent)); return th ? Math.round(th.getBoundingClientRect().width) : 0 })()")  # TKT-0538: the Service column keeps a real width
        pg.screenshot(path="snapshots/v2-enrollment-states.png")
        bar = pg.get_by_role("region", name="Actions for selected enrollments")
        bar.get_by_role("button", name="Pause", exact=True).click()
        pg.get_by_role("button", name="Pause 2 enrollments").click()
        pg.get_by_text("Pause: 2 of 2 done.").wait_for()
        out["bulk_paused_dots"] = pg.locator(".u2-estate--paused").count() == 2
        patches = [(m, b.get("enrolmentId"), b.get("pausedAt"), b.get("endDate")) for m, p, b in s.calls if m == "PATCH"]
        out["patch_count"] = len(patches)
        out["hscroll"] = s.hscroll(); out["errors"] = s.errors[:4]
    for k, v in out.items(): print(k, v)
    for k in ("dot_active", "dot_paused", "dot_back_active", "dot_ended", "ended_has_no_pause", "bulk_selected", "bulk_paused_dots"):
        assert out[k] is True, k
    assert out["note_mark"] == "Paid by cash, check in January"
    assert out["service_col_px"] >= 180, out
    assert out["patch_count"] == 6, out["patch_count"]  # pause, resume, end, note, two bulk pauses
    assert out["errors"] == []

if __name__ == "__main__":
    main()
