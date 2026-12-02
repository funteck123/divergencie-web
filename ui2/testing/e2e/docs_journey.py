"""TKT-0481 phase 1: the /docs pages. Signed out: public landing and search work, a Management guide sends to sign-in. A student gets 404 for it. Management reads it. No sideways scroll on a phone. Needs the local server's SESSION_SECRET (.env.local)."""
import os, subprocess, sys
from playwright.sync_api import sync_playwright
BASE = os.environ.get("U2_BASE", "http://localhost:3111")
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
GUIDE = "/docs/management/schedule/offer-a-trial-or-interview-slot"

def mint(uid, utype):
    env = {**os.environ}
    for line in open(os.path.join(ROOT, ".env.local")):
        if "=" in line and not line.startswith("#"):
            k, v = line.rstrip("\n").split("=", 1); env.setdefault(k, v.strip('"'))
    js = f"import {{sessionCookieFor}} from './lib/session.js'; const c=sessionCookieFor({{UserID:'{uid}',UserType:'{utype}'}}); console.log(c.value)"
    return subprocess.run(["node", "--input-type=module", "-e", js], cwd=ROOT, env=env, capture_output=True, text=True).stdout.strip().splitlines()[-1]

def page(b, width, cookie=None):
    ctx = b.new_context(viewport={"width": width, "height": 900})
    if cookie: ctx.add_cookies([{"name": "dcp1_session", "value": cookie, "url": BASE}])
    p = ctx.new_page(); p.set_default_timeout(60000); return p

def hscroll(p): return p.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")

with sync_playwright() as pw:
    b = pw.chromium.launch()
    # signed out
    p = page(b, 1280)
    p.goto(BASE + "/docs", wait_until="networkidle")
    assert p.get_by_role("heading", name="How-to guides").first.is_visible()
    assert "Offer a trial" not in p.content(), "a Management guide must not appear for a signed-out person"
    p.get_by_label("Search the how-to guides").fill("zzzz nothing")
    p.get_by_text("No guide matches").wait_for()
    r = p.goto(BASE + GUIDE, wait_until="networkidle")
    assert p.url.endswith("/login"), p.url
    assert "IST (India)" not in p.content()
    # a student
    p = page(b, 1280, mint("STU-1", "Student"))
    r = p.goto(BASE + GUIDE, wait_until="networkidle"); assert r.status == 404, r.status
    assert "IST (India)" not in p.content()
    # management, laptop then phone
    mg = mint("MGT-1", "Management")
    for w in (1280, 320):
        p = page(b, w, mg); r = p.goto(BASE + GUIDE, wait_until="networkidle"); assert r.status == 200, r.status
        assert p.get_by_role("heading", name="Offer a trial or interview slot", level=1).is_visible()
        h2 = p.locator("article h2").all_inner_texts(); assert h2 == ["Goal", "Before you start", "Steps", "Result", "If something goes wrong"], h2
        assert p.locator("article ol li").count() == 8
        assert p.locator("article ol").evaluate("e => getComputedStyle(e).listStyleType") == "decimal", "steps must show their numbers"
        assert p.locator('meta[name=robots][content*=noindex]').count() == 1
        assert hscroll(p) == 0, (w, hscroll(p))
        if w == 1280:
            assert p.get_by_role("navigation", name="On this page").count() == 0 and p.get_by_label("On this page").is_visible()
            assert p.get_by_role("link", name="Offer a trial or interview slot").first.get_attribute("aria-current") == "page"
        p.screenshot(path=f"snapshots/docs-{w}.png")
    p = page(b, 1280, mg); p.goto(BASE + "/docs", wait_until="networkidle")
    p.get_by_label("Search the how-to guides").fill("offer slot"); p.get_by_role("list", name="Search results").get_by_role("link", name="Offer a trial or interview slot").wait_for()
    p.get_by_role("list", name="Search results").get_by_role("link").first.click(); p.wait_for_url("**/offer-a-trial-or-interview-slot")
    b.close()
print("PASS")
