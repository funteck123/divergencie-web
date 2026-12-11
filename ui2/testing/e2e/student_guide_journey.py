"""The student guide: invitation once, tour rings each part, the note never covers it or leaves the screen. Fake data only."""
import os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session
import portals_journey as P

SHOTS = os.environ.get("U2_SHOTS")
USER = {"UserID": "STU-1", "UserType": "Student", "Name": "Test Student", "UiPreference": "next"}

def run(width, height, touch):
    out = {"steps": [], "bad": []}
    with Session(user=USER, width=width, height=height, touch=touch) as s:
        s.on(r"^/api/me", lambda m, p, b, st: (200, P.bundle(USER, "student")))
        s.on(r"^/api/resource-toggles", lambda m, p, b, st: (200, {"toggles": {}}))
        s.on(r"^/api/", lambda m, p, b, st: (200, {"scheduleItems": [], "attendanceItems": [], "toggles": {}, "tickets": [], "rescheduleRequests": []}))
        s.goto("/v2/student")
        pg = s.page
        how = pg.get_by_role("button", name="How to use")
        pg.get_by_role("heading", name="My Info").wait_for(timeout=180000)
        pg.wait_for_timeout(800)
        if how.count() == 0:  # TKT-0553: SHOW_HOW_TO is false in StudentGuide.tsx, so the button and the invitation are hidden; the tour below runs when it is true
            out["hidden"] = {"how": 0, "invite": pg.get_by_role("region", name="New here").count(), "start": pg.get_by_role("button", name="Start tour").count(), "not_now": pg.get_by_role("button", name="Not now").count()}
            out["hscroll"] = s.hscroll(); out["errors"] = s.errors[:3]
            return out
        how.wait_for(timeout=180000)
        out["invite_first"] = pg.get_by_role("region", name="New here").count()
        out["opens_by_itself"] = pg.get_by_role("dialog").count()
        pg.get_by_role("button", name="Start tour").click()
        card = pg.locator(".u2-tour__card")
        card.wait_for()
        for _ in range(12):
            pg.wait_for_timeout(450)
            title = card.locator(".u2-tour__title").inner_text()
            r = pg.evaluate("""() => { const c = document.querySelector('.u2-tour__card').getBoundingClientRect(), g = document.querySelector('.u2-tour__ring');
                const q = g ? g.getBoundingClientRect() : null;
                return { off: c.left < 0 || c.top < 0 || c.right > innerWidth + 1 || c.bottom > innerHeight + 1, ring: !!q, ringOff: q ? q.top < 0 || q.bottom > innerHeight + 1 : true,
                         dimmed: (() => { const e = document.querySelector('.u2-tour__card .u2-tour__title').getBoundingClientRect(); const top = document.elementFromPoint(e.left + 3, e.top + e.height / 2); return !(top && top.closest('.u2-tour__card')) || +getComputedStyle(document.querySelector('.u2-tour__card')).zIndex <= +getComputedStyle(g || document.body).zIndex })(),
                         cover: q ? !(c.right <= q.left || c.left >= q.right || c.bottom <= q.top || c.top >= q.bottom) : false } }""")
            out["steps"].append(title)
            if r["off"] or not r["ring"] or r["ringOff"] or r["cover"] or r["dimmed"]: out["bad"].append((title, r))
            if SHOTS and len(out["steps"]) in (1, 6, 8): pg.screenshot(path=f"{SHOTS}/tour_{width}x{height}_{len(out['steps'])}.png")
            nxt = card.get_by_role("button", name=re.compile("^(Next|Done)$"))
            done = nxt.inner_text() == "Done"
            nxt.click()
            if done: break
        out["closed"] = card.count() == 0
        pg.reload(); how.wait_for(timeout=90000)
        out["invite_again"] = pg.get_by_role("region", name="New here").count()
        how.click(); card.wait_for()
        pg.keyboard.press("ArrowRight"); pg.wait_for_timeout(300)
        out["arrow"] = card.locator(".u2-tour__title").inner_text()
        pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
        out["escape_closes"] = card.count() == 0
        out["focus_back"] = pg.evaluate("document.activeElement && document.activeElement.textContent.trim()")
        out["writes"] = [(m, p) for m, p, b in s.calls]
        out["hscroll"] = s.hscroll(); out["errors"] = s.errors[:3]
    return out

if __name__ == "__main__":
    failed = []
    for width, height, touch in [(1280, 800, False), (390, 844, True), (360, 640, True)]:
        o = run(width, height, touch)
        print(width, height, o)
        if "hidden" in o:
            if o["hidden"] != {"how": 0, "invite": 0, "start": 0, "not_now": 0} or o["hscroll"] or o["errors"]: failed.append((width, height))
            continue
        ok = (o["invite_first"] == 1 and o["opens_by_itself"] == 0 and len(o["steps"]) == 8 and not o["bad"] and o["closed"] and o["invite_again"] == 0
              and o["arrow"] == "My Info" and o["escape_closes"] and o["focus_back"] == "How to use" and not o["writes"] and not o["hscroll"] and not o["errors"])
        if not ok: failed.append((width, height))
    print("PASS" if not failed else f"FAIL {failed}")
    sys.exit(1 if failed else 0)
