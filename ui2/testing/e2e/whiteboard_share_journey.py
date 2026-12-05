"""TKT-0533: whiteboard share links (General access like Google Drive). Real page, real API, real storage, two disposable test users.
Their files AND every share record made here are removed at the end (also when a step fails). Run with the server's environment, as whiteboard_journey.py:
  python3 ui2/testing/e2e/whiteboard_share_journey.py      Live: U2_BASE=https://... WB_SECRET_ENV=.env.local.live python3 ..."""
import json, os, subprocess, sys, time
from playwright.sync_api import sync_playwright

BASE = os.environ.get("U2_BASE", "http://localhost:3111").rstrip("/")
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
ENV = os.path.join(ROOT, os.environ.get("WB_SECRET_ENV", ".env.local"))
STAMP = str(int(time.time()))
USERS = {"A": f"ZZ-WB-SA-{STAMP}", "B": f"ZZ-WB-SB-{STAMP}"}
TOKENS = set()

def node(code, *args):
    return subprocess.check_output(["node", "--env-file=" + ENV, "--input-type=module", "-e", code, *args], cwd=ROOT, stderr=subprocess.DEVNULL, text=True).strip()

def mint(user_id):
    return node(f"import {{ sessionCookieFor }} from './lib/session.js'; console.log(sessionCookieFor({{UserID:'{user_id}',UserType:'Student',Name:'Share Test'}}).value)")

def cleanup():
    node("import { wipeUserForTests, removeAt } from './lib/whiteboard/wbStore.js'; const a = process.argv.slice(1); for (const u of a.filter(x => x.startsWith('ZZ-'))) await wipeUserForTests(u); for (const t of a.filter(x => !x.startsWith('ZZ-'))) await removeAt('s/' + t + '.json');", *USERS.values(), *TOKENS)

def put(page, token, board):
    return page.evaluate("async ([t, b]) => (await fetch('/api/wb/shared?token=' + t, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) })).status", [token, board])

def page_at(c):
    p = c.new_page(); p.goto(BASE + "/whiteboard.html", wait_until="domcontentloaded"); return p

def get(page, token):
    return page.evaluate("async (t) => { const r = await fetch('/api/wb/shared?token=' + t); let b = null; try { b = await r.json() } catch (e) {} return [r.status, b] }", token)

def main():
    out, errors = {}, []
    host = BASE.split("://")[1].split("/")[0].split(":")[0]
    try:
        with sync_playwright() as pw:
            br = pw.chromium.launch()
            def ctx(letter=None):
                c = br.new_context(viewport={"width": 1280, "height": 800})
                if letter:
                    c.add_cookies([{"name": "dcp1_session", "value": mint(USERS[letter]), "domain": host, "path": "/"}])
                    c.add_init_script("localStorage.setItem('dcp1_user', JSON.stringify({UserID:'%s',UserType:'Student',Name:'Share Test',UiPreference:'next'}))" % USERS[letter])
                return c
            pa = ctx("A").new_page(); pa.on("pageerror", lambda e: errors.append(str(e)))
            pa.goto(BASE + "/whiteboard.html", wait_until="networkidle"); pa.wait_for_function("typeof ready !== 'undefined' && ready === true", timeout=60000)
            bid = pa.evaluate("board.id")
            def set_share(access, role=None):
                pa.locator("#bShare").click(); pa.get_by_role("menuitem", name="Share link…").click()
                pa.locator("#shA").wait_for()
                # select_option fires a change event even for the same value, which would send a second save at the same time: only change what differs
                if pa.locator("#shA").input_value() != access:
                    pa.locator("#shA").select_option(access); pa.locator("#shM").filter(has_text={"restricted": "Only you", "signed-in": "Anyone signed in", "anyone": "Anyone on the internet"}[access]).wait_for(timeout=30000)
                if role and pa.locator("#shR").input_value() != role: pa.locator("#shR").select_option(role)
                want = {"restricted": "Only you", "signed-in": "Anyone signed in with the link can", "anyone": "Anyone on the internet"}[access]
                if role: want += "" if access == "restricted" else ("" )
                pa.locator("#shM").filter(has_text=want).wait_for(timeout=30000)   # the server has answered (storage can take a few seconds)
                if role and access != "restricted":
                    try: pa.locator("#shM").filter(has_text=("view and edit" if role == "edit" else "view this")).wait_for(timeout=30000)
                    except Exception: print("DBG", access, role, repr(pa.locator("#shM").inner_text()), pa.locator("#shA").input_value(), pa.locator("#shR").input_value()); raise
                link = pa.locator("#shL").input_value() if access != "restricted" else ""
                note = pa.locator("#shM").inner_text()
                pa.keyboard.press("Escape"); pa.wait_for_timeout(200)
                if link: TOKENS.add(link.split("share=")[1])
                return link, note
            # 1. anyone + view: a signed-out person opens it, sees "View only", cannot write
            link, note = set_share("anyone", "view"); token = link.split("share=")[1]
            out["note_anyone_view"] = note
            anon = ctx().new_page(); anon.on("pageerror", lambda e: errors.append(str(e)))
            anon.goto(link, wait_until="domcontentloaded"); anon.wait_for_function("typeof ready !== 'undefined' && ready === true", timeout=60000)
            out["anon_url_kept"] = "/login" not in anon.url
            out["anon_banner"] = anon.locator("#shbar").inner_text()
            out["anon_tools_hidden"] = not anon.locator("#tools").is_visible()
            board = anon.evaluate("pack()")
            out["view_put_status"] = put(anon, token, board)
            out["restricted_read_by_other"] = get(page_at(ctx("B")), "x" * 32)[0]
            # 2. anyone + edit: the signed-out person can save, and the owner's board changes
            link2, note2 = set_share("anyone", "edit"); out["same_token_after_role_change"] = link2 == link; out["note_anyone_edit"] = note2
            anon.goto(link, wait_until="domcontentloaded"); anon.wait_for_function("typeof ready !== 'undefined' && ready === true", timeout=60000)
            out["anon_edit_banner"] = anon.locator("#shbar").inner_text()
            board = anon.evaluate("pack()"); board["name"] = "Edited by a guest"
            out["edit_put_status"] = put(anon, token, board)
            out["owner_sees_edit"] = pa.evaluate("async (id) => (await (await fetch('/api/wb/get?id=' + id)).json()).name", bid)
            # 3. signed-in link: signed-out gets the sign-in gate and a 401; a signed-in person reads
            link3, _ = set_share("signed-in", "view")
            anon.goto(link, wait_until="domcontentloaded"); anon.get_by_text("Sign in, then open the link again", exact=False).wait_for(timeout=30000)
            out["signed_in_gate_text"] = anon.get_by_text("Sign in, then open the link again", exact=False).first.inner_text()[:140]
            out["signed_out_status"] = get(anon, token)[0]
            pb = ctx("B").new_page(); pb.goto(BASE + "/whiteboard.html", wait_until="networkidle")
            out["signed_in_status"] = get(pb, token)[0]
            out["signed_in_put_status"] = put(pb, token, board)
            # 4. stop sharing: the old link stops working at once
            set_share("restricted")
            out["after_stop_anon"] = get(anon, token)[0]; out["after_stop_signed_in"] = get(pb, token)[0]; out["after_stop_put"] = put(anon, token, board)
            out["owner_status_after_stop"] = pa.evaluate("async (id) => (await (await fetch('/api/wb/share?boardId=' + id)).json()).access", bid)
            # 5. the other person cannot change the owner's sharing
            out["other_cannot_share_owners_board"] = pb.evaluate("async (id) => (await fetch('/api/wb/share', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ boardId: id, access: 'anyone', role: 'edit' }) })).status", bid)
            out["errors"] = errors[:3]
            br.close()
    finally:
        try: cleanup(); print("cleaned up", sorted(TOKENS) and len(TOKENS), "share records and both test users")
        except Exception as e: print("CLEANUP FAILED", e)
    for k, v in out.items(): print(k, v)
    bad = []
    exp = {"anon_url_kept": True, "anon_tools_hidden": True, "view_put_status": 403, "restricted_read_by_other": 404, "same_token_after_role_change": True, "edit_put_status": 200,
           "owner_sees_edit": "Edited by a guest", "signed_out_status": 401, "signed_in_status": 200, "signed_in_put_status": 403, "after_stop_anon": 404, "after_stop_signed_in": 404,
           "after_stop_put": 404, "owner_status_after_stop": "restricted", "other_cannot_share_owners_board": 404}
    for k, v in exp.items():
        if out.get(k) != v: bad.append((k, out.get(k)))
    if not out.get("anon_banner", "").startswith("View only, shared by"): bad.append("banner")
    if not out.get("anon_edit_banner", "").startswith("Editing a shared board"): bad.append("edit banner")
    if "Sign in" not in out.get("signed_in_gate_text", "") and "signed in" not in out.get("signed_in_gate_text", ""): bad.append("gate")
    if out.get("errors"): bad.append("page errors")
    print("PASS" if not bad else f"FAIL {bad}"); sys.exit(1 if bad else 0)

if __name__ == "__main__":
    main()
