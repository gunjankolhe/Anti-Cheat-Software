"""
Automated Excel (.xlsx) Backup utility for ProctorPlus.
Exports all quizzes, questions, attempts, answers, violations, and non-sensitive user metadata
(never password hashes or session tokens) into a real multi-sheet Excel workbook (.xlsx).

Zero external dependencies (uses Python stdlib zipfile + OpenXML) so it works everywhere,
including Vercel serverless functions.

Usage:
  python -m backend.backup            # writes rolling .xlsx backup into ./backups/
"""

import io
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from xml.sax.saxutils import escape

from backend import db

BACKUP_DIR = db.BASE_DIR / "backups"
MAX_LOCAL_BACKUPS = 14
EXCEL_MAX_CELL_CHARS = 32000


def _col_letter(idx_1based: int) -> str:
    result = ""
    n = idx_1based
    while n > 0:
        n, rem = divmod(n - 1, 26)
        result = chr(65 + rem) + result
    return result


def _clean_xml_text(val: Any) -> str:
    if val is None:
        return ""
    s = str(val)
    # Strip control characters disallowed in XML 1.0
    s = "".join(ch for ch in s if ch in ("\t", "\n", "\r") or ord(ch) >= 0x20)
    if len(s) > EXCEL_MAX_CELL_CHARS:
        s = s[:EXCEL_MAX_CELL_CHARS] + "...[truncated]"
    return escape(s)


def _build_sheet_xml(rows: list[list[Any]]) -> bytes:
    parts = [
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
        "<sheetData>",
    ]
    for r_idx, row in enumerate(rows, start=1):
        parts.append(f'<row r="{r_idx}">')
        style_attr = ' s="1"' if r_idx == 1 else ""
        for c_idx, val in enumerate(row, start=1):
            ref = f"{_col_letter(c_idx)}{r_idx}"
            if val is None or val == "":
                parts.append(f'<c r="{ref}"{style_attr}/>')
            elif isinstance(val, bool):
                parts.append(f'<c r="{ref}" t="b"{style_attr}><v>{1 if val else 0}</v></c>')
            elif isinstance(val, (int, float)) and not isinstance(val, bool):
                parts.append(f'<c r="{ref}"{style_attr}><v>{val}</v></c>')
            else:
                text = _clean_xml_text(val)
                parts.append(
                    f'<c r="{ref}" t="inlineStr"{style_attr}><is><t xml:space="preserve">{text}</t></is></c>'
                )
        parts.append("</row>")
    parts.append("</sheetData></worksheet>")
    return "".join(parts).encode("utf-8")


def _dicts_to_rows(items: list[dict[str, Any]], columns: list[str], transform=None) -> list[list[Any]]:
    rows: list[list[Any]] = [columns]
    for item in items:
        row_data = transform(dict(item)) if transform else item
        rows.append([row_data.get(col, "") for col in columns])
    return rows


def build_backup_snapshot(cur) -> dict[str, Any]:
    users = cur.execute(
        "SELECT id, username, display_name, role, is_active, created_at FROM users ORDER BY id ASC"
    ).fetchall()
    quizzes = cur.execute("SELECT * FROM quizzes ORDER BY id ASC").fetchall()
    questions = cur.execute("SELECT * FROM questions ORDER BY id ASC").fetchall()
    attempts = cur.execute("SELECT * FROM attempts ORDER BY id ASC").fetchall()
    answers = cur.execute("SELECT * FROM answers ORDER BY id ASC").fetchall()
    violations = cur.execute("SELECT * FROM violations ORDER BY id ASC").fetchall()
    return {
        "schema_version": 2,
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "counts": {
            "users": len(users),
            "quizzes": len(quizzes),
            "questions": len(questions),
            "attempts": len(attempts),
            "answers": len(answers),
            "violations": len(violations),
        },
        "data": {
            "users": users,
            "quizzes": quizzes,
            "questions": questions,
            "attempts": attempts,
            "answers": answers,
            "violations": violations,
        },
    }


def build_backup_xlsx_bytes(cur) -> bytes:
    snap = build_backup_snapshot(cur)
    data = snap["data"]
    counts = snap["counts"]

    def _clean_attempt(d: dict[str, Any]) -> dict[str, Any]:
        # Replace large base64 images with readable flag so Excel stays fast and clean
        if d.get("avatar_data"):
            d["avatar_data"] = "YES (image stored in DB)"
        d.pop("session_token", None)
        return d

    def _clean_violation(d: dict[str, Any]) -> dict[str, Any]:
        if d.get("snapshot_data"):
            d["snapshot_data"] = "YES (snapshot stored in DB)"
        return d

    sheets: list[tuple[str, list[list[Any]]]] = [
        (
            "Summary",
            [
                ["Metric", "Value"],
                ["Platform", "ProctorPlus"],
                ["Exported At (UTC)", snap["exported_at"]],
                ["Schema Version", snap["schema_version"]],
                ["Total Users", counts["users"]],
                ["Total Quizzes", counts["quizzes"]],
                ["Total Questions", counts["questions"]],
                ["Total Attempts", counts["attempts"]],
                ["Total Answers", counts["answers"]],
                ["Total Violations", counts["violations"]],
            ],
        ),
        (
            "Users",
            _dicts_to_rows(
                data["users"],
                ["id", "username", "display_name", "role", "is_active", "created_at"],
            ),
        ),
        (
            "Quizzes",
            _dicts_to_rows(
                data["quizzes"],
                [
                    "id",
                    "title",
                    "description",
                    "join_code",
                    "owner_id",
                    "status",
                    "time_limit_minutes",
                    "max_violations",
                    "per_question_seconds",
                    "disable_backtracking",
                    "camera_proctoring",
                    "shuffle_questions",
                    "shuffle_options",
                    "created_at",
                ],
            ),
        ),
        (
            "Questions",
            _dicts_to_rows(
                data["questions"],
                ["id", "quiz_id", "order_index", "prompt", "options_json", "correct_index", "points", "explanation"],
            ),
        ),
        (
            "Attempts",
            _dicts_to_rows(
                data["attempts"],
                [
                    "id",
                    "quiz_id",
                    "student_name",
                    "student_id",
                    "division",
                    "batch",
                    "roll_no",
                    "status",
                    "score",
                    "max_score",
                    "violation_count",
                    "current_question_index",
                    "started_at",
                    "submitted_at",
                    "device_fingerprint",
                    "avatar_data",
                ],
                transform=_clean_attempt,
            ),
        ),
        (
            "Answers",
            _dicts_to_rows(
                data["answers"],
                ["id", "attempt_id", "question_id", "selected_index", "is_correct", "response_seconds", "answered_at"],
            ),
        ),
        (
            "Violations",
            _dicts_to_rows(
                data["violations"],
                [
                    "id",
                    "attempt_id",
                    "quiz_id",
                    "student_name",
                    "student_id",
                    "event_type",
                    "severity",
                    "details",
                    "snapshot_data",
                    "created_at",
                ],
                transform=_clean_violation,
            ),
        ),
    ]

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        # [Content_Types].xml
        overrides = "".join(
            f'<Override PartName="/xl/worksheets/sheet{i}.xml" '
            'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
            for i in range(1, len(sheets) + 1)
        )
        content_types = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="xml" ContentType="application/xml"/>'
            '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
            '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
            f"{overrides}"
            "</Types>"
        )
        zf.writestr("[Content_Types].xml", content_types.encode("utf-8"))

        # _rels/.rels
        root_rels = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
            "</Relationships>"
        )
        zf.writestr("_rels/.rels", root_rels.encode("utf-8"))

        # xl/workbook.xml
        sheet_tags = "".join(
            f'<sheet name="{escape(name)}" sheetId="{i}" r:id="rId{i}"/>'
            for i, (name, _) in enumerate(sheets, start=1)
        )
        workbook_xml = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            f"<sheets>{sheet_tags}</sheets></workbook>"
        )
        zf.writestr("xl/workbook.xml", workbook_xml.encode("utf-8"))

        # xl/_rels/workbook.xml.rels
        sheet_rels = "".join(
            f'<Relationship Id="rId{i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet{i}.xml"/>'
            for i in range(1, len(sheets) + 1)
        )
        styles_rid = len(sheets) + 1
        wb_rels = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            f"{sheet_rels}"
            f'<Relationship Id="rId{styles_rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
            "</Relationships>"
        )
        zf.writestr("xl/_rels/workbook.xml.rels", wb_rels.encode("utf-8"))

        # xl/styles.xml (style index 0 = regular, style index 1 = bold brown header)
        styles_xml = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            '<fonts count="2">'
            '<font><sz val="11"/><name val="Calibri"/></font>'
            '<font><b/><sz val="11"/><color rgb="FFFAF5F0"/><name val="Calibri"/></font>'
            "</fonts>"
            '<fills count="3">'
            '<fill><patternFill patternType="none"/></fill>'
            '<fill><patternFill patternType="gray125"/></fill>'
            '<fill><patternFill patternType="solid"><fgColor rgb="FF6F4529"/></patternFill></fill>'
            "</fills>"
            '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
            '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
            '<cellXfs count="2">'
            '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
            '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>'
            "</cellXfs>"
            "</styleSheet>"
        )
        zf.writestr("xl/styles.xml", styles_xml.encode("utf-8"))

        # xl/worksheets/sheetN.xml
        for i, (_, rows) in enumerate(sheets, start=1):
            zf.writestr(f"xl/worksheets/sheet{i}.xml", _build_sheet_xml(rows))

    return buf.getvalue()


def write_local_backup() -> Path:
    db.init_db()
    with db.DB_LOCK:
        cur = db.get_cursor()
        xlsx_bytes = build_backup_xlsx_bytes(cur)
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    out = BACKUP_DIR / f"proctorplus_backup_{ts}.xlsx"
    out.write_bytes(xlsx_bytes)

    existing = sorted(
        BACKUP_DIR.glob("proctorplus_backup_*.xlsx"),
        key=lambda p: p.stat().st_mtime,
        reverse=True,
    )
    for old in existing[MAX_LOCAL_BACKUPS:]:
        try:
            old.unlink()
        except OSError:
            pass
    return out


if __name__ == "__main__":
    path = write_local_backup()
    print(f"Excel backup written: {path}")
