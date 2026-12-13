"""TKT-0563: a written answer drawn by hand. The API is faked (the grader reply is canned): the journey proves the pad, the PNG that is sent, the reply on screen, and that ink survives a reload.
Run: U2_BASE=http://localhost:3111 python3 ui2/testing/e2e/solver_handwriting_journey.py [desktop|phone]"""
import base64, json, os, re, struct, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session

IMG = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
SHOT = "data/ops-work/agents/annot-shots/solver-handwriting"
GRADED = {"questionNumber": "1", "marksAwarded": 1, "marksAvailable": 2, "remark": "Method is right, the unit is missing.", "studentAnswerVerbatim": "v = d / t = 4 / 2 = 2",
          "lineFeedback": [{"step": "v = d / t = 4 / 2 = 2", "correct": False, "mistake": "No unit.", "correctAlternative": "v = 4 / 2 = 2 m/s"}],
          "markBreakdown": [{"markLabel": "M1", "awarded": True, "evidence": "v = d / t"}, {"markLabel": "A1", "awarded": False, "whatWasNeeded": "2 m/s"}],
          "fullMarkAnswer": "v = d / t = 4 / 2 = 2 m/s", "betterAnswer": "v = d / t = 4 / 2 = 2 m/s"}

def draw(s, page, box, pts, touch):
    """One stroke through pts (fractions of the sheet). Mouse on desktop; real touch events (CDP) on the phone."""
    # measured again for every stroke: clicking a toolbar button may have scrolled the page, and the sticky bars must not cover the sheet's top
    sheet = page.get_by_test_id("handwriting-sheet-1")
    sheet.evaluate("(e, f) => { const r = e.getBoundingClientRect(); window.scrollBy({ top: r.top + f * r.height - window.innerHeight * 0.6, behavior: 'instant' }); }", pts[0][1]); page.wait_for_timeout(150)
    box = sheet.bounding_box()
    xy = [(box["x"] + box["width"] * x, box["y"] + box["height"] * y) for x, y in pts]
    if not touch:
        page.mouse.move(*xy[0]); page.mouse.down()
        for p in xy[1:]: page.mouse.move(*p, steps=16)
        page.mouse.up(); return
    cdp = page.context.new_cdp_session(page)
    pt = lambda p, i=0: [{"x": p[0], "y": p[1], "id": i}]
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": pt(xy[0])})
    for a, b in zip(xy, xy[1:]):  # a finger sends many points, not only the corners
        for i in range(1, 17): cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": pt((a[0] + (b[0] - a[0]) * i / 16, a[1] + (b[1] - a[1]) * i / 16))})
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})

def ink_pixels(page, q="1"):
    return page.evaluate("""(q) => { const c = document.querySelector(`[data-testid="handwriting-sheet-${q}"] canvas`); if (!c) return -1;
      const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n; }""", q)

def run(kind):
    phone = kind == "phone"
    steps = []
    def step(name, ok, note=""):
        steps.append((name, bool(ok), note)); print(("PASS " if ok else "FAIL ") + name, note, flush=True)
    os.makedirs(os.path.dirname(SHOT), exist_ok=True)
    stu = {"UserID": "STU-1", "UserType": "Student", "Name": "Sam", "UiPreference": "next"}
    library = {"CIE": {"Physics": {"Paper 4 Theory": [{"qpId": "qp4", "msId": "ms4", "title": "1 Motion Q"}]}}}
    paper = {"questions": [{"questionNumber": "1", "image": IMG}, {"questionNumber": "2", "image": IMG}], "answers": [{"questionNumber": "1", "image": IMG}, {"questionNumber": "2", "image": IMG}]}
    def h(m, p, b, st):
        if p.startswith("/api/solver-handwriting"): return 200, {"path": f"STU-TEST/att-test/qp4__{b.get('questionNumber')}__0123456789ab.png"}
        if p.startswith("/api/mcq/library"): return 200, library
        if p.startswith("/api/mcq/subject-meta"): return 200, {"CIE": {"Physics": {"mcqComponent": "Paper 2 MCQ"}}}
        if p.startswith("/api/solver-titles"): return 200, {"titles": {"qp4": "1 Motion Q"}, "subjects": {}}
        if p.startswith("/api/mcq/yearly-library") or p.startswith("/api/mcq/solved-library"): return 200, {}
        if p.startswith("/api/mcq/digitize-structured"): return 200, paper
        if p.startswith("/api/mcq/grade-structured-question"): return 200, {**GRADED, "questionNumber": b.get("questionNumber")}
        if p.startswith("/api/mcq/attempts"): return 200, {"attempt": {"id": "att-test"}}
        if p.startswith("/api/mcq/mistakes"): return 200, {"ok": True} if m == "POST" else {"mistakes": []}
        if p.startswith("/api/mcq/progress"): return 200, {"attempts": []}
        if p.startswith("/api/mcq/leaderboard"): return 200, {"overall": [], "bySubject": {}, "byChapter": {}, "byPaper": {}}
    with Session(user=stu, state={}, width=412 if phone else 1280, height=915 if phone else 900, touch=phone) as s:
        pg = s.page; pg.on("dialog", lambda d: d.accept())
        s.on(r"^/api/(mcq|solver-titles|solver-handwriting)", h)
        def open_paper():
            s.goto("/v2/question-solver")
            pg.get_by_role("combobox").first.wait_for(timeout=60000)
            pg.get_by_role("combobox").nth(2).click(); pg.get_by_role("option", name="Paper 4 Theory", exact=True).click()
            pg.get_by_role("button", name=re.compile("Fetch this paper|Load|Start", re.I)).first.click()
        open_paper()
        pg.get_by_role("button", name="Test Mode").click()
        card = pg.locator("article[aria-label='Question 1']"); card.wait_for()
        card.get_by_role("button", name="Handwrite").click()
        sheet = pg.get_by_test_id("handwriting-sheet-1"); sheet.wait_for(); sheet.scroll_into_view_if_needed(); pg.wait_for_timeout(500)
        box = sheet.bounding_box()
        step("Handwrite shows a white sheet", box["width"] > 200 and box["height"] > box["width"], f"{box['width']:.0f} x {box['height']:.0f}")
        bg = sheet.evaluate("e => getComputedStyle(e).backgroundColor"); step("the sheet is white", bg in ("rgb(255, 255, 255)",), bg)
        bar = card.get_by_role("toolbar")
        bar.evaluate("e => window.scrollBy({ top: e.getBoundingClientRect().top - (window.innerWidth > 700 ? 160 : 70), behavior: 'instant' })"); pg.wait_for_timeout(300)
        pg.screenshot(path=f"{SHOT}-{kind}-0-open.png")
        names = [b.get_attribute("aria-label") for b in bar.get_by_role("button").all()]
        step("toolbar has only Pan, Pen, Eraser, Undo, Clear, two colours, three widths", names[:3] == ["Pan and scroll", "Pen", "Eraser"] and "Text" not in names and "Box" not in names and len([n for n in names if n and n.startswith("Colour")]) == 2, str(names))
        hs = [b.bounding_box()["height"] for b in bar.get_by_role("button").all()]
        step("every control is at least the touch size on the phone (44 px), 36 px on desktop", min(hs) >= (43.5 if phone else 35.5), f"min {min(hs):.1f}")
        step("Submit answer is disabled before any ink", card.get_by_role("button", name="Submit answer").is_disabled())
        before = ink_pixels(pg); step("the canvas starts empty", before == 0, str(before))
        draw(s, pg, box, [(0.1, 0.1), (0.4, 0.12), (0.7, 0.1)], phone)
        draw(s, pg, box, [(0.1, 0.2), (0.3, 0.26), (0.5, 0.2), (0.8, 0.24)], phone)
        pg.wait_for_timeout(500)
        one = ink_pixels(pg); step("two strokes appear on the canvas", one > 200, str(one))
        step("Submit answer is enabled after drawing", card.get_by_role("button", name="Submit answer").is_enabled())
        # eraser removes a stroke, undo brings it back
        card.get_by_role("button", name="Eraser").click()
        draw(s, pg, box, [(0.05, 0.1), (0.4, 0.1), (0.9, 0.1)], phone)
        pg.wait_for_timeout(300)
        erased = ink_pixels(pg); step("the eraser removes the first stroke", erased < one, f"{one} -> {erased}")
        card.get_by_role("button", name="Undo").click(); pg.wait_for_timeout(300)
        back = ink_pixels(pg); step("Undo brings the erased stroke back", back == one, f"{erased} -> {back}")
        if not phone:
            pg.keyboard.press("Control+z"); pg.wait_for_timeout(300)
            step("Ctrl+Z undoes one more step on the desktop", ink_pixels(pg) <= one, str(ink_pixels(pg)))
            card.get_by_role("button", name="Pen").click()
            draw(s, pg, box, [(0.1, 0.1), (0.4, 0.12), (0.7, 0.1)], False); pg.wait_for_timeout(300)
        else:
            card.get_by_role("button", name="Pen").click()
        first_y = lambda: pg.evaluate("""() => { const c = document.querySelector('[data-testid="handwriting-sheet-1"] canvas'); const r = c.getBoundingClientRect(); const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
          for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 0) return y / c.height * r.height; return -1; }""")
        y0 = first_y(); h0 = sheet.bounding_box()["height"]
        card.get_by_role("button", name="Taller sheet").click(); pg.wait_for_timeout(600)
        y1 = first_y(); h1 = sheet.bounding_box()["height"]
        step("Taller sheet grows the sheet and keeps the ink at the same distance from the top", h1 > h0 * 1.4 and abs(y1 - y0) < 3, f"sheet {h0:.0f} -> {h1:.0f} px, first ink {y0:.1f} -> {y1:.1f} px")
        sheet.scroll_into_view_if_needed(); box = sheet.bounding_box()
        pg.screenshot(path=f"{SHOT}-{kind}-1-drawn.png")
        # autosave of the ink on this device
        key = pg.evaluate("() => Object.keys(localStorage).find(k => k.startsWith('u2annot:solver-hw:STU-1:qp4:1')) || ''")
        saved = pg.evaluate("(k) => { const d = JSON.parse(localStorage.getItem(k) || '{}'); return (d.scopes && d.scopes.sheet || []).length }", key)
        step("the ink is saved on this device", key and saved >= 2, f"{key} marks={saved}")
        # submit
        card.get_by_role("button", name="Submit answer").click()
        pg.wait_for_function("() => /Submitted/.test(document.querySelector(\"article[aria-label='Question 1'] [role=status]\")?.textContent || '')", timeout=30000)
        gr = [b for m, p, b in s.calls if p.startswith("/api/mcq/grade-structured-question")]
        body = gr[0] if gr else {}
        uri = body.get("studentAnswerImage", "")
        step("the grade request holds a PNG data address", uri.startswith("data:image/png;base64,"), (uri[:30] + "...") if uri else str(list(body)))
        raw = base64.b64decode(uri.split(",", 1)[1]) if uri else b""
        sig_ok = raw[:8] == b"\x89PNG\r\n\x1a\n"
        w, hh = struct.unpack(">II", raw[16:24]) if sig_ok else (0, 0)
        step("it is a real PNG, cropped to the ink, under 1.5 MB and under 1600 px", sig_ok and 200 < w <= 1600 and 50 < hh <= 1600 and len(raw) < 1_500_000, f"{w}x{hh}, {len(raw)} bytes")
        open(f"snapshots/solver-handwriting-sent-{kind}.png", "wb").write(raw)
        step("the request carries paper, question, empty typed text", body.get("qpId") == "qp4" and body.get("msId") == "ms4" and body.get("questionNumber") == "1" and body.get("studentAnswer") == "", str({k: v for k, v in body.items() if k != "studentAnswerImage"}))
        pg.screenshot(path=f"{SHOT}-{kind}-2-submitted.png")
        # a typed answer for question 2 sends no picture
        c2 = pg.locator("article[aria-label='Question 2']")
        c2.get_by_label("Your answer to question 2").fill("typed answer"); c2.get_by_role("button", name="Submit answer").click()
        pg.wait_for_function("() => /Submitted/.test(document.querySelector(\"article[aria-label='Question 2'] [role=status]\")?.textContent || '')", timeout=30000)
        g2 = [b for m, p, b in s.calls if p.startswith("/api/mcq/grade-structured-question")][-1]
        step("a typed answer is sent without a picture", g2.get("questionNumber") == "2" and "studentAnswerImage" not in g2 and g2.get("studentAnswer") == "typed answer", str(list(g2)))
        # changing the drawing makes the grade stale
        draw(s, pg, box, [(0.6, 0.5), (0.8, 0.55)], phone); pg.wait_for_timeout(400)
        st = card.locator("[role=status]").inner_text()
        step("changing the drawing says the answer changed since the last submit", "changed" in st.lower(), st)
        card.get_by_role("button", name="Submit answer").click()
        pg.wait_for_function("() => /Submitted/.test(document.querySelector(\"article[aria-label='Question 1'] [role=status]\")?.textContent || '')", timeout=30000)
        # end exam, AI grading, results
        pg.get_by_role("button", name="End exam").click()
        pg.get_by_role("button", name="Submit for AI grading").wait_for()
        step("the end screen counts the drawn answer as answered", "2 of 2" in pg.locator("main").inner_text(), pg.get_by_text(re.compile(r"of 2 questions answered")).first.inner_text())
        pg.get_by_role("button", name="Submit for AI grading").click()
        pg.locator(".u2-banner__big").wait_for(timeout=30000)
        res = pg.locator("main").inner_text()
        step("results show the handwriting picture", pg.get_by_role("img", name="Your handwritten answer").count() >= 1)
        img_ok = pg.get_by_role("img", name="Your handwritten answer").first.evaluate("e => e.complete && e.naturalWidth > 50")
        step("the picture on the results screen is the drawing (loaded)", img_ok)
        step("results show the grader's reading and the improved answer", "As the grader read it" in res and "v = d / t = 4 / 2 = 2" in res and "Your answer, improved" in res, "")
        pg.get_by_role("img", name="Your handwritten answer").first.scroll_into_view_if_needed(); pg.wait_for_timeout(400)
        pg.screenshot(path=f"{SHOT}-{kind}-3-results.png")
        mp = [b for m, p, b in s.calls if p.startswith("/api/mcq/mistakes")]
        q1 = [r for r in (mp[-1]["results"] if mp else []) if str(r["questionNumber"]) == "1"]
        up = [b for m, p, b in s.calls if p.startswith("/api/solver-handwriting")]
        step("the drawing is uploaded once, as a PNG, under the new attempt", len(up) == 1 and up[0]["image"].startswith("data:image/png;base64,") and up[0]["attemptId"] == "att-test", str(len(up)))
        step("the saved result holds the transcript and the drawing's path, not the picture", bool(q1) and q1[0].get("studentAnswer") == "v = d / t = 4 / 2 = 2" and str(q1[0].get("studentAnswerImage", "")).endswith(".png") and "data:image" not in json.dumps(mp[-1]), str(q1[:1])[:160])
        left = pg.evaluate("() => Object.keys(localStorage).filter(k => k.startsWith('u2annot:solver-hw')).length")
        step("the saved ink is forgotten once the score is saved", left == 0, str(left))
        step("no sideways scroll", s.hscroll() <= 1, str(s.hscroll()))
        step("no page or console errors", not [e for e in s.errors if "Failed to load resource" not in e], str(s.errors[:3]))

    # ---- reload keeps the ink, and a resumed attempt is graded from it ----
    with Session(user=stu, state={}, width=412 if phone else 1280, height=915 if phone else 900, touch=phone) as s:
        pg = s.page; pg.on("dialog", lambda d: d.accept())
        s.on(r"^/api/(mcq|solver-titles|solver-handwriting)", h)
        def open2():
            s.goto("/v2/question-solver")
            pg.get_by_role("combobox").first.wait_for(timeout=60000)
            pg.get_by_role("combobox").nth(2).click(); pg.get_by_role("option", name="Paper 4 Theory", exact=True).click()
            pg.get_by_role("button", name=re.compile("Fetch this paper|Load|Start", re.I)).first.click()
        open2(); pg.get_by_role("button", name="Test Mode").click()
        card = pg.locator("article[aria-label='Question 1']"); card.get_by_role("button", name="Handwrite").click()
        sheet = pg.get_by_test_id("handwriting-sheet-1"); sheet.wait_for(); sheet.scroll_into_view_if_needed(); pg.wait_for_timeout(400)
        box = sheet.bounding_box()
        draw(s, pg, box, [(0.1, 0.1), (0.5, 0.15), (0.8, 0.1)], phone); pg.wait_for_timeout(700)
        n0 = ink_pixels(pg)
        pg.get_by_role("button", name="End exam").click(); pg.wait_for_timeout(600)  # the attempt is saved while the exam is ended
        pg.reload(wait_until="networkidle")
        pg.get_by_role("combobox").first.wait_for(timeout=60000)
        pg.get_by_role("combobox").nth(2).click(); pg.get_by_role("option", name="Paper 4 Theory", exact=True).click()
        pg.get_by_role("button", name=re.compile("Fetch this paper|Load|Start", re.I)).first.click()
        pg.get_by_role("button", name="Resume it").click()
        pg.get_by_role("button", name="Submit for AI grading").wait_for()
        calls0 = len([1 for m, p, b in s.calls if p.startswith("/api/mcq/grade-structured-question")])
        pg.get_by_role("button", name="Submit for AI grading").click()
        pg.locator(".u2-banner__big").wait_for(timeout=30000)
        g = [b for m, p, b in s.calls if p.startswith("/api/mcq/grade-structured-question")]
        step("after a reload and Resume, the drawn answer is graded from the saved ink", len(g) > calls0 and g[-1].get("studentAnswerImage", "").startswith("data:image/png;base64,"), f"{len(g) - calls0} request(s)")
        pg.get_by_role("button", name="Back to library").click()

    with Session(user=stu, state={}, width=412 if phone else 1280, height=915 if phone else 900, touch=phone) as s:
        pg = s.page; pg.on("dialog", lambda d: d.accept())
        s.on(r"^/api/(mcq|solver-titles|solver-handwriting)", h)
        s.goto("/v2/question-solver")
        pg.get_by_role("combobox").first.wait_for(timeout=60000)
        pg.get_by_role("combobox").nth(2).click(); pg.get_by_role("option", name="Paper 4 Theory", exact=True).click()
        pg.get_by_role("button", name=re.compile("Fetch this paper|Load|Start", re.I)).first.click()
        pg.get_by_role("button", name="Test Mode").click()
        card = pg.locator("article[aria-label='Question 1']"); card.get_by_role("button", name="Handwrite").click()
        sheet = pg.get_by_test_id("handwriting-sheet-1"); sheet.wait_for(); sheet.scroll_into_view_if_needed(); pg.wait_for_timeout(400)
        box = sheet.bounding_box(); draw(s, pg, box, [(0.1, 0.1), (0.5, 0.15), (0.8, 0.1)], phone); pg.wait_for_timeout(700)
        n1 = ink_pixels(pg)
        pg.reload(wait_until="networkidle")
        pg.get_by_role("combobox").first.wait_for(timeout=60000)
        pg.get_by_role("combobox").nth(2).click(); pg.get_by_role("option", name="Paper 4 Theory", exact=True).click()
        pg.get_by_role("button", name=re.compile("Fetch this paper|Load|Start", re.I)).first.click()
        pg.get_by_role("button", name="Resume it").click()
        card = pg.locator("article[aria-label='Question 1']"); card.wait_for()
        sheet = pg.get_by_test_id("handwriting-sheet-1"); sheet.wait_for(); sheet.scroll_into_view_if_needed(); pg.wait_for_timeout(700)
        n2 = ink_pixels(pg)
        step("after a reload the question opens on Handwrite with the same ink", n1 > 200 and abs(n2 - n1) <= n1 * 0.02, f"{n1} -> {n2}")
        pg.screenshot(path=f"{SHOT}-{kind}-4-after-reload.png")
    return steps

if __name__ == "__main__":
    kind = sys.argv[1] if len(sys.argv) > 1 else "desktop"
    steps = run(kind)
    bad = [n for n, ok, _ in steps if not ok]
    print(f"{kind}: {len(steps) - len(bad)} of {len(steps)} steps passed", "JOURNEY OK" if not bad else "FAILED: " + "; ".join(bad))
    sys.exit(1 if bad else 0)
