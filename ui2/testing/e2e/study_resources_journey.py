"""TKT-0509: the DC Study Resources page lists the shared notes by subject, then chapter (in syllabus order); the type chips show only with more than one type;
a student reaches the page from My Dashboard's Resources; the Question Solver no longer carries the notes list. No sideways scroll at phone width."""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session

NOTES = [
    {"id": "n1", "title": "Biology: reproduction", "subject": "IGCSE Biology 0610", "chapter": "16 Reproduction", "chapterNo": 16, "pages": 2, "updated": 1},
    {"id": "n2", "title": "Biology: biological molecules", "subject": "IGCSE Biology 0610", "chapter": "4 Biological molecules", "chapterNo": 4, "pages": 15, "updated": 1},
    {"id": "n3", "title": "Chemistry: acids", "subject": "IGCSE Chemistry 0620", "chapter": "7 Acids, bases and salts", "chapterNo": 7, "pages": 1, "updated": 1},
    {"id": "n4", "title": "ZNotes Chemistry", "subject": "IGCSE Chemistry 0620", "chapter": "7 Acids, bases and salts", "chapterNo": 7, "pages": 9, "updated": 1, "kind": "ZNotes"},
]
# TKT-0449: the syllabus chapters come with the notes; a chapter with no note reads "No lecture notes yet"
CHAPTERS = [{"scope": "igcse biology", "subject": "IGCSE Biology 0610", "chapter": c, "title": t} for c, t in (("1", "Cells"), ("4", "Biological molecules"), ("5", "Enzymes"), ("16", "Reproduction"))] + [
    {"scope": "igcse chemistry", "subject": "IGCSE Chemistry 0620", "chapter": c, "title": t} for c, t in (("1", "States of matter"), ("7", "Acids, bases and salts"))]
stu = {"UserID": "STU-1", "UserType": "Student", "Name": "Sam", "UiPreference": "next"}

def run(width):
    out = {}
    with Session(user=stu, state={}, width=width) as s:
        s.on(r"^/api/dcnotes", lambda m, p, b, st: (200, {"notes": NOTES, "chapters": CHAPTERS}) if m == "GET" else None)
        s.on(r"^/api/", lambda m, p, b, st: (200, {}) if m == "GET" else None)
        s.goto("/v2/study-resources")
        s.page.get_by_role("heading", name="DC Study Resources", level=1).wait_for(timeout=90000)
        s.page.locator(".u2-sres__group").first.wait_for(timeout=30000)
        out["subjects"] = s.page.locator(".u2-sres__group > h2").all_inner_texts()
        out["bio_chapters"] = s.page.locator(".u2-sres__group").first.locator("h3").all_inner_texts()  # syllabus order, not list order
        out["missing"] = s.page.locator(".u2-sres__missing").all_inner_texts()
        out["chem_chapters"] = s.page.locator(".u2-sres__group").nth(1).locator("h3").all_inner_texts()
        out["links"] = s.page.locator(".u2-sres a").evaluate_all("e => e.map(x => x.getAttribute('href'))")
        out["chips"] = s.page.get_by_role("group", name="Type of resource").get_by_role("button").all_inner_texts()
        s.page.get_by_role("button", name="ZNotes").click()
        out["after_znotes"] = s.page.locator(".u2-sres a").all_inner_texts()
        s.page.get_by_role("button", name="All").click()
        s.page.get_by_role("searchbox", name="Find a resource").fill("acids")
        out["found"] = s.page.locator(".u2-sres a").all_inner_texts()
        out["missing_while_searching"] = s.page.locator(".u2-sres__missing").count()  # a chapter with no match is hidden, not listed as missing
        out["hscroll"] = s.hscroll(); out["errors"] = [e for e in s.errors if "Failed to load resource" not in e][:3]
        s.goto("/v2/question-solver"); s.page.get_by_role("heading", name="Question Solver", level=1).wait_for(timeout=90000); s.page.wait_for_timeout(1500)
        out["notes_in_solver"] = s.page.locator(".u2-dcnotes").count()
    return out

bad = []
for w in (1280, 390):
    o = run(w); print(w, o)
    if o["subjects"] != ["IGCSE Biology 0610", "IGCSE Chemistry 0620"] or o["bio_chapters"] != ["1 Cells", "4 Biological molecules", "5 Enzymes", "16 Reproduction"] or o["missing"] != ["No lecture notes yet"] * 3 or o["chem_chapters"] != ["1 States of matter", "7 Acids, bases and salts"] or o["missing_while_searching"] != 0: bad.append((w, "order"))
    if o["links"][0] != "/whiteboard.html?note=n2" or o["chips"] != ["All", "DC Notes", "ZNotes"] or o["after_znotes"] != ["ZNotes Chemistry"] or sorted(o["found"]) != ["Chemistry: acids", "ZNotes Chemistry"]: bad.append((w, "links or chips"))
    if o["hscroll"] or o["errors"] or o["notes_in_solver"]: bad.append((w, "layout, errors or solver"))
print("PASS" if not bad else f"FAIL {bad}")
sys.exit(1 if bad else 0)
