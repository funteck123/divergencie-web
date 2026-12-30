"""Question Solver upload digitizing (POST /api/digitize), the one part of the old PC service that needs Python.

Takes { qpBase64, msBase64 } and returns exactly what prototypes/mcq-digitizer/server.mjs returns: the JSON printed by extract_mcq.py.
Every request needs the header X-Digitize-Secret (Space secret DIGITIZE_SECRET). Uploaded PDFs live in a temporary folder that is
deleted before the reply is sent; request bodies and file contents are never logged. No keys, no data, no network calls (MCQ path)."""
import base64, hmac, json, os, subprocess, sys, tempfile, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
SECRET = os.environ.get("DIGITIZE_SECRET", "")
MAX_BODY = 40 * 1024 * 1024        # the PC service's own limit
RUN_TIMEOUT_S = 150
SLOTS = threading.Semaphore(2)     # CPU basic has 2 vCPUs


def extract(qp_bytes, ms_bytes):
    """(status, body dict)."""
    with tempfile.TemporaryDirectory(prefix="digitize-") as tmp:
        qp, ms = os.path.join(tmp, "qp.pdf"), os.path.join(tmp, "ms.pdf")
        with open(qp, "wb") as f: f.write(qp_bytes)
        with open(ms, "wb") as f: f.write(ms_bytes)
        try:
            r = subprocess.run([sys.executable, os.path.join(HERE, "extract_mcq.py"), qp, ms], capture_output=True, timeout=RUN_TIMEOUT_S)
        except subprocess.TimeoutExpired:
            return 500, {"error": "Failed to process the uploaded PDFs."}
        if r.returncode != 0:
            err = r.stderr.decode("utf8", "replace")
            if "FileDataError" in err or "Failed to open file" in err:
                return 400, {"error": "One or both uploaded files could not be read as a PDF."}
            return 500, {"error": "Failed to process the uploaded PDFs."}
        return 200, json.loads(r.stdout)


class Handler(BaseHTTPRequestHandler):
    timeout = 60

    def send(self, status, body):
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        self.send(200, {"ok": True}) if self.path in ("/", "/health") else self.send(404, {"error": "Not found."})

    def do_POST(self):
        if self.path != "/api/digitize":
            return self.send(404, {"error": "Not found."})
        given = self.headers.get("X-Digitize-Secret", "")
        if not SECRET or not hmac.compare_digest(given.encode(), SECRET.encode()):
            self.close_connection = True
            return self.send(401, {"error": "Not allowed."})
        try:
            length = int(self.headers.get("Content-Length", ""))
            assert length >= 0
        except (ValueError, AssertionError):
            self.close_connection = True
            return self.send(411, {"error": "Content-Length is required."})
        if length > MAX_BODY:
            self.close_connection = True
            return self.send(413, {"error": "Request body too large (40MB limit)."})
        try:
            body = json.loads(self.rfile.read(length))
            qp64, ms64 = body.get("qpBase64"), body.get("msBase64")
        except Exception:
            return self.send(400, {"error": "Request body must be valid JSON."})
        if not qp64 or not ms64:
            return self.send(400, {"error": "Both a Question Paper and a Mark Scheme PDF are required."})
        try:
            qp, ms = base64.b64decode(qp64), base64.b64decode(ms64)
        except Exception:
            return self.send(400, {"error": "One or both uploaded files could not be read as a PDF."})
        with SLOTS:
            status, reply = extract(qp, ms)
        self.send(status, reply)


if __name__ == "__main__":
    if not SECRET:
        print("DIGITIZE_SECRET is not set: every POST will be refused.", file=sys.stderr)
    ThreadingHTTPServer(("0.0.0.0", int(os.environ.get("PORT", "7860"))), Handler).serve_forever()
