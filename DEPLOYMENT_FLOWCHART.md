# 📊 Deployment Flowchart - Visual Guide

## 🗺️ Deployment Journey Map

```
┌─────────────────────────────────────────────────────────────────────┐
│                     🎯 DEPLOYMENT OVERVIEW                          │
│                                                                     │
│  Your Code (Local) → GitHub → Render → Live URL                    │
│  ═══════════════════════════════════════════════════════════════   │
│  Time: 5 min your work + 10 min automated = 15 min total          │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 📍 Step-by-Step Flow

```
START HERE
    │
    ▼
┌───────────────────────────────────────┐
│  STEP 1: Push to GitHub               │
│  ═══════════════════════════          │
│  Action: Run git commands             │
│  Time: 1 minute                       │
│  Where: PowerShell                    │
│  Result: Code on GitHub               │
└───────────────────────────────────────┘
    │
    ▼
┌───────────────────────────────────────┐
│  STEP 2: Create PostgreSQL Database   │
│  ═══════════════════════════          │
│  Action: Configure on Render          │
│  Time: 1 minute                       │
│  Where: dashboard.render.com          │
│  Result: Database URL                 │
└───────────────────────────────────────┘
    │
    ▼
┌───────────────────────────────────────┐
│  STEP 3: Create Web Service           │
│  ═══════════════════════════          │
│  Action: Link repo + config           │
│  Time: 3 minutes                      │
│  Where: dashboard.render.com          │
│  Result: Build starts                 │
└───────────────────────────────────────┘
    │
    ▼
┌───────────────────────────────────────┐
│  AUTOMATED BUILD                      │
│  ═══════════════════════════          │
│  Render does:                         │
│  1. Clone GitHub repo                 │
│  2. Install Python 3.11               │
│  3. Install Node.js 20                │
│  4. Run build.sh                      │
│  5. Start server.py                   │
│  Time: 5-10 minutes                   │
└───────────────────────────────────────┘
    │
    ▼
┌───────────────────────────────────────┐
│  SERVICE LIVE! 🎉                    │
│  ═══════════════════════════          │
│  Status: Green "Live"                 │
│  URL: https://[name].onrender.com     │
│  Result: Shareable application!       │
└───────────────────────────────────────┘
    │
    ▼
┌───────────────────────────────────────┐
│  TEST & SHARE                         │
│  ═══════════════════════════          │
│  Test: Instructor + Student           │
│  Share: Give URL to users             │
│  Monitor: Check logs                  │
└───────────────────────────────────────┘
    │
    ▼
   DONE!
```

---

## 🔄 Detailed Build Process

```
┌─────────────────────────────────────────────────────────────────┐
│                    BUILD PIPELINE                               │
└─────────────────────────────────────────────────────────────────┘

Trigger: You click "Create Web Service"
    │
    ├─→ [1] Clone Repository
    │       │
    │       ├─→ From: GitHub (Anti-Cheat-Software)
    │       └─→ Branch: main
    │
    ├─→ [2] Setup Environment
    │       │
    │       ├─→ Install Python 3.11.0 (from runtime.txt)
    │       ├─→ Install Node.js 20.11.0 (from env var)
    │       └─→ Set environment variables (PORT, DATABASE_URL, etc.)
    │
    ├─→ [3] Run build.sh
    │       │
    │       ├─→ pip install -r requirements.txt
    │       │   └─→ Installs: psycopg2-binary, gunicorn
    │       │
    │       ├─→ npm install
    │       │   └─→ Installs: React, Vite, TypeScript, Tailwind, etc.
    │       │       Time: ~3 minutes
    │       │
    │       └─→ npm run build
    │           └─→ Compiles TypeScript → Creates dist/ folder
    │               Time: ~1 minute
    │
    ├─→ [4] Start Application
    │       │
    │       └─→ python server.py
    │           ├─→ Binds to PORT 10000
    │           ├─→ Connects to PostgreSQL
    │           ├─→ Creates database schema (first run)
    │           ├─→ Seeds demo quiz (if empty)
    │           └─→ Serves React app from dist/
    │
    └─→ [5] Health Check
            │
            ├─→ Render pings your service
            ├─→ Service responds: OK
            └─→ Status: LIVE ✅

Result: https://[your-service-name].onrender.com
```

---

## 🌳 Decision Tree: Which Guide to Follow?

```
                    START HERE
                        │
                        ▼
            ┌─────────────────────────┐
            │  Have you deployed      │
            │  to Render before?      │
            └─────────────────────────┘
                   │         │
           NO ◄────┘         └────► YES
            │                        │
            ▼                        ▼
   ┌──────────────────┐    ┌──────────────────┐
   │ Want detailed    │    │ Just need quick  │
   │ explanations?    │    │ commands?        │
   └──────────────────┘    └──────────────────┘
      │            │              │
  YES │        NO  │              │
      │            │              ▼
      ▼            ▼        ┌────────────────┐
┌─────────────┐  ┌────────┐│ COMMANDS_      │
│ STEP_BY_    │  │ QUICK_ ││ REFERENCE.md   │
│ STEP_       │  │ START_ │└────────────────┘
│ DEPLOY.md   │  │ RENDER │
└─────────────┘  │ .md    │
                 └────────┘
```

**LEGEND:**
- **New to deployment?** → `STEP_BY_STEP_DEPLOY.md`
- **Want speed?** → `QUICK_START_RENDER.md`
- **Need commands only?** → `COMMANDS_REFERENCE.md`
- **Want everything?** → `RENDER_DEPLOYMENT.md`

---

## 🏗️ Architecture After Deployment

```
┌────────────────────────────────────────────────────────────────┐
│                        PRODUCTION ARCHITECTURE                  │
└────────────────────────────────────────────────────────────────┘

                        INTERNET
                            │
                            │ HTTPS (automatic SSL)
                            ▼
                ┌───────────────────────┐
                │   Render Load         │
                │   Balancer            │
                └───────────────────────┘
                            │
                            ▼
       ┌────────────────────────────────────────┐
       │  Render Web Service                    │
       │  ════════════════════════              │
       │  Container:                            │
       │  ├─ Python 3.11 Server (server.py)    │
       │  ├─ React App (dist/)                 │
       │  └─ Port 10000                        │
       └────────────────────────────────────────┘
                    │               │
        ┌───────────┘               └───────────┐
        │                                       │
        ▼                                       ▼
┌───────────────────┐                 ┌───────────────────┐
│ PostgreSQL DB     │                 │ Static Files      │
│ ═══════════════   │                 │ ═══════════════   │
│ - Quizzes         │                 │ - index.html      │
│ - Questions       │                 │ - CSS/JS          │
│ - Students        │                 │ - Images          │
│ - Attempts        │                 │ - Fonts           │
│ - Violations      │                 │                   │
└───────────────────┘                 └───────────────────┘

ACCESS POINTS:
├─ / → Student Portal (React SPA)
├─ /#instructor → Instructor Console (React SPA)
└─ /api/* → Backend API (Python server)
```

---

## 🔄 Update Workflow

```
┌─────────────────────────────────────────────────────────────┐
│          HOW TO UPDATE YOUR DEPLOYED APP                    │
└─────────────────────────────────────────────────────────────┘

Local Changes
    │
    ├─→ Edit code in your project
    │
    ├─→ Test locally: npm run build && python server.py
    │
    └─→ Commit & Push:
        │
        ├─→ git add .
        ├─→ git commit -m "Description"
        └─→ git push origin main
            │
            ▼
        ┌──────────────────────────┐
        │  Render Auto-Detects     │
        │  GitHub Push             │
        └──────────────────────────┘
            │
            ▼
        ┌──────────────────────────┐
        │  Automatic Rebuild       │
        │  (5-10 minutes)          │
        │  - Pull new code         │
        │  - Run build.sh          │
        │  - Restart service       │
        └──────────────────────────┘
            │
            ▼
        ┌──────────────────────────┐
        │  New Version Live!       │
        │  Same URL                │
        └──────────────────────────┘
```

**Key Point:** Every git push triggers automatic deployment!

---

## 📊 Data Flow: Student Taking Quiz

```
┌─────────────────────────────────────────────────────────────┐
│          RUNTIME DATA FLOW                                  │
└─────────────────────────────────────────────────────────────┘

Student Device (Phone/Laptop)
    │
    │ [1] Opens https://[name].onrender.com/
    ▼
┌─────────────────────┐
│  React Frontend     │
│  (Browser)          │
│  - Join quiz form   │
│  - Quiz interface   │
│  - Anti-cheat JS    │
└─────────────────────┘
    │
    │ [2] Enter join code "DEMO26"
    │     POST /api/join
    ▼
┌─────────────────────┐
│  Python Backend     │
│  (server.py)        │
│  - Validate code    │
│  - Create session   │
│  - Load questions   │
└─────────────────────┘
    │
    │ [3] Query database
    ▼
┌─────────────────────┐
│  PostgreSQL         │
│  - quizzes table    │
│  - questions table  │
│  - attempts table   │
└─────────────────────┘
    │
    │ [4] Return quiz data
    ▼
┌─────────────────────┐
│  React Frontend     │
│  - Display quiz     │
│  - Start timer      │
│  - Monitor behavior │
└─────────────────────┘
    │
    │ [5] Student switches tab!
    │     POST /api/violation
    ▼
┌─────────────────────┐
│  Python Backend     │
│  - Log violation    │
│  - Check threshold  │
│  - Return action    │
└─────────────────────┘
    │
    │ [6] Save violation
    ▼
┌─────────────────────┐
│  PostgreSQL         │
│  - violations table │
│  UPDATE attempts    │
└─────────────────────┘
    │
    │ [7] If > 3 violations → Lock quiz
    ▼
┌─────────────────────┐
│  React Frontend     │
│  - Show lock screen │
│  - Disable input    │
└─────────────────────┘
```

---

## 🎯 Success Path

```
✅ SUCCESSFUL DEPLOYMENT INDICATORS

[1] Git Push
    └─→ ✓ "Branch 'main' set up to track..."
    └─→ ✓ Code visible on GitHub

[2] Database Creation
    └─→ ✓ Status: "Available" (green)
    └─→ ✓ Internal URL copied

[3] Web Service Creation
    └─→ ✓ GitHub repo connected
    └─→ ✓ All 5 environment variables set
    └─→ ✓ Build command configured

[4] Build Process
    └─→ ✓ "Installing Python dependencies..."
    └─→ ✓ "Installing Node.js dependencies..."
    └─→ ✓ "Building React frontend..."
    └─→ ✓ "Build successful 🎉"

[5] Service Running
    └─→ ✓ Status: "Live" (green dot)
    └─→ ✓ No errors in logs
    └─→ ✓ URL accessible

[6] Testing
    └─→ ✓ Instructor console loads with PIN
    └─→ ✓ Student portal loads
    └─→ ✓ Demo quiz works (DEMO26)
    └─→ ✓ Anti-cheat detects tab switch
    └─→ ✓ Mobile responsive

[7] Ready to Share!
    └─→ ✓ URL: https://[name].onrender.com
    └─→ ✓ Share with users
    └─→ ✓ Monitor logs
```

---

## 🚨 Failure Points & Solutions

```
POTENTIAL ISSUES & QUICK FIXES

❌ Problem: Build fails at "npm install"
✅ Solution: Change NODE_VERSION to 18.19.0

❌ Problem: "Database connection failed"
✅ Solution: Use Internal URL, check ?sslmode=require

❌ Problem: "Port 8000 already in use"
✅ Solution: Verify PORT env var is 10000

❌ Problem: Build succeeds but service won't start
✅ Solution: Check logs, verify all env vars set

❌ Problem: "Module not found" error
✅ Solution: Clear build cache & redeploy

❌ Problem: First load takes forever
✅ Solution: Normal! Free tier cold start (30-60s)
```

---

## 📈 Deployment Timeline

```
VISUAL TIMELINE

[Your Actions]              [Automated]              [Result]
═══════════════            ═══════════════         ═══════════

0:00 ┠─ Push to GitHub
     │
0:01 ┠─ Create Database
     │
0:03 ┠─ Create Web Service
     │                    
0:04 ┃                    ┠─ Clone repo
     ┃                    │
0:05 ┃                    ┠─ Install Python
     ┃                    │
0:06 ┃                    ┠─ Install Node
     ┃                    │
0:08 ┃                    ┠─ npm install
     ┃                    │
0:11 ┃                    ┠─ npm run build
     ┃                    │
0:13 ┃                    ┠─ Start server
     ┃                    │
0:14 ┃                    ┠─ Health check
     ┃                    │
0:15 ┃                                           ┠─ LIVE! 🎉
     │
0:16 ┠─ Test application
     │
0:20 ┠─ Share URL!

═══════════════════════════════════════════════════════════
TOTAL: ~20 minutes (5 min your work, 15 min waiting)
```

---

## 🎓 Key Concepts

```
┌────────────────────────────────────────────────────────┐
│  IMPORTANT CONCEPTS TO UNDERSTAND                      │
└────────────────────────────────────────────────────────┘

[Cold Start]
  What: Service sleeps after 15 min inactivity (free tier)
  Impact: First request takes 30-60 seconds
  Solution: Upgrade to paid tier OR accept delay

[Build Minutes]
  What: Time spent building your app
  Limit: 500 minutes/month (free tier)
  Impact: ~12 deployments possible per month
  Solution: Deploy less often OR upgrade

[Database Expiry]
  What: Free database expires after 90 days
  Impact: Need to recreate or export data
  Solution: Upgrade to paid OR periodic migration

[Environment Variables]
  What: Configuration values (DATABASE_URL, etc.)
  Where: Set in Render dashboard
  Security: Never commit these to Git

[Auto-Deployment]
  What: Render rebuilds on every git push
  Impact: Changes go live automatically
  Control: Disable in service settings if needed
```

---

## 🎯 Remember

```
┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃  ✨ YOUR DEPLOYMENT IS 100% READY                   ┃
┃                                                      ┃
┃  → All files configured                              ┃
┃  → All docs written                                  ┃
┃  → All commands ready                                ┃
┃                                                      ┃
┃  🚀 Just follow DEPLOY_NOW.md and you'll have       ┃
┃     a live URL in 15 minutes!                        ┃
┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛
```

---

**Use this flowchart alongside DEPLOY_NOW.md for visual reference!**
