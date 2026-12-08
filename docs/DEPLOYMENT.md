# ProctorPulse Deployment Guide

ProctorPulse supports **Render** (recommended full-stack Python + PostgreSQL web service) and **Vercel** (React static frontend + Python serverless API + Neon/Supabase PostgreSQL).

---

## 1. Environment Variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Production | PostgreSQL connection string (`postgresql://...`). Leave unset locally to use SQLite (`quiz_platform.db`). |
| `INSTRUCTOR_PIN` | Production | Required in production (`PORT` / `RENDER` / `VERCEL` / `DATABASE_URL` set) unless already stored in the `settings` table. Locally defaults to `1234` only when `PROCTORPULSE_ENV=development` or `DATABASE_URL` is unset. |
| `ALLOWED_ORIGINS` | Optional | Comma-separated allowed CORS origins (e.g. `https://proctorpulse.onrender.com`). Defaults to same-origin only. |
| `PORT` | Auto-set | HTTP port bound on `0.0.0.0` (defaults to `8000` locally, `10000` on Render). |

---

## 2. Deploying on Render (Recommended)

1. Push your `main` branch to GitHub.
2. In the [Render Dashboard](https://dashboard.render.com), click **New → Blueprint** (or **New → Web Service**) and connect your repository.
3. Render reads `render.yaml` / `build.sh`:
   - **Build Command:** `pip install -r requirements.txt && npm install && npm run build`
   - **Start Command:** `python server.py`
   - **Health Check Path:** `/health`
4. Set `INSTRUCTOR_PIN` and `DATABASE_URL` (linked automatically if using `render.yaml` Blueprint, or paste a Neon/Supabase PostgreSQL URL).
5. Deploy and verify `https://<your-app>.onrender.com/health` returns `{"status":"ok",...}`.

---

## 3. Deploying on Vercel (Alternative)

1. Import the GitHub repo at [vercel.com/new](https://vercel.com/new).
2. Vercel auto-detects `vercel.json` (`npm run build` -> `dist/`, `/api/*` -> `api/index.py`).
3. Add `DATABASE_URL` and `INSTRUCTOR_PIN` in **Project Settings → Environment Variables**.
4. Deploy.

---

## 4. Migrating Local SQLite Data to PostgreSQL

If you already created quizzes in `quiz_platform.db`:

```bash
export DATABASE_URL="postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require"
python migrate_sqlite_to_postgres.py
```

