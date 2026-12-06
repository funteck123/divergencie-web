"""The camera and report button are plainly there (dashboard, whiteboard), and pages off the dashboard have a way back (TKT-0462). Fake data only."""
import os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session, BASE
import portals_journey as P

SHOTS = os.environ.get("U2_SHOTS")
USER = {"UserID": "STU-1", "UserType": "Student", "Name": "Test Student", "UiPreference": "next"}

def run(width, touch):
    out = {}
    with Session(user=USER, width=width, touch=touch) as s:
        s.on(r"^/api/me", lambda m, p, b, st: (200, P.bundle(USER, "student")))
        s.on(r"^/api/tickets", lambda m, p, b, st: (200, {"ticket": {"TicketID": "TKT-9"}, "imageSaved": True}))
        s.on(r"^/api/wb/", lambda m, p, b, st: (200, [] ))
        s.on(r"^/api/", lambda m, p, b, st: (200, {"scheduleItems": [], "attendanceItems": [], "toggles": {}, "tickets": [], "rescheduleRequests": []}))
        pg = s.page
        s.goto("/v2/syllabus")
        back = pg.get_by_role("link", name=re.compile("Back to My Dashboard"))
        back.wait_for(timeout=180000)
        fab = pg.get_by_role("button", name="Take a screenshot and report an issue")
        out["fab_opacity"] = fab.evaluate("e => getComputedStyle(e).opacity")
        back.click(); pg.wait_for_url(re.compile("/v2/student$")); out["back_goes_home"] = True
        out["no_back_on_home"] = pg.get_by_role("link", name=re.compile("Back to")).count() == 0
        pg.goto(BASE + "/whiteboard.html", wait_until="networkidle")
        cam = pg.locator("#fabReport")   # TKT-0539: the whiteboard has one camera, the round one at the bottom left (the header Report button is gone)
        box = cam.bounding_box(); out["wb_camera_visible"] = bool(box) and box["x"] + box["width"] <= width and box["width"] >= 28
        if SHOTS: pg.screenshot(path=f"{SHOTS}/wb_{width}.png")
        cam.click()
        fr = pg.frame_locator("#reportFrame")
        d = fr.get_by_role("dialog", name="Report an Issue")
        d.wait_for(timeout=120000)
        out["wb_picture"] = d.get_by_role("img").count()
        d.get_by_label("Title", exact=True).fill("Board problem")
        d.get_by_role("button", name="Send").click()
        d.get_by_text("Sent.", exact=False).wait_for()
        sent = next(b for m, p, b in s.calls if m == "POST" and p.startswith("/api/tickets"))
        out["sent"] = (sent["title"], sent["image"][:22] if sent.get("image") else None, sent["meta"].get("page"))
        d.get_by_role("button", name="Close").first.click()
        pg.wait_for_timeout(600)
        out["frame_gone"] = pg.locator("#reportFrame").count() == 0
        out["errors"] = [e for e in s.errors if "wb" not in e][:3]
    return out

if __name__ == "__main__":
    bad = []
    for width, touch in [(1280, False), (390, True)]:
        o = run(width, touch); print(width, o)
        if not (o["fab_opacity"] == "1" and o["back_goes_home"] and o["no_back_on_home"] and o["wb_camera_visible"] and o["wb_picture"] == 1
                and o["sent"] == ("Board problem", "data:image/jpeg;base64", "/whiteboard.html") and o["frame_gone"]): bad.append(width)
    print("PASS" if not bad else f"FAIL {bad}")
    sys.exit(1 if bad else 0)
