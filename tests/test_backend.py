import base64
import io
import json
import sqlite3
import threading
import urllib.error
import urllib.request
import zipfile
from http.server import ThreadingHTTPServer

import pytest

from backend import app as backend_app
from backend import db as backend_db


@pytest.fixture()
def test_server(tmp_path, monkeypatch):
    """Spin up an isolated HTTP server backed by a temporary SQLite DB."""
    db_file = tmp_path / "test_quiz.db"
    monkeypatch.setattr(backend_db, "DB_PATH", db_file)
    monkeypatch.setattr(backend_db, "_CONN", None)
    monkeypatch.setattr(backend_db, "_DB_INITIALIZED", False)
    backend_app._LOGIN_FAILURES.clear()

    backend_app.ensure_db_ready()
    server = ThreadingHTTPServer(("127.0.0.1", 0), backend_app.QuizRequestHandler)
    port = server.server_address[1]
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()
    yield f"http://127.0.0.1:{port}"
    server.shutdown()
    server.server_close()
    if backend_db._CONN is not None:
        backend_db._CONN.close()
        backend_db._CONN = None


def http_req(base_url: str, path: str, method: str = "GET", body=None, headers=None):
    h = dict(headers or {})
    data = None
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        h["Content-Type"] = "application/json"
    req = urllib.request.Request(base_url + path, data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(req) as resp:
            raw = resp.read().decode("utf-8")
            return resp.status, dict(resp.headers), json.loads(raw) if raw else None
    except urllib.error.HTTPError as err:
        raw = err.read().decode("utf-8")
        return err.code, dict(err.headers), json.loads(raw) if raw else None


def test_instructor_login_success_and_hash_stored(test_server):
    status, headers, data = http_req(test_server, "/api/instructor/auth", "POST", {"pin": "1234"})
    assert status == 200
    assert data["ok"] is True
    assert headers.get("X-Content-Type-Options") == "nosniff"
    assert headers.get("X-Frame-Options") == "DENY"

    with backend_db.DB_LOCK:
        row = backend_db.get_cursor().execute(
            "SELECT value FROM settings WHERE key = 'instructor_pin'"
        ).fetchone()
        assert row["value"].startswith("pbkdf2_sha256$")


def test_instructor_login_rate_limiting_429(test_server):
    for _ in range(5):
        s, _, _ = http_req(test_server, "/api/instructor/auth", "POST", {"pin": "wrong"})
        assert s == 401
    s, headers, data = http_req(test_server, "/api/instructor/auth", "POST", {"pin": "wrong"})
    assert s == 429
    assert "Retry-After" in headers
    assert "Too many" in data["error"]


def test_protected_instructor_routes_require_auth(test_server):
    for method, path in [
        ("GET", "/api/instructor/quizzes"),
        ("POST", "/api/instructor/quizzes"),
        ("GET", "/api/instructor/quizzes/1/monitor"),
        ("POST", "/api/instructor/change-password"),
        ("DELETE", "/api/instructor/quizzes/1"),
    ]:
        s, _, _ = http_req(test_server, path, method, {} if method == "POST" else None)
        assert s == 401


def test_change_password_and_reauth(test_server):
    s, _, _ = http_req(
        test_server,
        "/api/instructor/change-password",
        "POST",
        {"new_password": "newSecret99"},
        {"X-Instructor-Pin": "1234"},
    )
    assert s == 200
    s_old, _, _ = http_req(test_server, "/api/instructor/auth", "POST", {"pin": "1234"})
    assert s_old == 401
    s_new, _, _ = http_req(test_server, "/api/instructor/auth", "POST", {"pin": "newSecret99"})
    assert s_new == 200


def test_quiz_creation_and_question_addition(test_server):
    s, _, quiz = http_req(
        test_server,
        "/api/instructor/quizzes",
        "POST",
        {"title": "Networks Midsem", "time_limit_minutes": 20, "max_violations": 2},
        {"X-Instructor-Pin": "1234"},
    )
    assert s == 201
    assert quiz["status"] == "draft"
    assert len(quiz["join_code"]) == 6

    s2, _, qres = http_req(
        test_server,
        f"/api/instructor/quizzes/{quiz['id']}/questions",
        "POST",
        {"prompt": "TCP port for HTTPS?", "options": ["80", "443", "22", "53"], "correct_index": 1, "points": 10},
        {"X-Instructor-Pin": "1234"},
    )
    assert s2 == 201
    assert len(qres["inserted_ids"]) == 1


def test_student_join_by_code_hides_answers(test_server):
    s, _, joined = http_req(
        test_server,
        "/api/student/join",
        "POST",
        {
            "join_code": "DEMO26",
            "student_name": "AARAV",
            "division": "A",
            "batch": "B1",
            "roll_no": "101",
            "device_fingerprint": "DEV-AAA",
        },
    )
    assert s == 200
    assert joined["attempt"]["status"] == "in_progress"
    assert "correct_index" not in joined["questions"][0]


def test_device_bound_session_blocks_second_device(test_server):
    s1, _, _ = http_req(
        test_server,
        "/api/student/join",
        "POST",
        {
            "join_code": "DEMO26",
            "student_name": "PRIYA",
            "division": "A",
            "batch": "B1",
            "roll_no": "102",
            "device_fingerprint": "DEV-FIRST",
        },
    )
    assert s1 == 200

    s2, _, err = http_req(
        test_server,
        "/api/student/join",
        "POST",
        {
            "join_code": "DEMO26",
            "student_name": "PRIYA",
            "division": "A",
            "batch": "B1",
            "roll_no": "102",
            "device_fingerprint": "DEV-SECOND",
        },
    )
    assert s2 == 403
    assert "another device" in err["error"]


def test_scoring_and_answer_reveal_after_submit(test_server):
    _, _, qz = http_req(
        test_server,
        "/api/instructor/quizzes",
        "POST",
        {"title": "Scoring Test", "shuffle_questions": False, "shuffle_options": False},
        {"X-Instructor-Pin": "1234"},
    )
    qid = qz["id"]
    http_req(
        test_server,
        f"/api/instructor/quizzes/{qid}/questions",
        "POST",
        {"prompt": "2+2?", "options": ["3", "4", "5", "6"], "correct_index": 1, "points": 15},
        {"X-Instructor-Pin": "1234"},
    )
    http_req(test_server, f"/api/instructor/quizzes/{qid}/status", "POST", {"status": "live"}, {"X-Instructor-Pin": "1234"})

    _, _, joined = http_req(
        test_server,
        "/api/student/join",
        "POST",
        {"join_code": qz["join_code"], "student_name": "ROHAN", "division": "B", "batch": "B2", "roll_no": "7", "device_fingerprint": "DEV-R"},
    )
    tok = joined["session_token"]
    question_id = joined["questions"][0]["id"]
    s_ans, _, _ = http_req(
        test_server,
        "/api/student/answer",
        "POST",
        {"question_id": question_id, "selected_index": 1},
        {"X-Session-Token": tok},
    )
    assert s_ans == 200

    s_sub, _, res = http_req(test_server, "/api/student/submit", "POST", {}, {"X-Session-Token": tok})
    assert s_sub == 200
    assert res["attempt"]["score"] == 15
    assert res["questions"][0]["correct_index"] == 1


def test_violation_logging_and_auto_lock(test_server):
    _, _, joined = http_req(
        test_server,
        "/api/student/join",
        "POST",
        {"join_code": "DEMO26", "student_name": "NEHA", "division": "A", "batch": "B1", "roll_no": "99", "device_fingerprint": "DEV-N"},
    )
    tok = joined["session_token"]
    for i in range(2):
        s, _, v = http_req(
            test_server,
            "/api/student/violation",
            "POST",
            {"event_type": "TAB_OR_APP_SWITCH", "details": f"strike {i + 1}"},
            {"X-Session-Token": tok},
        )
        assert s == 200
        assert v["locked"] is False

    s3, _, v3 = http_req(
        test_server,
        "/api/student/violation",
        "POST",
        {"event_type": "TAB_OR_APP_SWITCH", "details": "strike 3"},
        {"X-Session-Token": tok},
    )
    assert s3 == 200
    assert v3["locked"] is True
    assert v3["status"] == "locked"

    # They may be unlocked and continue, so the answer key must not be sent yet.
    _, _, seen = http_req(test_server, "/api/student/attempt", headers={"X-Session-Token": tok})
    assert seen["attempt"]["status"] == "locked"
    assert seen["attempt"]["score"] is None
    assert all("correct_index" not in q and "explanation" not in q for q in seen["questions"])


def test_delete_student_allows_reattempt(test_server):
    _, _, joined = http_req(
        test_server,
        "/api/student/join",
        "POST",
        {"join_code": "DEMO26", "student_name": "KABIR", "division": "C", "batch": "B3", "roll_no": "55", "device_fingerprint": "DEV-K"},
    )
    att_id = joined["attempt"]["id"]
    http_req(test_server, "/api/student/submit", "POST", {}, {"X-Session-Token": joined["session_token"]})

    s_del, _, _ = http_req(test_server, f"/api/instructor/attempts/{att_id}", "DELETE", headers={"X-Instructor-Pin": "1234"})
    assert s_del == 200

    _, _, joined2 = http_req(
        test_server,
        "/api/student/join",
        "POST",
        {"join_code": "DEMO26", "student_name": "KABIR", "division": "C", "batch": "B3", "roll_no": "55", "device_fingerprint": "DEV-K"},
    )
    assert joined2["attempt"]["status"] == "in_progress"
    assert joined2["attempt"]["id"] != att_id


def test_csv_import_and_validation(test_server):
    _, _, qz = http_req(
        test_server,
        "/api/instructor/quizzes",
        "POST",
        {"title": "CSV Import Quiz"},
        {"X-Instructor-Pin": "1234"},
    )
    csv_text = "Question,Option A,Option B,Option C,Option D,Correct,Points\nWhat is RAM?,Memory,CPU,Disk,GPU,A,10\n"
    b64 = base64.b64encode(csv_text.encode("utf-8")).decode("ascii")
    s, _, res = http_req(
        test_server,
        f"/api/instructor/quizzes/{qz['id']}/import-file",
        "POST",
        {"filename": "questions.csv", "content_base64": b64},
        {"X-Instructor-Pin": "1234"},
    )
    assert s == 201
    assert res["inserted_count"] == 1


def test_xml_xxe_rejected_by_defusedxml(test_server):
    _, _, qz = http_req(
        test_server,
        "/api/instructor/quizzes",
        "POST",
        {"title": "XXE Test"},
        {"X-Instructor-Pin": "1234"},
    )
    xxe_xml = (
        '<?xml version="1.0"?>'
        '<!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>'
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
        '<w:body><w:p><w:r><w:t>&xxe;</w:t></w:r></w:p></w:body></w:document>'
    )
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("word/document.xml", xxe_xml)
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    s, _, err = http_req(
        test_server,
        f"/api/instructor/quizzes/{qz['id']}/import-file",
        "POST",
        {"filename": "evil.docx", "content_base64": b64},
        {"X-Instructor-Pin": "1234"},
    )
    assert s == 400
    assert "Could not parse" in err["error"]


def test_import_rejects_oversized_payload(test_server):
    _, _, qz = http_req(
        test_server,
        "/api/instructor/quizzes",
        "POST",
        {"title": "Oversize Test"},
        {"X-Instructor-Pin": "1234"},
    )
    huge_b64 = "A" * (3 * 1024 * 1024)
    s, _, _ = http_req(
        test_server,
        f"/api/instructor/quizzes/{qz['id']}/import-file",
        "POST",
        {"filename": "big.csv", "content_base64": huge_b64},
        {"X-Instructor-Pin": "1234"},
    )
    assert s == 413


def test_restricted_cors_blocks_untrusted_origin(test_server):
    s, headers, _ = http_req(
        test_server,
        "/api/server-info",
        "GET",
        headers={"Origin": "https://evil-site.example.com"},
    )
    assert s == 200
    assert "Access-Control-Allow-Origin" not in headers


def test_risk_score_timeline_question_difficulty_and_csv(test_server):
    _, _, joined = http_req(
        test_server,
        "/api/student/join",
        "POST",
        {"join_code": "DEMO26", "student_name": "ZARA", "division": "A", "batch": "B1", "roll_no": "12", "device_fingerprint": "DEV-Z"},
    )
    tok = joined["session_token"]
    qid = joined["questions"][0]["id"]
    http_req(
        test_server,
        "/api/student/answer",
        "POST",
        {"question_id": qid, "selected_index": 0, "response_seconds": 14},
        {"X-Session-Token": tok},
    )
    http_req(
        test_server,
        "/api/student/violation",
        "POST",
        {"event_type": "TAB_OR_APP_SWITCH", "details": "switched tab"},
        {"X-Session-Token": tok},
    )

    s, _, mon = http_req(test_server, "/api/instructor/quizzes/1/monitor", headers={"X-Instructor-Pin": "1234"})
    assert s == 200
    assert mon["class_risk_score"] == 30.0
    att = mon["attempts"][0]
    assert att["risk_score"] == 30
    assert att["risk_tier"] == "Moderate Risk"
    assert len(att["violation_timeline"]) == 1
    assert att["violation_timeline"][0]["weight"] == 30

    q_with_ans = [q for q in mon["question_stats"] if q["total_answers"] > 0][0]
    assert q_with_ans["avg_answer_seconds"] == 14.0
    assert q_with_ans["difficulty"] in ("Easy", "Hard")

    # Export CSV includes Risk Score column
    req = urllib.request.Request(test_server + "/api/instructor/quizzes/1/export", headers={"X-Instructor-Pin": "1234"})
    with urllib.request.urlopen(req) as resp:
        csv_body = resp.read().decode("utf-8")
        assert "Risk Score (0-100)" in csv_body
        assert "Moderate Risk" in csv_body


def test_health_endpoint_and_db_indexes(test_server):
    s, _, data = http_req(test_server, "/health")
    assert s == 200
    assert data["status"] == "ok"
    assert data["db"] == "connected"
    with backend_db.DB_LOCK:
        rows = backend_db.get_cursor().execute(
            "SELECT name FROM sqlite_master WHERE type='index' AND name LIKE 'idx_%'"
        ).fetchall()
        idx_names = {r["name"] for r in rows}
        assert {"idx_quizzes_join_code", "idx_attempts_session_token", "idx_attempts_quiz_id"}.issubset(idx_names)



# ---------------- Regression tests for the audit fixes ---------------- #

def _join(base, roll, fp, name="TEST STUDENT"):
    return http_req(
        base,
        "/api/student/join",
        "POST",
        {"join_code": "DEMO26", "student_name": name, "division": "A", "batch": "B1", "roll_no": roll, "device_fingerprint": fp},
    )


def test_pin_header_brute_force_is_rate_limited(test_server):
    # Wrong PINs via any protected route (not just /auth) must hit the limiter.
    for _ in range(5):
        s, _, _ = http_req(test_server, "/api/instructor/quizzes", headers={"X-Instructor-Pin": "nope"})
        assert s == 401
    s, headers, _ = http_req(test_server, "/api/instructor/quizzes", headers={"X-Instructor-Pin": "nope"})
    assert s == 429
    assert "Retry-After" in headers


def test_submitted_attempt_not_handed_to_other_device(test_server):
    _, _, joined = _join(test_server, "201", "DEV-OWNER")
    tok = joined["session_token"]
    s, _, _ = http_req(test_server, "/api/student/submit", "POST", {}, {"X-Session-Token": tok})
    assert s == 200

    s2, _, data = _join(test_server, "201", "DEV-INTRUDER")
    assert s2 == 403
    assert "session_token" not in data

    # The original device can still see its results.
    s3, _, again = _join(test_server, "201", "DEV-OWNER")
    assert s3 == 200 and again["attempt"]["status"] == "submitted"


def test_malformed_answer_payload_is_400_not_500(test_server):
    _, _, joined = _join(test_server, "202", "DEV-M")
    tok = joined["session_token"]
    qid = joined["questions"][0]["id"]
    for bad in ({"question_id": qid, "selected_index": "x"}, {"question_id": "abc", "selected_index": 0}, {"question_id": qid, "selected_index": 99}):
        s, _, _ = http_req(test_server, "/api/student/answer", "POST", bad, {"X-Session-Token": tok})
        assert s == 400, bad
    s, _, _ = http_req(test_server, "/api/student/heartbeat", "POST", {"current_question_index": "junk"}, {"X-Session-Token": tok})
    assert s == 200


def test_non_string_join_fields_do_not_crash(test_server):
    s, _, _ = http_req(test_server, "/api/student/join", "POST", {"join_code": 123, "student_name": ["x"], "roll_no": None})
    assert s in (400, 404)


def test_csv_export_neutralises_formulas(test_server):
    _join(test_server, "203", "DEV-F", name="=HYPERLINK(\"http://evil\")")
    req = urllib.request.Request(test_server + "/api/instructor/quizzes/1/export", headers={"X-Instructor-Pin": "1234"})
    with urllib.request.urlopen(req) as resp:
        body = resp.read().decode("utf-8")
    assert "'=HYPERLINK" in body


def test_csv_import_keeps_first_question_containing_header_words(test_server):
    csv_text = "What is the correct answer to 2+2?,3,4,5,6,B\nCapital of France?,Paris,Rome,Madrid,Berlin,A\n"
    s, _, res = http_req(
        test_server,
        "/api/instructor/quizzes/1/import-file",
        "POST",
        {"filename": "q.csv", "content_base64": base64.b64encode(csv_text.encode()).decode()},
        {"X-Instructor-Pin": "1234"},
    )
    assert s == 201
    assert res["inserted_count"] == 2


def test_server_errors_do_not_leak_details(test_server, monkeypatch):
    def boom(*a, **k):
        raise RuntimeError("secret-internal-detail")
    monkeypatch.setattr(backend_app.QuizRequestHandler, "_build_student_attempt_payload", boom)
    s, _, data = _join(test_server, "204", "DEV-E")
    assert s == 500
    assert "secret-internal-detail" not in data["error"]
