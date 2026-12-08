# ProctorPulse — Smart Campus Anti-Cheat Quiz & Live Proctoring Platform

**Live Demo:** `LIVE_URL_HERE`  
**Hackathon Track:** Campus & Industries: Build Smarter Ecosystems (**Campus Vertical**)  
**License:** [MIT](LICENSE)

---

## Problem Statement

Colleges and universities frequently run quick classroom quizzes, lab evaluations, and internal assessments where students participate from personal phones or laptops. Standard quiz forms offer zero exam integrity—students can freely switch tabs, search answers, copy/paste questions, or share logins across devices—while commercial proctoring suites require heavy desktop clients, invasive webcam installs, or expensive per-seat licenses.

## Solution

**ProctorPulse** is a zero-install, responsive web platform built for both **mobile phones and laptops**. Instructors launch a quiz room in seconds (with a scannable QR code and room code), while students join from any browser. A multi-layered browser anti-cheat engine detects and logs suspicious behavior in real time, computing a **0–100 Integrity Risk Score** and per-student violation timeline on the instructor's live dashboard.

---

## Key Features

- **Cross-Device Responsive UI:** Split-screen hero + join flow on laptops/desktops (`1280px`–`1920px`), collapsing cleanly to a single-column touch interface with bottom navigation on phones (`360px`+).
- **Zero-Install Anti-Cheat Engine:** Monitors tab/app switching, window focus loss, fullscreen exits, split-screen resizing, clipboard/shortcut/context-menu abuse, 3-finger screenshot gestures, and multi-device login attempts.
- **Integrity Risk Score (0–100) & Timeline:** Weighted risk scoring with risk-ranked student badges (`Clean`, `Low Risk`, `Moderate Risk`, `High Risk`) and a per-student timestamped violation timeline.
- **Live Instructor Command Center:** 2-second live roster, 3D integrity gauge, one-click **Unlock / Force Submit / Lock / Delete (Re-attempt)** controls, and CSV export.
- **Multi-Format Question Authoring:** Interactive question builder with live student preview, plus bulk import from **Word (`.docx`)**, **Excel (`.xlsx`)**, **CSV (`.csv`)**, and **JSON**.
- **Per-Question Analytics:** Difficulty classification (`Easy`, `Medium`, `Hard`), average answer time, accuracy bars, and per-student correct/wrong breakdown.
- **Lazy-Loaded Procedural 3D Visuals:** `@react-three/fiber` hero shield, live integrity gauge, and result badge with automatic CSS/SVG fallbacks (and **zero 3D/canvas** loaded during active quiz-taking).

---

## Architecture

```mermaid
flowchart LR
    S["Student Phone / Laptop<br/>(React 19 + TS + Vite)"] -->|HTTPS / REST API| B["Python HTTP Backend<br/>(backend/app.py + server.py)"]
    I["Instructor Console<br/>(Live Proctor + Analytics)"] -->|X-Instructor-Pin + REST| B
    B -->|Parameterized SQL| DB[("SQLite (Local)<br/>PostgreSQL (Production)")]
```

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, `shadcn/ui`-style primitives, Framer Motion, Lucide React, `@react-three/fiber` + `@react-three/drei` (lazy-loaded).
- **Backend:** Python 3 `ThreadingHTTPServer` (`backend/app.py`, `backend/db.py`, `server.py`, plus `api/index.py` for Vercel).
- **Database:** SQLite (`quiz_platform.db`) locally; PostgreSQL (Render / Neon / Supabase via `DATABASE_URL`) in production, with indexed `join_code`, `quiz_id`, and `session_token` columns.

---

## Anti-Cheat Methods

1. **Server-Side Answer & Timer Enforcement:** Correct options and explanations are never sent to the student browser until after submission or lock.
2. **Single-Device Session Binding:** Each student attempt is bound to a device fingerprint and unique session token; joining from a second device is blocked and logged.
3. **Focus & Visibility Tracking:** `visibilitychange`, `window.blur`, `fullscreenchange`, and `resize` (split-screen) listeners detect leaving the exam.
4. **Input & Gesture Hardening:** Blocks text selection, context menus, `copy`/`cut`/`paste`, `F12`, `PrintScreen`, DevTools shortcuts, printing (`@media print`), and 3-finger mobile screenshot gestures.
5. **Dynamic Identity Watermark:** Renders the student's name and division/batch/roll number diagonally across the active exam screen.

---

## Integrity Risk Score (0–100)

Each violation adds weighted points to the student's risk score (capped at `100`; auto-locked attempts are floored at `85`):

| Event Type | Weight | Description |
|---|---|---|
| `MULTI_DEVICE_LOGIN` | +45 | Attempted login from a second device |
| `TAB_OR_APP_SWITCH` | +30 | Switched browser tab or backgrounded app |
| `SCREENSHOT_GESTURE` | +30 | Multi-finger mobile screenshot gesture |
| `FULLSCREEN_EXIT` | +20 | Exited fullscreen exam mode |
| `SPLIT_SCREEN_RESIZE` | +20 | Shrunk viewport (split-screen/floating window) |
| `WINDOW_FOCUS_LOST` | +15 | Lost window focus / notification shade |
| `BLOCKED_SHORTCUT` | +15 | Pressed restricted key (`F12`, `PrintScreen`, `Ctrl+C/V/U/P`) |
| `CLIPBOARD_BLOCKED` | +10 | Triggered copy/cut/paste event |

**Risk Tiers:** `0` = Clean · `1–29` = Low Risk · `30–64` = Moderate Risk · `65–100` = High Risk.

---

## Security Measures

- **Salted Password Hashing:** Instructor PINs/passwords are hashed with PBKDF2-HMAC-SHA256 (120,000 iterations + 16-byte random salt) and verified using `hmac.compare_digest`. No default `1234` fallback outside local development.
- **Login Rate Limiting:** `POST /api/instructor/auth` enforces an IP sliding window (5 failures / 60s → `HTTP 429` with `Retry-After`).
- **Parameterized SQL:** All SQLite and PostgreSQL queries use parameterized bindings.
- **Hardened File Imports:** `.docx` and `.xlsx` XML parsing uses `defusedxml` with 2 MB upload limits, 5 MB uncompressed XML limits, and per-field length validation.
- **Security Headers & Restricted CORS:** Sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and same-origin / `ALLOWED_ORIGINS` CORS.

---

## Testing

Run the 16 backend `pytest` tests and 3 frontend `Vitest` tests:

```bash
python -m pytest -v
npm test
```

---

## Local Setup

1. **Install Python dependencies:**
   ```bash
   pip install -r requirements.txt
   ```
2. **Install Node dependencies & build frontend:**
   ```bash
   npm install
   npm run build
   ```
3. **Start the server:**
   ```bash
   python server.py
   ```
4. Open `http://127.0.0.1:8000/` (Student) or `http://127.0.0.1:8000/#instructor` (Instructor, local dev PIN `1234`).

For production deployment on **Render** or **Vercel**, see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

---

## Assumptions & Honest Limitations

- **Assumptions:** Students have a modern mobile or desktop browser with JavaScript enabled and reliable HTTP connectivity.
- **Honest Limitations:** Browser-based anti-cheat **deters and flags** suspicious behavior, but cannot physically prevent all cheating—for example, a student using a **second physical device**, offline notes, or OS hardware screenshot buttons (which only a native app with `FLAG_SECURE` can block at the OS level).

## Future Work

- WebSocket push updates to replace 2-second instructor polling.
- Optional webcam/audio spot-check consent module for high-stakes exams.
- Question bank tagging, randomized question pools, and LMS gradebook webhooks.
