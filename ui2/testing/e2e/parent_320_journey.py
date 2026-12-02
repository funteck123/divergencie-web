"""TKT-0425: the parent page does not scroll sideways at 320 or 360 px; an account with no status shows no empty "Status —"; bill amounts share one number format (two decimals). Fake data."""
import os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session
import portals_journey as P

def main():
    bad = []
    for w in (320, 360):
        user = {"UserID": "PAR-1", "UserType": "Parent", "Name": "Test Parent", "UiPreference": "next"}
        with Session(user=user, state={}, width=w, height=800) as s:
            s.on(r"^/api/", P.handler_for(user, "parent")); s.goto("/v2/parent"); s.page.wait_for_timeout(1500)
            t = s.page.inner_text("body"); h = s.hscroll()
            amounts = set(re.findall(r"(?:INR|SAR|USD) [0-9.]+", t))
            o = {"hscroll": h, "status_dash": bool(re.search(r"Status\s*\n?\s*—", t)), "amounts": sorted(amounts), "errors": s.errors[:2]}
            print(w, o)
            if h > 0 or o["status_dash"] or any(not re.fullmatch(r"[A-Z]{3} \d+\.\d\d", a) for a in amounts) or o["errors"]: bad.append(w)
    print("PASS" if not bad else f"FAIL {bad}"); return 1 if bad else 0
if __name__ == "__main__": sys.exit(main())
