"""Team Tahoe gym web app: local server.

    .venv/bin/python webapp/fetch_assets.py   # once: MediaPipe runtime + pose models
    .venv/bin/python webapp/server.py         # then open http://localhost:8000

The browser tracks the body with MediaPipe Pose (camera never leaves the computer) and sends the
landmarks of a finished set to /api/analyse. The server runs them through the project pipeline
(src/rpe): canonical body frame, repetition detection, early/late thirds, spatial and spatiotemporal
features, and the four condition models trained on all 12 PERSIST participants.
Only 127.0.0.1 is served: the app is for the computer it runs on.
"""
import json
import mimetypes
import sys
import traceback
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent / "src"))

from rpe import config  # noqa: E402
from rpe.live import train_models  # noqa: E402
from rpe.live_core import analyse_payload, row  # noqa: E402

STATIC = ROOT / "static"
MAX_BODY = 64 * 1024 * 1024
mimetypes.add_type("text/javascript", ".mjs")
mimetypes.add_type("application/wasm", ".wasm")
mimetypes.add_type("application/octet-stream", ".task")
mimetypes.add_type("application/manifest+json", ".webmanifest")

_MODELS = None


def get_models():
    """Train or load the four condition models on first use (cached on disk by train_models)."""
    global _MODELS
    if _MODELS is None:
        print("Loading the four condition models (first run trains them, ~10 s)...", flush=True)
        _MODELS = train_models()
    return _MODELS


def finite(obj):
    """NaN / inf -> None, recursively (e.g. a metric of a joint that was never visible)."""
    if isinstance(obj, dict):
        return {k: finite(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [finite(v) for v in obj]
    if isinstance(obj, (float, np.floating)):
        return float(obj) if np.isfinite(obj) else None
    if isinstance(obj, np.integer):
        return int(obj)
    return obj


def analyse(payload: dict) -> dict:
    models = get_models()

    def predict(seg, rep, feats):
        model, cols, _ = models[(seg, rep)]
        return model.predict(row(feats, cols))[0]
    return analyse_payload(payload, predict, models["train_mean"])


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(STATIC), **kwargs)

    def log_message(self, fmt, *args):  # keep the terminal quiet except for API calls
        if self.path.startswith("/api/"):
            sys.stderr.write("%s %s\n" % (self.command, self.path))

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _json(self, code: int, obj: dict):
        body = json.dumps(finite(obj), allow_nan=False).encode()   # browsers reject NaN in JSON
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/api/status":
            return self._json(200, dict(ok=True, train_mean=round(get_models()["train_mean"], 2),
                                        participants=12, fps=config.FPS))
        return super().do_GET()

    def do_POST(self):
        if self.path != "/api/analyse":
            return self._json(404, dict(error="not found"))
        n = int(self.headers.get("Content-Length", 0))
        if n <= 0 or n > MAX_BODY:
            return self._json(413, dict(error="запись слишком большая"))
        try:
            payload = json.loads(self.rfile.read(n))
            return self._json(200, analyse(payload))
        except ValueError as e:
            return self._json(422, dict(error=str(e)))
        except Exception as e:  # noqa: BLE001
            traceback.print_exc()
            return self._json(500, dict(error=f"ошибка анализа: {e}"))


def lan_ip() -> str:
    import socket
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try:
            s.connect(("10.255.255.255", 1))          # no packet is sent; picks the LAN interface
            return s.getsockname()[0]
        except OSError:
            return "127.0.0.1"


def self_signed_cert(ip: str):
    """A self-signed certificate for this computer's LAN address (phones need HTTPS for the camera)."""
    import subprocess
    d = ROOT / ".cert"
    d.mkdir(exist_ok=True)
    crt, key = d / "tahoe.crt", d / "tahoe.key"
    ip_file = d / "ip.txt"
    stale = not crt.exists() or not ip_file.exists() or ip_file.read_text().strip() != ip
    if stale:
        subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "825", "-subj", "/CN=Tahoe Gym",
                        "-keyout", str(key), "-out", str(crt), "-addext", f"subjectAltName=IP:{ip},DNS:localhost"],
                       check=True, capture_output=True)
        (d / "ip.txt").write_text(ip)
    return crt, key


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    lan = "--lan" in sys.argv
    port = int(args[0]) if args else (8443 if lan else 8000)
    if not (STATIC / "vendor" / "vision_bundle.mjs").exists():
        sys.exit("MediaPipe assets missing: run  .venv/bin/python webapp/fetch_assets.py  first.")
    get_models()
    try:
        srv = ThreadingHTTPServer(("0.0.0.0" if lan else "127.0.0.1", port), Handler)
    except OSError:
        sys.exit(f"Port {port} is busy: Tahoe Gym is probably already running on it")
    if lan:
        import ssl
        ip = lan_ip()
        crt, key = self_signed_cert(ip)
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.load_cert_chain(crt, key)
        srv.socket = ctx.wrap_socket(srv.socket, server_side=True)
        print(f"Tahoe Gym on the local network: open https://{ip}:{port} on the phone (same Wi-Fi).", flush=True)
        print("The certificate is self-signed: accept the browser warning once. Anyone on this Wi-Fi can open the app.", flush=True)
    else:
        print(f"Tahoe Gym running: open http://localhost:{port}", flush=True)
    srv.serve_forever()
