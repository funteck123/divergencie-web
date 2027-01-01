"""TKT-0475: Pay online opens the ways to pay in the invoice's own currency: the UPI QR (a real picture, served to signed-in people) for INR, only a card link for other currencies."""
import base64, copy, json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Session, BASE
import portals_journey as P

PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==")
USD = copy.deepcopy(P.INV[0]); USD.update({"InvoiceID": "INV-USD", "Currency": "USD", "Month": 9})
P.INV[:] = [P.INV[0], USD]

def methods(path):
    cur = path.split("currency=")[-1].split("&")[0]
    if cur == "INR":
        return {"currency": "INR", "methods": [{"kind": "upi", "label": "Pay with UPI", "upiId": "pay@bank", "qr": "/api/payment-methods/qr"}, {"kind": "stripe", "label": "Pay by card (international)", "url": "https://buy.stripe.com/intl"}]}
    return {"currency": cur, "methods": [{"kind": "stripe", "label": f"Pay by card ({cur})", "url": "https://buy.stripe.com/usd"}]}

def run(width):
    user = {"UserID": "STU-1", "UserType": "Student", "Name": "Test Student", "UiPreference": "next"}
    base = P.handler_for(user, "student")
    out = {}
    with Session(user=user, state={}, width=width) as s:
        def h(method, path, body, st):
            if path.startswith("/api/payment-methods"): return 200, methods(path)
            return base(method, path, body, st)
        s.on(r"^/api/", h)
        s.page.route(BASE + "/api/payment-methods/qr", lambda r: r.fulfill(status=200, content_type="image/png", body=PNG))
        s.goto("/v2/student")
        s.page.get_by_role("heading", name="My Info").first.wait_for(timeout=90000)
        out["pay_buttons"] = s.page.get_by_role("button", name="Pay online").count()
        s.page.get_by_role("button", name="Pay online").first.click()
        dlg = s.page.get_by_role("dialog"); dlg.wait_for()
        dlg.get_by_role("button", name="UPI ID (GPAY)").click()
        out["upi_id"] = dlg.get_by_text("pay@bank").count()
        dlg.get_by_role("button", name="QR (GPAY)").click()
        qr = dlg.get_by_alt_text("UPI QR code"); qr.wait_for()
        s.page.wait_for_function("document.querySelector('[role=dialog] img') && document.querySelector('[role=dialog] img').naturalWidth > 0")
        out["first_invoice"] = dlg.locator(".u2-sheet__subtitle").inner_text()
        dlg.get_by_role("button", name="Debit/Credit Card").click()
        with s.page.context.expect_page() as stripe:
            dlg.get_by_role("button", name="Continue").click()
        out["card_href"] = stripe.value.url
        stripe.value.close()
        s.page.get_by_role("button", name="Pay online").first.click()
        dlg.wait_for(); dlg.get_by_role("button", name="QR (GPAY)").click(); qr = dlg.get_by_alt_text("UPI QR code"); qr.wait_for()
        out["qr_inside"] = qr.evaluate("e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }")
        s.page.screenshot(path=f"snapshots/pay_online_{width}.png")
        s.page.keyboard.press("Escape"); dlg.wait_for(state="hidden")
        s.page.get_by_role("button", name="Pay online").nth(1).click()
        dlg = s.page.get_by_role("dialog"); dlg.wait_for(); dlg.get_by_role("button", name="Debit/Credit Card").wait_for()
        out["usd_invoice"] = dlg.locator(".u2-sheet__subtitle").inner_text()
        out["usd_qr"] = dlg.get_by_alt_text("UPI QR code").count()
        with s.page.context.expect_page() as stripe:
            dlg.get_by_role("button", name="Continue").click()
        out["usd_href"] = stripe.value.url
        stripe.value.close()
        s.page.keyboard.press("Escape")
        out["hscroll"] = s.hscroll(); out["errors"] = s.errors[:3]
    return out

if __name__ == "__main__":
    os.makedirs("snapshots", exist_ok=True)
    bad = []
    for w in (1280, 390):
        o = run(w); print(w, o)
        ok = (o["pay_buttons"] == 2 and "INR" in o["first_invoice"] and o["upi_id"] == 1 and "buy.stripe.com/intl" in o["card_href"] and "client_reference_id=" in o["card_href"] and o["qr_inside"]
              and "USD" in o["usd_invoice"] and o["usd_qr"] == 0 and "buy.stripe.com/usd" in o["usd_href"] and o["hscroll"] == 0 and o["errors"] == [])
        if not ok: bad.append(w)
    print("PASS" if not bad else f"FAIL {bad}"); sys.exit(1 if bad else 0)
