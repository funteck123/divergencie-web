"""TKT-0439: a student reads an announcement in Notifications and marks it read; a person it was not sent to sees no card; Management sends one in the fixed format and removes it. Fake data."""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session
import portals_journey as P
import notifications_journey as N

ANN = {"AnnouncementID": "ANN-0001", "Title": "ICT B14 weekend classes move one hour later", "WhatChanged": "The weekend classes start one hour later.", "From": "Sat and Sun 21:30 IST", "To": "Sat and Sun 22:30 IST", "FirstDate": "Sat 28 Nov 2026", "Audience": {"kind": "batches", "values": ["B14"]}, "CreatedAt": "2026-11-24T10:00:00Z", "unread": True,
       "Body": "Dear batch B14,\n\nICT B14 weekend classes move one hour later\n\nWhat changed: The weekend classes start one hour later.\nFrom: Sat and Sun 21:30 IST\nTo: Sat and Sun 22:30 IST\nFirst affected date: Sat 28 Nov 2026\nWho is affected: batch B14\nContact: the DivergenCIE office\n\nRegards,\nDivergenCIE"}

def student_handler(inner, rows):
    def h(method, path, body, st):
        if path.startswith("/api/announcements"):
            if method == "GET": return 200, {"announcements": rows}
            if method == "PATCH":
                for a in rows:
                    if body["ids"] == "all" or a["AnnouncementID"] in body["ids"]: a["unread"] = False
                return 200, {"ok": True}
        return inner(method, path, body, st)
    return h

def read_journey():
    user = {"UserID": "STU-1", "UserType": "Student", "Name": "Test Student", "UiPreference": "next"}
    rows = [dict(ANN)]
    with Session(user=user, state={}, width=360) as s:
        s.on(r"^/api/", student_handler(P.handler_for(user, "student"), rows)); s.goto("/v2/student")
        card = s.page.get_by_role("article", name=ANN["Title"]); card.wait_for(timeout=90000)
        text = card.inner_text()
        assert "New" in text and "Dear batch B14," in text and "Regards,\nDivergenCIE" in text, text
        order = [l.split(":")[0] for l in text.split("\n") if l.startswith(("What changed", "From", "To", "First affected date", "Who is affected", "Contact"))]
        assert order == ["What changed", "From", "To", "First affected date", "Who is affected", "Contact"], order
        s.page.get_by_role("button", name="Mark all read").click()
        s.page.wait_for_function("() => !document.querySelector('.u2-ann__item')?.innerText.includes('New')")
        patches = [b for m, p, b in s.calls if m == "PATCH" and p.startswith("/api/announcements")]
        assert patches == [{"ids": "all"}], patches
        assert s.hscroll() == 0 and not s.errors, (s.hscroll(), s.errors[:2])
    empty_user = {"UserID": "STU-2", "UserType": "Student", "Name": "Other Student", "UiPreference": "next"}
    with Session(user=empty_user, state={}, width=360) as s:
        s.on(r"^/api/", student_handler(P.handler_for(empty_user, "student"), [])); s.goto("/v2/student")
        s.page.get_by_role("heading", name="My Info").first.wait_for(timeout=90000)
        assert s.page.get_by_role("article", name=ANN["Title"]).count() == 0 and s.page.get_by_role("heading", name="Notifications").count() == 0
    print("student: read, mark all read, and an outside person sees no card: ok")

def send_journey():
    sent = []
    def h(method, path, body, st):
        if path.startswith("/api/announcements"):
            if method == "GET": return 200, {"announcements": sent}
            if method == "POST":
                if not body["title"].strip(): return 400, {"error": "Give the announcement a title."}
                a = {**ANN, "Title": body["title"], "WhatChanged": body["whatChanged"], "Audience": body["audience"], "unread": False}; sent.append(a); return 200, {"announcement": a}
            if method == "DELETE": sent[:] = [a for a in sent if a["AnnouncementID"] != body["announcementId"]]; return 200, {"ok": True}
        return N.handler(method, path, body, st) if method == "GET" else None
    with Session(state={}) as s:
        s.on(r"^/api/", h); s.goto("/v2/management/notifications")
        form = s.page.get_by_role("form", name="Send an announcement"); form.wait_for(timeout=90000)
        form.get_by_role("button", name="Send announcement").click()
        form.get_by_role("alert").wait_for(); assert "title" in form.get_by_role("alert").inner_text().lower()
        form.get_by_label("Title").fill("ICT B14 weekend classes move one hour later"); form.get_by_label("What changed").fill("One hour later.")
        form.get_by_label("By batch").check(); form.get_by_label("Which ones").fill("B14, B8")
        form.get_by_role("button", name="Send announcement").click()
        s.page.get_by_role("article", name="ICT B14 weekend classes move one hour later").wait_for()
        post = [b for m, p, b in s.calls if m == "POST" and p.startswith("/api/announcements")][-1]
        assert post["audience"] == {"kind": "batches", "values": ["B14", "B8"]} and post["title"].startswith("ICT B14"), post
        s.page.get_by_role("button", name="Remove").click(); s.page.get_by_role("button", name="Remove").last.click()
        s.page.get_by_text("Nothing sent yet.").wait_for()
        unexpected = [e for e in s.errors if "status of 400" not in e]  # the one 400 is the empty-title check on purpose
        assert s.hscroll() == 0 and not unexpected and len(s.errors) <= 1, (s.hscroll(), s.errors[:3])
    print("management: validation message, send in batches B14 and B8, remove: ok")

if __name__ == "__main__":
    read_journey(); send_journey(); print("PASS")
