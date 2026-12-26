"""
ProctorPulse — Core HTTP Handler & Business Logic.
Shared by both Vercel serverless (api/index.py) and local dev server (server.py).
"""

import base64
import csv
import io
import json
import mimetypes
import os
import random
import re
import secrets
import socket
import threading
import time
import zipfile
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

import defusedxml.ElementTree as ET

from backend import db
from backend.backup import build_backup_xlsx_bytes

BASE_DIR = Path(__file__).resolve().parent.parent
DIST_DIR = BASE_DIR / "dist"
STATIC_DIR = BASE_DIR / "static"
PORT = int(os.environ.get("PORT", "8000"))

MAX_BODY_BYTES = 4 * 1024 * 1024
MAX_IMPORT_BYTES = 2 * 1024 * 1024
MAX_XML_UNCOMPRESSED_BYTES = 5 * 1024 * 1024
MAX_IMPORT_QUESTIONS = 200
MAX_PROMPT_LEN = 2000
MAX_OPTION_LEN = 500

RATE_LIMIT_WINDOW_SEC = 60
MAX_LOGIN_ATTEMPTS = 5
_LOGIN_FAILURES: dict[str, list[float]] = {}
_RATE_LOCK = threading.Lock()

# Documented Integrity Risk Score weights (0-100 scale)
RISK_WEIGHTS: dict[str, int] = {
    "MULTI_DEVICE_LOGIN": 45,
    "PHONE_DETECTED": 35,
    "TAB_OR_APP_SWITCH": 30,
    "SCREENSHOT_GESTURE": 30,
    "MULTIPLE_FACES": 25,
    "CAMERA_STOPPED": 25,
    "VOICE_DETECTED": 20,
    "MIC_STOPPED": 20,
    "FULLSCREEN_EXIT": 20,
    "SPLIT_SCREEN_RESIZE": 20,
    "FACE_MISSING": 20,
    "GAZE_AWAY": 15,
    "EYE_GAZE_AWAY": 15,
    "LIP_MOVEMENT": 15,
    "WINDOW_FOCUS_LOST": 15,
    "BLOCKED_SHORTCUT": 15,
    "CLIPBOARD_BLOCKED": 10,
}

MAX_SNAPSHOT_LEN = 180_000
SESSION_COOKIE_NAME = "pp_session"
SESSION_TTL_SEC = 60 * 60 * 24 * 7  # 7 days


def compute_risk_score(violations: list[dict], status: str) -> tuple[int, str]:
    total = sum(RISK_WEIGHTS.get(str(v.get("event_type", "")), 15) for v in violations)
    if status == "locked":
        total = max(total, 85)
    score = min(100, total)
    if score == 0:
        tier = "Clean"
    elif score < 30:
        tier = "Low Risk"
    elif score < 65:
        tier = "Moderate Risk"
    else:
        tier = "High Risk"
    return score, tier


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def utc_now_ts() -> float:
    return time.time()


def get_lan_ip() -> str:
    """Detect local LAN IPv4 address for local Wi-Fi phone access."""
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            return s.getsockname()[0]
    except Exception:
        try:
            return socket.gethostbyname(socket.gethostname())
        except Exception:
            return "127.0.0.1"


def generate_join_code(length: int = 6) -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    return "".join(random.choice(alphabet) for _ in range(length))


def seed_sample_quiz(cur, owner_id: int | None = None) -> None:
    quiz_id = db.insert_returning_id(
        cur,
        """
        INSERT INTO quizzes (title, description, join_code, time_limit_minutes, max_violations, shuffle_questions, shuffle_options, owner_id, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            "CS & Cyber Security Readiness Quiz",
            "Sample interactive anti-cheat assessment. Switch tabs or copy text to test live proctoring!",
            "DEMO26",
            10,
            3,
            1,
            1,
            owner_id,
            "live",
            utc_now_iso(),
        ),
    )
    sample_questions = [
        (
            "Which HTTP status code indicates that the client must authenticate itself to get the requested response?",
            ["401 Unauthorized", "403 Forbidden", "404 Not Found", "502 Bad Gateway"],
            0,
            10,
            "401 Unauthorized means authentication is required and has failed or not yet been provided.",
        ),
        (
            "What is the average-case time complexity of looking up a key in a well-sized hash table?",
            ["O(1)", "O(log n)", "O(n)", "O(n log n)"],
            0,
            10,
            "Hash tables compute an index via a hash function, giving O(1) average-case lookup.",
        ),
        (
            "Which browser API allows a web app to detect when a student switches to another tab or minimizes the browser?",
            ["Page Visibility API", "WebGL Context API", "Canvas 2D API", "Geolocation API"],
            0,
            10,
            "The Page Visibility API (document.visibilityState & visibilitychange) detects tab/app backgrounding.",
        ),
        (
            "In SQL, which clause is used to filter groups created by GROUP BY?",
            ["HAVING", "WHERE", "ORDER BY", "DISTINCT"],
            0,
            10,
            "WHERE filters rows before grouping; HAVING filters groups after GROUP BY.",
        ),
        (
            "Why should correct quiz answers NEVER be sent in the initial JSON payload to a student's browser?",
            [
                "Students could inspect Network/DevTools to read the answers",
                "JSON does not support integer fields",
                "It slows down CSS animations",
                "Browsers automatically block payloads with answers",
            ],
            0,
            10,
            "Anything sent to the client can be inspected in DevTools or proxy logs; grading must happen server-side.",
        ),
    ]
    for idx, (prompt, opts, correct_idx, pts, exp) in enumerate(sample_questions):
        cur.execute(
            """
            INSERT INTO questions (quiz_id, order_index, prompt, options_json, correct_index, points, explanation)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (quiz_id, idx, prompt, json.dumps(opts), correct_idx, pts, exp),
        )


def ensure_db_ready() -> None:
    db.init_db(seed_sample_quiz)


def verify_instructor_pin(candidate: str) -> bool:
    if not candidate:
        return False
    with db.DB_LOCK:
        cur = db.get_cursor()
        row = cur.execute("SELECT value FROM settings WHERE key = 'instructor_pin'").fetchone()
        if row and row["value"]:
            return db.verify_pin_hash(candidate, str(row["value"]))
    env_pin = (os.environ.get("INSTRUCTOR_PIN") or "").strip()
    if env_pin:
        return db.verify_pin_hash(candidate, env_pin)
    if db.is_local_dev():
        return db.verify_pin_hash(candidate, "1234")
    return False


def set_instructor_pin(new_pin: str) -> None:
    hashed = db.hash_pin(new_pin)
    with db.DB_LOCK:
        cur = db.get_cursor()
        cur.execute(
            "INSERT INTO settings (key, value) VALUES ('instructor_pin', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            (hashed,),
        )
        db.commit()


def validate_question_item(item: dict, idx: int = 0) -> dict:
    prompt = str(item.get("prompt") or "").strip()
    if not prompt or len(prompt) > MAX_PROMPT_LEN:
        raise ValueError(f"Question {idx + 1}: prompt must be 1-{MAX_PROMPT_LEN} characters.")
    raw_opts = item.get("options")
    if not isinstance(raw_opts, list):
        raise ValueError(f"Question {idx + 1}: options must be a list.")
    options = [str(o or "").strip() for o in raw_opts if str(o or "").strip()]
    if len(options) < 2 or len(options) > 6:
        raise ValueError(f"Question {idx + 1}: must have between 2 and 6 non-empty options.")
    for opt in options:
        if len(opt) > MAX_OPTION_LEN:
            raise ValueError(f"Question {idx + 1}: option exceeds {MAX_OPTION_LEN} characters.")
    try:
        correct_index = int(item.get("correct_index", 0))
    except (TypeError, ValueError):
        raise ValueError(f"Question {idx + 1}: invalid correct_index.")
    if correct_index < 0 or correct_index >= len(options):
        raise ValueError(f"Question {idx + 1}: correct_index out of range.")
    try:
        points = int(item.get("points", 10))
    except (TypeError, ValueError):
        points = 10
    points = max(1, min(1000, points))
    explanation = str(item.get("explanation") or "").strip()[:MAX_PROMPT_LEN]
    return {
        "prompt": prompt,
        "options": options,
        "correct_index": correct_index,
        "points": points,
        "explanation": explanation,
    }


def compute_attempt_score(cur, attempt_id: int) -> tuple[int, int]:
    row = cur.execute(
        """
        SELECT COALESCE(SUM(CASE WHEN a.is_correct = 1 THEN q.points ELSE 0 END), 0) AS score
        FROM answers a
        JOIN questions q ON q.id = a.question_id
        WHERE a.attempt_id = ?
        """,
        (attempt_id,),
    ).fetchone()
    score = int(row["score"]) if row else 0

    attempt = cur.execute("SELECT quiz_id FROM attempts WHERE id = ?", (attempt_id,)).fetchone()
    max_row = cur.execute(
        "SELECT COALESCE(SUM(points), 0) AS max_score FROM questions WHERE quiz_id = ?",
        (attempt["quiz_id"],),
    ).fetchone()
    max_score = int(max_row["max_score"]) if max_row else 0
    return score, max_score


def finalize_attempt(cur, attempt_id: int, new_status: str = "submitted") -> dict:
    score, max_score = compute_attempt_score(cur, attempt_id)
    now_ts = utc_now_ts()
    cur.execute(
        """
        UPDATE attempts
        SET status = ?, submitted_at = COALESCE(submitted_at, ?), score = ?, max_score = ?
        WHERE id = ?
        """,
        (new_status, now_ts, score, max_score, attempt_id),
    )
    return {"status": new_status, "score": score, "max_score": max_score}


def check_time_expired(cur, attempt_row: dict, quiz_row: dict) -> bool:
    if attempt_row["status"] != "in_progress":
        return False
    elapsed = utc_now_ts() - float(attempt_row["started_at"])
    limit_sec = int(quiz_row["time_limit_minutes"]) * 60
    if elapsed >= limit_sec:
        finalize_attempt(cur, attempt_row["id"], "submitted")
        return True
    return False


# ---------------- FILE PARSERS (.docx / .xlsx / .csv) ---------------- #

def _resolve_correct_index(val: str, options: list[str]) -> int:
    s = (val or "").strip()
    if not s:
        return 0
    up = s.upper()
    letter_map = {"A": 0, "B": 1, "C": 2, "D": 3, "E": 4, "F": 5}
    if up in letter_map and letter_map[up] < len(options):
        return letter_map[up]
    if up.startswith("OPTION ") and up[7:].strip() in letter_map:
        idx = letter_map[up[7:].strip()]
        if idx < len(options):
            return idx
    if s.isdigit():
        num = int(s)
        if 1 <= num <= len(options):
            return num - 1
        if 0 <= num < len(options):
            return num
    for i, opt in enumerate(options):
        if opt.strip().lower() == s.lower():
            return i
    return 0


def _rows_to_questions(rows: list[list[str]]) -> list[dict]:
    cleaned = [[(c or "").strip() for c in r] for r in rows if any((c or "").strip() for c in r)]
    if not cleaned:
        return []

    first_joined = " ".join(cleaned[0]).lower()
    if any(k in first_joined for k in ("question", "prompt", "option a", "correct", "answer")):
        cleaned = cleaned[1:]

    questions = []
    for r in cleaned:
        if len(r) < 3 or not r[0]:
            continue
        prompt = r[0]
        if len(r) >= 6:
            opts = [x for x in r[1:5] if x]
            correct_raw = r[5]
            points = int(r[6]) if len(r) > 6 and r[6].isdigit() else 10
            explanation = r[7] if len(r) > 7 else ""
        else:
            opts = [x for x in r[1:-1] if x]
            correct_raw = r[-1]
            points = 10
            explanation = ""
        if len(opts) < 2:
            continue
        questions.append({
            "prompt": prompt,
            "options": opts,
            "correct_index": _resolve_correct_index(correct_raw, opts),
            "points": max(1, points),
            "explanation": explanation,
        })
    return questions


def _read_zip_xml(zf: zipfile.ZipFile, member: str) -> Any:
    info = zf.getinfo(member)
    if info.file_size > MAX_XML_UNCOMPRESSED_BYTES:
        raise ValueError(f"XML entry '{member}' exceeds maximum allowed size.")
    raw = zf.read(member)
    if len(raw) > MAX_XML_UNCOMPRESSED_BYTES:
        raise ValueError(f"XML entry '{member}' exceeds maximum allowed size.")
    return ET.fromstring(raw)


def _parse_xlsx_rows(raw_bytes: bytes) -> list[list[str]]:
    ns = {"main": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
        shared_strings: list[str] = []
        if "xl/sharedStrings.xml" in zf.namelist():
            root = _read_zip_xml(zf, "xl/sharedStrings.xml")
            for si in root.findall("main:si", ns):
                parts = [t.text or "" for t in si.findall(".//main:t", ns)]
                shared_strings.append("".join(parts))

        sheet_names = sorted(
            n for n in zf.namelist() if n.startswith("xl/worksheets/sheet") and n.endswith(".xml")
        )
        if not sheet_names:
            raise ValueError("No worksheet found in Excel file.")
        sheet_root = _read_zip_xml(zf, sheet_names[0])

        def col_to_idx(ref: str) -> int:
            letters = "".join(ch for ch in ref if ch.isalpha())
            idx = 0
            for ch in letters:
                idx = idx * 26 + (ord(ch.upper()) - ord("A") + 1)
            return max(0, idx - 1)

        rows: list[list[str]] = []
        for row_el in sheet_root.findall(".//main:sheetData/main:row", ns):
            row_map: dict[int, str] = {}
            max_col = -1
            for c_el in row_el.findall("main:c", ns):
                ref = c_el.attrib.get("r", "")
                c_idx = col_to_idx(ref) if ref else (max_col + 1)
                max_col = max(max_col, c_idx)
                c_type = c_el.attrib.get("t", "")
                val = ""
                if c_type == "inlineStr":
                    val = "".join(t.text or "" for t in c_el.findall(".//main:t", ns))
                else:
                    v_el = c_el.find("main:v", ns)
                    if v_el is not None and v_el.text is not None:
                        if c_type == "s":
                            s_idx = int(v_el.text)
                            val = shared_strings[s_idx] if 0 <= s_idx < len(shared_strings) else ""
                        else:
                            val = v_el.text
                row_map[c_idx] = val
            if max_col >= 0:
                rows.append([row_map.get(i, "") for i in range(max_col + 1)])
        return rows


def _parse_docx_questions(raw_bytes: bytes) -> list[dict]:
    ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
        if "word/document.xml" not in zf.namelist():
            raise ValueError("Invalid Word (.docx) file.")
        root = _read_zip_xml(zf, "word/document.xml")

    table_rows: list[list[str]] = []
    for tbl in root.findall(".//w:tbl", ns):
        for tr in tbl.findall(".//w:tr", ns):
            cells = []
            for tc in tr.findall(".//w:tc", ns):
                txt = "".join(t.text or "" for t in tc.findall(".//w:t", ns)).strip()
                cells.append(txt)
            if any(cells):
                table_rows.append(cells)
    if table_rows:
        parsed_from_table = _rows_to_questions(table_rows)
        if parsed_from_table:
            return parsed_from_table

    lines = []
    for p in root.findall(".//w:body/w:p", ns):
        txt = "".join(t.text or "" for t in p.findall(".//w:t", ns)).strip()
        if txt:
            lines.append(txt)

    questions: list[dict] = []
    cur_prompt: str | None = None
    cur_opts: list[str] = []
    cur_ans = ""
    cur_points = 10
    cur_exp = ""

    opt_re = re.compile(r"^\(?([A-Fa-f])\)?[).:\-]\s+(.+)$")
    ans_re = re.compile(r"^(?:Answer|Ans|Correct(?:\s+Answer)?)\s*[:\-]\s*(.+)$", re.IGNORECASE)
    pts_re = re.compile(r"^(?:Points|Marks)\s*[:\-]\s*(\d+)$", re.IGNORECASE)
    exp_re = re.compile(r"^(?:Explanation|Note)\s*[:\-]\s*(.+)$", re.IGNORECASE)
    q_prefix_re = re.compile(r"^(?:Q?\d+[).:\-]\s+)(.+)$", re.IGNORECASE)

    def flush():
        nonlocal cur_prompt, cur_opts, cur_ans, cur_points, cur_exp
        if cur_prompt and len(cur_opts) >= 2:
            questions.append({
                "prompt": cur_prompt,
                "options": cur_opts,
                "correct_index": _resolve_correct_index(cur_ans, cur_opts),
                "points": cur_points,
                "explanation": cur_exp,
            })
        cur_prompt = None
        cur_opts = []
        cur_ans = ""
        cur_points = 10
        cur_exp = ""

    for line in lines:
        m_ans = ans_re.match(line)
        if m_ans:
            cur_ans = m_ans.group(1).strip()
            continue
        m_pts = pts_re.match(line)
        if m_pts:
            cur_points = max(1, int(m_pts.group(1)))
            continue
        m_exp = exp_re.match(line)
        if m_exp:
            cur_exp = m_exp.group(1).strip()
            continue
        m_opt = opt_re.match(line)
        if m_opt and cur_prompt is not None:
            cur_opts.append(m_opt.group(2).strip())
            continue

        if cur_prompt is not None and len(cur_opts) >= 2:
            flush()
        m_qp = q_prefix_re.match(line)
        cur_prompt = m_qp.group(1).strip() if m_qp else line

    flush()
    return questions


def parse_questions_from_file(filename: str, raw_bytes: bytes) -> list[dict]:
    if len(raw_bytes) > MAX_IMPORT_BYTES:
        raise ValueError(f"File exceeds {MAX_IMPORT_BYTES // (1024 * 1024)} MB limit.")
    ext = Path(filename).suffix.lower()
    if ext == ".csv":
        text = raw_bytes.decode("utf-8-sig", errors="replace")
        rows = list(csv.reader(io.StringIO(text)))
        parsed = _rows_to_questions(rows)
    elif ext == ".xlsx":
        rows = _parse_xlsx_rows(raw_bytes)
        parsed = _rows_to_questions(rows)
    elif ext == ".docx":
        parsed = _parse_docx_questions(raw_bytes)
    else:
        raise ValueError("Unsupported file type. Please upload .docx, .xlsx, or .csv.")

    if len(parsed) > MAX_IMPORT_QUESTIONS:
        raise ValueError(f"Import exceeds maximum of {MAX_IMPORT_QUESTIONS} questions per file.")
    return [validate_question_item(item, i) for i, item in enumerate(parsed)]


class QuizRequestHandler(BaseHTTPRequestHandler):
    server_version = "ProctorPulse/2.0"

    def log_message(self, format: str, *args) -> None:
        print(f"[{datetime.now().strftime('%H:%M:%S')}] {self.address_string()} - {format % args}")

    def send_security_headers(self) -> None:
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        self.send_header("Permissions-Policy", "camera=(self), microphone=(self), geolocation=()")

    def _is_https(self) -> bool:
        proto = (self.headers.get("X-Forwarded-Proto") or "").lower()
        return proto == "https" or bool(os.environ.get("VERCEL"))

    def _get_cookie(self, name: str) -> str:
        raw = self.headers.get("Cookie") or ""
        for part in raw.split(";"):
            k, sep, v = part.strip().partition("=")
            if sep and k == name:
                return v.strip()
        return ""

    def _build_session_cookie(self, token: str, max_age: int = SESSION_TTL_SEC) -> str:
        parts = [
            f"{SESSION_COOKIE_NAME}={token}",
            "Path=/",
            "HttpOnly",
            "SameSite=Lax",
            f"Max-Age={max_age}",
        ]
        if self._is_https():
            parts.append("Secure")
        return "; ".join(parts)

    def get_current_user(self) -> dict | None:
        token = self._get_cookie(SESSION_COOKIE_NAME)
        if not token:
            return None
        now_ts = utc_now_ts()
        with db.DB_LOCK:
            cur = db.get_cursor()
            row = cur.execute(
                """
                SELECT u.id, u.username, u.display_name, u.role, u.is_active, u.created_at, s.expires_at
                FROM sessions s
                JOIN users u ON u.id = s.user_id
                WHERE s.token = ?
                """,
                (token,),
            ).fetchone()
            if not row or not row.get("is_active") or float(row.get("expires_at") or 0) < now_ts:
                if row:
                    cur.execute("DELETE FROM sessions WHERE token = ?", (token,))
                    db.commit()
                return None
            return {
                "id": int(row["id"]),
                "username": row["username"],
                "display_name": row["display_name"] or row["username"],
                "role": row["role"],
                "is_active": int(row["is_active"]),
                "created_at": row["created_at"],
            }

    def require_auth(self, super_admin_only: bool = False) -> dict | None:
        user = self.get_current_user()
        if not user:
            self.send_json({"error": "Authentication required"}, status=401)
            return None
        if super_admin_only and user["role"] != "super_admin":
            self.send_json({"error": "Super admin access required"}, status=403)
            return None
        return user

    def can_access_quiz(self, cur, user: dict, quiz_id: int) -> dict | None:
        quiz = cur.execute("SELECT * FROM quizzes WHERE id = ?", (quiz_id,)).fetchone()
        if not quiz:
            return None
        if user["role"] == "super_admin" or int(quiz.get("owner_id") or 0) == user["id"]:
            return quiz
        return None

    def send_cors_headers(self) -> None:
        origin = self.headers.get("Origin")
        if not origin:
            return
        allowed = [
            o.strip()
            for o in (os.environ.get("ALLOWED_ORIGINS") or "").split(",")
            if o.strip()
        ]
        host = self.headers.get("X-Forwarded-Host") or self.headers.get("Host") or ""
        same_origins = {f"http://{host}", f"https://{host}"} if host else set()
        if origin in allowed or origin in same_origins:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Credentials", "true")
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
            self.send_header(
                "Access-Control-Allow-Headers",
                "Content-Type, X-Session-Token",
            )

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self.send_security_headers()
        self.send_cors_headers()
        self.end_headers()

    def send_json(self, data: dict | list, status: int = 200, extra_headers: dict | None = None) -> None:
        body = json.dumps(data).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_security_headers()
        self.send_cors_headers()
        if extra_headers:
            for k, v in extra_headers.items():
                self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def send_text(
        self,
        text: str,
        status: int = 200,
        content_type: str = "text/plain; charset=utf-8",
        filename: str | None = None,
    ) -> None:
        self.send_bytes(text.encode("utf-8"), status=status, content_type=content_type, filename=filename)

    def send_bytes(
        self,
        data: bytes,
        status: int = 200,
        content_type: str = "application/octet-stream",
        filename: str | None = None,
    ) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_security_headers()
        self.send_cors_headers()
        if filename:
            self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
        self.end_headers()
        self.wfile.write(data)

    def read_json_body(self) -> dict:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0 or length > MAX_BODY_BYTES:
            return {}
        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode("utf-8"))
            return data if isinstance(data, dict) else {}
        except Exception:
            return {}

    def verify_instructor(self) -> bool:
        pin = self.headers.get("X-Instructor-Pin", "")
        if not verify_instructor_pin(pin):
            self.send_json({"error": "Invalid or missing instructor PIN / password"}, status=401)
            return False
        return True

    def get_client_ip(self) -> str:
        fwd = self.headers.get("X-Forwarded-For", "")
        if fwd:
            return fwd.split(",")[0].strip()
        return self.client_address[0] if self.client_address else "unknown"

    def get_public_base_url(self) -> str:
        fwd_host = self.headers.get("X-Forwarded-Host") or self.headers.get("Host") or ""
        fwd_proto = self.headers.get("X-Forwarded-Proto") or "http"
        if fwd_host and not fwd_host.startswith(("127.0.0.1", "localhost")):
            return f"{fwd_proto}://{fwd_host}"
        lan_ip = get_lan_ip()
        return f"http://{lan_ip}:{PORT}"

    def serve_static(self, rel_path: str) -> None:
        root_dir = DIST_DIR if (DIST_DIR / "index.html").is_file() else STATIC_DIR
        clean = rel_path.lstrip("/")
        if clean in ("", "instructor", "student"):
            clean = "index.html"
        target = (root_dir / clean).resolve()
        if not str(target).startswith(str(root_dir.resolve())) or not target.is_file():
            # SPA fallback for client routes
            target = (root_dir / "index.html").resolve()
            if not target.is_file():
                self.send_json({"error": "Not found"}, status=404)
                return
        ctype, _ = mimetypes.guess_type(str(target))
        if not ctype:
            ctype = "application/octet-stream"
        data = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_security_headers()
        self.end_headers()
        self.wfile.write(data)

    # ---------------- HTTP VERBS ---------------- #

    def do_GET(self) -> None:
        try:
            self._handle_get()
            db.commit()
        except Exception as exc:
            db.rollback()
            print(f"[GET error] {exc}")
            self.send_json({"error": "Internal server error"}, status=500)

    def _handle_get(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/health":
            try:
                ensure_db_ready()
                with db.DB_LOCK:
                    cur = db.get_cursor()
                    cur.execute("SELECT 1 AS ok").fetchone()
                self.send_json({
                    "status": "ok",
                    "db": "connected",
                    "backend": "postgresql" if db.is_postgres() else "sqlite",
                    "has_database_url": bool(db.get_database_url()),
                    "vercel_env": os.environ.get("VERCEL_ENV", ""),
                })
            except Exception as exc:
                self.send_json({
                    "status": "error",
                    "detail": str(exc),
                    "has_database_url": bool(db.get_database_url()),
                    "url_prefix": db.get_database_url()[:14],
                    "vercel": os.environ.get("VERCEL", ""),
                    "vercel_env": os.environ.get("VERCEL_ENV", ""),
                }, status=503)
            return

        ensure_db_ready()
        path = parsed.path
        query = parse_qs(parsed.query)

        if path == "/health":
            try:
                with db.DB_LOCK:
                    cur = db.get_cursor()
                    cur.execute("SELECT 1 AS ok").fetchone()
                self.send_json({
                    "status": "ok",
                    "db": "connected",
                    "backend": "postgresql" if db.is_postgres() else "sqlite",
                    "has_database_url": bool(db.get_database_url()),
                    "vercel_env": os.environ.get("VERCEL_ENV", ""),
                })
            except Exception as exc:
                self.send_json({"status": "error", "detail": str(exc)}, status=503)
            return

        if not path.startswith("/api/"):
            self.serve_static(path)
            return

        if path == "/api/server-info":
            lan_ip = get_lan_ip()
            self.send_json({
                "lan_ip": lan_ip,
                "port": PORT,
                "join_base_url": self.get_public_base_url(),
                "db_backend": "postgresql" if db.is_postgres() else "sqlite",
                "status": "online",
            })
            return

        # Student: get active attempt state (questions without answers)
        if path == "/api/student/attempt":
            token = self.headers.get("X-Session-Token") or (query.get("token", [None])[0])
            if not token:
                self.send_json({"error": "Missing session token"}, status=401)
                return
            with db.DB_LOCK:
                cur = db.get_cursor()
                attempt = cur.execute("SELECT * FROM attempts WHERE session_token = ?", (token,)).fetchone()
                if not attempt:
                    self.send_json({"error": "Session not found"}, status=404)
                    return
                quiz = cur.execute("SELECT * FROM quizzes WHERE id = ?", (attempt["quiz_id"],)).fetchone()
                check_time_expired(cur, attempt, quiz)
                attempt = cur.execute("SELECT * FROM attempts WHERE id = ?", (attempt["id"],)).fetchone()
                db.commit()
                self.send_json(self._build_student_attempt_payload(cur, attempt, quiz))
            return

        if path == "/api/auth/me":
            user = self.get_current_user()
            if not user:
                self.send_json({"error": "Not authenticated"}, status=401)
                return
            self.send_json({"user": user})
            return

        # Super Admin: list instructors
        if path == "/api/admin/instructors":
            user = self.require_auth(super_admin_only=True)
            if not user:
                return
            with db.DB_LOCK:
                cur = db.get_cursor()
                rows = cur.execute(
                    """
                    SELECT u.id, u.username, u.display_name, u.role, u.is_active, u.created_at,
                           (SELECT COUNT(*) FROM quizzes q WHERE q.owner_id = u.id) AS quiz_count,
                           (SELECT COUNT(*) FROM attempts a JOIN quizzes q ON q.id = a.quiz_id WHERE q.owner_id = u.id) AS student_count
                    FROM users u
                    ORDER BY CASE WHEN u.role = 'super_admin' THEN 0 ELSE 1 END, u.id DESC
                    """
                ).fetchall()
                self.send_json(rows)
            return

        # Super Admin: download automated Excel (.xlsx) backup (no password hashes)
        if path == "/api/admin/backup":
            user = self.require_auth(super_admin_only=True)
            if not user:
                return
            with db.DB_LOCK:
                cur = db.get_cursor()
                xlsx_bytes = build_backup_xlsx_bytes(cur)
            ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
            self.send_bytes(
                xlsx_bytes,
                content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                filename=f"proctorplus_backup_{ts}.xlsx",
            )
            return

        # Instructor / Super Admin: list quizzes (scoped by owner for instructors)
        if path == "/api/instructor/quizzes":
            user = self.require_auth()
            if not user:
                return
            with db.DB_LOCK:
                cur = db.get_cursor()
                if user["role"] == "super_admin":
                    rows = cur.execute(
                        """
                        SELECT q.*,
                               u.display_name AS owner_name,
                               u.username AS owner_username,
                               (SELECT COUNT(*) FROM questions WHERE quiz_id = q.id) AS question_count,
                               (SELECT COUNT(*) FROM attempts WHERE quiz_id = q.id) AS attempt_count,
                               (SELECT COUNT(*) FROM violations WHERE quiz_id = q.id) AS violation_count
                        FROM quizzes q
                        LEFT JOIN users u ON u.id = q.owner_id
                        ORDER BY q.id DESC
                        """
                    ).fetchall()
                else:
                    rows = cur.execute(
                        """
                        SELECT q.*,
                               u.display_name AS owner_name,
                               u.username AS owner_username,
                               (SELECT COUNT(*) FROM questions WHERE quiz_id = q.id) AS question_count,
                               (SELECT COUNT(*) FROM attempts WHERE quiz_id = q.id) AS attempt_count,
                               (SELECT COUNT(*) FROM violations WHERE quiz_id = q.id) AS violation_count
                        FROM quizzes q
                        LEFT JOIN users u ON u.id = q.owner_id
                        WHERE q.owner_id = ?
                        ORDER BY q.id DESC
                        """,
                        (user["id"],),
                    ).fetchall()
                self.send_json(rows)
            return

        # Instructor / Super Admin: get quiz details + questions
        if path.startswith("/api/instructor/quizzes/") and path.endswith("/details"):
            user = self.require_auth()
            if not user:
                return
            try:
                quiz_id = int(path.split("/")[4])
            except Exception:
                self.send_json({"error": "Invalid quiz ID"}, status=400)
                return
            with db.DB_LOCK:
                cur = db.get_cursor()
                quiz = self.can_access_quiz(cur, user, quiz_id)
                if not quiz:
                    self.send_json({"error": "Quiz not found"}, status=404)
                    return
                questions = cur.execute(
                    "SELECT * FROM questions WHERE quiz_id = ? ORDER BY order_index ASC, id ASC",
                    (quiz_id,),
                ).fetchall()
                q_list = []
                for q in questions:
                    d = dict(q)
                    d["options"] = json.loads(d.pop("options_json"))
                    q_list.append(d)
                self.send_json({"quiz": quiz, "questions": q_list})
            return

        # Instructor / Super Admin: live proctor monitor
        if path.startswith("/api/instructor/quizzes/") and path.endswith("/monitor"):
            user = self.require_auth()
            if not user:
                return
            try:
                quiz_id = int(path.split("/")[4])
            except Exception:
                self.send_json({"error": "Invalid quiz ID"}, status=400)
                return
            with db.DB_LOCK:
                cur = db.get_cursor()
                quiz = self.can_access_quiz(cur, user, quiz_id)
                if not quiz:
                    self.send_json({"error": "Quiz not found"}, status=404)
                    return
                active_attempts = cur.execute(
                    "SELECT * FROM attempts WHERE quiz_id = ? AND status = 'in_progress'",
                    (quiz_id,),
                ).fetchall()
                changed = False
                for att in active_attempts:
                    if check_time_expired(cur, att, quiz):
                        changed = True
                if changed:
                    db.commit()

                total_q = int(
                    cur.execute("SELECT COUNT(*) AS cnt FROM questions WHERE quiz_id = ?", (quiz_id,)).fetchone()["cnt"]
                )
                attempts = cur.execute(
                    """
                    SELECT a.*,
                           (SELECT COUNT(*) FROM answers WHERE attempt_id = a.id) AS answered_count
                    FROM attempts a
                    WHERE a.quiz_id = ?
                    ORDER BY a.violation_count DESC, a.score DESC, a.started_at DESC
                    """,
                    (quiz_id,),
                ).fetchall()
                violations = cur.execute(
                    """
                    SELECT * FROM violations
                    WHERE quiz_id = ?
                    ORDER BY id DESC
                    LIMIT 100
                    """,
                    (quiz_id,),
                ).fetchall()

                q_rows = cur.execute(
                    "SELECT id, prompt, points FROM questions WHERE quiz_id = ? ORDER BY order_index ASC, id ASC",
                    (quiz_id,),
                ).fetchall()
                ans_rows = cur.execute(
                    """
                    SELECT a.question_id, a.is_correct, a.response_seconds,
                           att.student_name, att.student_id, att.division, att.batch, att.roll_no, att.avatar_data
                    FROM answers a
                    JOIN attempts att ON att.id = a.attempt_id
                    WHERE att.quiz_id = ?
                    ORDER BY att.student_name ASC
                    """,
                    (quiz_id,),
                ).fetchall()

                stats_by_qid = {
                    q["id"]: {
                        "id": q["id"],
                        "prompt": q["prompt"],
                        "points": q["points"],
                        "total_answers": 0,
                        "correct_answers": 0,
                        "wrong_answers": 0,
                        "total_response_seconds": 0,
                        "avg_answer_seconds": 0.0,
                        "difficulty": "No Data",
                        "correct_students": [],
                        "wrong_students": [],
                    }
                    for q in q_rows
                }
                for ar in ans_rows:
                    st = stats_by_qid.get(ar["question_id"])
                    if not st:
                        continue
                    st["total_answers"] += 1
                    st["total_response_seconds"] += int(ar.get("response_seconds") or 0)
                    stu_info = {
                        "student_name": ar["student_name"],
                        "student_id": ar["student_id"],
                        "division": ar["division"] or "",
                        "batch": ar["batch"] or "",
                        "roll_no": ar["roll_no"] or "",
                    }
                    if ar["is_correct"]:
                        st["correct_answers"] += 1
                        st["correct_students"].append(stu_info)
                    else:
                        st["wrong_answers"] += 1
                        st["wrong_students"].append(stu_info)

                for st in stats_by_qid.values():
                    tot = st.pop("total_response_seconds")
                    cnt = st["total_answers"]
                    if cnt > 0:
                        st["avg_answer_seconds"] = round(tot / cnt, 1)
                        acc = (st["correct_answers"] / cnt) * 100.0
                        st["difficulty"] = "Easy" if acc >= 75 else ("Medium" if acc >= 40 else "Hard")

                # Group all violations per attempt for timeline & risk score
                all_quiz_violations = cur.execute(
                    "SELECT * FROM violations WHERE quiz_id = ? ORDER BY id ASC",
                    (quiz_id,),
                ).fetchall()
                v_by_att: dict[int, list[dict]] = {}
                for v in all_quiz_violations:
                    vd = dict(v)
                    vd["weight"] = RISK_WEIGHTS.get(str(vd.get("event_type", "")), 15)
                    v_by_att.setdefault(int(vd["attempt_id"]), []).append(vd)

                att_list = []
                now_ts = utc_now_ts()
                for a in attempts:
                    d = dict(a)
                    d.pop("question_order_json", None)
                    d.pop("option_maps_json", None)
                    d["elapsed_seconds"] = int((d["submitted_at"] or now_ts) - d["started_at"])
                    d["total_questions"] = total_q
                    d["is_online"] = (now_ts - float(d["last_heartbeat"])) < 15 and d["status"] == "in_progress"
                    timeline = v_by_att.get(int(d["id"]), [])
                    risk_score, risk_tier = compute_risk_score(timeline, d["status"])
                    d["risk_score"] = risk_score
                    d["risk_tier"] = risk_tier
                    d["violation_timeline"] = timeline
                    att_list.append(d)

                # Sort roster by risk_score desc, then violation_count desc
                att_list.sort(key=lambda x: (-x["risk_score"], -x["violation_count"], -x["score"]))
                class_risk = (
                    round(sum(x["risk_score"] for x in att_list) / len(att_list), 1)
                    if att_list
                    else 0.0
                )
                violation_rate = (
                    round(len(all_quiz_violations) / len(att_list), 2) if att_list else 0.0
                )

                self.send_json({
                    "quiz": quiz,
                    "total_questions": total_q,
                    "class_risk_score": class_risk,
                    "violation_rate": violation_rate,
                    "risk_weights": RISK_WEIGHTS,
                    "attempts": att_list,
                    "violations": violations,
                    "question_stats": list(stats_by_qid.values()),
                })
            return

        # Instructor / Super Admin: individual student report card
        if path.startswith("/api/instructor/attempts/") and path.endswith("/report-card"):
            user = self.require_auth()
            if not user:
                return
            try:
                attempt_id = int(path.split("/")[4])
            except Exception:
                self.send_json({"error": "Invalid attempt ID"}, status=400)
                return
            with db.DB_LOCK:
                cur = db.get_cursor()
                attempt = cur.execute("SELECT * FROM attempts WHERE id = ?", (attempt_id,)).fetchone()
                if not attempt:
                    self.send_json({"error": "Attempt not found"}, status=404)
                    return
                quiz = self.can_access_quiz(cur, user, int(attempt["quiz_id"]))
                if not quiz:
                    self.send_json({"error": "Attempt not found"}, status=404)
                    return
                self.send_json(self._build_student_attempt_payload(cur, attempt, quiz, force_release=True))
            return

        # Instructor / Super Admin: export CSV results
        if path.startswith("/api/instructor/quizzes/") and path.endswith("/export"):
            user = self.require_auth()
            if not user:
                return
            try:
                quiz_id = int(path.split("/")[4])
            except Exception:
                self.send_json({"error": "Invalid quiz ID"}, status=400)
                return
            with db.DB_LOCK:
                cur = db.get_cursor()
                quiz = self.can_access_quiz(cur, user, quiz_id)
                if not quiz:
                    self.send_json({"error": "Quiz not found"}, status=404)
                    return
                attempts = cur.execute(
                    "SELECT * FROM attempts WHERE quiz_id = ? ORDER BY score DESC, violation_count ASC",
                    (quiz_id,),
                ).fetchall()
                all_v = cur.execute(
                    "SELECT attempt_id, event_type FROM violations WHERE quiz_id = ?",
                    (quiz_id,),
                ).fetchall()
                v_map: dict[int, list[dict]] = {}
                for v in all_v:
                    v_map.setdefault(int(v["attempt_id"]), []).append(dict(v))

                buf = io.StringIO()
                writer = csv.writer(buf)
                writer.writerow([
                    "Student Name",
                    "Division",
                    "Batch",
                    "Roll No.",
                    "Student ID",
                    "Status",
                    "Score",
                    "Max Score",
                    "Violations",
                    "Risk Score (0-100)",
                    "Risk Tier",
                    "Elapsed Seconds",
                    "Device Fingerprint",
                ])
                for a in attempts:
                    elapsed = int((a["submitted_at"] or utc_now_ts()) - a["started_at"])
                    r_score, r_tier = compute_risk_score(v_map.get(int(a["id"]), []), a["status"])
                    writer.writerow([
                        a["student_name"],
                        a["division"] or "",
                        a["batch"] or "",
                        a["roll_no"] or "",
                        a["student_id"],
                        a["status"],
                        a["score"],
                        a["max_score"],
                        a["violation_count"],
                        r_score,
                        r_tier,
                        elapsed,
                        a["device_fingerprint"],
                    ])
                safe_code = quiz["join_code"]
                self.send_text(
                    buf.getvalue(),
                    content_type="text/csv; charset=utf-8",
                    filename=f"quiz_{safe_code}_results.csv",
                )
            return

        self.send_json({"error": "API endpoint not found"}, status=404)

    def do_POST(self) -> None:
        try:
            self._handle_post()
            db.commit()
        except Exception as exc:
            db.rollback()
            print(f"[POST error] {exc}")
            self.send_json({"error": "Internal server error"}, status=500)

    def _handle_post(self) -> None:
        ensure_db_ready()
        parsed = urlparse(self.path)
        path = parsed.path
        body = self.read_json_body()

        # Staff login (username + password, Argon2id, rate-limited, HttpOnly cookie)
        if path == "/api/auth/login":
            ip = self.get_client_ip()
            now = time.time()
            with _RATE_LOCK:
                recent = [t for t in _LOGIN_FAILURES.get(ip, []) if now - t < RATE_LIMIT_WINDOW_SEC]
                _LOGIN_FAILURES[ip] = recent
                if len(recent) >= MAX_LOGIN_ATTEMPTS:
                    retry_after = max(1, int(RATE_LIMIT_WINDOW_SEC - (now - recent[0])))
                    self.send_json(
                        {"error": "Too many failed login attempts. Try again later."},
                        status=429,
                        extra_headers={"Retry-After": str(retry_after)},
                    )
                    return

            username = str(body.get("username") or "").strip().lower()
            password = str(body.get("password") or "")
            if not username or not password:
                self.send_json({"error": "Username and password are required."}, status=400)
                return

            with db.DB_LOCK:
                cur = db.get_cursor()
                user_row = cur.execute(
                    "SELECT * FROM users WHERE LOWER(username) = LOWER(?)",
                    (username,),
                ).fetchone()
                valid = bool(
                    user_row
                    and user_row.get("is_active")
                    and db.verify_password(password, str(user_row["password_hash"]))
                )
                if not valid:
                    with _RATE_LOCK:
                        _LOGIN_FAILURES.setdefault(ip, []).append(now)
                    self.send_json({"error": "Invalid username or password"}, status=401)
                    return

                # Upgrade legacy hash to Argon2id transparently if needed
                if db.needs_rehash(str(user_row["password_hash"])):
                    cur.execute(
                        "UPDATE users SET password_hash = ? WHERE id = ?",
                        (db.hash_password(password), user_row["id"]),
                    )

                token = secrets.token_urlsafe(32)
                cur.execute(
                    "INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
                    (token, user_row["id"], now + SESSION_TTL_SEC, utc_now_iso()),
                )
                db.commit()

            with _RATE_LOCK:
                _LOGIN_FAILURES.pop(ip, None)

            safe_user = {
                "id": int(user_row["id"]),
                "username": user_row["username"],
                "display_name": user_row["display_name"] or user_row["username"],
                "role": user_row["role"],
                "is_active": int(user_row["is_active"]),
                "created_at": user_row["created_at"],
            }
            self.send_json(
                {"ok": True, "user": safe_user},
                extra_headers={"Set-Cookie": self._build_session_cookie(token)},
            )
            return

        # Staff logout (revokes DB session + clears cookie)
        if path == "/api/auth/logout":
            token = self._get_cookie(SESSION_COOKIE_NAME)
            if token:
                with db.DB_LOCK:
                    cur = db.get_cursor()
                    cur.execute("DELETE FROM sessions WHERE token = ?", (token,))
                    db.commit()
            self.send_json(
                {"ok": True},
                extra_headers={"Set-Cookie": self._build_session_cookie("", max_age=0)},
            )
            return

        # Authenticated user password change
        if path == "/api/auth/change-password":
            user = self.require_auth()
            if not user:
                return
            current_pw = str(body.get("current_password") or "")
            new_pw = str(body.get("new_password") or "").strip()
            if len(new_pw) < 6:
                self.send_json({"error": "New password must be at least 6 characters"}, status=400)
                return
            with db.DB_LOCK:
                cur = db.get_cursor()
                row = cur.execute("SELECT password_hash FROM users WHERE id = ?", (user["id"],)).fetchone()
                if not row or not db.verify_password(current_pw, str(row["password_hash"])):
                    self.send_json({"error": "Current password is incorrect"}, status=401)
                    return
                cur.execute(
                    "UPDATE users SET password_hash = ? WHERE id = ?",
                    (db.hash_password(new_pw), user["id"]),
                )
                db.commit()
            self.send_json({"ok": True})
            return

        # Super Admin: create new instructor account
        if path == "/api/admin/instructors":
            user = self.require_auth(super_admin_only=True)
            if not user:
                return
            username = str(body.get("username") or "").strip().lower()
            display_name = str(body.get("display_name") or "").strip() or username
            password = str(body.get("password") or "")
            if not username or len(username) < 3:
                self.send_json({"error": "Username/email must be at least 3 characters"}, status=400)
                return
            if len(password) < 6:
                self.send_json({"error": "Password must be at least 6 characters"}, status=400)
                return
            with db.DB_LOCK:
                cur = db.get_cursor()
                exists = cur.execute("SELECT 1 FROM users WHERE LOWER(username) = LOWER(?)", (username,)).fetchone()
                if exists:
                    self.send_json({"error": "An account with this username already exists"}, status=409)
                    return
                uid = db.insert_returning_id(
                    cur,
                    """
                    INSERT INTO users (username, display_name, password_hash, role, is_active, created_at)
                    VALUES (?, ?, ?, 'instructor', 1, ?)
                    """,
                    (username, display_name[:120], db.hash_password(password), utc_now_iso()),
                )
                db.commit()
                created = cur.execute(
                    "SELECT id, username, display_name, role, is_active, created_at FROM users WHERE id = ?",
                    (uid,),
                ).fetchone()
            self.send_json(created, status=201)
            return

        # Student: Join quiz
        if path == "/api/student/join":
            join_code = (body.get("join_code") or "").strip().upper()
            student_name = (body.get("student_name") or "").strip().upper()
            division = (body.get("division") or "").strip().upper()
            batch = (body.get("batch") or "").strip().upper()
            roll_no = (body.get("roll_no") or "").strip().upper()
            avatar_data = (body.get("avatar_data") or "").strip()
            raw_student_id = (body.get("student_id") or "").strip().upper()
            if division and batch and roll_no:
                student_id = f"DIV {division} | BATCH {batch} | ROLL {roll_no}"
            else:
                student_id = raw_student_id
            fingerprint = (body.get("device_fingerprint") or "").strip() or "unknown"

            if not join_code or not student_name or not student_id:
                self.send_json({"error": "Room code, name, division, batch, and roll no. are required."}, status=400)
                return
            if len(avatar_data) > 250000:
                avatar_data = ""

            with db.DB_LOCK:
                cur = db.get_cursor()
                quiz = cur.execute("SELECT * FROM quizzes WHERE join_code = ?", (join_code,)).fetchone()
                if not quiz:
                    self.send_json({"error": f"No quiz found with room code '{join_code}'."}, status=404)
                    return
                if quiz["status"] == "draft":
                    self.send_json({"error": "This quiz has not been started by the instructor yet."}, status=403)
                    return

                existing = cur.execute(
                    "SELECT * FROM attempts WHERE quiz_id = ? AND LOWER(student_id) = LOWER(?)",
                    (quiz["id"], student_id),
                ).fetchone()

                if existing:
                    # Allow students to re-login with the same credentials after quiz ends to view & download their report card
                    if quiz["status"] == "ended":
                        if existing["status"] == "in_progress":
                            finalize_attempt(cur, existing["id"], "submitted")
                            existing = cur.execute("SELECT * FROM attempts WHERE id = ?", (existing["id"],)).fetchone()
                            db.commit()
                        self.send_json(self._build_student_attempt_payload(cur, existing, quiz))
                        return
                    if existing["status"] == "locked":
                        self.send_json(
                            {"error": "Your exam is LOCKED due to anti-cheat violations. Results will be available once your instructor ends the test."},
                            status=403,
                        )
                        return
                    if existing["device_fingerprint"] != fingerprint and existing["status"] == "in_progress":
                        cur.execute(
                            """
                            INSERT INTO violations (attempt_id, quiz_id, student_name, student_id, event_type, severity, details, created_at)
                            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                            """,
                            (
                                existing["id"],
                                quiz["id"],
                                existing["student_name"],
                                existing["student_id"],
                                "MULTI_DEVICE_LOGIN",
                                "critical",
                                f"Attempted join from another device ({fingerprint[:12]}...)",
                                utc_now_iso(),
                            ),
                        )
                        db.commit()
                        self.send_json(
                            {"error": "This student is already active on another device!"},
                            status=403,
                        )
                        return

                    check_time_expired(cur, existing, quiz)
                    existing = cur.execute("SELECT * FROM attempts WHERE id = ?", (existing["id"],)).fetchone()
                    db.commit()
                    self.send_json(self._build_student_attempt_payload(cur, existing, quiz))
                    return

                if quiz["status"] == "ended":
                    self.send_json({"error": "This quiz session has already ended."}, status=403)
                    return

                if not avatar_data:
                    self.send_json({"error": "Profile photo is required to join the quiz."}, status=400)
                    return

                questions = cur.execute(
                    "SELECT * FROM questions WHERE quiz_id = ? ORDER BY order_index ASC, id ASC",
                    (quiz["id"],),
                ).fetchall()
                if not questions:
                    self.send_json({"error": "This quiz has no questions yet."}, status=400)
                    return

                q_ids = [q["id"] for q in questions]
                if quiz["shuffle_questions"]:
                    random.shuffle(q_ids)

                option_maps = {}
                for q in questions:
                    opts = json.loads(q["options_json"])
                    indices = list(range(len(opts)))
                    if quiz["shuffle_options"]:
                        random.shuffle(indices)
                    option_maps[str(q["id"])] = indices

                token = secrets.token_urlsafe(24)
                now_ts = utc_now_ts()
                max_score = sum(int(q["points"]) for q in questions)

                attempt_id = db.insert_returning_id(
                    cur,
                    """
                    INSERT INTO attempts (
                        quiz_id, student_name, student_id, division, batch, roll_no, avatar_data,
                        device_fingerprint, session_token,
                        question_order_json, option_maps_json, status, started_at, max_score, last_heartbeat
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'in_progress', ?, ?, ?)
                    """,
                    (
                        quiz["id"],
                        student_name,
                        student_id,
                        division,
                        batch,
                        roll_no,
                        avatar_data,
                        fingerprint,
                        token,
                        json.dumps(q_ids),
                        json.dumps(option_maps),
                        now_ts,
                        max_score,
                        now_ts,
                    ),
                )
                db.commit()
                attempt = cur.execute("SELECT * FROM attempts WHERE id = ?", (attempt_id,)).fetchone()
                self.send_json(self._build_student_attempt_payload(cur, attempt, quiz))
            return

        # Student: Submit answer
        if path == "/api/student/answer":
            token = self.headers.get("X-Session-Token") or body.get("session_token")
            question_id = body.get("question_id")
            selected_index = body.get("selected_index")
            current_q_idx = body.get("current_question_index", 0)

            if not token or question_id is None or selected_index is None:
                self.send_json({"error": "Missing required fields"}, status=400)
                return

            with db.DB_LOCK:
                cur = db.get_cursor()
                attempt = cur.execute("SELECT * FROM attempts WHERE session_token = ?", (token,)).fetchone()
                if not attempt:
                    self.send_json({"error": "Invalid session"}, status=401)
                    return
                quiz = cur.execute("SELECT * FROM quizzes WHERE id = ?", (attempt["quiz_id"],)).fetchone()
                if quiz["status"] != "live":
                    finalize_attempt(cur, attempt["id"], "submitted")
                    db.commit()
                    self.send_json({"error": "Quiz has ended", "status": "submitted"}, status=403)
                    return
                if check_time_expired(cur, attempt, quiz) or attempt["status"] != "in_progress":
                    db.commit()
                    self.send_json({"error": f"Attempt is {attempt['status']}", "status": attempt["status"]}, status=403)
                    return

                question = cur.execute(
                    "SELECT * FROM questions WHERE id = ? AND quiz_id = ?",
                    (question_id, quiz["id"]),
                ).fetchone()
                if not question:
                    self.send_json({"error": "Question not found"}, status=404)
                    return

                option_maps = json.loads(attempt["option_maps_json"])
                q_map = option_maps.get(str(question_id))
                if not q_map or selected_index < 0 or selected_index >= len(q_map):
                    self.send_json({"error": "Invalid option index"}, status=400)
                    return

                original_selected = q_map[selected_index]
                is_correct = 1 if original_selected == int(question["correct_index"]) else 0
                try:
                    resp_sec = int(body.get("response_seconds") or 0)
                except (TypeError, ValueError):
                    resp_sec = 0
                if resp_sec <= 0:
                    resp_sec = max(1, int(utc_now_ts() - float(attempt["last_heartbeat"] or attempt["started_at"])))
                resp_sec = max(1, min(3600, resp_sec))

                cur.execute(
                    """
                    INSERT INTO answers (attempt_id, question_id, selected_index, is_correct, response_seconds, answered_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    ON CONFLICT(attempt_id, question_id)
                    DO UPDATE SET selected_index = excluded.selected_index,
                                  is_correct = excluded.is_correct,
                                  response_seconds = excluded.response_seconds,
                                  answered_at = excluded.answered_at
                    """,
                    (attempt["id"], question_id, selected_index, is_correct, resp_sec, utc_now_iso()),
                )

                score, max_score = compute_attempt_score(cur, attempt["id"])
                cur.execute(
                    "UPDATE attempts SET score = ?, max_score = ?, current_question_index = ?, last_heartbeat = ? WHERE id = ?",
                    (score, max_score, int(current_q_idx), utc_now_ts(), attempt["id"]),
                )
                db.commit()
                self.send_json({"ok": True, "saved": True})
            return

        # Student: Heartbeat
        if path == "/api/student/heartbeat":
            token = self.headers.get("X-Session-Token") or body.get("session_token")
            if not token:
                self.send_json({"error": "Missing token"}, status=401)
                return
            with db.DB_LOCK:
                cur = db.get_cursor()
                attempt = cur.execute("SELECT * FROM attempts WHERE session_token = ?", (token,)).fetchone()
                if not attempt:
                    self.send_json({"error": "Not found"}, status=404)
                    return
                quiz = cur.execute("SELECT * FROM quizzes WHERE id = ?", (attempt["quiz_id"],)).fetchone()
                if quiz["status"] == "ended" and attempt["status"] == "in_progress":
                    finalize_attempt(cur, attempt["id"], "submitted")
                else:
                    check_time_expired(cur, attempt, quiz)
                cur.execute(
                    "UPDATE attempts SET last_heartbeat = ?, current_question_index = COALESCE(?, current_question_index) WHERE id = ?",
                    (utc_now_ts(), body.get("current_question_index"), attempt["id"]),
                )
                attempt = cur.execute("SELECT status, violation_count FROM attempts WHERE id = ?", (attempt["id"],)).fetchone()
                db.commit()
                self.send_json({"status": attempt["status"], "violation_count": attempt["violation_count"], "quiz_status": quiz["status"]})
            return

        # Student: Violation
        if path == "/api/student/violation":
            token = self.headers.get("X-Session-Token") or body.get("session_token")
            event_type = (body.get("event_type") or "UNKNOWN").strip()
            severity = (body.get("severity") or "high").strip()
            details = (body.get("details") or "").strip()
            snapshot_data = (body.get("snapshot_data") or "").strip()
            if snapshot_data and (
                not snapshot_data.startswith("data:image/jpeg;base64,")
                or len(snapshot_data) > MAX_SNAPSHOT_LEN
            ):
                snapshot_data = ""

            if not token:
                self.send_json({"error": "Missing token"}, status=401)
                return

            with db.DB_LOCK:
                cur = db.get_cursor()
                attempt = cur.execute("SELECT * FROM attempts WHERE session_token = ?", (token,)).fetchone()
                if not attempt:
                    self.send_json({"error": "Invalid session"}, status=401)
                    return
                if attempt["status"] != "in_progress":
                    self.send_json({"status": attempt["status"], "violation_count": attempt["violation_count"], "locked": attempt["status"] == "locked"})
                    return

                quiz = cur.execute("SELECT * FROM quizzes WHERE id = ?", (attempt["quiz_id"],)).fetchone()
                new_count = int(attempt["violation_count"]) + 1
                cur.execute(
                    """
                    INSERT INTO violations (attempt_id, quiz_id, student_name, student_id, event_type, severity, details, snapshot_data, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (attempt["id"], quiz["id"], attempt["student_name"], attempt["student_id"], event_type, severity, details, snapshot_data, utc_now_iso()),
                )

                locked = new_count >= int(quiz["max_violations"])
                if locked:
                    cur.execute("UPDATE attempts SET violation_count = ? WHERE id = ?", (new_count, attempt["id"]))
                    finalize_attempt(cur, attempt["id"], "locked")
                else:
                    cur.execute("UPDATE attempts SET violation_count = ?, last_heartbeat = ? WHERE id = ?", (new_count, utc_now_ts(), attempt["id"]))

                db.commit()
                self.send_json({
                    "violation_count": new_count,
                    "max_violations": int(quiz["max_violations"]),
                    "locked": locked,
                    "status": "locked" if locked else "in_progress",
                })
            return

        # Student: Final Submit
        if path == "/api/student/submit":
            token = self.headers.get("X-Session-Token") or body.get("session_token")
            if not token:
                self.send_json({"error": "Missing token"}, status=401)
                return
            with db.DB_LOCK:
                cur = db.get_cursor()
                attempt = cur.execute("SELECT * FROM attempts WHERE session_token = ?", (token,)).fetchone()
                if not attempt:
                    self.send_json({"error": "Invalid session"}, status=401)
                    return
                if attempt["status"] == "in_progress":
                    finalize_attempt(cur, attempt["id"], "submitted")
                    db.commit()
                attempt = cur.execute("SELECT * FROM attempts WHERE id = ?", (attempt["id"],)).fetchone()
                quiz = cur.execute("SELECT * FROM quizzes WHERE id = ?", (attempt["quiz_id"],)).fetchone()
                self.send_json(self._build_student_attempt_payload(cur, attempt, quiz))
            return

        # Instructor / Super Admin: Create quiz (owned by current user)
        if path == "/api/instructor/quizzes":
            user = self.require_auth()
            if not user:
                return
            title = (body.get("title") or "").strip()
            if not title:
                self.send_json({"error": "Quiz title is required"}, status=400)
                return
            description = (body.get("description") or "").strip()
            time_limit = max(1, int(body.get("time_limit_minutes", 15)))
            max_violations = max(1, int(body.get("max_violations", 3)))
            shuffle_q = 1 if body.get("shuffle_questions", True) else 0
            shuffle_o = 1 if body.get("shuffle_options", True) else 0
            try:
                per_q_sec = max(0, min(600, int(body.get("per_question_seconds", 0) or 0)))
            except (TypeError, ValueError):
                per_q_sec = 0
            disable_back = 1 if body.get("disable_backtracking", False) else 0
            cam_proctor = 1 if body.get("camera_proctoring", False) else 0

            with db.DB_LOCK:
                cur = db.get_cursor()
                join_code = generate_join_code()
                while cur.execute("SELECT 1 FROM quizzes WHERE join_code = ?", (join_code,)).fetchone():
                    join_code = generate_join_code()
                quiz_id = db.insert_returning_id(
                    cur,
                    """
                    INSERT INTO quizzes (
                        title, description, join_code, time_limit_minutes, max_violations,
                        shuffle_questions, shuffle_options, per_question_seconds,
                        disable_backtracking, camera_proctoring, owner_id, status, created_at
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?)
                    """,
                    (
                        title, description, join_code, time_limit, max_violations,
                        shuffle_q, shuffle_o, per_q_sec, disable_back, cam_proctor, user["id"], utc_now_iso(),
                    ),
                )
                db.commit()
                quiz = cur.execute("SELECT * FROM quizzes WHERE id = ?", (quiz_id,)).fetchone()
                self.send_json(quiz, status=201)
            return

        # Instructor / Super Admin: Add question(s)
        if path.startswith("/api/instructor/quizzes/") and path.endswith("/questions"):
            user = self.require_auth()
            if not user:
                return
            try:
                quiz_id = int(path.split("/")[4])
            except Exception:
                self.send_json({"error": "Invalid quiz ID"}, status=400)
                return

            items = body.get("questions") if isinstance(body.get("questions"), list) else [body]
            if not items:
                self.send_json({"error": "No questions provided"}, status=400)
                return

            with db.DB_LOCK:
                cur = db.get_cursor()
                quiz = self.can_access_quiz(cur, user, quiz_id)
                if not quiz:
                    self.send_json({"error": "Quiz not found"}, status=404)
                    return
                max_order = int(
                    cur.execute(
                        "SELECT COALESCE(MAX(order_index), -1) AS m FROM questions WHERE quiz_id = ?",
                        (quiz_id,),
                    ).fetchone()["m"]
                )

                inserted = []
                for idx, item in enumerate(items):
                    try:
                        valid = validate_question_item(item, idx)
                    except ValueError as exc:
                        db.rollback()
                        self.send_json({"error": str(exc)}, status=400)
                        return

                    qid = db.insert_returning_id(
                        cur,
                        """
                        INSERT INTO questions (quiz_id, order_index, prompt, options_json, correct_index, points, explanation)
                        VALUES (?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            quiz_id,
                            max_order + 1 + idx,
                            valid["prompt"],
                            json.dumps(valid["options"]),
                            valid["correct_index"],
                            valid["points"],
                            valid["explanation"],
                        ),
                    )
                    inserted.append(qid)
                db.commit()
                self.send_json({"ok": True, "inserted_ids": inserted}, status=201)
            return

        # Instructor / Super Admin: Import file (.docx / .xlsx / .csv)
        if path.startswith("/api/instructor/quizzes/") and path.endswith("/import-file"):
            user = self.require_auth()
            if not user:
                return
            try:
                quiz_id = int(path.split("/")[4])
            except Exception:
                self.send_json({"error": "Invalid quiz ID"}, status=400)
                return

            filename = (body.get("filename") or "").strip()
            content_b64 = body.get("content_base64") or ""
            if not filename or not content_b64:
                self.send_json({"error": "Missing file data"}, status=400)
                return
            if "," in content_b64:
                content_b64 = content_b64.split(",", 1)[1]
            if len(content_b64) > (MAX_IMPORT_BYTES * 4 // 3 + 128):
                self.send_json({"error": "File exceeds 2 MB size limit."}, status=413)
                return
            try:
                raw_bytes = base64.b64decode(content_b64, validate=True)
                parsed_questions = parse_questions_from_file(filename, raw_bytes)
            except Exception as exc:
                self.send_json({"error": f"Could not parse file: {exc}"}, status=400)
                return

            if not parsed_questions:
                self.send_json({"error": "No valid questions found in file. Check the format guide."}, status=400)
                return

            with db.DB_LOCK:
                cur = db.get_cursor()
                quiz = self.can_access_quiz(cur, user, quiz_id)
                if not quiz:
                    self.send_json({"error": "Quiz not found"}, status=404)
                    return
                max_order = int(
                    cur.execute(
                        "SELECT COALESCE(MAX(order_index), -1) AS m FROM questions WHERE quiz_id = ?",
                        (quiz_id,),
                    ).fetchone()["m"]
                )
                inserted = []
                for idx, item in enumerate(parsed_questions):
                    qid = db.insert_returning_id(
                        cur,
                        """
                        INSERT INTO questions (quiz_id, order_index, prompt, options_json, correct_index, points, explanation)
                        VALUES (?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            quiz_id,
                            max_order + 1 + idx,
                            item["prompt"],
                            json.dumps(item["options"]),
                            item["correct_index"],
                            item["points"],
                            item["explanation"],
                        ),
                    )
                    inserted.append(qid)
                db.commit()
                self.send_json({"ok": True, "inserted_count": len(inserted)}, status=201)
            return

        # Instructor / Super Admin: Update quiz status
        if path.startswith("/api/instructor/quizzes/") and path.endswith("/status"):
            user = self.require_auth()
            if not user:
                return
            try:
                quiz_id = int(path.split("/")[4])
            except Exception:
                self.send_json({"error": "Invalid quiz ID"}, status=400)
                return
            new_status = body.get("status")
            if new_status not in ("draft", "live", "ended"):
                self.send_json({"error": "Invalid status"}, status=400)
                return
            with db.DB_LOCK:
                cur = db.get_cursor()
                quiz = self.can_access_quiz(cur, user, quiz_id)
                if not quiz:
                    self.send_json({"error": "Quiz not found"}, status=404)
                    return
                cur.execute("UPDATE quizzes SET status = ? WHERE id = ?", (new_status, quiz_id))
                if new_status == "ended":
                    active = cur.execute(
                        "SELECT id FROM attempts WHERE quiz_id = ? AND status = 'in_progress'",
                        (quiz_id,),
                    ).fetchall()
                    for a in active:
                        finalize_attempt(cur, a["id"], "submitted")
                db.commit()
                self.send_json({"ok": True, "status": new_status})
            return

        # Instructor / Super Admin: Attempt actions (unlock / lock / force_submit)
        if path.startswith("/api/instructor/attempts/") and path.endswith("/action"):
            user = self.require_auth()
            if not user:
                return
            try:
                attempt_id = int(path.split("/")[4])
            except Exception:
                self.send_json({"error": "Invalid attempt ID"}, status=400)
                return
            action = body.get("action")
            with db.DB_LOCK:
                cur = db.get_cursor()
                attempt = cur.execute("SELECT * FROM attempts WHERE id = ?", (attempt_id,)).fetchone()
                if not attempt or not self.can_access_quiz(cur, user, int(attempt["quiz_id"])):
                    self.send_json({"error": "Attempt not found"}, status=404)
                    return
                if action == "unlock":
                    cur.execute(
                        "UPDATE attempts SET status = 'in_progress', submitted_at = NULL, violation_count = 0, last_heartbeat = ? WHERE id = ?",
                        (utc_now_ts(), attempt_id),
                    )
                elif action == "lock":
                    finalize_attempt(cur, attempt_id, "locked")
                elif action == "force_submit":
                    finalize_attempt(cur, attempt_id, "submitted")
                else:
                    self.send_json({"error": "Unknown action"}, status=400)
                    return
                db.commit()
                self.send_json({"ok": True})
            return

        self.send_json({"error": "API endpoint not found"}, status=404)

    def do_DELETE(self) -> None:
        try:
            self._handle_delete()
            db.commit()
        except Exception as exc:
            db.rollback()
            print(f"[DELETE error] {exc}")
            self.send_json({"error": "Internal server error"}, status=500)

    def _handle_delete(self) -> None:
        ensure_db_ready()
        parsed = urlparse(self.path)
        path = parsed.path

        # Super Admin: delete instructor account
        if path.startswith("/api/admin/instructors/"):
            user = self.require_auth(super_admin_only=True)
            if not user:
                return
            try:
                target_id = int(path.split("/")[4])
            except Exception:
                self.send_json({"error": "Invalid user ID"}, status=400)
                return
            if target_id == user["id"]:
                self.send_json({"error": "Cannot delete your own super admin account"}, status=400)
                return
            with db.DB_LOCK:
                cur = db.get_cursor()
                cur.execute("DELETE FROM users WHERE id = ? AND role != 'super_admin'", (target_id,))
                db.commit()
            self.send_json({"ok": True})
            return

        user = self.require_auth()
        if not user:
            return

        if path.startswith("/api/instructor/questions/"):
            try:
                q_id = int(path.split("/")[4])
            except Exception:
                self.send_json({"error": "Invalid question ID"}, status=400)
                return
            with db.DB_LOCK:
                cur = db.get_cursor()
                q = cur.execute("SELECT quiz_id FROM questions WHERE id = ?", (q_id,)).fetchone()
                if not q or not self.can_access_quiz(cur, user, int(q["quiz_id"])):
                    self.send_json({"error": "Question not found"}, status=404)
                    return
                cur.execute("DELETE FROM questions WHERE id = ?", (q_id,))
                db.commit()
            self.send_json({"ok": True})
            return

        if path.startswith("/api/instructor/quizzes/"):
            try:
                quiz_id = int(path.split("/")[4])
            except Exception:
                self.send_json({"error": "Invalid quiz ID"}, status=400)
                return
            with db.DB_LOCK:
                cur = db.get_cursor()
                if not self.can_access_quiz(cur, user, quiz_id):
                    self.send_json({"error": "Quiz not found"}, status=404)
                    return
                cur.execute("DELETE FROM quizzes WHERE id = ?", (quiz_id,))
                db.commit()
            self.send_json({"ok": True})
            return

        if path.startswith("/api/instructor/attempts/"):
            try:
                attempt_id = int(path.split("/")[4])
            except Exception:
                self.send_json({"error": "Invalid attempt ID"}, status=400)
                return
            with db.DB_LOCK:
                cur = db.get_cursor()
                att = cur.execute("SELECT quiz_id FROM attempts WHERE id = ?", (attempt_id,)).fetchone()
                if not att or not self.can_access_quiz(cur, user, int(att["quiz_id"])):
                    self.send_json({"error": "Attempt not found"}, status=404)
                    return
                cur.execute("DELETE FROM attempts WHERE id = ?", (attempt_id,))
                db.commit()
            self.send_json({"ok": True})
            return

        self.send_json({"error": "API endpoint not found"}, status=404)

    def _build_student_attempt_payload(self, cur, attempt: dict, quiz: dict, force_release: bool = False) -> dict:
        q_order = json.loads(attempt["question_order_json"])
        option_maps = json.loads(attempt["option_maps_json"])
        questions_rows = cur.execute(
            "SELECT * FROM questions WHERE quiz_id = ?", (quiz["id"],)
        ).fetchall()
        q_by_id = {q["id"]: q for q in questions_rows}

        answers_rows = cur.execute(
            "SELECT question_id, selected_index, is_correct, response_seconds FROM answers WHERE attempt_id = ?",
            (attempt["id"],),
        ).fetchall()
        ans_by_qid = {a["question_id"]: dict(a) for a in answers_rows}

        # Answers & report card are released ONLY after instructor ends the quiz (or instructor explicitly views report card)
        results_released = bool(force_release or quiz["status"] == "ended")
        questions_out = []
        correct_count = 0
        wrong_count = 0
        unanswered_count = 0
        response_times: list[int] = []

        for qid in q_order:
            q = q_by_id.get(qid)
            if not q:
                continue
            raw_opts = json.loads(q["options_json"])
            opt_map = option_maps.get(str(qid), list(range(len(raw_opts))))
            shuffled_opts = [raw_opts[i] for i in opt_map]

            ans_row = ans_by_qid.get(qid)
            q_item = {
                "id": q["id"],
                "prompt": q["prompt"],
                "options": shuffled_opts,
                "points": q["points"],
                "selected_index": ans_row["selected_index"] if ans_row else None,
            }
            if results_released:
                q_item["correct_index"] = opt_map.index(int(q["correct_index"]))
                q_item["explanation"] = q["explanation"]
                is_corr = bool(ans_row["is_correct"]) if ans_row else False
                q_item["is_correct"] = is_corr
                r_sec = int(ans_row.get("response_seconds") or 0) if ans_row else 0
                q_item["response_seconds"] = r_sec
                if ans_row:
                    if is_corr:
                        correct_count += 1
                    else:
                        wrong_count += 1
                    if r_sec > 0:
                        response_times.append(r_sec)
                else:
                    unanswered_count += 1
            questions_out.append(q_item)

        now_ts = utc_now_ts()
        limit_sec = int(quiz["time_limit_minutes"]) * 60
        elapsed = max(0, int((attempt.get("submitted_at") or now_ts) - float(attempt["started_at"])))
        remaining_seconds = max(0, limit_sec - max(0, int(now_ts - float(attempt["started_at"]))))

        report_card = None
        if results_released:
            total_q = len(questions_out)
            answered_count = correct_count + wrong_count
            score_val = int(attempt["score"] or 0)
            max_score_val = int(attempt["max_score"] or 0)
            accuracy_pct = round((score_val / max_score_val) * 100, 1) if max_score_val > 0 else 0.0
            avg_sec = round(sum(response_times) / len(response_times), 1) if response_times else (
                round(elapsed / answered_count, 1) if answered_count > 0 else 0.0
            )
            qpm = round((answered_count / max(elapsed, 1)) * 60, 2) if answered_count > 0 else 0.0
            fastest_sec = min(response_times) if response_times else 0
            slowest_sec = max(response_times) if response_times else 0

            # Class comparison & rank
            all_atts = cur.execute(
                "SELECT id, score, max_score FROM attempts WHERE quiz_id = ? ORDER BY score DESC, started_at ASC",
                (quiz["id"],),
            ).fetchall()
            total_students = len(all_atts)
            rank = 1
            for idx, row in enumerate(all_atts, start=1):
                if int(row["id"]) == int(attempt["id"]):
                    rank = idx
                    break
            class_avg_score = round(sum(int(r["score"] or 0) for r in all_atts) / total_students, 1) if total_students else 0.0
            class_avg_acc = round(
                sum(((int(r["score"] or 0) / int(r["max_score"])) * 100) if int(r["max_score"] or 0) > 0 else 0 for r in all_atts)
                / total_students,
                1,
            ) if total_students else 0.0

            att_violations = cur.execute(
                "SELECT id, event_type, severity, details, created_at FROM violations WHERE attempt_id = ? ORDER BY id ASC",
                (attempt["id"],),
            ).fetchall()
            v_list = [dict(v) for v in att_violations]
            for v in v_list:
                v["weight"] = RISK_WEIGHTS.get(str(v.get("event_type", "")), 15)
            risk_score, risk_tier = compute_risk_score(v_list, attempt["status"])

            report_card = {
                "generated_at": utc_now_iso(),
                "total_questions": total_q,
                "answered_count": answered_count,
                "correct_count": correct_count,
                "wrong_count": wrong_count,
                "unanswered_count": unanswered_count,
                "score": score_val,
                "max_score": max_score_val,
                "accuracy_pct": accuracy_pct,
                "elapsed_seconds": elapsed,
                "avg_seconds_per_question": avg_sec,
                "questions_per_minute": qpm,
                "fastest_question_seconds": fastest_sec,
                "slowest_question_seconds": slowest_sec,
                "class_avg_score": class_avg_score,
                "class_avg_accuracy": class_avg_acc,
                "rank": rank,
                "total_students": total_students,
                "risk_score": risk_score,
                "risk_tier": risk_tier,
                "violation_count": int(attempt["violation_count"] or 0),
                "violations": v_list,
            }

        return {
            "session_token": attempt["session_token"],
            "results_released": results_released,
            "report_card": report_card,
            "attempt": {
                "id": attempt["id"],
                "student_name": attempt["student_name"],
                "student_id": attempt["student_id"],
                "division": attempt.get("division", ""),
                "batch": attempt.get("batch", ""),
                "roll_no": attempt.get("roll_no", ""),
                "avatar_data": attempt.get("avatar_data", ""),
                "status": attempt["status"],
                "score": attempt["score"] if results_released else None,
                "max_score": attempt["max_score"],
                "violation_count": attempt["violation_count"],
                "current_question_index": attempt["current_question_index"],
                "remaining_seconds": remaining_seconds,
            },
            "quiz": {
                "id": quiz["id"],
                "title": quiz["title"],
                "description": quiz["description"],
                "join_code": quiz["join_code"],
                "time_limit_minutes": quiz["time_limit_minutes"],
                "max_violations": quiz["max_violations"],
                "per_question_seconds": int(quiz.get("per_question_seconds") or 0),
                "disable_backtracking": int(quiz.get("disable_backtracking") or 0),
                "camera_proctoring": int(quiz.get("camera_proctoring") or 0),
                "status": quiz["status"],
            },
            "questions": questions_out,
        }
