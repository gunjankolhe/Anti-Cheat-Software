"""
Database abstraction layer for ProctorPulse.
Supports local SQLite (quiz_platform.db) and cloud PostgreSQL (Neon / Supabase via DATABASE_URL).
"""

import hashlib
import hmac
import os
import secrets
import sqlite3
import threading
import time
from datetime import datetime, timezone
from pathlib import Path

try:
    from argon2 import PasswordHasher, Type as Argon2Type
    from argon2.exceptions import VerifyMismatchError, InvalidHashError
    _ARGON2 = PasswordHasher(
        time_cost=2,
        memory_cost=19456,  # OWASP recommended 19 MiB for serverless-friendly Argon2id
        parallelism=1,
        hash_len=32,
        salt_len=16,
        type=Argon2Type.ID,
    )
except ImportError:
    _ARGON2 = None
    VerifyMismatchError = Exception
    InvalidHashError = Exception

BASE_DIR = Path(__file__).resolve().parent.parent
_IS_VERCEL = bool(os.environ.get("VERCEL") or os.environ.get("VERCEL_ENV") or not os.access(BASE_DIR, os.W_OK))
DB_PATH = Path("/tmp/quiz_platform.db") if _IS_VERCEL else (BASE_DIR / "quiz_platform.db")

DB_LOCK = threading.Lock()
_CONN = None
_DB_INITIALIZED = False


def is_local_dev() -> bool:
    return not is_postgres() and not os.environ.get("RENDER") and not _IS_VERCEL


def hash_pin(pin: str) -> str:
    if _ARGON2 is not None:
        return _ARGON2.hash(pin)
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", pin.encode("utf-8"), salt, 120_000)
    return f"pbkdf2_sha256${salt.hex()}${digest.hex()}"


def hash_password(password: str) -> str:
    return hash_pin(password)


def verify_pin_hash(candidate: str, stored: str) -> bool:
    if not candidate or not stored:
        return False
    if stored.startswith("$argon2"):
        if _ARGON2 is None:
            return False
        try:
            return bool(_ARGON2.verify(stored, candidate))
        except (VerifyMismatchError, InvalidHashError, ValueError):
            return False
    if stored.startswith("pbkdf2_sha256$"):
        parts = stored.split("$", 2)
        if len(parts) != 3:
            return False
        _, salt_hex, hash_hex = parts
        try:
            salt = bytes.fromhex(salt_hex)
            expected = bytes.fromhex(hash_hex)
        except ValueError:
            return False
        actual = hashlib.pbkdf2_hmac("sha256", candidate.encode("utf-8"), salt, 120_000)
        return hmac.compare_digest(actual, expected)
    return hmac.compare_digest(candidate.encode("utf-8"), stored.encode("utf-8"))


def verify_password(candidate: str, stored: str) -> bool:
    return verify_pin_hash(candidate, stored)


def needs_rehash(stored: str) -> bool:
    if _ARGON2 is None:
        return False
    if not stored.startswith("$argon2id$"):
        return True
    try:
        return _ARGON2.check_needs_rehash(stored)
    except Exception:
        return False


def get_database_url() -> str:
    raw = os.environ.get("DATABASE_URL") or os.environ.get("POSTGRES_URL") or ""
    return raw.lstrip("\ufeff").strip().strip('"').strip("'").lstrip("\ufeff")


def is_postgres() -> bool:
    url = get_database_url().lower()
    return url.startswith("postgres://") or url.startswith("postgresql://")


def sql_fmt(query: str) -> str:
    """Convert SQLite '?' placeholders to PostgreSQL '%s' when using Postgres."""
    if is_postgres():
        return query.replace("?", "%s")
    return query


def _connect():
    if is_postgres():
        url = get_database_url()
        if url.startswith("postgres://"):
            url = "postgresql://" + url[len("postgres://"):]
        try:
            import psycopg2
            import psycopg2.extras
            conn = psycopg2.connect(
                url,
                cursor_factory=psycopg2.extras.RealDictCursor,
                connect_timeout=8,
            )
            conn.autocommit = False
            return conn
        except ImportError:
            import pg8000.dbapi
            from urllib.parse import urlparse
            u = urlparse(url)
            conn = pg8000.dbapi.connect(
                user=u.username,
                password=u.password,
                host=u.hostname,
                port=u.port or 5432,
                database=u.path.lstrip("/"),
                ssl_context=True if "sslmode=require" in url or "neon.tech" in (u.hostname or "") or "supabase" in (u.hostname or "") else None,
            )
            return conn
    else:
        conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        return conn


class DictCursorWrapper:
    """Normalizes cursor fetch results to dicts across sqlite3, psycopg2, and pg8000."""

    def __init__(self, raw_cur, pg: bool):
        self._cur = raw_cur
        self._pg = pg

    def execute(self, query: str, params=()):
        q = sql_fmt(query) if self._pg else query
        try:
            self._cur.execute(q, params)
        except Exception as exc:
            if self._pg and any(
                k in type(exc).__name__ or k in str(exc).lower()
                for k in ("OperationalError", "InterfaceError", "closed", "eof", "ssl", "broken pipe", "reset by peer")
            ):
                reset_conn()
                self._cur = get_conn().cursor()
                self._cur.execute(q, params)
            else:
                raise
        return self

    def executescript(self, script: str):
        if self._pg:
            for stmt in script.split(";"):
                s = stmt.strip()
                if s:
                    self._cur.execute(s)
        else:
            self._cur.executescript(script)
        return self

    def _to_dict(self, row):
        if row is None:
            return None
        if isinstance(row, dict):
            return row
        if isinstance(row, sqlite3.Row):
            return dict(row)
        # Tuple fallback (e.g., pg8000)
        cols = [d[0] for d in self._cur.description] if self._cur.description else []
        return dict(zip(cols, row))

    def fetchone(self):
        return self._to_dict(self._cur.fetchone())

    def fetchall(self):
        return [self._to_dict(r) for r in self._cur.fetchall()]

    @property
    def lastrowid(self):
        return getattr(self._cur, "lastrowid", None)


def reset_conn():
    global _CONN
    if _CONN is not None:
        try:
            _CONN.close()
        except Exception:
            pass
    _CONN = None


def get_conn():
    global _CONN
    if _CONN is None:
        _CONN = _connect()
    elif is_postgres():
        try:
            closed = getattr(_CONN, "closed", 0)
            if closed:
                _CONN = _connect()
        except Exception:
            _CONN = _connect()
    return _CONN


def get_cursor():
    conn = get_conn()
    return DictCursorWrapper(conn.cursor(), is_postgres())


def commit():
    try:
        if _CONN is not None:
            _CONN.commit()
    except Exception:
        reset_conn()


def rollback():
    try:
        if _CONN is not None:
            _CONN.rollback()
    except Exception:
        reset_conn()


def insert_returning_id(cur: DictCursorWrapper, query: str, params=()) -> int:
    if is_postgres():
        cur.execute(query.rstrip().rstrip(";") + " RETURNING id", params)
        row = cur.fetchone()
        return int(row["id"])
    cur.execute(query, params)
    return int(cur.lastrowid)


def init_db(seed_fn=None) -> None:
    global _DB_INITIALIZED
    if _DB_INITIALIZED:
        return
    with DB_LOCK:
        if _DB_INITIALIZED:
            return
        cur = get_cursor()
        if is_postgres():
            # Fast lock-free check: if schema & latest columns already exist, skip DDL completely
            t_ok = cur.execute("SELECT to_regclass('public.users') AS t").fetchone()
            s_ok = cur.execute("SELECT to_regclass('public.sessions') AS t").fetchone()
            c_ok = cur.execute(
                "SELECT 1 AS ok FROM information_schema.columns WHERE table_name = 'quizzes' AND column_name = 'owner_id'"
            ).fetchone()
            v_ok = cur.execute(
                "SELECT 1 AS ok FROM information_schema.columns WHERE table_name = 'violations' AND column_name = 'snapshot_data'"
            ).fetchone()
            if t_ok and t_ok.get("t") and s_ok and s_ok.get("t") and c_ok and v_ok:
                commit()
                _DB_INITIALIZED = True
                return

            cur.executescript(
                """
                CREATE TABLE IF NOT EXISTS quizzes (
                    id SERIAL PRIMARY KEY,
                    title TEXT NOT NULL,
                    description TEXT DEFAULT '',
                    join_code TEXT NOT NULL UNIQUE,
                    time_limit_minutes INTEGER NOT NULL DEFAULT 15,
                    max_violations INTEGER NOT NULL DEFAULT 3,
                    shuffle_questions INTEGER NOT NULL DEFAULT 1,
                    shuffle_options INTEGER NOT NULL DEFAULT 1,
                    per_question_seconds INTEGER NOT NULL DEFAULT 0,
                    disable_backtracking INTEGER NOT NULL DEFAULT 0,
                    camera_proctoring INTEGER NOT NULL DEFAULT 0,
                    status TEXT NOT NULL DEFAULT 'draft',
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS questions (
                    id SERIAL PRIMARY KEY,
                    quiz_id INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
                    order_index INTEGER NOT NULL DEFAULT 0,
                    prompt TEXT NOT NULL,
                    options_json TEXT NOT NULL,
                    correct_index INTEGER NOT NULL,
                    points INTEGER NOT NULL DEFAULT 10,
                    explanation TEXT DEFAULT ''
                );

                CREATE TABLE IF NOT EXISTS attempts (
                    id SERIAL PRIMARY KEY,
                    quiz_id INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
                    student_name TEXT NOT NULL,
                    student_id TEXT NOT NULL,
                    division TEXT DEFAULT '',
                    batch TEXT DEFAULT '',
                    roll_no TEXT DEFAULT '',
                    avatar_data TEXT DEFAULT '',
                    device_fingerprint TEXT NOT NULL,
                    session_token TEXT NOT NULL UNIQUE,
                    question_order_json TEXT NOT NULL,
                    option_maps_json TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'in_progress',
                    started_at DOUBLE PRECISION NOT NULL,
                    submitted_at DOUBLE PRECISION,
                    score INTEGER NOT NULL DEFAULT 0,
                    max_score INTEGER NOT NULL DEFAULT 0,
                    violation_count INTEGER NOT NULL DEFAULT 0,
                    current_question_index INTEGER NOT NULL DEFAULT 0,
                    last_heartbeat DOUBLE PRECISION NOT NULL,
                    UNIQUE(quiz_id, student_id)
                );

                CREATE TABLE IF NOT EXISTS answers (
                    id SERIAL PRIMARY KEY,
                    attempt_id INTEGER NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
                    question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
                    selected_index INTEGER NOT NULL,
                    is_correct INTEGER NOT NULL DEFAULT 0,
                    response_seconds INTEGER NOT NULL DEFAULT 0,
                    answered_at TEXT NOT NULL,
                    UNIQUE(attempt_id, question_id)
                );

                CREATE TABLE IF NOT EXISTS violations (
                    id SERIAL PRIMARY KEY,
                    attempt_id INTEGER NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
                    quiz_id INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
                    student_name TEXT NOT NULL,
                    student_id TEXT NOT NULL,
                    event_type TEXT NOT NULL,
                    severity TEXT NOT NULL DEFAULT 'high',
                    details TEXT DEFAULT '',
                    snapshot_data TEXT DEFAULT '',
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS settings (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS users (
                    id SERIAL PRIMARY KEY,
                    username TEXT NOT NULL UNIQUE,
                    display_name TEXT NOT NULL DEFAULT '',
                    password_hash TEXT NOT NULL,
                    role TEXT NOT NULL DEFAULT 'instructor',
                    is_active INTEGER NOT NULL DEFAULT 1,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS sessions (
                    token TEXT PRIMARY KEY,
                    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                    expires_at DOUBLE PRECISION NOT NULL,
                    created_at TEXT NOT NULL
                );
                """
            )
            # Ensure new columns exist on already-provisioned PostgreSQL databases (e.g. Supabase)
            cur.execute("ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS owner_id INTEGER")
            cur.execute(
                "ALTER TABLE answers ADD COLUMN IF NOT EXISTS response_seconds INTEGER NOT NULL DEFAULT 0"
            )
            cur.execute(
                "ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS per_question_seconds INTEGER NOT NULL DEFAULT 0"
            )
            cur.execute(
                "ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS disable_backtracking INTEGER NOT NULL DEFAULT 0"
            )
            cur.execute(
                "ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS camera_proctoring INTEGER NOT NULL DEFAULT 0"
            )
            cur.execute(
                "ALTER TABLE violations ADD COLUMN IF NOT EXISTS snapshot_data TEXT DEFAULT ''"
            )
        else:
            cur.executescript(
                """
                CREATE TABLE IF NOT EXISTS quizzes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT NOT NULL,
                    description TEXT DEFAULT '',
                    join_code TEXT NOT NULL UNIQUE,
                    time_limit_minutes INTEGER NOT NULL DEFAULT 15,
                    max_violations INTEGER NOT NULL DEFAULT 3,
                    shuffle_questions INTEGER NOT NULL DEFAULT 1,
                    shuffle_options INTEGER NOT NULL DEFAULT 1,
                    per_question_seconds INTEGER NOT NULL DEFAULT 0,
                    disable_backtracking INTEGER NOT NULL DEFAULT 0,
                    camera_proctoring INTEGER NOT NULL DEFAULT 0,
                    status TEXT NOT NULL DEFAULT 'draft',
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS questions (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    quiz_id INTEGER NOT NULL,
                    order_index INTEGER NOT NULL DEFAULT 0,
                    prompt TEXT NOT NULL,
                    options_json TEXT NOT NULL,
                    correct_index INTEGER NOT NULL,
                    points INTEGER NOT NULL DEFAULT 10,
                    explanation TEXT DEFAULT '',
                    FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS attempts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    quiz_id INTEGER NOT NULL,
                    student_name TEXT NOT NULL,
                    student_id TEXT NOT NULL,
                    division TEXT DEFAULT '',
                    batch TEXT DEFAULT '',
                    roll_no TEXT DEFAULT '',
                    avatar_data TEXT DEFAULT '',
                    device_fingerprint TEXT NOT NULL,
                    session_token TEXT NOT NULL UNIQUE,
                    question_order_json TEXT NOT NULL,
                    option_maps_json TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'in_progress',
                    started_at REAL NOT NULL,
                    submitted_at REAL,
                    score INTEGER NOT NULL DEFAULT 0,
                    max_score INTEGER NOT NULL DEFAULT 0,
                    violation_count INTEGER NOT NULL DEFAULT 0,
                    current_question_index INTEGER NOT NULL DEFAULT 0,
                    last_heartbeat REAL NOT NULL,
                    FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE,
                    UNIQUE(quiz_id, student_id)
                );

                CREATE TABLE IF NOT EXISTS answers (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    attempt_id INTEGER NOT NULL,
                    question_id INTEGER NOT NULL,
                    selected_index INTEGER NOT NULL,
                    is_correct INTEGER NOT NULL DEFAULT 0,
                    response_seconds INTEGER NOT NULL DEFAULT 0,
                    answered_at TEXT NOT NULL,
                    FOREIGN KEY (attempt_id) REFERENCES attempts(id) ON DELETE CASCADE,
                    FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE,
                    UNIQUE(attempt_id, question_id)
                );

                CREATE TABLE IF NOT EXISTS violations (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    attempt_id INTEGER NOT NULL,
                    quiz_id INTEGER NOT NULL,
                    student_name TEXT NOT NULL,
                    student_id TEXT NOT NULL,
                    event_type TEXT NOT NULL,
                    severity TEXT NOT NULL DEFAULT 'high',
                    details TEXT DEFAULT '',
                    snapshot_data TEXT DEFAULT '',
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (attempt_id) REFERENCES attempts(id) ON DELETE CASCADE,
                    FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS settings (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    username TEXT NOT NULL UNIQUE,
                    display_name TEXT NOT NULL DEFAULT '',
                    password_hash TEXT NOT NULL,
                    role TEXT NOT NULL DEFAULT 'instructor',
                    is_active INTEGER NOT NULL DEFAULT 1,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS sessions (
                    token TEXT PRIMARY KEY,
                    user_id INTEGER NOT NULL,
                    expires_at REAL NOT NULL,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );
                """
            )
            existing_cols = {
                row["name"] for row in cur.execute("PRAGMA table_info(attempts)").fetchall()
            }
            for col, col_type in [
                ("division", "TEXT DEFAULT ''"),
                ("batch", "TEXT DEFAULT ''"),
                ("roll_no", "TEXT DEFAULT ''"),
                ("avatar_data", "TEXT DEFAULT ''"),
            ]:
                if col not in existing_cols:
                    cur.execute(f"ALTER TABLE attempts ADD COLUMN {col} {col_type}")

            ans_cols = {
                row["name"] for row in cur.execute("PRAGMA table_info(answers)").fetchall()
            }
            if "response_seconds" not in ans_cols:
                cur.execute("ALTER TABLE answers ADD COLUMN response_seconds INTEGER NOT NULL DEFAULT 0")

            quiz_cols = {
                row["name"] for row in cur.execute("PRAGMA table_info(quizzes)").fetchall()
            }
            if "per_question_seconds" not in quiz_cols:
                cur.execute("ALTER TABLE quizzes ADD COLUMN per_question_seconds INTEGER NOT NULL DEFAULT 0")
            if "disable_backtracking" not in quiz_cols:
                cur.execute("ALTER TABLE quizzes ADD COLUMN disable_backtracking INTEGER NOT NULL DEFAULT 0")
            if "camera_proctoring" not in quiz_cols:
                cur.execute("ALTER TABLE quizzes ADD COLUMN camera_proctoring INTEGER NOT NULL DEFAULT 0")
            if "owner_id" not in quiz_cols:
                cur.execute("ALTER TABLE quizzes ADD COLUMN owner_id INTEGER")

            viol_cols = {
                row["name"] for row in cur.execute("PRAGMA table_info(violations)").fetchall()
            }
            if "snapshot_data" not in viol_cols:
                cur.execute("ALTER TABLE violations ADD COLUMN snapshot_data TEXT DEFAULT ''")

        # Create indexes on session, quiz, and join-code columns (both SQLite & PostgreSQL)
        for idx_sql in (
            "CREATE INDEX IF NOT EXISTS idx_quizzes_join_code ON quizzes(join_code)",
            "CREATE INDEX IF NOT EXISTS idx_quizzes_owner_id ON quizzes(owner_id)",
            "CREATE INDEX IF NOT EXISTS idx_questions_quiz_id ON questions(quiz_id)",
            "CREATE INDEX IF NOT EXISTS idx_attempts_session_token ON attempts(session_token)",
            "CREATE INDEX IF NOT EXISTS idx_attempts_quiz_id ON attempts(quiz_id)",
            "CREATE INDEX IF NOT EXISTS idx_answers_attempt_id ON answers(attempt_id)",
            "CREATE INDEX IF NOT EXISTS idx_violations_quiz_id ON violations(quiz_id)",
            "CREATE INDEX IF NOT EXISTS idx_violations_attempt_id ON violations(attempt_id)",
            "CREATE INDEX IF NOT EXISTS idx_users_username ON users(username)",
            "CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id)",
        ):
            cur.execute(idx_sql)

        sa_username = (os.environ.get("SUPER_ADMIN_USERNAME") or "gunjankolhe.contact@gmail.com").strip().lower()
        sa_password = (os.environ.get("SUPER_ADMIN_PASSWORD") or "gunjandev1980").strip()
        sa_row = cur.execute("SELECT id, password_hash FROM users WHERE LOWER(username) = LOWER(?)", (sa_username,)).fetchone()
        if not sa_row:
            sa_id = insert_returning_id(
                cur,
                """
                INSERT INTO users (username, display_name, password_hash, role, is_active, created_at)
                VALUES (?, ?, ?, 'super_admin', 1, ?)
                """,
                (sa_username, "Gunjan Kolhe", hash_password(sa_password), datetime.now(timezone.utc).isoformat()),
            )
        else:
            sa_id = int(sa_row["id"])
            if needs_rehash(str(sa_row["password_hash"])):
                cur.execute(
                    "UPDATE users SET password_hash = ? WHERE id = ?",
                    (hash_password(sa_password), sa_id),
                )

        cur.execute("UPDATE quizzes SET owner_id = ? WHERE owner_id IS NULL", (sa_id,))
        cur.execute("DELETE FROM sessions WHERE expires_at < ?", (time.time(),))

        commit()

        cnt_row = cur.execute("SELECT COUNT(*) AS cnt FROM quizzes").fetchone()
        if cnt_row and int(cnt_row["cnt"]) == 0 and seed_fn is not None:
            seed_fn(cur, sa_id)
            commit()

        _DB_INITIALIZED = True
