"""
Vercel Serverless Function Entrypoint for ProctorPulse API.
Routes all /api/* requests through QuizRequestHandler.
"""

from backend.app import QuizRequestHandler


class handler(QuizRequestHandler):
    pass
