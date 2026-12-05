"""Owner request 5 Dec 2026: the documentation page opens for Management only (all roles shown); a student is turned away. Fake data, local server."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session

def main():
    out = {}
    with Session(user={"UserID": "MGT-1", "UserType": "Management", "Name": "Ada", "UiPreference": "next"}, state={}, width=1280, height=900) as s:
        s.goto("/v2/documentation")
        s.page.get_by_role("heading", name="Documentation").first.wait_for(timeout=60000)
        out["sections"] = s.page.locator(".u2-docs section").count()
        out["mistakes_text"] = s.page.get_by_text("Start at the top").count()
        s.page.screenshot(path="snapshots/v2-documentation-management.png", full_page=True)
        out["errors"] = s.errors[:3]
    with Session(user={"UserID": "STU-1", "UserType": "Student", "Name": "Sam", "UiPreference": "next"}, state={}, width=1280, height=900) as s:
        s.goto("/v2/documentation"); s.page.wait_for_timeout(4000)
        out["student_sees_docs"] = s.page.locator(".u2-docs").count()
    print(out)
    assert out["sections"] == 4 and out["mistakes_text"] == 1 and out["student_sees_docs"] == 0 and not out["errors"], out
    print("JOURNEY OK")
main()
