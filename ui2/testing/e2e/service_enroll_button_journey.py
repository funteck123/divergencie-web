"""TKT-0528: the Enroll button on a service (Services page, tree and table) opens Enrollments for that group with the sheet open and the service already chosen. Fake data (harness)."""
import os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session
import accounts_journey as A, services_journey as SV

def main():
    out = {}
    with Session(state={"users": A.mk_users(), "services": SV.mk_services(), "enrollments": []}, width=1280, height=900) as s:
        s.on(r"^/api/users", lambda m, p, b, st: (200, {"users": st["users"]}) if m == "GET" else None)
        s.on(r"^/api/services", lambda m, p, b, st: (200, {"services": st["services"]}) if m == "GET" else None)
        s.on(r"^/api/enrollments", lambda m, p, b, st: (200, {"enrollments": st["enrollments"]}) if m == "GET" else None)
        pg = s.page
        for view in ("tree", "table"):
            s.goto(f"/v2/management/services?view={view}")
            pg.get_by_role("tab", name=re.compile("^Student")).wait_for(timeout=60000)
            for _ in range(4):  # open the type nodes of the tree until a service line shows
                if view == "table" or pg.locator(".u2-tree__service").count(): break
                tg = pg.locator(".u2-tree__node > .u2-tree__toggle[aria-expanded=false]")
                if tg.count(): tg.first.click(); pg.wait_for_timeout(200)
            link = pg.get_by_role("link", name="Enroll", exact=True).first
            link.wait_for(timeout=30000)
            out[f"{view}_href"] = link.get_attribute("href")
            link.click()
            sheet = pg.get_by_role("dialog", name=re.compile("^Enroll a Student"))
            sheet.wait_for(timeout=60000)
            out[f"{view}_url"] = pg.url
            out[f"{view}_service"] = sheet.get_by_label("Service", exact=True).first.inner_text().strip()
            pg.keyboard.press("Escape"); pg.wait_for_timeout(400)
            out[f"{view}_param_cleared"] = "enroll=" not in pg.url
        out["errors"] = s.errors[:3]
    for k, v in out.items(): print(k, v)
    bad = []
    for view in ("tree", "table"):
        if not re.search(r"/v2/management/enrollments\?group=Student&enroll=SVC-", out[f"{view}_href"] or ""): bad.append((view, "href"))
        if "Cambridge" not in out[f"{view}_service"] and "Maths" not in out[f"{view}_service"] and "Physics" not in out[f"{view}_service"]: bad.append((view, "service not chosen"))
        if not out[f"{view}_param_cleared"]: bad.append((view, "param kept"))
    if out["errors"]: bad.append("errors")
    print("PASS" if not bad else f"FAIL {bad}")
    sys.exit(1 if bad else 0)

if __name__ == "__main__":
    main()
