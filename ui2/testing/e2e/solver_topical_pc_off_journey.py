"""TKT-0455: a topical THEORY paper works with the PC solver service OFF. Library, subject list, titles, paper load (digitize-structured) and grading
(grade-structured-question) come from the real site's /api/mcq proxy, read with the Management token. Only the signed-in student is mocked, and attempts, mistakes
and progress are mocked, so nothing is saved. The one real write-free call that costs anything is the grading call (free models).
Run: U2_BASE=https://www.divergencie.co.uk python3 ui2/testing/e2e/solver_topical_pc_off_journey.py [desktop|phone]"""
import json, os, re, sys, time, urllib.request
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session

cfg = json.load(open(os.path.expanduser("~/.dcp1/config.json"))); BASE = cfg["baseUrl"].rstrip("/")
QP, MS = "1h5V-TDJa3c_zMUlVa08HJQNesUGaroIR", "1mwvdBEjlUYMGXLdmdr870i4h6DxFq47G"
ANSWER = "A metre rule measures length. A stopwatch measures time. I read the rule at eye level to avoid a parallax error."
SHOT = "snapshots/solver-topical-pc-off"

def live(path, body=None):
    req = urllib.request.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers={"Authorization": "Bearer " + cfg["token"], "Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(req, timeout=300))

def run(kind):
    phone = kind == "phone"
    out, steps, t = {}, [], {}
    def step(name, ok, note=""):
        steps.append((name, ok, note)); print(("PASS " if ok else "FAIL ") + name, note, flush=True)
    stu = {"UserID": "STU-1", "UserType": "Student", "Name": "Sam", "UiPreference": "next"}
    cache, timing = {}, {}
    def timed(key, fn):
        t0 = time.time(); r = fn(); timing.setdefault(key, []).append(round(time.time() - t0, 1)); return r
    def h(m, p, b, st):
        if p.startswith("/api/mcq/digitize-structured"):
            return 200, timed("digitize-structured", lambda: live("/api/mcq/digitize-structured", b))
        if p.startswith("/api/mcq/grade-structured-question"):
            try: return 200, timed("grade", lambda: live("/api/mcq/grade-structured-question", b))
            except Exception as e: return 500, {"error": "live call failed: %s" % str(e)[:200]}
        if m == "GET" and re.match(r"/api/(mcq/(library|subject-meta|yearly-library|solved-library)|solver-titles)", p):
            return 200, cache.setdefault(p, timed(p.split("?")[0], lambda: live(p)))
        if p.startswith("/api/mcq/attempts"): return 200, {"attempt": {"id": "att-test"}}
        if p.startswith("/api/mcq/mistakes"): return 200, {"ok": True} if m == "POST" else {"mistakes": []}
        if p.startswith("/api/mcq/progress"): return 200, {"attempts": []}
        if p.startswith("/api/mcq/leaderboard"): return 200, {"overall": [], "bySubject": {}, "byChapter": {}, "byPaper": {}}
    with Session(user=stu, state={}, width=412 if phone else 1280, height=915 if phone else 900, touch=phone) as s:
        pg = s.page; pg.on("dialog", lambda d: d.accept())
        s.on(r"^/api/(mcq|solver-titles)", h)
        t0 = time.time(); s.goto("/v2/question-solver")
        pg.get_by_role("combobox").first.wait_for(timeout=90000); t["library_ready_s"] = round(time.time() - t0, 1)
        step("picker opens with the library", True, f"{t['library_ready_s']}s")
        def pick(i, name, exact=True):
            pg.get_by_role("combobox").nth(i).click(); pg.get_by_role("option", name=name, exact=exact).click()
        pick(0, "IGCSE"); pick(1, "Physics"); pick(2, "Paper 4: Theory (Extended)")
        boxes = [c.inner_text().replace("▾", "").strip()[:50] for c in pg.get_by_role("combobox").all()]; out["boxes_after_component"] = boxes
        step("board, subject, component chosen", boxes[:3] == ["IGCSE", "Physics", "Paper 4: Theory (Extended)"], str(boxes))
        # paper type: topical (the box shows only when the subject has more than one kind)
        labels = [pg.get_by_text("Paper Type", exact=True).count()]
        if labels[0]:
            cb = pg.get_by_role("combobox").nth(3); out["paper_type_now"] = cb.inner_text().replace("▾", "").strip()
            if not re.search("topical", out["paper_type_now"], re.I):
                cb.click(); pg.get_by_role("option", name=re.compile("topical", re.I)).first.click()
            out["paper_type_now"] = pg.get_by_role("combobox").nth(3).inner_text().replace("▾", "").strip()
        step("paper type is topical", bool(re.search("topical|worksheet", out.get("paper_type_now", "topical"), re.I)), out.get("paper_type_now", "(no Paper Type box)"))
        # chapter then paper
        ch = pg.get_by_text("Chapter", exact=True)
        ch_ok = ch.count() > 0
        if ch_ok:
            idx = [i for i, c in enumerate(pg.get_by_role("combobox").all()) if re.search("All chapters", c.inner_text())]
            pg.get_by_role("combobox").nth(idx[0]).click()
            opts = [o.inner_text() for o in pg.get_by_role("option").all()]; out["chapters_first"] = opts[:3]
            pg.get_by_role("option", name=re.compile(r"^1\.1\b|Length")).first.click()
        pg.wait_for_timeout(400)
        paper_box = pg.get_by_role("combobox").last; paper_box.click()
        paper_opts = [o.inner_text() for o in pg.get_by_role("option").all()]; out["paper_options"] = paper_opts[:6]
        want = pg.get_by_role("option", name=re.compile(r"Ch1\.1 Length & Time \(Theory\) Worksheet 1(?!\d)"))
        found = want.count() > 0
        step("Ch1.1 Length & Time (Theory) Worksheet 1 is in the paper list", found, str(paper_opts[:4]))
        if not found: pg.screenshot(path=f"{SHOT}-{kind}-picker.png"); return steps, out, timing, s.errors
        want.first.click(); pg.wait_for_timeout(300)
        out["paper_box"] = pg.get_by_role("combobox").last.inner_text(); pg.screenshot(path=f"{SHOT}-{kind}-1-picker.png")
        # is it the paper with the right ids? the picker keeps only titles, so the load call proves it
        t0 = time.time()
        pg.get_by_role("button", name=re.compile("Fetch this paper|Load|Start", re.I)).first.click()
        pg.get_by_role("button", name="Test Mode").wait_for(timeout=120000); t["load_s"] = round(time.time() - t0, 1)
        loaded = [b for m, p, b in s.calls if p.startswith("/api/mcq/digitize-structured")]
        step("paper loads (digitize-structured)", len(loaded) == 1 and loaded[0].get("qpId") == QP and loaded[0].get("msId") == MS, f"{t['load_s']}s body={loaded[:1]}")
        out["ready_line"] = pg.get_by_role("status").first.inner_text()
        pg.get_by_role("button", name="Practice Mode").click()
        img = pg.get_by_role("img", name="Question 1", exact=True); img.wait_for(timeout=60000); pg.wait_for_timeout(800)
        info = img.evaluate("e => ({ok: e.complete && e.naturalWidth > 50, w: e.naturalWidth, h: e.naturalHeight, src: e.src.slice(0, 22)})")
        step("practice mode shows question 1 picture", info["ok"], str(info)); pg.screenshot(path=f"{SHOT}-{kind}-2-practice-q1.png")
        pg.get_by_role("tab", name="Answer").first.click()
        ms = pg.get_by_role("img", name="Mark scheme for question 1", exact=True); ms.wait_for(timeout=30000); pg.wait_for_timeout(500)
        mi = ms.evaluate("e => ({ok: e.complete && e.naturalWidth > 50, w: e.naturalWidth, h: e.naturalHeight})")
        step("practice mode shows question 1 mark scheme picture", mi["ok"], str(mi)); pg.screenshot(path=f"{SHOT}-{kind}-3-practice-ms.png")
        out["question_strip"] = [b.get_attribute("aria-label") for b in pg.locator(".u2-qstrip button").all()][:12]
        pg.get_by_role("button", name="Done practicing").click()
        # test mode: pick the same paper again (the picker starts over after practice)
        pg.get_by_role("combobox").first.wait_for(); pick(0, "IGCSE"); pick(1, "Physics"); pick(2, "Paper 4: Theory (Extended)")
        idx = [i for i, c in enumerate(pg.get_by_role("combobox").all()) if re.search("All chapters", c.inner_text())]
        if idx:
            pg.get_by_role("combobox").nth(idx[0]).click(); pg.get_by_role("option", name=re.compile(r"^1\.1\b|Length")).first.click(); pg.wait_for_timeout(300)
        pg.get_by_role("combobox").last.click(); pg.get_by_role("option", name=re.compile(r"Ch1\.1 Length & Time \(Theory\) Worksheet 1(?!\d)")).first.click()
        pg.get_by_role("button", name=re.compile("Fetch this paper|Load|Start", re.I)).first.click()
        pg.get_by_role("button", name="Test Mode").click()
        pg.get_by_role("img", name="Question 1", exact=True).wait_for(timeout=60000)
        pg.get_by_role("button", name=re.compile(r"^Question 2\b")).first.click(); pg.wait_for_timeout(600)
        q2 = pg.get_by_role("img", name="Question 2", exact=True); q2.wait_for(timeout=30000); pg.wait_for_timeout(600)
        qi = q2.evaluate("e => ({ok: e.complete && e.naturalWidth > 50, w: e.naturalWidth, h: e.naturalHeight})")
        step("test mode shows question 2 picture", qi["ok"], str(qi)); pg.screenshot(path=f"{SHOT}-{kind}-4-test-q2.png")
        card = pg.locator("article[aria-label='Question 2']")  # every question has its own Submit answer button
        box = card.get_by_label("Your answer to question 2", exact=True); box.fill(ANSWER)
        sub = card.get_by_role("button", name="Submit answer"); out["submit_enabled"] = sub.is_enabled()
        t0 = time.time(); sub.click()
        st = pg.locator("article[aria-label='Question 2'] [role=status]")
        try:
            pg.wait_for_function("() => { const e = document.querySelector(\"article[aria-label='Question 2'] [role=status]\"); return e && /Submitted|failed|Could not|error/i.test(e.textContent) }", timeout=300000)
        except Exception: pass
        t["grade_s"] = round(time.time() - t0, 1); out["status_text"] = st.inner_text()
        step("answer is graded (status says Submitted)", "Submitted" in out["status_text"], f"{t['grade_s']}s status={out['status_text']!r}")
        pg.screenshot(path=f"{SHOT}-{kind}-5-after-submit.png")
        gr = [b for m, p, b in s.calls if p.startswith("/api/mcq/grade-structured-question")]
        step("grade request carried paper, question and answer", len(gr) == 1 and gr[0].get("qpId") == QP and gr[0].get("msId") == MS and gr[0].get("questionNumber") == "2" and gr[0].get("studentAnswer") == ANSWER, str({k: (v if k != "studentAnswer" else v[:20] + "...") for k, v in (gr[0] if gr else {}).items()}))
        # where does the feedback show? submit the quiz and read the results
        pg.get_by_role("button", name="End exam").click()
        pg.get_by_role("button", name="Submit for AI grading").wait_for(timeout=60000); pg.screenshot(path=f"{SHOT}-{kind}-6a-end-screen.png")
        t0 = time.time(); pg.get_by_role("button", name="Submit for AI grading").click()
        try:
            pg.wait_for_function("() => [...document.querySelectorAll('.u2-banner__big')].some(e => /\\d+\\s*\\/\\s*\\d+/.test(e.textContent))", timeout=200000)
        except Exception as e: out["result_wait_error"] = str(e)[:200]; out["alert_text"] = " | ".join(a.inner_text()[:200] for a in pg.get_by_role("alert").all())
        t["final_grading_s"] = round(time.time() - t0, 1)
        out["score_banner"] = pg.locator(".u2-banner__big").inner_text(); pg.screenshot(path=f"{SHOT}-{kind}-6-results.png")
        res_txt = pg.locator("main").inner_text()
        out["results_has_remark_or_marks"] = bool(re.search(r"\d+\s*/\s*\d+", res_txt))
        step("results screen shows a score", bool(re.search(r"\d+\s*/\s*\d+", out["score_banner"])), out["score_banner"])
        # open question 2's feedback
        for name in ("Show feedback", "Show details", "Show the working", "Show"):
            b = pg.get_by_text(re.compile("^" + name)).first
            if b.count(): b.click(); break
        pg.wait_for_timeout(600)
        fb = pg.locator(".u2-feedback")
        out["feedback_blocks"] = fb.count()
        if fb.count(): out["feedback_text"] = fb.first.inner_text()[:700]; fb.first.scroll_into_view_if_needed(); pg.screenshot(path=f"{SHOT}-{kind}-7-feedback.png")
        out["results_text_head"] = res_txt[:900]
        step("feedback (your answer, mark-by-mark) is on screen", fb.count() > 0 and "Your answer" in out.get("feedback_text", ""), f"{fb.count()} block(s)")
        out["horizontal_overflow"] = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        step("page does not scroll sideways", out["horizontal_overflow"] <= 1, str(out["horizontal_overflow"]))
        step("no page or console errors", not [e for e in s.errors if "Failed to load resource" not in e], str(s.errors[:3]))
        att = [b for m, p, b in s.calls if p.startswith("/api/mcq/attempts")]; out["attempt_post_mocked"] = len(att)
    out["timings"] = t
    return steps, out, timing, s.errors

if __name__ == "__main__":
    kind = sys.argv[1] if len(sys.argv) > 1 else "desktop"
    steps, out, timing, errs = run(kind)
    print(json.dumps(out, indent=1, default=str)); print("live call timings (s):", json.dumps(timing))
    bad = [n for n, ok, _ in steps if not ok]
    print(f"{kind}: {len(steps) - len(bad)} of {len(steps)} steps passed", "JOURNEY OK" if not bad else "FAILED: " + "; ".join(bad))
    sys.exit(1 if bad else 0)
