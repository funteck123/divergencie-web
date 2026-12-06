"""Lecture notes dashboard (Management > Lecture notes): totals, chapters with notes counts, chapters without notes, by-subject text, all notes, search, the gaps filter. Fake data (harness)."""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session

def chap(subject, scope, rows): return [{"scope": scope, "subject": subject, "chapter": c, "title": t} for c, t in rows]
CHAPTERS = chap("IGCSE Physics 0625", "igcse physics", [("5", "Thermal physics"), ("6", "Waves"), ("7", "Light")]) + chap("IGCSE Biology 0610", "igcse biology", [("1", "Cells"), ("2", "Enzymes")]) + chap("A Level Physics 9702", "a levels physics", [("1", "Kinematics")])
def note(i, subject, no, scope, title=None, pages=2): return {"id": i, "title": title or i, "subject": subject, "chapter": f"{no} x", "chapterNo": no, "scope": scope, "pages": pages, "updated": 1_700_000_000_000}
NOTES = [note("Notes 5.1", "IGCSE Physics 0625", 5, "igcse physics"), note("Notes 5.2", "IGCSE Physics 0625", 5, "igcse physics"), note("Notes 5.3", "IGCSE Physics 0625", 5, "igcse physics"), note("Notes 6.1", "IGCSE Physics 0625", 6, "igcse physics"), note("Cells 1", "IGCSE Biology 0610", 1, "igcse biology", pages=5)]

def run(width):
    out = {}
    with Session(state={}, width=width) as s:
        s.on(r"^/api/dcnotes", lambda m, p, b, st: (200, {"notes": NOTES, "chapters": CHAPTERS}) if m == "GET" else None)
        s.goto("/v2/management/lecture-notes")
        pg = s.page
        pg.get_by_role("heading", name="Lecture notes", level=1).wait_for(timeout=90000)
        pg.locator(".u2-rec__stat").first.wait_for(timeout=30000)
        pg.screenshot(path=f"snapshots/v2-lecture-notes-admin-{width}.png", full_page=True)
        out["stats"] = pg.locator(".u2-rec__stat").evaluate_all("els => els.map(e => e.querySelector('dt').innerText + '=' + e.querySelector('dd').innerText)")
        out["tab"] = pg.get_by_role("navigation", name="Sections").get_by_role("link", name="Lecture notes").count()
        pg.locator("table, .u2-cards").first.wait_for(timeout=30000)
        out["status_words"] = sorted(set(pg.locator(".u2-badge, [class*=badge]").all_inner_texts()))
        out["body_has"] = {w: w in pg.locator("main").inner_text() for w in ("Thermal physics", "No notes yet", "Has notes")}
        pg.get_by_role("button", name="Only chapters without notes").click(); pg.wait_for_timeout(400)
        txt = pg.locator("main").inner_text()
        out["gaps_hides_covered"] = "Thermal physics" not in txt and "Light" in txt and "Enzymes" in txt
        pg.get_by_role("button", name="Only chapters without notes").click()
        pg.get_by_role("button", name="By subject").click(); pg.wait_for_timeout(400)
        txt = pg.locator("main").inner_text()
        out["subjects_text"] = {w: w in txt for w in ("2 of 3 chapters", "1 of 2 chapters", "0 of 1 chapters")}
        pg.get_by_role("button", name="All notes").click(); pg.wait_for_timeout(400)
        out["all_notes"] = "Notes 5.2" in pg.locator("main").inner_text()
        pg.get_by_role("searchbox", name="Search lecture notes").fill("cells"); pg.wait_for_timeout(400)
        out["search"] = ("Cells 1" in pg.locator("main").inner_text()) and ("Notes 5.2" not in pg.locator("main").inner_text())
        out["hscroll"] = s.hscroll(); out["errors"] = s.errors[:3]
    return out

bad = []
for w in (1280, 390):
    o = run(w); print(w, o)
    if o["stats"] != ["Notes=5", "Chapters in the syllabus=6", "Chapters with notes=3", "Chapters without notes=3", "Subjects with notes=2 of 3", "Pages of notes=13"]: bad.append((w, "stats"))
    if o["tab"] != 1 or not all(o["body_has"].values()) or not o["gaps_hides_covered"] or not all(o["subjects_text"].values()) or not o["all_notes"] or not o["search"]: bad.append((w, "views"))
    if o["hscroll"] or o["errors"]: bad.append((w, "layout or errors"))
print("PASS" if not bad else f"FAIL {bad}")
sys.exit(1 if bad else 0)
