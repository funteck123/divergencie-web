"""TKT-0470 on the student page: Make default for the schedule view, readable calendar, invoice search at the right, "2026 Nov" group names, Ctrl+Z when drawing. Fake data."""
import os, re, sys, datetime
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session, set_group, read_group, has_level
import portals_journey as P

SHOTS = os.environ.get("U2_SHOTS")
USER = {"UserID": "U-1", "UserType": "Student", "Name": "Test Student", "UiPreference": "next"}

def run(width, touch):
    today = datetime.date.today()
    bundle = P.bundle(USER, "student")
    bundle["scheduleItems"] = [dict(P.SLOT, Date=today.replace(day=15).isoformat())]
    bundle["invoices"] = [dict(P.INV[0], InvoiceID=f"INV-{m}", Month=m, Year=2026, Status="Sent") for m in (11, 12)]
    out = {}
    with Session(user=USER, width=width, touch=touch) as s:
        s.on(r"^/api/me", lambda m, p, b, st: (200, bundle))
        s.on(r"^/api/", lambda m, p, b, st: (200, {"scheduleItems": [], "attendanceItems": [], "toggles": {}, "tickets": [], "rescheduleRequests": []}))
        s.goto("/v2/student"); pg = s.page
        pg.get_by_role("heading", name="My Schedule").wait_for(timeout=180000)
        views = pg.get_by_role("group", name="Schedule view")
        views.get_by_role("button", name="Weekly").click()
        pg.get_by_role("button", name="Make default").first.click()
        pg.reload(); pg.get_by_role("heading", name="My Schedule").wait_for(timeout=60000)
        pg.wait_for_timeout(800)
        out["default_kept"] = pg.get_by_role("group", name="Schedule view").get_by_role("button", name="Weekly").get_attribute("aria-pressed") == "true"
        pg.get_by_role("group", name="Schedule view").get_by_role("button", name="Calendar").click()
        chip = pg.locator(".u2-chip").first; chip.wait_for()
        out["chip_text"] = chip.evaluate("e => getComputedStyle(e).color")
        out["day_px"] = pg.locator(".u2-cal__day").first.evaluate("e => parseFloat(getComputedStyle(e).fontSize)")
        out["dow_px"] = pg.locator(".u2-cal__dow").first.evaluate("e => parseFloat(getComputedStyle(e).fontSize)")
        if SHOTS: pg.locator(".u2-cal").screenshot(path=f"{SHOTS}/cal_{width}.png")
        inv = pg.locator('[data-tour="invoices"]'); inv.scroll_into_view_if_needed()
        search = inv.get_by_role("searchbox", name="Search My Invoices"); sb = search.bounding_box(); card = inv.bounding_box()
        out["search_at_right"] = (card["x"] + card["width"]) - (sb["x"] + sb["width"]) < 40
        out["search_narrow"] = width < 640 or sb["width"] <= 270
        set_group(pg, inv, label="Period")
        pg.wait_for_timeout(500)
        text = inv.inner_text()
        out["period_names"] = "Period: 2026 Nov" in text and "Period: 2026 Dec" in text and "202611" not in text
        out["nov_before_dec"] = text.find("2026 Dec") < text.find("2026 Nov")  # TKT-0523: the table opens sorted by period, newest first, and the groups follow that order
        search.click(); search.type("zzz"); out["search_keeps_focus"] = search.evaluate("e => document.activeElement === e && e.value === 'zzz'"); search.fill("")
        if SHOTS: inv.screenshot(path=f"{SHOTS}/invoices_{width}.png")
        # Ctrl+Z in the drawing box of the report dialog
        pg.get_by_role("button", name="Take a screenshot and report an issue").click()
        dlg = pg.get_by_role("dialog", name="Report an Issue"); dlg.wait_for(timeout=60000)
        dlg.get_by_role("button", name="Draw on it").click()
        canvas = pg.locator(".u2-annotate__canvas"); canvas.wait_for(); pg.wait_for_timeout(600)
        b = canvas.bounding_box()
        for k in (0, 1):
            pg.mouse.move(b["x"] + 20, b["y"] + 20 + k * 20); pg.mouse.down(); pg.mouse.move(b["x"] + 120, b["y"] + 40 + k * 20); pg.mouse.up()
        before = canvas.get_attribute("data-strokes")
        pg.keyboard.press("Control+z"); pg.wait_for_timeout(200)
        out["ctrl_z"] = (before, canvas.get_attribute("data-strokes"))
        out["errors"] = s.errors[:3]; out["hscroll"] = s.hscroll()
    return out

if __name__ == "__main__":
    bad = []
    for width, touch in [(1367, False), (390, True)]:
        o = run(width, touch); print(width, o)
        ok = (o["default_kept"] and o["day_px"] >= 15 and o["dow_px"] >= 13 and o["search_at_right"] and o["search_narrow"] and o["period_names"] and o["nov_before_dec"]
              and o["search_keeps_focus"] and o["ctrl_z"] == ("2", "1") and not o["errors"] and not o["hscroll"])
        if not ok: bad.append(width)
    print("PASS" if not bad else f"FAIL {bad}")
    sys.exit(1 if bad else 0)
