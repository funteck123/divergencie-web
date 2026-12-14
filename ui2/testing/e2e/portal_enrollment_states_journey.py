"""TKT-0525/0532: the My Enrollments card shows Active by default and an Active / Paused / Ended switch (all three, also with 0) once something is ended. Fake data (harness)."""
import copy, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session
import portals_journey as P

def main():
    user = {"UserID": "TCH-1", "UserType": "Teacher", "Name": "Tess", "UiPreference": "next"}
    base = P.handler_for(user, "teacher")
    def h(method, path, body, st):
        if path.startswith("/api/me"):
            b = P.bundle(user, "teacher")
            ended = {**b["enrollments"][0], "EnrolmentID": "ENR-E", "BatchID": b["enrollments"][0].get("BatchID", ""), "EndDate": "2026-01-01"}
            b["enrollments"] = [{**b["enrollments"][0], "EndDate": ""}, ended]
            return 200, b
        return base(method, path, body, st)
    with Session(user=user, state={}, width=1280, height=900) as s:
        s.on(r"^/api/", h); s.goto("/v2/teacher")
        pg = s.page; sw = pg.get_by_role("combobox", name="Enrollment state"); sw.wait_for(timeout=60000)
        rows = pg.locator('[data-tour="enrollments"] tbody tr')
        tops = lambda: [round(x.bounding_box()["y"] + x.bounding_box()["height"] / 2) for x in (pg.get_by_role("heading", name="My Enrollments"), sw, pg.get_by_role("searchbox", name="Search enrollments"))]
        out = {"shown": sw.inner_text().split("\n")[0].strip(), "one_line": max(tops()) - min(tops()) <= 3, "active_rows": rows.count()}
        sw.click(); out["options"] = [o.inner_text().strip() for o in pg.get_by_role("option").all()]
        pg.get_by_role("option", name="Ended").click(); pg.wait_for_timeout(300); out["ended_shown"] = sw.inner_text().split("\n")[0].strip()
        pg.set_viewport_size({"width": 390, "height": 800}); pg.wait_for_timeout(400); out["phone_hscroll"] = s.hscroll(); pg.screenshot(path="snapshots/v2-enrollments-bar-phone.png")
        pg.set_viewport_size({"width": 1280, "height": 900}); pg.wait_for_timeout(400); out["errors"] = s.errors[:3]
        pg.screenshot(path="snapshots/v2-portal-enrollment-states.png")
    print(out)
    assert out["shown"].startswith("Active") and sorted(o.split()[0] for o in out["options"]) == ["Active", "Ended", "Paused"] and any(o.startswith("Paused") and o.endswith("0") for o in out["options"]), out
    assert out["one_line"] and out["ended_shown"].startswith("Ended") and not out["phone_hscroll"] and not out["errors"], out
    print("JOURNEY OK")
main()
