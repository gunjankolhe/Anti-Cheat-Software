"""
Vercel Serverless Function Entrypoint for ProctorPulse API.
Routes all /api/* and /health requests through QuizRequestHandler.
"""

import json
import sys
import traceback
from http.server import BaseHTTPRequestHandler
from pathlib import Path

ROOT_DIR = str(Path(__file__).resolve().parent.parent)
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

_IMPORT_ERROR = None
try:
    from backend.app import QuizRequestHandler  # noqa: E402
except Exception:
    _IMPORT_ERROR = traceback.format_exc()
    QuizRequestHandler = None  # type: ignore


if QuizRequestHandler is not None:
    class handler(QuizRequestHandler):
        pass
else:
    class handler(BaseHTTPRequestHandler):
        def _send_err(self):
            body = json.dumps({"error": "Backend import failed", "detail": _IMPORT_ERROR}).encode("utf-8")
            self.send_response(500)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            self._send_err()

        def do_POST(self):
            self._send_err()

        def do_DELETE(self):
            self._send_err()
