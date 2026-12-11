"""The DC Classroom button: on the student and teacher dashboards, large, near the top, opens the class room in a new tab. Fake data only."""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session
import portals_journey as P

SHOTS = os.environ.get("U2_SHOTS")

def run(role, path, width, touch):
    user = {"UserID": "U-1", "UserType": role, "Name": f"Test {role}", "UiPreference": "next"}
    with Session(user=user, width=width, touch=touch) as s:
        s.on(r"^/api/me", lambda m, p, b, st: (200, P.bundle(user, role.lower())))
        s.on(r"^/api/", lambda m, p, b, st: (200, {"scheduleItems": [], "attendanceItems": [], "toggles": {}, "tickets": [], "rescheduleRequests": []}))
        s.goto(path)
        pg = s.page
        pg.get_by_role("heading", name="My Info").wait_for(timeout=180000)
        link = pg.get_by_role("link", name="DC Classroom (Official)")
        n = link.count()
        out = {"count": n, "errors": s.errors[:3], "hscroll": s.hscroll()}
        if n:
            b = link.bounding_box()
            out.update(height=round(b["height"]), width=round(b["width"]), above_info=b["y"] < pg.get_by_role("heading", name="My Info").bounding_box()["y"], first_screen=b["y"] + b["height"] < pg.viewport_size["height"],
                       href=link.get_attribute("href").split("?")[0], target=link.get_attribute("target"), rel=link.get_attribute("rel"))
            how = pg.get_by_role("button", name="How to use")
            if how.count():
                h = how.bounding_box()
                out.update(how_height=round(h["height"]), same_row=abs((h["y"] + h["height"] / 2) - (b["y"] + b["height"] / 2)) <= 2, left_of_how=b["x"] + b["width"] <= h["x"])
            invite = pg.get_by_role("region", name="New here")
            if invite.count(): out["above_invite"] = b["y"] < invite.bounding_box()["y"]
        if SHOTS: pg.screenshot(path=f"{SHOTS}/classroom_{role}_{width}.png")
        return out

if __name__ == "__main__":
    bad = []
    for role, path in [("Student", "/v2/student"), ("Teacher", "/v2/teacher"), ("Staff", "/v2/staff")]:
        for width, touch in [(1280, False), (390, True)]:
            o = run(role, path, width, touch)
            print(role, width, o)
            if role == "Staff":
                ok = o["count"] == 0 and not o["errors"]
            else:
                placed = (o["height"] == o["how_height"] and o["same_row"] and o["left_of_how"]) if (role == "Student" and "how_height" in o) else (o["height"] >= (44 if width < 640 else 28) and o["above_info"] and o["first_screen"])  # TKT-0510: the teacher's button is in the title bar like the student's
                ok = (o["count"] == 1 and placed and o["above_info"] and o["first_screen"] and o.get("above_invite", True) and o["target"] == "_blank" and "noopener" in o["rel"]
                      and o["href"].endswith("/j/82245071438") and not o["errors"] and not o["hscroll"])
            if not ok: bad.append((role, width))
    print("PASS" if not bad else f"FAIL {bad}")
    sys.exit(1 if bad else 0)
