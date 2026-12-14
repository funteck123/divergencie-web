"""Saved view choices follow the account: a default picked on one device opens on a second device that has never seen it. Fake data (harness); the account's saved
list is stood in for by one shared dict. Run: python3 ui2/testing/e2e/preferences_sync_journey.py"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session
import portals_journey as P

SAVED = {}  # what the account has saved, shared by both "devices"
puts = []
def prefs(method, path, body, st):
    if method == "GET": return 200, {"prefs": dict(SAVED)}
    puts.append(body)
    for k, v in (body or {}).get("changes", {}).items():
        if v is None: SAVED.pop(k, None)
        else: SAVED[k] = v
    return 200, {"prefs": dict(SAVED)}

USER = {"UserID": "STU-1", "UserType": "Student", "Name": "Sam", "UiPreference": "next"}
def device(steps):
    base = P.handler_for(USER, "student")
    with Session(user=USER, state={}, width=1280, height=900) as s:
        s.on(r"^/api/preferences", prefs); s.on(r"^/api/", base)
        s.goto("/v2/student"); s.page.get_by_role("group", name="Schedule view").wait_for(timeout=90000)
        out = steps(s); out["errors"] = s.errors[:3]; return out

def device_one(s):
    pg = s.page
    pg.get_by_role("button", name="Weekly").click(); pg.get_by_role("button", name="Make default").click(); pg.wait_for_timeout(600)
    return {"pressed": pg.get_by_role("button", name="Weekly").get_attribute("aria-pressed")}

def device_two(s):
    return {"weekly_open": s.page.get_by_role("button", name="Weekly").get_attribute("aria-pressed"), "default_marked": s.page.get_by_role("button", name="Default view ✓").count()}

one = device(device_one); print("device 1:", one, "| saved:", SAVED, "| sent:", len(puts))
two = device(device_two); print("device 2:", two)
assert SAVED.get("u2-default-view:schedule-Student") == "weekly" and len(puts) >= 1, (SAVED, puts)
assert two["weekly_open"] == "true" and two["default_marked"] == 1 and not one["errors"] and not two["errors"], (one, two)
print("JOURNEY OK")
