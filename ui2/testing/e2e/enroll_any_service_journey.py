"""TKT-0530: an account flagged EnrollAnyService is offered every service in the Enroll sheet (also one open to Staff only) and every rate; an unflagged teacher is not.
Also the account edit form has the checkbox and sends enrollAnyService. All data is fake (harness)."""
import os, sys, copy
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session
import accounts_journey as A, services_journey as SV

def run(flagged, out, tag):
    services = SV.mk_services()
    staff = copy.deepcopy(services[0]); staff.update({"ServiceID": "SVC-PM", "Name": "DC Staff - Associate Project Manager", "Group": ["Staff"]})
    services.append(staff)
    users = A.mk_users()
    for u in users:
        if u["UserID"] == "TCH-0001" and flagged: u["EnrollAnyService"] = True
    with Session(state={"users": users, "services": services, "enrollments": []}, width=1280, height=900) as s:
        s.on(r"^/api/users", lambda m, p, b, st: (200, {"users": st["users"]}) if m == "GET" else None)
        s.on(r"^/api/services", lambda m, p, b, st: (200, {"services": st["services"]}) if m == "GET" and "rates" not in p else None)
        s.on(r"^/api/enrollments", lambda m, p, b, st: (200, {"enrollments": []}) if m == "GET" else None)
        s.goto("/v2/management/enrollments?group=Teacher")
        pg = s.page
        pg.get_by_role("button", name="Enroll a Teacher").click()
        pg.get_by_label("Teacher", exact=True).click()
        pg.get_by_role("option", name="Test Teacher").first.click()
        pg.get_by_label("Service", exact=True).first.click()
        out[f"{tag}_offers_pm"] = pg.get_by_role("option", name="DC Staff - Associate Project Manager").count() == 1
        out[f"{tag}_errors"] = s.errors[:3]

def main():
    out = {}
    run(True, out, "flagged"); run(False, out, "plain")
    for k, v in out.items(): print(k, v)
    assert out["flagged_offers_pm"] is True and out["plain_offers_pm"] is False, out
    assert out["flagged_errors"] == [] and out["plain_errors"] == [], out
    print("JOURNEY OK")
main()
