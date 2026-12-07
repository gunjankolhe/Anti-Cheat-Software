# Project continuation checklist

Last reviewed: 2026-12-06

## Completed in the current project state

- [x] React and TypeScript frontend with Vite build pipeline.
- [x] Tailwind CSS and reusable shadcn style primitives.
- [x] Framer Motion animations and Lucide React icons.
- [x] Student portal and instructor console are both present and use the `/api/*` backend routes.
- [x] Shared Python HTTP handler supports local hosting and a Vercel function entry point.
- [x] SQLite local database and PostgreSQL schema/connection support.
- [x] SQLite to PostgreSQL migration script and Vercel/environment configuration scaffolding.
- [x] Frontend production build passes (`npm run build`, 2026-12-06).
- [x] Vite dev server starts and reports ready at `http://127.0.0.1:5173`.
- [x] README updated for the current React/Python setup.

## Pending or environment limited

- [ ] Run Python syntax compilation and start the local backend; `python`, `py`, and `python3` launchers are inaccessible in the current environment.
- [ ] Smoke check app behavior in a browser against the local backend; requests from the command environment to the running Vite localhost port failed to connect.
- [ ] Exercise PostgreSQL connection and data migration against a provisioned test database; no `DATABASE_URL` is configured here.
- [ ] Set a strong instructor PIN and real PostgreSQL URL in deployment secrets before any future deployment.

## Deployment state

- [x] No deployment or publishing was performed.
- [ ] Wait for explicit user permission before any deployment.
