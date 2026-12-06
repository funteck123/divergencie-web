"""Lecture notes dashboard (Management > Lecture notes): totals, chapters with notes counts, chapters without notes, by-subject text, all notes, search, the gaps filter. Fake data (harness)."""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session

def chap(subject, scope, rows): return [{"scope": scope, "subject": subject, "chapter": c, "title": t} for c, t in rows]
CHAPTERS = chap("IGCSE Physics 0625", "igcse physics", [("5", "Thermal physics"), ("6", "Waves"), ("7", "Light")]) + chap("IGCSE Biology 0610", "igcse biology", [("1", "Cells"), ("2", "Enzymes")]) + chap("A Level Physics 9702", "a levels physics", [("1", "Kinematics")])
def note(i, subject, no, scope, title=None, pages=2): return {"id": i, "title": title or i, "subject": subject, "chapter": f"{no} x", "chapterNo": no, "scope": scope, "pages": pages, "updated": 1_700_000_000_000}
NOTES = [{"id": "zn1", "title": "ZNotes Physics", "subject": "IGCSE Physics 0625", "chapter": "7 x", "chapterNo": 7, "scope": "igcse physics", "pages": 9, "updated": 1_700_000_000_000, "kind": "ZNotes"}, note("Notes 5.1", "IGCSE Physics 0625", 5, "igcse physics"), note("Notes 5.2", "IGCSE Physics 0625", 5, "igcse physics"), note("Notes 5.3", "IGCSE Physics 0625", 5, "igcse physics"), note("Notes 6.1", "IGCSE Physics 0625", 6, "igcse physics"), note("Cells 1", "IGCSE Biology 0610", 1, "igcse biology", pages=5)]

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
        # the default view is Gaps: only subjects with a lecture note, each with its chapters that have none, in order; the ZNotes note on chapter 7 does not count
        pg.locator(".u2-ln__gap").first.wait_for(timeout=30000)
        out["gap_count_line"] = pg.locator(".u2-ln__count").inner_text()
        out["gap_subjects"] = pg.locator(".u2-ln__gap").count()
        out["gap_text"] = pg.locator("main").inner_text()
        os.makedirs("snapshots", exist_ok=True); pg.screenshot(path=f"snapshots/v2-lecture-notes-gaps-{width}.png", full_page=True)
        pg.get_by_role("button", name="By subject").click(); pg.wait_for_timeout(300)
        # By subject: one row for EVERY subject: one row for EVERY subject (3 here, one with no notes), under curriculum headings, with a plain count line
        pg.locator(".u2-ln__subject").first.wait_for(timeout=30000)
        out["subject_rows"] = pg.locator(".u2-ln__subject").count()
        out["count_line"] = pg.locator(".u2-ln__count").inner_text()
        out["headings"] = pg.locator(".u2-ln__heading").evaluate_all("els => els.map(e => e.innerText.replace(/\\s+/g, ' '))")
        out["empty_flagged"] = pg.locator(".u2-ln__subject", has_text="Physics 9702").inner_text()
        pg.locator(".u2-ln__subject", has_text="Physics 0625").locator(".u2-ln__head").click()
        out["accordion_rows"] = pg.locator(".u2-ln__chapters tbody tr").count()
        out["accordion_text"] = pg.locator(".u2-ln__chapters").inner_text()
        pg.locator(".u2-ln__subject", has_text="Physics 0625").locator(".u2-ln__head").click()
        pg.get_by_role("button", name="By chapter").click(); pg.wait_for_timeout(500)
        out["chapter_count_line"] = pg.locator(".u2-ln__count").first.inner_text()
        out["groups_closed_at_start"] = "Kinematics" not in pg.locator("main").inner_text() and pg.locator(".u2-group__head").count() == 2  # the two curriculum heads (IGCSE, A Level), all closed
        # the table opens grouped by Curriculum then Course, all closed: open A Level, then its course, and the chapter shows with its status
        pg.locator(".u2-group__head", has_text="Curriculum: A Level").click(); pg.wait_for_timeout(300)
        pg.locator(".u2-group__head", has_text="Course: Physics 9702").click(); pg.wait_for_timeout(300)
        txt = pg.locator("main").inner_text()
        pg.screenshot(path=f"snapshots/v2-lecture-notes-by-chapter-{width}.png", full_page=True)
        out["chapters_open"] = "Kinematics" in txt and "No notes yet" in txt and "Thermal physics" not in txt  # only the opened course shows its chapters
        pg.get_by_role("button", name="Only chapters without notes").click(); pg.wait_for_timeout(400)
        out["gaps_count_line"] = pg.locator(".u2-ln__count").first.inner_text()
        pg.get_by_role("button", name="Only chapters without notes").click()
        pg.get_by_role("button", name="By subject").click(); pg.wait_for_timeout(400)
        txt = pg.locator("main").inner_text()
        out["subjects_text"] = {w: w in txt for w in ("2 of 3 chapters have notes", "1 of 2 chapters have notes", "0 of 1 chapters have notes")}
        pg.get_by_role("button", name="All notes").click(); pg.wait_for_timeout(400)
        out["all_notes"] = "Notes 5.2" in pg.locator("main").inner_text() and "ZNotes Physics" not in pg.locator("main").inner_text()
        pg.get_by_role("searchbox", name="Search lecture notes").fill("cells"); pg.wait_for_timeout(400)
        out["search"] = ("Cells 1" in pg.locator("main").inner_text()) and ("Notes 5.2" not in pg.locator("main").inner_text())
        out["hscroll"] = s.hscroll(); out["errors"] = s.errors[:3]
    return out

bad = []
for w in (1280, 390):
    o = run(w); print(w, o)
    if o["stats"] != ["Notes=5", "Chapters in the syllabus=6", "Chapters with notes=3", "Chapters without notes=3", "Subjects with notes=2 of 3"]: bad.append((w, "stats"))
    if o["gap_count_line"] != "Showing 2 subjects that have notes, 2 chapters without notes" or o["gap_subjects"] != 2 or "Light" not in o["gap_text"] or "Enzymes" not in o["gap_text"] or "Kinematics" in o["gap_text"] or "Thermal physics" in o["gap_text"] or "ZNotes" in o["gap_text"]: bad.append((w, "gaps view"))
    if o["subject_rows"] != 3 or o["count_line"] != "Showing 3 subjects" or "No notes yet" not in o["empty_flagged"] or "Physics 9702" not in o["empty_flagged"]: bad.append((w, "subject rows or count line"))
    if o["headings"] != ["IGCSE (2)", "A Level (1)"] or o["accordion_rows"] != 3 or "Notes 5.1, Notes 5.2, Notes 5.3" not in o["accordion_text"] or "No notes yet" not in o["accordion_text"]: bad.append((w, "headings or accordion"))
    if not o["chapter_count_line"].startswith("Showing 6 chapters in 3 subjects") or not o["groups_closed_at_start"] or not o["chapters_open"] or not o["gaps_count_line"].startswith("Showing 3 chapters"): bad.append((w, "by-chapter view"))
    if o["tab"] != 1 or not all(o["subjects_text"].values()) or not o["all_notes"] or not o["search"]: bad.append((w, "views"))
    if o["hscroll"] or o["errors"]: bad.append((w, "layout or errors"))
print("PASS" if not bad else f"FAIL {bad}")
sys.exit(1 if bad else 0)
