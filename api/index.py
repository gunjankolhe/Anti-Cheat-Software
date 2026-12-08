"""
Vercel Serverless Function Entrypoint for ProctorPulse API.
Routes all /api/* and /health requests through QuizRequestHandler.
"""

import sys
from pathlib import Path

ROOT_DIR = str(Path(__file__).resolve().parent.parent)
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

from backend.app import QuizRequestHandler  # noqa: E402


class handler(QuizRequestHandler):
    pass
