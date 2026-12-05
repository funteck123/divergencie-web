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
        pg = s.page; sw = pg.get_by_role("group", name="Enrollment state"); sw.wait_for(timeout=60000)
        out = {"buttons": [t.replace("\n", " ") for t in sw.get_by_role("button").all_inner_texts()], "errors": s.errors[:3]}
        pg.screenshot(path="snapshots/v2-portal-enrollment-states.png")
    print(out)
    assert [b.split()[0] for b in out["buttons"]] == ["Active", "Paused", "Ended"] and out["buttons"][1].endswith("0") and not out["errors"], out
    print("JOURNEY OK")
main()
