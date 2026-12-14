"""DC Study Resources on trial (/v2/study-resources-dev): three layouts over the same list, desktop and phone, no sideways scroll, search, pick a subject.
Uses fake notes, or the real list when NOTES_JSON points at a saved /api/dcnotes reply. Run: python3 ui2/testing/e2e/study_resources_dev_journey.py"""
import base64, json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session

def fake():
    ch = [{"scope": "igcse physics", "subject": "IGCSE Physics 0625", "chapter": str(i), "title": t} for i, t in enumerate(["Motion", "Heat", "Waves"], 1)]
    n = [{"id": f"n{i}", "title": f"Physics note {i}", "subject": "IGCSE Physics 0625", "chapter": "", "chapterNo": 1 + i % 2, "pages": i + 1, "updated": 1, "scope": "igcse physics"} for i in range(5)]
    return {"notes": n, "chapters": ch}

DATA = json.load(open(os.environ["NOTES_JSON"])) if os.environ.get("NOTES_JSON") else fake()
USER = {"UserID": "TCH-1", "UserType": "Teacher", "Name": "Sample Teacher", "UiPreference": "next"}
def handler(method, path, body, st):
    if path.startswith("/api/dcnotes"): return 200, DATA
    if path.startswith("/api/announcements"): return 200, {"announcements": []}
    return 200, {}

def main():
    out, shots = {}, {}
    for width in (1282, 390):
        with Session(user=USER, state={}, width=width, height=800) as s:
            s.on(r"^/api/", handler); p = s.page
            for key, url in (("now", "/v2/study-resources"), ("a", "/v2/study-resources-dev?design=a"), ("b", "/v2/study-resources-dev?design=b"), ("c", "/v2/study-resources-dev?design=c")):
                p.evaluate("localStorage.removeItem('dc_sres_subject')") if p.url.startswith("http") else None
                s.goto(url); p.locator(".u2-sres, .u2-sdev").first.wait_for(timeout=90000); p.add_style_tag(content="nextjs-portal,.u2-shotfab{display:none!important}"); p.wait_for_timeout(400)
                out[f"{key}_{width}"] = {"hscroll": s.hscroll(), "screens": round(p.evaluate("document.documentElement.scrollHeight") / 800, 1)}
                shots[f"{key}_{width}"] = p.screenshot()
                if key == "c":
                    p.locator(".u2-sdev__tile").first.click(); p.locator(".u2-sdev__list").wait_for(); p.wait_for_timeout(300)
                    out[f"c_open_{width}"] = {"hscroll": s.hscroll(), "chapters": p.locator(".u2-sdev__chapter").count()}; shots[f"c2_{width}"] = p.screenshot()
                if key == "a":
                    p.locator("details.u2-sdev__chapter summary").first.click(); p.wait_for_timeout(200)
                    out[f"a_note_link_{width}"] = (p.locator(".u2-sdev__note").first.get_attribute("href") or "").startswith("/whiteboard.html?note=")
                if key == "b":
                    p.get_by_role("searchbox", name="Search all subjects").fill("physics"); p.wait_for_timeout(300)
                    out[f"b_search_{width}"] = p.locator(".u2-sdev__chapter").count(); p.get_by_role("searchbox", name="Search all subjects").fill("")
            out[f"errors_{width}"] = s.errors[:3]
    for k, v in out.items(): print(k, v)
    assert all(not v.get("hscroll") for k, v in out.items() if isinstance(v, dict) and not k.startswith("now")), "no sideways scroll on the new layouts"
    assert all(out[f"a_note_link_{w}"] and out[f"b_search_{w}"] and not out[f"errors_{w}"] for w in (1282, 390)), out
    if os.environ.get("OPTIONS_HTML"):
        img = lambda k, w: f'<img alt="" loading="lazy" style="width:{w};max-width:100%;border:1px solid #D6DEE7" src="data:image/png;base64,{base64.b64encode(shots[k]).decode()}">'
        caps = [("now", "Today's page"), ("a", "A: subject list on the left"), ("b", "B: subject dropdown, compact rows"), ("c", "C: subject tiles"), ("c2", "C: after picking a subject")]
        body = "".join(f"<h2>{cap}" + (f" <small>{out[k + '_1282']['screens']} screens tall</small>" if k + "_1282" in out else "") + f"</h2><div style='display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap'><div style='flex:1 1 700px'>{img(k + '_1282', '100%')}</div><div>{img(k + '_390', '260px')}</div></div>" for k, cap in caps)
        open(os.environ["OPTIONS_HTML"], "w").write(f'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DC Study Resources: layout options</title><body style="font-family:Inter,Arial,sans-serif;max-width:1360px;margin:auto;padding:16px;color:#1A1A1A"><h1>DC Study Resources: layout options</h1>{body}</body></html>')
    print("JOURNEY OK")

if __name__ == "__main__":
    main()
