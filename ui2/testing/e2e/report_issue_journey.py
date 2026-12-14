"""TKT-0459: title, category and drawing on the picture in the report box; names line up on Enrollments. Fake data only."""
import os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session, set_group, read_group, has_level
import enrollments_nest_journey as E

SHOTS = os.environ.get("U2_SHOTS")

def report(width, touch):
    out = {}
    with Session(width=width, touch=touch) as s:
        s.on(r"^/api/users", lambda m, p, b, st: (200, {"users": E.USERS}))
        s.on(r"^/api/services", lambda m, p, b, st: (200, {"services": E.SERVICES}))
        s.on(r"^/api/enrollments", lambda m, p, b, st: (200, {"enrollments": E.ENR}))
        s.on(r"^/api/tickets", lambda m, p, b, st: (200, {"ticket": {"TicketID": "TKT-9"}, "imageSaved": True}) if m == "POST" else (200, {"tickets": []}))
        s.goto("/v2/management/enrollments")
        pg = s.page
        pg.get_by_role("button", name=re.compile("^Enroll a Student")).wait_for(timeout=60000)
        pg.add_style_tag(content="nextjs-portal { display: none !important; }")  # the dev server's own overlay, not part of the app
        pg.get_by_role("button", name="Take a screenshot and report an issue").click()
        d = pg.get_by_role("dialog", name="Report an Issue")
        d.wait_for(timeout=90000)
        preview = d.get_by_role("img", name="Screenshot of the screen you were on")
        preview.wait_for(timeout=20000)
        before = preview.get_attribute("src")
        out["categories"] = d.get_by_label("Category").locator("option").all_inner_texts()
        out["title_above_message"] = d.get_by_label("Title", exact=True).bounding_box()["y"] < d.get_by_label("What went wrong?").bounding_box()["y"]
        send = d.get_by_role("button", name="Send")
        out["send_off_when_empty"] = not send.is_enabled()
        d.get_by_label("Title", exact=True).fill("Fees look wrong")
        out["send_on_with_title_only"] = send.is_enabled()
        d.get_by_label("Title", exact=True).fill("")
        d.get_by_label("What went wrong?").fill("only the description")
        out["send_on_with_message_only"] = send.is_enabled()
        d.get_by_label("What went wrong?").fill("")
        out["word_optional"] = "optional" in d.inner_text().lower()
        out["link_hint"] = d.get_by_text("A document link").count()
        d.get_by_label("Title", exact=True).fill("Fees look wrong")
        d.get_by_label("Category").select_option("Finance")
        d.get_by_label("What went wrong?").fill("See the circled part")
        if SHOTS: pg.screenshot(path=f"{SHOTS}/report_{width}.png")
        d.get_by_role("button", name="Draw on the picture").click()
        a = pg.get_by_role("dialog", name="Draw on the picture")
        canvas = a.get_by_label("Picture to draw on")
        a.get_by_role("button", name="Save drawing").and_(pg.locator(":enabled")).wait_for()
        def drag(x1, y1, x2, y2):
            b = canvas.bounding_box()
            pg.mouse.move(b["x"] + b["width"] * x1, b["y"] + b["height"] * y1); pg.mouse.down()
            pg.mouse.move(b["x"] + b["width"] * x2, b["y"] + b["height"] * y2, steps=8); pg.mouse.up()
        drag(0.2, 0.2, 0.6, 0.5)
        a.get_by_role("button", name="Box").click(); drag(0.3, 0.5, 0.7, 0.8)
        a.get_by_role("button", name="Arrow").click(); drag(0.8, 0.3, 0.5, 0.35)
        out["strokes"] = canvas.get_attribute("data-strokes")
        a.get_by_role("button", name="Undo").click()
        out["strokes_after_undo"] = canvas.get_attribute("data-strokes")
        # the eraser rubs out a mark and leaves the picture as it was underneath; Undo brings the mark back
        px = lambda: canvas.evaluate("c => Array.from(c.getContext('2d').getImageData(Math.round(c.width * 0.4), Math.round(c.height * 0.35), 1, 1).data)")
        marked = px(); a.get_by_role("button", name="Eraser").click(); drag(0.36, 0.35, 0.44, 0.35); rubbed = px()
        a.get_by_role("button", name="Undo").click(); back = px()
        a.get_by_role("button", name="Undo").click(); a.get_by_role("button", name="Undo").click(); clean = px()
        out["eraser_ok"] = marked != clean and rubbed == clean and back == marked
        a.get_by_role("button", name="Pen", exact=True).click(); drag(0.2, 0.2, 0.6, 0.5)
        box = a.bounding_box()
        out["draw_view_fits"] = box["x"] >= 0 and box["y"] >= 0 and box["x"] + box["width"] <= pg.viewport_size["width"] + 1 and box["y"] + box["height"] <= pg.viewport_size["height"] + 1
        if SHOTS: pg.screenshot(path=f"{SHOTS}/draw_{width}.png")
        a.get_by_role("button", name="Save drawing").click()
        a.wait_for(state="hidden")
        out["report_still_open"] = d.is_visible()
        after = d.get_by_role("img", name="Picture to send with the ticket").get_attribute("src")
        out["picture_changed"] = after != before and after.startswith("data:image/jpeg")
        # TKT-0572: reopen after saving: the saved marks can still be rubbed out
        d.get_by_role("button", name="Draw on the picture").click()
        a.get_by_role("button", name="Save drawing").and_(pg.locator(":enabled")).wait_for(); pg.wait_for_timeout(300)
        kept = canvas.get_attribute("data-strokes"); was = px()
        a.get_by_role("button", name="Eraser").click(); drag(0.36, 0.35, 0.44, 0.35)
        out["saved_mark_erasable"] = kept != "0" and px() != was
        a.get_by_role("button", name="Cancel").click(); a.wait_for(state="hidden")
        d.get_by_role("button", name="Send").click()
        d.get_by_text("Sent.", exact=False).wait_for()
        sent = next(b for m, p, b in s.calls if m == "POST" and p.startswith("/api/tickets"))
        out["sent"] = (sent["title"], sent["category"], sent["image"] == after)
        out["errors"] = s.errors[:3]
    return out

def align(group):
    with Session() as s:
        s.on(r"^/api/users", lambda m, p, b, st: (200, {"users": E.USERS}))
        s.on(r"^/api/services", lambda m, p, b, st: (200, {"services": E.SERVICES}))
        s.on(r"^/api/enrollments", lambda m, p, b, st: (200, {"enrollments": E.ENR}))
        s.goto("/v2/management/enrollments")
        pg = s.page
        pg.get_by_role("button", name=re.compile("^Enroll a Student")).wait_for(timeout=60000)
        if group:
            set_group(pg, value="batch")
            pg.get_by_role("button", name=re.compile("Batch: B8")).click()
        pg.get_by_role("button", name=re.compile("Rita Many")).click()
        pg.wait_for_timeout(400)
        xs = pg.evaluate("""() => [...document.querySelectorAll('.u2-table tbody td:first-child strong, .u2-table tbody td.u2-table__check + td strong')].map(e => Math.round(e.getBoundingClientRect().left))""")
        arrow = pg.evaluate("() => Math.round(document.querySelector('.u2-table__nest .u2-topic__arrow').getBoundingClientRect().left)")
        head = pg.evaluate("() => { const a = document.querySelector('.u2-table__group .u2-topic__arrow'); return a ? Math.round(a.getBoundingClientRect().left) : null }")
        if SHOTS: pg.screenshot(path=f"{SHOTS}/align_{'batch' if group else 'none'}.png")
        return {"name_lefts": sorted(set(xs)), "names": len(xs), "person_arrow": arrow, "batch_arrow": head, "errors": s.errors[:3]}

if __name__ == "__main__":
    bad = []
    for width, touch in [(1280, False), (390, True)]:
        o = report(width, touch)
        print(width, o)
        if not (o["categories"] == ["General", "Finance", "IT", "Operations", "HR", "Marketing"] and o["title_above_message"] and o["strokes"] == "3" and o["strokes_after_undo"] == "2" and o["saved_mark_erasable"]
                and o["draw_view_fits"] and o["report_still_open"] and o["picture_changed"] and o["send_off_when_empty"] and o["send_on_with_title_only"] and o["send_on_with_message_only"] and not o["word_optional"] and o["link_hint"] == 0 and o["sent"] == ("Fees look wrong", "Finance", True) and not o["errors"]): bad.append(width)
    for group in (False, True):
        o = align(group)
        print("align", "batch" if group else "none", o)
        if len(o["name_lefts"]) != 1 or o["names"] < 7 or o["errors"] or (group and not o["person_arrow"] > o["batch_arrow"]): bad.append(("align", group))
    print("PASS" if not bad else f"FAIL {bad}")
    sys.exit(1 if bad else 0)
