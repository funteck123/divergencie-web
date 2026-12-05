"""TKT-0520: Management's top bar has one split control [ + | Tickets ]. + opens Report an Issue, Tickets opens the ticket list in a side panel,
the Tickets tab is gone, /v2/management/tickets still works, and everything fits at 390 px. All data is fake (harness)."""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session
import accounts_journey as A

TICKETS = [
    {"TicketID": "TKT-0001", "SenderUserID": "STU-1000", "Title": "Cannot see my schedule", "Message": "Cannot see my schedule", "Category": "Bug", "CreatedAt": "2026-12-01T10:00:00Z", "ClosedAt": None, "OnHold": False},
    {"TicketID": "TKT-0002", "SenderUserID": "STU-1001", "Title": "Invoice wrong", "Message": "Invoice wrong", "Category": "Billing", "CreatedAt": "2026-12-02T10:00:00Z", "ClosedAt": None, "OnHold": False},
]

def run(width, out, tag):
    with Session(state={"users": A.mk_users(), "tickets": TICKETS}, width=width, height=900) as s:
        s.on(r"^/api/users", lambda m, p, b, st: (200, {"users": st["users"]}) if m == "GET" else None)
        s.on(r"^/api/tickets", lambda m, p, b, st: (200, {"tickets": st["tickets"]}) if m == "GET" else None)
        s.on(r"^/api/(services|enrollments)", lambda m, p, b, st: (200, {"services": [], "enrollments": []}) if m == "GET" else None)
        s.goto("/v2/management/enrollments")
        pg = s.page
        hdr = pg.locator("header").first
        hdr.get_by_role("button", name="Tickets").wait_for(timeout=60000)
        out[f"{tag}_tab_gone"] = pg.get_by_role("navigation", name="Sections").get_by_role("link", name="Tickets").count() == 0
        out[f"{tag}_old_button_gone"] = hdr.get_by_role("button", name="Report issue").count() == 0
        out[f"{tag}_fits"] = pg.evaluate("() => { const h = document.querySelector('header'); const r = [...h.querySelectorAll('button')].map(b => b.getBoundingClientRect()); return document.documentElement.scrollWidth <= innerWidth && r.every(x => x.right <= innerWidth + 1 && x.left >= 0) }")
        out[f"{tag}_one_row"] = pg.evaluate("() => { const t = [...document.querySelector('header').querySelectorAll('button')].map(b => Math.round(b.getBoundingClientRect().top)); return Math.max(...t) - Math.min(...t) <= 2 }")
        os.makedirs("snapshots", exist_ok=True)
        pg.screenshot(path=f"snapshots/v2-ticket-split-{tag}.png", clip={"x": 0, "y": 0, "width": width, "height": 120})
        # + opens Report an Issue
        hdr.get_by_role("button", name="Report an Issue").click()
        pg.get_by_role("dialog", name="Report an Issue").wait_for()
        out[f"{tag}_report_opens"] = True
        pg.keyboard.press("Escape")
        # Tickets opens the panel on the same page
        hdr.get_by_role("button", name="Tickets").click()
        panel = pg.get_by_role("dialog", name="Tickets")
        panel.wait_for()
        panel.get_by_text("TKT-0001").first.wait_for(timeout=30000)
        out[f"{tag}_panel_lists"] = panel.get_by_text("TKT-0002").count() >= 1
        out[f"{tag}_same_page"] = pg.url.endswith("/v2/management/enrollments")
        pg.screenshot(path=f"snapshots/v2-ticket-split-{tag}-panel.png")
        pg.keyboard.press("Escape")
        out[f"{tag}_errors"] = s.errors[:3]
    return out

def main():
    out = {}
    run(1280, out, "desk"); run(390, out, "phone")
    with Session(state={"users": A.mk_users(), "tickets": TICKETS}, width=1280) as s:
        s.on(r"^/api/users", lambda m, p, b, st: (200, {"users": st["users"]}) if m == "GET" else None)
        s.on(r"^/api/tickets", lambda m, p, b, st: (200, {"tickets": st["tickets"]}) if m == "GET" else None)
        s.goto("/v2/management/tickets")
        s.page.get_by_text("Cannot see my schedule").first.wait_for(timeout=60000)
        out["direct_link_works"] = True
    for k, v in out.items(): print(k, v)
    for tag in ("desk", "phone"):
        for k in ("tab_gone", "old_button_gone", "fits", "one_row", "report_opens", "panel_lists", "same_page"):
            assert out[f"{tag}_{k}"] is True, (tag, k)
        assert out[f"{tag}_errors"] == [], out[f"{tag}_errors"]
    assert out["direct_link_works"]

if __name__ == "__main__":
    main()
