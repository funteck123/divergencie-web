"""TKT-0549: the Incomplete tag. First in the row, toggles, is kept after a reload, leaves saved tags alone and is not sent to the server
(tags live in this browser; only Completed is posted). Fake student and fake syllabus: the /api calls are answered here.
Run: U2_BASE=http://localhost:3111 python3 ui2/testing/e2e/syllabus_incomplete_tag_journey.py"""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session

SHOTS = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", "snapshots"))
STU = {"UserID": "STU-1", "UserType": "Student", "Name": "Sam", "UiPreference": "next"}
LST = [{"filename": "phys.json", "subject": "Physics", "level": "IGCSE", "code": "0625", "cycle": "2026"}]
SYL = {"pageCount": 4, "tree": [{"code": "1", "title": "Motion", "depth": 0, "content": "speed"}, {"code": "2", "title": "Forces", "depth": 0, "content": ""}]}
# what was saved before this change: must still be there afterwards
OLD = {"phys.json": {"0": {"revise": True}, "1": {"completed": True}}}

def handler(m, p, b, st):
    if p.startswith("/api/me"): return 200, {"enrollments": [{"ServiceID": "S1"}], "services": [{"ServiceID": "S1", "SubjectCode": "0625", "Subject": "Physics", "Course": "IGCSE"}]}
    if p.startswith("/api/syllabus/syllabi/phys.json"): return 200, SYL
    if p.startswith("/api/syllabus/syllabi"): return 200, LST
    if p.startswith("/api/syllabus/"): return 200, {"ok": True, "completions": []}

def run(label, width, height, shot):
    fails = []; done = []
    def check(name, ok, info=""):
        done.append(name); print(label, name, "ok" if ok else f"FAIL {info}", flush=True)
        if not ok: fails.append(name)
    with Session(user=STU, width=width, height=height, state={}) as s:
        s.on(r"^/api/(syllabus|me)", handler)
        s.page.add_init_script("if (!sessionStorage.getItem('seeded')) { localStorage.setItem('syllabusDigitizerTags', %s); sessionStorage.setItem('seeded', '1') }" % json.dumps(json.dumps(OLD)))
        def open_subject():
            s.page.get_by_role("button", name=re.compile("Physics")).click()
            return s.page.get_by_role("group", name="Tags for Motion")
        s.goto("/v2/syllabus"); grp = open_subject(); grp.wait_for(timeout=60000)
        labels = [t.strip() for t in grp.locator("label").all_inner_texts()]
        check("incomplete_is_first", labels == ["Incomplete", "Completed", "Revise", "Memorised", "Doubt", "Practice", "Critical"], labels)
        chip = grp.locator("label", has_text="Incomplete")
        stored = lambda: json.loads(s.page.evaluate("() => localStorage.getItem('syllabusDigitizerTags')"))
        check("starts_off", chip.get_attribute("data-on") == "false")
        chip.click(); s.page.wait_for_timeout(300)
        check("toggles_on", chip.get_attribute("data-on") == "true")
        check("stored_beside_old_tags", stored() == {"phys.json": {"0": {"revise": True, "incomplete": True}, "1": {"completed": True}}}, stored())
        colours = chip.evaluate("e => [getComputedStyle(e).backgroundColor, getComputedStyle(e).color]")
        check("own_colour_white_text", colours == ["rgb(92, 82, 72)", "rgb(255, 255, 255)"], colours)
        s.page.screenshot(path=os.path.join(SHOTS, shot))
        s.page.reload(wait_until="networkidle"); grp = open_subject(); grp.wait_for(timeout=60000)
        chip = grp.locator("label", has_text="Incomplete")
        check("kept_after_reload", chip.get_attribute("data-on") == "true")
        check("old_tags_untouched", grp.locator("label", has_text="Revise").get_attribute("data-on") == "true" and s.page.get_by_role("group", name="Tags for Forces").locator("label", has_text="Completed").get_attribute("data-on") == "true")
        chip.click(); s.page.wait_for_timeout(300)
        check("toggles_off", chip.get_attribute("data-on") == "false" and stored() == OLD, stored())
        posts = [p for m, p, b in s.calls if m == "POST" and "topic-complete" in p]
        check("no_server_post_for_incomplete", posts == [], posts)
        check("no_sideways_scroll", not s.hscroll(), s.hscroll())
        check("no_page_errors", not s.errors, s.errors[:2])
    return done, fails

def main():
    total = []; bad = []
    for label, w, h, shot in (("desktop", 1280, 800, "TKT-0549-incomplete-tag-desktop.png"), ("phone", 390, 844, "TKT-0549-incomplete-tag-phone.png")):
        done, fails = run(label, w, h, shot); total += done; bad += [label + ":" + f for f in fails]
    print(f"{len(total) - len(bad)} of {len(total)} checks passed")
    assert not bad, bad

if __name__ == "__main__":
    main()
