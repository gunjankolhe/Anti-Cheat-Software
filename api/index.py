"""
Vercel Serverless Function Entrypoint for ProctorPulse API.
Routes all /api/* requests through QuizRequestHandler.
"""

from backend.app import QuizRequestHandler, ensure_db_ready

ensure_db_ready()


class handler(QuizRequestHandler):
    pass
