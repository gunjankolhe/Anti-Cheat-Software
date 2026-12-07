#!/usr/bin/env python3
"""
ProctorPulse — Local Development & LAN Server
Uses the shared backend.app.QuizRequestHandler and backend.db (SQLite or PostgreSQL).
"""

from http.server import ThreadingHTTPServer

from backend import db
from backend.app import PORT, QuizRequestHandler, ensure_db_ready, get_lan_ip


def run_server() -> None:
    ensure_db_ready()
    server = ThreadingHTTPServer(("0.0.0.0", PORT), QuizRequestHandler)
    lan_ip = get_lan_ip()
    mode = "PostgreSQL" if db.is_postgres() else f"SQLite ({db.DB_PATH.name})"
    print("=" * 62)
    print("  ProctorPulse Anti-Cheat Quiz Platform")
    print("=" * 62)
    print(f"  Database Mode:            {mode}")
    print(f"  Student Portal (Phones):  http://{lan_ip}:{PORT}/")
    print(f"  Localhost URL:            http://127.0.0.1:{PORT}/")
    print(f"  Instructor Console:       http://127.0.0.1:{PORT}/#instructor")
    print("=" * 62)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down ProctorPulse...")
        server.server_close()


if __name__ == "__main__":
    run_server()
