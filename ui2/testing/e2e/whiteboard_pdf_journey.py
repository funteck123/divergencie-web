"""TKT-0534: Download PDF is its own action: a real one-page PDF, portrait A4 by default, drawn at 1200 dpi, saved at once; Print stays separate. Disposable test user, cleaned at the end."""
import os, subprocess, sys, time
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
import whiteboard_journey as W

def main():
    uid = f"ZZ-WB-PDF-{int(time.time())}"; out = {}
    host = W.BASE.split("://")[1].split("/")[0].split(":")[0]
    try:
        with sync_playwright() as pw:
            br = pw.chromium.launch()
            c = br.new_context(viewport={"width": 1280, "height": 800}, accept_downloads=True)
            c.add_cookies([{"name": "dcp1_session", "value": W.mint(uid), "domain": host, "path": "/"}])
            c.add_init_script("localStorage.setItem('dcp1_user', JSON.stringify({UserID:'%s',UserType:'Student',Name:'WB Test',UiPreference:'next'}))" % uid)
            pg = c.new_page(); errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.goto(W.BASE + "/whiteboard.html", wait_until="networkidle"); pg.wait_for_function("typeof ready !== 'undefined' && ready === true", timeout=60000)
            pg.evaluate("tool='pen'"); box = pg.locator("#cv").bounding_box()
            for r in range(4):
                pg.mouse.move(box["x"] + 300, box["y"] + 200 + r * 90); pg.mouse.down()
                for i in range(1, 12): pg.mouse.move(box["x"] + 300 + i * 40, box["y"] + 200 + r * 90 + (i % 3) * 30)
                pg.mouse.up()
            pg.evaluate("setTool('textbox')"); pg.mouse.click(box["x"] + 700, box["y"] + 560); pg.keyboard.type("PDF test"); pg.keyboard.press("Escape")
            labels = pg.evaluate("(() => { const out = []; return CMDS.map(c => c.name).filter(n => /PDF|Print/.test(n)) })()")
            out["commands"] = labels
            t0 = time.time()
            with pg.expect_download(timeout=120000) as d: pg.evaluate("doPdf('portrait')")
            out["seconds"] = round(time.time() - t0, 1); path = f"snapshots/v2-whiteboard-download.pdf"; os.makedirs("snapshots", exist_ok=True); d.value.save_as(path)
            info = subprocess.check_output(["pdfinfo", path], text=True)
            out["pages"] = [l for l in info.splitlines() if l.startswith(("Pages", "Page size"))]; out["bytes"] = os.path.getsize(path)
            subprocess.check_call(["pdftoppm", "-r", "40", "-png", path, "snapshots/v2-whiteboard-download"])
            imgs = subprocess.check_output(["pdfimages", "-list", path], text=True).splitlines()[2:]
            out["image_px"] = [l.split()[3:5] for l in imgs][:2]; out["bands"] = len(imgs)
            out["errors"] = errors[:3]; br.close()
    finally:
        try: W.USERS = {"A": uid}; W.cleanup()
        except Exception as e: print("cleanup problem", e)
    print(out)
    assert out["pages"] and "Pages:" in out["pages"][0] and out["pages"][0].split()[-1] == "1" and "595" in out["pages"][1] and "841" in out["pages"][1], out
    assert any("Download PDF" in n for n in out["commands"]) and any(n.startswith("Print") for n in out["commands"]) and not out["errors"], out
    print("JOURNEY OK")
main()
