import http.server, json, os, re, socketserver, sys, threading
from playwright.sync_api import sync_playwright

# TKT-0426: View notes opens our own viewer (not a bare tab); pages are drawn, the counter and zoom work, and the Download button inside it saves the file.
# Fake student, fake library, a real 30-page PDF made on the spot; the page's /api calls are answered here, nothing real is touched.
BASE = os.environ.get("U2_BASE", "http://localhost:3111")
def make_pdf(pages=30):
    import fitz
    d = fitz.open()
    for i in range(pages):
        p = d.new_page(); p.insert_text((72, 120), f"Fake ZNotes page {i + 1}", fontsize=28)
    return d.tobytes()
PDF = make_pdf()
STU = {"UserID": "STU-1", "UserType": "Student", "Name": "Test Student", "UiPreference": "next"}
COMP = "ZNotes: Theory"
PAPER = {"board": "IGCSE", "subject": "Physics", "component": COMP, "year": 2024, "session": "Notes", "paperId": "znotes_physics_theory", "title": "ZNotes -- Physics Theory"}
# The PDF comes from a tiny real server over a real connection, answered the way our server answers (inline, not attachment): a reply made up by the
# test tool itself would not behave like a real download.
class PdfServer(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200); self.send_header("Content-Type", "application/pdf"); self.send_header("Content-Disposition", 'inline; filename="server-name.pdf"'); self.send_header("Content-Length", str(len(PDF))); self.end_headers(); self.wfile.write(PDF)
    def log_message(self, *a): pass
_srv = socketserver.TCPServer(("127.0.0.1", 0), PdfServer); PDF_PORT = _srv.server_address[1]; threading.Thread(target=_srv.serve_forever, daemon=True).start()
def handle(route):
    u = route.request.url; path = u.split(BASE.split("//")[1], 1)[1]
    if path.startswith("/api/mcq/yearly-pdf"):
        if BASE.startswith("https:"):  # a secure page will not be redirected to the local server, so the file is answered directly
            return route.fulfill(status=200, content_type="application/pdf", headers={"Content-Disposition": 'inline; filename="ZNotes -- Physics Theory.pdf"'}, body=PDF)
        return route.continue_(url=f"http://127.0.0.1:{PDF_PORT}/pdf")
    body = {}
    if path.startswith("/api/mcq/library"): body = {"IGCSE": {"Physics": {COMP: []}}}
    elif path.startswith("/api/mcq/yearly-library"): body = {"IGCSE": {"Physics": {COMP: [PAPER]}}}
    elif path.startswith("/api/mcq/subject-meta"): body = {"IGCSE": {"Physics": {}}}
    elif path.startswith("/api/mcq/paper-titles"): body = {"titles": {}, "subjects": {}}
    return route.fulfill(status=200, content_type="application/json", body=json.dumps(body))
def check(label, ctx_args):
    with sync_playwright() as pw:
        b = pw.chromium.launch(); ctx = b.new_context(accept_downloads=True, **ctx_args)
        ctx.route(re.compile(r"https?://[^/]*sentry\.io/.*"), lambda r: r.abort())
        ctx.add_init_script("localStorage.setItem('dcp1_user', %s)" % json.dumps(json.dumps(STU)))
        page = ctx.new_page(); page.set_default_timeout(90000); errs = []; popups = []
        page.on("pageerror", lambda e: errs.append(str(e)[:200])); ctx.on("page", lambda p: popups.append(p.url))
        page.route(BASE + "/api/**", handle)
        page.goto(BASE + "/v2/question-solver", wait_until="networkidle", timeout=240000)
        page.get_by_label("Board").click(); page.get_by_role("option", name="IGCSE").click()
        page.get_by_label("Subject").click(); page.get_by_role("option", name="Physics").click()
        page.get_by_label("Component").click(); page.get_by_role("option", name=COMP).click()
        page.get_by_role("button", name=re.compile("View notes")).click()
        dlg = page.get_by_role("dialog"); dlg.wait_for(timeout=30000)
        page.get_by_text(re.compile(r"Page 1 of 30")).wait_for(timeout=90000)
        page.wait_for_function("document.querySelector('.u2-pdfv__page canvas') && document.querySelector('.u2-pdfv__page canvas').width > 0", timeout=60000)
        out = {"title": dlg.get_by_role("heading").first.inner_text(), "counter": page.get_by_role("status").filter(has_text="Page").first.text_content()}
        out["page_css_width"] = page.evaluate("Math.round(document.querySelector('.u2-pdfv__page').getBoundingClientRect().width)")
        out["toolbar_height"] = page.evaluate("Math.round(document.querySelector('.u2-pdfv__tools').getBoundingClientRect().height)")
        painted = page.evaluate("[...document.querySelectorAll('.u2-pdfv__page canvas')].filter(c => c.width > 0).length")
        out["canvases_drawn_of_30"] = painted
        assert 1 <= painted <= 12, "should draw only the pages near the screen, not all 30: %s" % painted
        z0 = page.locator(".u2-pdfv__zoom").text_content()
        page.get_by_role("button", name="Zoom in").click(); page.wait_for_timeout(500); z1 = page.locator(".u2-pdfv__zoom").text_content()
        out["zoom"] = f"{z0} -> {z1}"; assert z0 != z1
        page.get_by_label("Go to page").fill("20"); page.get_by_label("Go to page").press("Enter"); page.wait_for_timeout(1500)
        out["counter_after_goto_20"] = page.get_by_text(re.compile(r"Page \d+ of 30")).first.inner_text()
        assert "Page 20" in out["counter_after_goto_20"] or "Page 19" in out["counter_after_goto_20"] or "Page 18" in out["counter_after_goto_20"], out
        save = dlg.get_by_role("button", name=re.compile("^Save "))
        with page.expect_download(timeout=30000) as got: save.click()
        d = got.value
        data = open(d.path(), "rb").read()  # saved from what was already downloaded, so the bytes are the file itself
        out.update({"saved_as": d.suggested_filename, "is_pdf": data[:5] == b"%PDF-", "same_bytes": data == PDF})
        vw = page.viewport_size["width"]; box = dlg.bounding_box()
        out["viewer_fills_width"] = abs(box["width"] - vw) <= 2
        out["new_tabs_opened"] = len(popups); out["errors"] = errs[:2]
        page.keyboard.press("Escape"); page.wait_for_timeout(400); out["closed_with_Escape"] = page.get_by_role("dialog").count() == 0
        page.get_by_role("button", name=re.compile("View notes")).click(); page.get_by_role("dialog").wait_for(timeout=30000); page.wait_for_timeout(600)
        page.go_back(); page.wait_for_timeout(800)  # the phone's back button closes the viewer and leaves the person on the same page
        out["closed_with_back"] = page.get_by_role("dialog").count() == 0
        out["still_on_solver"] = page.url.endswith("/v2/question-solver")
        page.screenshot(path=f"/home/funteck/projects/dc_p1/divergencie-claude/v6/divergencie/data/ops-work/znotes/viewer_{label.split()[0]}.png")
        b.close(); return out
# Job 29: sideways scrolling of a zoomed page, and the Annotate tools. Everything is measured (scrollLeft, scrollWidth, getBoundingClientRect, canvas pixels).
def open_viewer(pw, ctx_args):
    b = pw.chromium.launch(); ctx = b.new_context(**ctx_args)
    ctx.route(re.compile(r"https?://[^/]*sentry\.io/.*"), lambda r: r.abort())
    ctx.add_init_script("if (!sessionStorage.getItem('u2seeded')) { localStorage.setItem('dcp1_user', %s); sessionStorage.setItem('u2seeded', '1'); }" % json.dumps(json.dumps(STU)))
    page = ctx.new_page(); page.set_default_timeout(90000); page.route(BASE + "/api/**", handle)
    page.goto(BASE + "/v2/question-solver", wait_until="networkidle", timeout=240000)
    return b, ctx, page
def reopen(page):
    page.get_by_label("Board").click(); page.get_by_role("option", name="IGCSE").click()
    page.get_by_label("Subject").click(); page.get_by_role("option", name="Physics").click()
    page.get_by_label("Component").click(); page.get_by_role("option", name=COMP).click()
    page.get_by_role("button", name=re.compile("View notes")).click()
    page.get_by_text(re.compile(r"Page 1 of 30")).wait_for(timeout=90000)
    page.wait_for_function("document.querySelector('.u2-pdfv__page canvas') && document.querySelector('.u2-pdfv__page canvas').width > 0", timeout=60000)
MEASURE = """() => { const s=document.querySelector('.u2-pdfv__scroll'), r=s.getBoundingClientRect(), p=document.querySelector('.u2-pdfv__page').getBoundingClientRect();
 return {scrollLeft:Math.round(s.scrollLeft), maxLeft:s.scrollWidth-s.clientWidth, pageLeft:Math.round(p.left-r.left), pageRight:Math.round(p.right-r.left), clientWidth:s.clientWidth, docOverflow:document.documentElement.scrollWidth-document.documentElement.clientWidth} }"""
def set_left(page, v): page.evaluate("v => { document.querySelector('.u2-pdfv__scroll').scrollLeft = v }", v); page.wait_for_timeout(120)
def left(page): return page.evaluate(MEASURE)["scrollLeft"]
def scroll_checks(label, ctx_args, touch):
    """Every way to move a zoomed page sideways. Returns measurements and the list of failures (so a run against old code can show all of them)."""
    fails = []; out = {"label": label}
    with sync_playwright() as pw:
        b, ctx, page = open_viewer(pw, pw.devices["Pixel 7"] if touch else ctx_args); reopen(page)
        for _ in range(4): page.get_by_role("button", name="Zoom in").click(); page.wait_for_timeout(250)
        page.wait_for_timeout(600)
        m = page.evaluate(MEASURE); out["zoomed"] = m
        if m["maxLeft"] <= 0: fails.append("page not wider than the window after zoom: %s" % m)
        set_left(page, 0); m0 = page.evaluate(MEASURE); out["left_edge_pageLeft"] = m0["pageLeft"]
        if m0["pageLeft"] < 0: fails.append("left edge of the page cannot be reached: pageLeft=%s" % m0["pageLeft"])
        set_left(page, 99999); m1 = page.evaluate(MEASURE); out["right_edge_gap"] = m1["clientWidth"] - m1["pageRight"]
        if m1["pageRight"] > m1["clientWidth"]: fails.append("right edge of the page cannot be reached: %s" % m1)
        out["docOverflow"] = m1["docOverflow"]
        if m1["docOverflow"] > 0: fails.append("the whole app scrolls sideways: %s" % m1["docOverflow"])
        box = page.locator(".u2-pdfv__scroll").bounding_box(); cx, cy = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        if not touch:
            set_left(page, 0); page.mouse.move(cx, cy); out["cursor_over_wide_page"] = page.evaluate("getComputedStyle(document.querySelector('.u2-pdfv__scroll')).cursor")
            if out["cursor_over_wide_page"] != "grab": fails.append("no grab cursor over a page wider than the window: %s" % out["cursor_over_wide_page"])
            page.mouse.down(); page.mouse.move(cx - 200, cy, steps=8); mid = page.evaluate("getComputedStyle(document.querySelector('.u2-pdfv__scroll')).cursor"); page.mouse.up(); page.wait_for_timeout(150)
            out["mouse_drag_left_200_scrollLeft"] = left(page); out["cursor_while_dragging"] = mid
            if mid != "grabbing": fails.append("the cursor while dragging is %s, wanted grabbing" % mid)
            if abs(out["mouse_drag_left_200_scrollLeft"] - 200) > 3: fails.append("mouse drag of 200 px moved the page %s px" % out["mouse_drag_left_200_scrollLeft"])
            page.mouse.down(); page.mouse.move(cx - 200 + 120, cy, steps=8); page.mouse.up(); page.wait_for_timeout(150)
            out["mouse_drag_back_120_scrollLeft"] = left(page)
            if abs(out["mouse_drag_back_120_scrollLeft"] - 80) > 3: fails.append("dragging back moved the page to %s, wanted 80" % out["mouse_drag_back_120_scrollLeft"])
            set_left(page, 0); page.keyboard.down("Shift"); page.mouse.wheel(0, 300); page.keyboard.up("Shift"); page.wait_for_timeout(300)
            out["shift_wheel_300_scrollLeft"] = left(page)
            if out["shift_wheel_300_scrollLeft"] <= 0: fails.append("Shift + wheel does not scroll sideways")
            set_left(page, 0); page.mouse.wheel(300, 0); page.wait_for_timeout(300)
            out["wheel_deltaX_300_scrollLeft"] = left(page)
            if out["wheel_deltaX_300_scrollLeft"] <= 0: fails.append("a sideways wheel (trackpad) does not scroll sideways")
            z0 = page.locator(".u2-pdfv__zoom").text_content(); page.get_by_role("button", name="Zoom out").click(); page.wait_for_timeout(300)
            out["toolbar_click_after_drag"] = z0 + " -> " + page.locator(".u2-pdfv__zoom").text_content()
            if z0 == page.locator(".u2-pdfv__zoom").text_content(): fails.append("a toolbar click after a drag did nothing")
            page.get_by_role("button", name="Zoom in").click(); page.wait_for_timeout(300)
        else:
            cdp = ctx.new_cdp_session(page); set_left(page, 0)
            cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": cx, "y": cy}]})  # a real finger drag: touch events, not the scroll shortcut of the test tool
            for i in range(1, 13): cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": cx - 250 * i / 12, "y": cy}]}); page.wait_for_timeout(16)
            cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []}); page.wait_for_timeout(600)
            out["touch_swipe_left_250_scrollLeft"] = left(page)
            if out["touch_swipe_left_250_scrollLeft"] <= 100: fails.append("a touch swipe of 250 px moved the page %s px" % out["touch_swipe_left_250_scrollLeft"])
        # keyboard: focus is on the pages after the file opens and after a click on them
        set_left(page, 0); page.mouse.click(cx, cy); page.keyboard.press("ArrowRight"); page.keyboard.press("ArrowRight"); page.wait_for_timeout(400)
        out["arrow_right_x2_scrollLeft"] = left(page)
        if out["arrow_right_x2_scrollLeft"] <= 0: fails.append("arrow keys do not scroll the page sideways")
        b.close()
    return out, fails

def draw(page, cdp, pts, touch):
    """One stroke through client points: a mouse press-drag-release, or a finger (touch events) on the phone."""
    if not touch:
        page.mouse.move(*pts[0]); page.mouse.down()
        for p in pts[1:]: page.mouse.move(*p, steps=3)
        page.mouse.up(); return
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": pts[0][0], "y": pts[0][1]}]})
    for p in pts[1:]: cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": p[0], "y": p[1]}]}); page.wait_for_timeout(15)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    page.wait_for_timeout(120)
# TKT-0561: the viewer draws with the shared annotation toolkit. The saved marks live under u2annot:pdfv:<old key>; marks from before the toolkit sit under the old key.
STORED = "() => { const k = Object.keys(localStorage).find(k => k.startsWith('u2annot:pdfv:')); return k ? JSON.parse(localStorage.getItem(k)) : null }"
def stored_doc(page): return page.evaluate("(" + STORED + ")()")
def count_strokes(page):
    d = stored_doc(page); return sum(len(v) for v in d["scopes"].values()) if d else 0
P1 = '.u2-pdfv__page[data-page="1"] .u2-annot__canvas'
def marks_on_page1(page): return int(page.locator(P1).get_attribute("data-marks"))
ALPHA = """([sel, fx, fy]) => { const c = document.querySelector(sel); if (!c) return -1; const ctx = c.getContext('2d'); const x = Math.round(fx * c.width), y = Math.round(fy * c.height);
 let best = 0; for (let dx = -4; dx <= 4; dx++) for (let dy = -4; dy <= 4; dy++) best = Math.max(best, ctx.getImageData(Math.max(0, x + dx), Math.max(0, y + dy), 1, 1).data[3]); return best }"""
COLOUR = """([sel, fx, fy]) => { const c = document.querySelector(sel), d = c.getContext('2d').getImageData(Math.round(fx * c.width), Math.round(fy * c.height), 1, 1).data; return [d[0], d[1], d[2], d[3]] }"""
NOTE = "Typed note 123"
def fnv_key(url, title):
    h = 0x811c9dc5
    for ch in f"{url}\n{title}":
        h ^= ord(ch); h = (h * 0x01000193) & 0xFFFFFFFF
    return "u2pdfv-ann:%08x" % h
def annotate_checks(label, ctx_args, touch, shot):
    import fitz
    out = {"label": label}
    with sync_playwright() as pw:
        b, ctx, page = open_viewer(pw, pw.devices["Pixel 7"] if touch else ctx_args)
        urls = []; page.on("request", lambda rq: urls.append(rq.url) if "yearly-pdf" in rq.url else None)
        reopen(page)
        cdp = ctx.new_cdp_session(page) if touch else None
        errs = []; page.on("pageerror", lambda e: errs.append(str(e)[:200]))
        page.locator(P1).wait_for(state="attached")
        assert page.locator(P1).get_attribute("data-on") == "false", "the page must scroll and zoom, not draw, until Annotate is on"
        assert page.locator(P1).evaluate("e => getComputedStyle(e).pointerEvents") == "none"
        page.get_by_role("button", name="Annotate").click()
        bar = page.get_by_role("toolbar", name="Annotate tools")
        assert bar.get_by_role("button", name="Pen").get_attribute("aria-pressed") == "true", "Pen is the default tool"
        assert page.locator(P1).get_attribute("data-on") == "true"
        sizes = bar.locator(".u2-annot__btn").evaluate_all("els => els.map(e => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height); })")
        out["min_button_px"] = round(min(sizes))
        if touch: assert min(sizes) >= 44, sizes
        out["toolbar_px_tall"] = round(bar.bounding_box()["height"])
        for _ in range(1 if touch else 3): page.get_by_role("button", name="Zoom in").click(); page.wait_for_timeout(250)  # on the phone one step, so the whole page width stays on screen to draw on
        page.wait_for_timeout(500)
        # reading is never blocked: with Pan chosen the wheel scrolls and nothing draws
        bar.get_by_role("button", name="Pan and scroll").click()
        assert page.locator(P1).get_attribute("data-on") == "false"
        y0 = page.evaluate("document.querySelector('.u2-pdfv__scroll').scrollTop"); page.mouse.move(300, 400) if not touch else None
        if not touch: page.mouse.wheel(0, 200); page.wait_for_timeout(300)
        out["wheel_scrolls_in_pan_mode"] = (page.evaluate("document.querySelector('.u2-pdfv__scroll').scrollTop") > y0) if not touch else None
        page.evaluate("document.querySelector('.u2-pdfv__scroll').scrollTop = 0; document.querySelector('.u2-pdfv__scroll').scrollLeft = 0"); page.wait_for_timeout(300)
        r = page.evaluate("(() => { const r = document.querySelector('.u2-pdfv__page[data-page=\"1\"]').getBoundingClientRect(); return {l: r.left, t: r.top, w: r.width, h: r.height} })()")
        def at(fx, fy): return (r["l"] + fx * r["w"], r["t"] + fy * r["h"])
        bar.get_by_role("button", name="Pen").click()
        pen_pts = [(0.12 + i * 0.02, 0.07 + (i % 4) * 0.004) for i in range(10)]
        draw(page, cdp, [at(*p) for p in pen_pts], touch); page.wait_for_timeout(400)
        assert page.locator(P1).evaluate("e => getComputedStyle(e).touchAction") == "none"
        st = stored_doc(page); assert st and st["scopes"]["1"], "stroke not stored: %s" % st
        sk = st["scopes"]["1"][0]; out["pen_first_point_vs_pointer"] = [round(sk["pts"][0]["x"], 4), pen_pts[0][0], round(sk["pts"][0]["y"], 4), pen_pts[0][1]]
        assert abs(sk["pts"][0]["x"] - pen_pts[0][0]) < 0.003 and abs(sk["pts"][0]["y"] - pen_pts[0][1]) < 0.003, out
        px = page.evaluate(COLOUR, [P1, sk["pts"][0]["x"], sk["pts"][0]["y"]])
        navy = page.evaluate("getComputedStyle(document.querySelector('.u2-annot__dot--navy')).backgroundColor")
        out["ink_pixel_vs_navy_dot"] = [px, navy]; assert px[3] > 0 and navy == "rgb(%d, %d, %d)" % tuple(px[:3]), out
        bar.get_by_role("button", name="Highlighter").click()
        draw(page, cdp, [at(0.12 + i * 0.03, 0.12) for i in range(8)], touch); page.wait_for_timeout(300)
        bar.get_by_role("button", name="Box").click()
        draw(page, cdp, [at(0.15, 0.16), at(0.3, 0.19), at(0.45, 0.22)], touch); page.wait_for_timeout(300)
        bar.get_by_role("button", name="Arrow").click()
        draw(page, cdp, [at(0.55, 0.16), at(0.7, 0.19), at(0.85, 0.22)], touch); page.wait_for_timeout(300)
        bar.get_by_role("button", name="Colour Red").click()
        bar.get_by_role("button", name="Text").click()
        draw(page, cdp, [at(0.5, 0.27)], touch)
        ta = page.get_by_label("Text on the page")
        try: ta.wait_for(timeout=8000)
        except Exception: page.screenshot(path=shot.replace(".png", "-FAIL.png")); raise
        ta.fill(NOTE)
        out["text_px"] = ta.evaluate("e => getComputedStyle(e).fontSize")
        # Escape ends typing; it does not close the file
        page.keyboard.press("Escape"); page.wait_for_timeout(300)
        assert page.get_by_role("dialog").count() == 1, "Escape while typing must not close the viewer"
        assert page.get_by_label("Text on the page").count() == 0
        n = count_strokes(page); out["marks_after_five_kinds"] = n; assert n == 5, n
        kinds = sorted(m["kind"] for m in stored_doc(page)["scopes"]["1"]); out["kinds"] = kinds; assert kinds == ["arrow", "box", "highlight", "pen", "text"], kinds
        # zoom: the layer stays exactly on the page and the pen mark stays on the same spot
        for _ in range(1 if touch else 2): page.get_by_role("button", name="Zoom in").click(); page.wait_for_timeout(300)
        page.wait_for_timeout(700)
        r2 = page.evaluate("(() => { const r = document.querySelector('.u2-pdfv__page[data-page=\"1\"]').getBoundingClientRect(), c = document.querySelector('.u2-pdfv__page[data-page=\"1\"] .u2-annot__canvas').getBoundingClientRect(); return {w: r.width, cw: c.width, ch: c.height, h: r.height, dl: c.left - r.left, dt: c.top - r.top} })()")
        out["after_zoom_page_vs_layer_px"] = [round(r2["w"]), round(r2["cw"]), round(r2["h"]), round(r2["ch"])]
        assert r2["w"] > r["w"] and abs(r2["cw"] - r2["w"]) <= 1 and abs(r2["ch"] - r2["h"]) <= 1 and abs(r2["dl"]) <= 1 and abs(r2["dt"]) <= 1, out
        a2 = page.evaluate(ALPHA, [P1, sk["pts"][0]["x"], sk["pts"][0]["y"]]); out["ink_alpha_after_zoom"] = a2; assert a2 > 0, out
        page.evaluate("document.querySelector('.u2-pdfv__scroll').scrollTop = 0; document.querySelector('.u2-pdfv__scroll').scrollLeft = 0"); page.wait_for_timeout(300)
        page.screenshot(path=shot)
        # TKT-0544: the file saved WITH the marks has all five kinds drawn into page 1 (and no other page), the page text is still there, and the plain Save gives the untouched original
        with page.expect_download(timeout=30000) as g1: page.get_by_role("button", name="Save a copy with my marks drawn in").click()
        d1 = g1.value; out["marked_file_name"] = d1.suggested_filename
        marked = fitz.open(d1.path()); out["marked_pages"] = marked.page_count
        pg = marked[0]; W, H = pg.rect.width, pg.rect.height
        pg.get_pixmap(dpi=110, clip=fitz.Rect(0, 0, W, H * 0.45)).save(shot.replace(".png", "-marked-file.png"))  # the saved file as a viewer shows it, to look at
        out["marked_drawings_page1"] = len(pg.get_drawings()); out["marked_drawings_page2"] = len(marked[1].get_drawings())
        assert out["marked_pages"] == 30 and out["marked_drawings_page1"] > 0 and out["marked_drawings_page2"] == 0 and "with my marks" in out["marked_file_name"], out
        text = pg.get_text(); out["page_text_kept"] = "Fake ZNotes page 1" in text; out["typed_text_in_file"] = NOTE in text
        assert out["page_text_kept"] and out["typed_text_in_file"], (out, text[:200])
        hit = pg.search_for(NOTE); assert hit, "typed text not found by search"
        tx, ty = hit[0].x0 / W, hit[0].y0 / H; out["typed_text_at"] = [round(tx, 3), round(ty, 3)]
        assert abs(tx - 0.5) < 0.04 and 0.27 <= ty < 0.33, out  # the box starts at (0.5, 0.27); the text sits a little inside it
        segs = []; alphas = []
        for dr in pg.get_drawings():
            alphas.append(dr.get("stroke_opacity") if dr.get("stroke_opacity") is not None else dr.get("fill_opacity"))
            for it in dr["items"]:
                if it[0] == "l": segs.append((it[1].x / W, it[1].y / H, it[2].x / W, it[2].y / H))
        near = lambda x, y, ex, ey: abs(x - ex) < 0.02 and abs(y - ey) < 0.02
        out["pen_left_x"] = round(min(min(a[0], a[2]) for a in segs), 3); assert abs(out["pen_left_x"] - pen_pts[0][0]) < 0.03, out
        out["box_corner_found"] = any(near(a[0], a[1], 0.15, 0.16) or near(a[2], a[3], 0.15, 0.16) for a in segs); assert out["box_corner_found"], segs
        out["arrow_tip_found"] = any(near(a[2], a[3], 0.85, 0.22) or near(a[0], a[1], 0.85, 0.22) for a in segs); assert out["arrow_tip_found"], segs
        out["highlight_see_through"] = any(a is not None and 0.3 < a < 0.5 for a in alphas); assert out["highlight_see_through"], alphas
        with page.expect_download(timeout=30000) as g2: page.get_by_role("button", name=re.compile(r"^Save .*\.pdf$")).click()
        plain = fitz.open(g2.value.path()); out["plain_drawings_page1"] = len(plain[0].get_drawings()); assert out["plain_drawings_page1"] == 0 and NOTE not in plain[0].get_text(), out
        # reload: reopen the file, the marks are back (and drawn: the pen pixel is there)
        page.reload(wait_until="networkidle"); reopen(page); page.wait_for_timeout(900)
        assert count_strokes(page) == 5, "marks lost on reload: %s" % count_strokes(page)
        out["marks_on_page1_after_reload"] = marks_on_page1(page); assert out["marks_on_page1_after_reload"] == 5
        a3 = page.evaluate(ALPHA, [P1, sk["pts"][0]["x"], sk["pts"][0]["y"]]); out["ink_alpha_after_reload"] = a3; assert a3 > 0, out
        # erase takes the pen mark off, Undo and Ctrl+Z bring it back
        page.get_by_role("button", name="Annotate").click(); bar = page.get_by_role("toolbar", name="Annotate tools"); bar.get_by_role("button", name="Eraser").click()
        r3 = page.evaluate("(() => { const r = document.querySelector('.u2-pdfv__page[data-page=\"1\"]').getBoundingClientRect(); return {l: r.left, t: r.top, w: r.width, h: r.height} })()")
        sweep = [(r3["l"] + p["x"] * r3["w"], r3["t"] + p["y"] * r3["h"]) for p in sk["pts"]]
        draw(page, cdp, sweep, touch); page.wait_for_timeout(500)
        out["marks_after_erase"] = count_strokes(page); assert out["marks_after_erase"] == 4, out
        bar.get_by_role("button", name="Undo").click(); page.wait_for_timeout(500)
        assert count_strokes(page) == 5, "undo did not bring the mark back: %s" % count_strokes(page)
        if not touch:
            draw(page, cdp, sweep, touch); page.wait_for_timeout(400); assert count_strokes(page) == 4
            page.keyboard.press("Control+z"); page.wait_for_timeout(400); out["ctrl_z_restores"] = count_strokes(page) == 5; assert out["ctrl_z_restores"]
        bar.get_by_role("button", name="Clear this page").click(); page.wait_for_timeout(600)
        out["marks_after_clear"] = count_strokes(page); assert out["marks_after_clear"] == 0, out
        out["docOverflow"] = page.evaluate(MEASURE)["docOverflow"]; assert out["docOverflow"] <= 0, out
        out["errors"] = errs[:2]; assert not errs, errs
        b.close()
    return out

def old_marks_checks(label, ctx_args, touch):
    """Marks drawn in the viewer before the toolkit (old key, old format) show again, and stay gone once cleared."""
    out = {"label": label}
    with sync_playwright() as pw:
        b, ctx, page = open_viewer(pw, pw.devices["Pixel 7"] if touch else ctx_args)
        urls = []; page.on("request", lambda rq: urls.append(rq.url) if "yearly-pdf" in rq.url else None)
        reopen(page); page.wait_for_timeout(500)
        title = page.get_by_role("dialog").get_by_role("heading").first.inner_text()
        pdf_url = urls[0].split(BASE.split("//")[1], 1)[1]
        old_key = fnv_key(pdf_url, title); out["old_key"] = old_key
        old = {"v": 1, "pages": {"1": [{"id": 7, "kind": "pen", "colour": "red", "width": 2, "pts": [0.2, 0.2, 0.3, 0.25, 0.4, 0.2]}, {"id": 8, "kind": "highlighter", "colour": "navy", "width": 1, "pts": [0.2, 0.3, 0.6, 0.3]}]}}
        page.evaluate("([k, v]) => localStorage.setItem(k, v)", [old_key, json.dumps(old)])
        page.reload(wait_until="networkidle"); reopen(page); page.wait_for_timeout(900)
        out["old_marks_shown"] = marks_on_page1(page); assert out["old_marks_shown"] == 2, out
        a = page.evaluate(ALPHA, [P1, 0.2, 0.2]); out["old_pen_pixel_alpha"] = a; assert a > 0, out
        assert page.evaluate("(k) => localStorage.getItem(k) !== null", old_key), "the old entry must be left as it was"
        page.get_by_role("button", name="Annotate").click(); page.get_by_role("button", name="Clear this page").click(); page.wait_for_timeout(600)
        page.reload(wait_until="networkidle"); reopen(page); page.wait_for_timeout(900)
        out["old_marks_after_clear_and_reload"] = marks_on_page1(page); assert out["old_marks_after_clear_and_reload"] == 0, out
        b.close()
    return out

def scroll_main():
    snap = "/home/funteck/projects/dc_p1/divergencie-claude/v6/divergencie/data/ops-work/agents/annot-shots"
    allf = []
    for label, args, touch in (("desktop 1280", {"viewport": {"width": 1280, "height": 800}}, False), ("phone (Pixel 7)", None, True)):
        o, fails = scroll_checks(label, args, touch); print("SCROLL", label, json.dumps(o)); allf += [label + ": " + f for f in fails]
    print("SCROLL FAILURES (%d):" % len(allf)); [print(" -", f) for f in allf]
    assert not allf, allf
    if os.environ.get("U2_SCROLL_ONLY"): return
    for label, args, touch, shot in (("desktop 1280", {"viewport": {"width": 1280, "height": 800}}, False, snap + "/pdf-viewer-annotate-desktop.png"), ("phone (Pixel 7)", None, True, snap + "/pdf-viewer-annotate-phone.png")):
        print("ANNOTATE", label, json.dumps(annotate_checks(label, args, touch, shot)))
        print("OLD MARKS", label, json.dumps(old_marks_checks(label, args, touch)))
def main():
    with sync_playwright() as pw: pixel = pw.devices["Pixel 7"]
    for label, args in (("phone (Pixel 7)", pixel), ("desktop 1280", {"viewport": {"width": 1280, "height": 800}})):
        o = check(label, args); print(label, json.dumps(o))
        assert o["saved_as"] == "ZNotes -- Physics Theory.pdf", o
        assert o["is_pdf"] and o["same_bytes"], o
        assert o["new_tabs_opened"] == 0, "View notes must not open a new tab: %s" % o
        assert o["viewer_fills_width"] and o["closed_with_Escape"] and o["closed_with_back"] and o["still_on_solver"], o
        assert o["page_css_width"] <= 902 and o["toolbar_height"] <= 64, "opens at a readable size with a one-row toolbar: %s" % o
        assert not o["errors"], o
    scroll_main()
    print("JOURNEY OK")
if __name__ == "__main__":
    main()
