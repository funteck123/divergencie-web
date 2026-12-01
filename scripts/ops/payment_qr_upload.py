#!/usr/bin/env python3
"""TKT-0475: put the UPI QR picture into PRIVATE Supabase Storage (bucket payment-assets, file upi-qr.png). The picture is never committed.
usage: python3 scripts/ops/payment_qr_upload.py <path-to-png>   (needs V7_SUPABASE_URL and V7_SUPABASE_SERVICE_ROLE_KEY in the environment)"""
import json, os, sys, urllib.error, urllib.request
url, key = os.environ["V7_SUPABASE_URL"].rstrip("/"), os.environ["V7_SUPABASE_SERVICE_ROLE_KEY"]
path = sys.argv[1]; data = open(path, "rb").read(); assert data[:8] == b"\x89PNG\r\n\x1a\n", "not a PNG"
H = {"Authorization": "Bearer " + key, "apikey": key}
def call(method, endpoint, body=None, ctype="application/json", extra=None):
    h = dict(H, **{"Content-Type": ctype}, **(extra or {}))
    try:
        return json.loads(urllib.request.urlopen(urllib.request.Request(url + endpoint, data=body, method=method, headers=h), timeout=60).read() or b"{}")
    except urllib.error.HTTPError as e:
        return {"error": e.read().decode()[:200], "status": e.code}
print("bucket:", call("POST", "/storage/v1/bucket", json.dumps({"id": "payment-assets", "name": "payment-assets", "public": False}).encode()))
print("upload:", call("POST", "/storage/v1/object/payment-assets/upi-qr.png", data, "image/png", {"x-upsert": "true"}))
