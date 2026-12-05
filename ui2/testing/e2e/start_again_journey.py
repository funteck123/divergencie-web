"""TKT-0515: "Start again" on an ENDED enrollment opens the Enroll sheet with the same person, service, batch and rate and a start date of today.
Submitting makes one NEW enrollment (POST); the ended record is not changed (no PATCH). All data is fake (harness)."""
import datetime, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session, dmy
import accounts_journey as A, services_journey as SV

def handler(method, path, body, st):
    if not path.startswith("/api/enrollments"): return None
    es = st["enrollments"]
    if method == "GET": return 200, {"enrollments": es}
    if method == "POST":
        e = {"EnrolmentID": f"ENR-{len(es) + 1}", "UserID": body["userId"], "ServiceID": body["serviceId"], "BatchID": body["batchId"], "RateID": body["rateId"], "Currency": "INR", "StartDate": body["startDate"], "EndDate": body.get("endDate", "")}
        es.append(e); return 200, {"enrollment": e}
    return None

def main():
    out = {}
    today = datetime.date.today().isoformat()
    student = next(u for u in A.mk_users() if u["UserType"] == "Student")
    ended = {"EnrolmentID": "ENR-1", "UserID": student["UserID"], "ServiceID": "SVC-1", "BatchID": "B1", "RateID": "R1", "Currency": "INR", "StartDate": "2026-01-10", "EndDate": "2026-02-01"}
    live = {**ended, "EnrolmentID": "ENR-2", "UserID": A.mk_users()[2]["UserID"], "EndDate": ""}
    with Session(state={"users": A.mk_users(), "services": SV.mk_services(), "enrollments": [ended, live]}, width=1280, height=900) as s:
        s.on(r"^/api/users", lambda m, p, b, st: (200, {"users": st["users"]}) if m == "GET" else None)
        s.on(r"^/api/services", lambda m, p, b, st: (200, {"services": st["services"]}) if m == "GET" else None)
        s.on(r"^/api/enrollments", handler)
        s.goto("/v2/management/enrollments")
        pg = s.page
        pg.get_by_role("button", name=re.compile("^Enroll a Student")).wait_for(timeout=60000)
        out["start_again_buttons"] = pg.get_by_role("button", name="Start again").count()  # only the ended row has it
        pg.get_by_role("button", name="Start again").click()
        sheet = pg.get_by_role("dialog", name=re.compile("^Enroll a Student")); sheet.wait_for()
        out["person"] = sheet.get_by_role("combobox").first.inner_text().strip()
        out["service"] = sheet.get_by_label("Service", exact=True).first.inner_text().strip()
        out["batch"] = sheet.get_by_label("Batch", exact=True).first.inner_text().strip()
        out["rate"] = sheet.get_by_label("Rate", exact=True).first.inner_text().strip()
        out["start"] = sheet.get_by_label("Start date").input_value()
        out["end"] = sheet.get_by_label("End date").input_value()
        sheet.get_by_role("button", name=re.compile("^Enroll into")).click()
        pg.get_by_text(re.compile("^Enrolled")).wait_for()
        out["calls"] = [(m, p.split("?")[0], {k: v for k, v in (b or {}).items() if k in ("userId", "serviceId", "batchId", "rateId", "startDate", "endDate")}) for m, p, b in s.calls if m in ("POST", "PATCH", "DELETE")]
        out["errors"] = s.errors[:3]
    for k, v in out.items(): print(k, v)
    bad = []
    if out["start_again_buttons"] != 1: bad.append("button count")
    if student["Name"] not in out["person"]: bad.append("person")
    if "Physics" not in out["service"] or "B14" not in out["batch"] or "5000" not in out["rate"]: bad.append("service batch rate")
    if out["start"] != dmy(today) or out["end"] != "": bad.append("dates")
    posts = [c for c in out["calls"] if c[0] == "POST"]
    if len(posts) != 1 or posts[0][2] != {"userId": student["UserID"], "serviceId": "SVC-1", "batchId": "B1", "rateId": "R1", "startDate": today, "endDate": ""}: bad.append(("post", posts))
    if any(c[0] in ("PATCH", "DELETE") for c in out["calls"]): bad.append("old record touched")
    if out["errors"]: bad.append("errors")
    print("PASS" if not bad else f"FAIL {bad}")
    sys.exit(1 if bad else 0)

if __name__ == "__main__":
    main()
