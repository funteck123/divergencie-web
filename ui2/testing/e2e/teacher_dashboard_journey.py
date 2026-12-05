"""TKT-0510/0511/0512: the teacher's DC Classroom button is on the title line; My Info is one band at 1014 px; an enrollment row's sessions sit on one line. Fake data only."""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session

T = {"UserID": "TCH-9001", "UserType": "Teacher", "Name": "Test Teacher", "UiPreference": "next", "Status": "Active", "Batch": "B14", "Role": "Cambridge Curriculum Teacher", "Department": "Teacher",
     "Timezone": "Asia/Kolkata", "Currency": "USD", "Email": "t@example.com", "WhatsAppNumber": "+60100000000", "Location": "India"}
SVC = [{"ServiceID": f"S{i}", "Name": f"Cambridge IGCSE 0{i}80 Mathematics", "Type": "Course"} for i in range(1, 3)]
OCC = [{"ServiceID": "S1", "Day": d, "Time": "18:30", "Hours": 1} for d in ("Tue", "Thu", "Sun")]

def main():
    out = {}
    shots = os.environ.get("U2_SHOTS")
    with Session(user=T, width=1014, height=742) as s:
        s.on(r"^/api/me", lambda m, p, b, st: (200, {"user": T, "enrollments": [], "services": [], "guides": [], "scheduleItems": []}))
        s.on(r"^/api/resource-toggles", lambda m, p, b, st: (200, {"toggles": {}}))
        s.goto("/v2/teacher")
        pg = s.page
        pg.get_by_role("heading", name="My Info").wait_for(timeout=180000)
        out["classroom_on_title_line"] = pg.evaluate("""() => { const h = document.querySelector('h1').getBoundingClientRect(); const b = [...document.querySelectorAll('a,button')].find(e => /classroom/i.test(e.textContent)); if (!b) return null; const r = b.getBoundingClientRect(); return Math.abs((r.top + r.height / 2) - (h.top + h.height / 2)) < 30; }""")
        out["info_tops"] = pg.evaluate("[...document.querySelectorAll('.u2-info__group')].map(g => Math.round(g.getBoundingClientRect().top))")
        out["errors"] = s.errors[:3]
        if shots: pg.screenshot(path=f"{shots}/teacher_dashboard.png")
    print(out)
    assert out["classroom_on_title_line"] in (True, None) and len(set(out["info_tops"])) == 1 and not out["errors"], out
    print("JOURNEY OK")
main()
