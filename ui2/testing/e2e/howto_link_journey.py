"""TKT-0481: the Schedule page has one "How to" link in its title bar, pointing at its guide, on the same line as the title."""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session

with Session(state={}, width=360) as s:
    s.on(r"^/api/", lambda m, p, b, st: (200, {}) if m == "GET" else None)
    s.goto("/v2/management/schedule")
    h1 = s.page.get_by_role("heading", name="Schedule", level=1); h1.wait_for(timeout=90000)
    link = s.page.get_by_role("link", name="How to")
    assert link.count() == 1
    assert link.get_attribute("href") == "/docs/management/schedule/offer-a-trial-or-interview-slot"
    a, b = h1.bounding_box(), link.bounding_box()
    assert abs((a["y"] + a["height"] / 2) - (b["y"] + b["height"] / 2)) < 20, (a, b)  # one line
    assert s.hscroll() == 0 and not [e for e in s.errors if "Failed to load resource" not in e], s.errors[:3]
    # no other management page shows the link yet
    s.goto("/v2/management/billing")
    s.page.get_by_role("heading", name="Billing", level=1).first.wait_for(timeout=90000)
    assert s.page.get_by_role("link", name="How to").count() == 0
print("PASS")
