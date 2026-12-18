#!/usr/bin/env python3
"""
One-time migration script: copies all existing data from local quiz_platform.db (SQLite)
into a cloud PostgreSQL database (Neon / Supabase) specified by DATABASE_URL.
"""

import os
import sqlite3
import sys
from pathlib import Path

from backend import db

SQLITE_PATH = Path(__file__).resolve().parent / "quiz_platform.db"


def migrate() -> None:
    if not SQLITE_PATH.is_file():
        print(f"SQLite file not found: {SQLITE_PATH}")
        sys.exit(1)

    if not db.is_postgres():
        print("Error: Set DATABASE_URL (postgresql://...) before running this migration.")
        sys.exit(1)

    print("Initializing PostgreSQL schema...")
    db.init_db(seed_fn=None)

    sconn = sqlite3.connect(str(SQLITE_PATH))
    sconn.row_factory = sqlite3.Row
    pg_cur = db.get_cursor()

    # Clear target tables in reverse FK order? No, only insert if empty or upsert.
    # 1. Settings
    for row in sconn.execute("SELECT key, value FROM settings").fetchall():
        pg_cur.execute(
            "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
            (row["key"], row["value"]),
        )

    # 2. Quizzes
    quizzes = sconn.execute("SELECT * FROM quizzes ORDER BY id ASC").fetchall()
    for r in quizzes:
        pg_cur.execute(
            """
            INSERT INTO quizzes (id, title, description, join_code, time_limit_minutes, max_violations, shuffle_questions, shuffle_options, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (id) DO NOTHING
            """,
            (
                r["id"], r["title"], r["description"], r["join_code"],
                r["time_limit_minutes"], r["max_violations"], r["shuffle_questions"],
                r["shuffle_options"], r["status"], r["created_at"],
            ),
        )

    # 3. Questions
    questions = sconn.execute("SELECT * FROM questions ORDER BY id ASC").fetchall()
    for r in questions:
        pg_cur.execute(
            """
            INSERT INTO questions (id, quiz_id, order_index, prompt, options_json, correct_index, points, explanation)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (id) DO NOTHING
            """,
            (r["id"], r["quiz_id"], r["order_index"], r["prompt"], r["options_json"], r["correct_index"], r["points"], r["explanation"]),
        )

    # 4. Attempts
    attempts = sconn.execute("SELECT * FROM attempts ORDER BY id ASC").fetchall()
    att_cols = set(attempts[0].keys()) if attempts else set()
    for r in attempts:
        pg_cur.execute(
            """
            INSERT INTO attempts (
                id, quiz_id, student_name, student_id, division, batch, roll_no, avatar_data,
                device_fingerprint, session_token, question_order_json, option_maps_json,
                status, started_at, submitted_at, score, max_score, violation_count,
                current_question_index, last_heartbeat
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (id) DO NOTHING
            """,
            (
                r["id"], r["quiz_id"], r["student_name"], r["student_id"],
                r["division"] if "division" in att_cols else "",
                r["batch"] if "batch" in att_cols else "",
                r["roll_no"] if "roll_no" in att_cols else "",
                r["avatar_data"] if "avatar_data" in att_cols else "",
                r["device_fingerprint"], r["session_token"], r["question_order_json"], r["option_maps_json"],
                r["status"], r["started_at"], r["submitted_at"], r["score"], r["max_score"],
                r["violation_count"], r["current_question_index"], r["last_heartbeat"],
            ),
        )

    # 5. Answers
    answers = sconn.execute("SELECT * FROM answers ORDER BY id ASC").fetchall()
    ans_cols = set(answers[0].keys()) if answers else set()
    for r in answers:
        pg_cur.execute(
            """
            INSERT INTO answers (id, attempt_id, question_id, selected_index, is_correct, response_seconds, answered_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (id) DO NOTHING
            """,
            (
                r["id"], r["attempt_id"], r["question_id"], r["selected_index"], r["is_correct"],
                r["response_seconds"] if "response_seconds" in ans_cols else 0,
                r["answered_at"],
            ),
        )

    # 6. Violations
    violations = sconn.execute("SELECT * FROM violations ORDER BY id ASC").fetchall()
    for r in violations:
        pg_cur.execute(
            """
            INSERT INTO violations (id, attempt_id, quiz_id, student_name, student_id, event_type, severity, details, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (id) DO NOTHING
            """,
            (r["id"], r["attempt_id"], r["quiz_id"], r["student_name"], r["student_id"], r["event_type"], r["severity"], r["details"], r["created_at"]),
        )

    # Reset SERIAL sequences
    for tbl in ("quizzes", "questions", "attempts", "answers", "violations"):
        pg_cur.execute(
            f"SELECT setval(pg_get_serial_sequence('{tbl}', 'id'), COALESCE((SELECT MAX(id) FROM {tbl}), 1), true)"
        )

    db.commit()
    print(
        f"Migration complete! Migrated {len(quizzes)} quizzes, {len(questions)} questions, "
        f"{len(attempts)} attempts, {len(answers)} answers, {len(violations)} violations."
    )


if __name__ == "__main__":
    migrate()
