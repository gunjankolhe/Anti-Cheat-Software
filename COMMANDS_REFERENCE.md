# 📋 Command Reference - ProctorPulse Deployment

Quick copy-paste reference for all commands needed during deployment.

---

## 🔄 Git Commands (Push to GitHub)

### Initialize and Push to GitHub
```powershell
cd "g:\Workspace\Projects\FPL"
git init
git add .
git commit -m "Deploy ProctorPulse to Render"
git remote add origin https://github.com/gunjankolhe/Anti-Cheat-Software.git
git branch -M main
git push -u origin main --force
```

### Update After Changes
```powershell
git add .
git commit -m "Update: describe your changes here"
git push origin main
```

### Check Status
```powershell
git status
git log --oneline -5
```

---

## 🖥️ Local Development Commands

### First Time Setup
```powershell
# Install dependencies
npm install
pip install -r requirements.txt

# Build frontend
npm run build

# Run server
python server.py
```

### Development Mode (Two Terminals)

**Terminal 1 - Frontend Dev Server:**
```powershell
npm run dev
```
Opens at: http://127.0.0.1:5173

**Terminal 2 - Backend Server:**
```powershell
python server.py
```
Opens at: http://127.0.0.1:8000

### Production Build Test
```powershell
npm run build
python server.py
```

---

## 🗄️ Database Commands

### Local SQLite (Default)
No commands needed - just run `python server.py`

Database file: `quiz_platform.db`

### Local PostgreSQL Setup
```powershell
# Set environment variable (PowerShell)
$env:DATABASE_URL="postgresql://user:password@localhost/dbname?sslmode=require"

# Then run server
python server.py
```

### Migrate SQLite to PostgreSQL
```powershell
# Set DATABASE_URL first, then:
python migrate_sqlite_to_postgres.py
```

---

## 🌐 Render Configuration Values

### Environment Variables (Copy-Paste Ready)

**PORT:**
```
10000
```

**PYTHON_VERSION:**
```
3.11.0
```

**NODE_VERSION:**
```
20.11.0
```

**INSTRUCTOR_PIN:**
```
9876
```
⚠️ **CHANGE THIS** to your own secure PIN!

**DATABASE_URL:**
```
[Paste your Internal Database URL from Render PostgreSQL]
```
Format: `postgresql://user:pass@host/db?sslmode=require`

### Build & Start Commands

**Build Command:**
```bash
chmod +x build.sh && ./build.sh
```

**Start Command:**
```bash
python server.py
```

---

## 🔧 Troubleshooting Commands

### Check Node.js Version Locally
```powershell
node --version
npm --version
```

### Check Python Version Locally
```powershell
python --version
pip --version
```

### Reinstall Dependencies
```powershell
# Frontend
Remove-Item node_modules -Recurse -Force
npm install

# Backend
pip install --upgrade -r requirements.txt
```

### Clear Build Cache
```powershell
Remove-Item dist -Recurse -Force
npm run build
```

### Test Build Script Locally (Unix-like)
```bash
chmod +x build.sh
./build.sh
```

### Test Build Script (Windows PowerShell)
```powershell
pip install -r requirements.txt
npm install
npm run build
```

---

## 📊 Verification Commands

### Check if Build Succeeded
```powershell
# Should see dist/ folder
Get-ChildItem dist

# Should see index.html and assets/
Get-ChildItem dist -Recurse | Select-Object Name
```

### Check if Server Can Start
```powershell
# Run server
python server.py

# Should see output:
# ============================================================
#   ProctorPulse Anti-Cheat Quiz Platform
# ============================================================
#   Database Mode:            SQLite (quiz_platform.db)
#   Student Portal (Phones):  http://192.168.X.X:8000/
#   Localhost URL:            http://127.0.0.1:8000/
#   Instructor Console:       http://127.0.0.1:8000/#instructor
# ============================================================
```

### Test Local URLs

**Student Portal:**
```
http://127.0.0.1:8000/
```

**Instructor Console:**
```
http://127.0.0.1:8000/#instructor
```

**API Health Check:**
```
http://127.0.0.1:8000/api/status
```

---

## 🌍 Render Service URLs

Replace `[your-service-name]` with your actual service name.

**Dashboard:**
```
https://dashboard.render.com
```

**Service Management:**
```
https://dashboard.render.com/web/[service-id]
```

**Live Application:**
```
https://[your-service-name].onrender.com
```

**Instructor Console:**
```
https://[your-service-name].onrender.com/#instructor
```

**Student Portal:**
```
https://[your-service-name].onrender.com/
```

---

## 🧪 Testing Commands (After Deployment)

### Test Student Portal
```powershell
# Using curl (if installed)
curl https://[your-service-name].onrender.com/

# Using PowerShell
Invoke-WebRequest -Uri "https://[your-service-name].onrender.com/"
```

### Test API Endpoint
```powershell
# Check if API is responding
curl https://[your-service-name].onrender.com/api/status

# Or PowerShell
Invoke-RestMethod -Uri "https://[your-service-name].onrender.com/api/status"
```

---

## 🔐 Security Commands

### Generate Secure Random PIN
```powershell
# PowerShell - Generate 6-digit PIN
Get-Random -Minimum 100000 -Maximum 999999
```

```python
# Python - Generate secure PIN
import secrets
print(secrets.randbelow(900000) + 100000)
```

### Check for Sensitive Files Before Commit
```powershell
# Check what will be committed
git status

# View .gitignore
Get-Content .gitignore

# Verify .env is ignored
git check-ignore .env
```

---

## 📦 Package Management

### Update All Dependencies
```powershell
# Frontend
npm update

# Backend
pip install --upgrade -r requirements.txt
```

### Add New Frontend Package
```powershell
npm install package-name
```

### Add New Backend Package
```powershell
pip install package-name
# Then update requirements.txt:
pip freeze > requirements.txt
```

---

## 🚀 Deployment Workflow

### Complete Deployment Flow (Copy All)
```powershell
# 1. Test locally
npm run build
python server.py
# Test at http://127.0.0.1:8000

# 2. Commit and push
git add .
git commit -m "Ready for deployment"
git push origin main

# 3. Render auto-deploys (wait 5-10 minutes)

# 4. Test production
# Visit: https://[your-service-name].onrender.com
```

### Update Deployment
```powershell
# Make changes to code
# Then:
git add .
git commit -m "Describe your changes"
git push origin main
# Render auto-deploys in 5-10 minutes
```

---

## 📝 Quick Reference

| Task | Command |
|------|---------|
| **Start local dev** | `npm run dev` + `python server.py` |
| **Build production** | `npm run build` |
| **Push to GitHub** | `git add . && git commit -m "msg" && git push` |
| **Check git status** | `git status` |
| **View logs** | Check Render dashboard |
| **Restart service** | Render dashboard → Manual Deploy |
| **Clear cache** | Render dashboard → Clear build cache & deploy |

---

## 🆘 Emergency Commands

### Rollback to Previous Commit (If Broken)
```powershell
# View commit history
git log --oneline -10

# Rollback to previous commit (replace COMMIT_HASH)
git reset --hard COMMIT_HASH
git push origin main --force
```

### Force Redeploy on Render
1. Go to Render dashboard
2. Select your service
3. Manual Deploy → "Clear build cache & deploy"

### Reset Local Repository
```powershell
# WARNING: This deletes uncommitted changes!
git reset --hard HEAD
git clean -fd
```

---

## 📞 Get Help

**Command not working?**
1. Check if you're in the correct directory: `pwd` or `Get-Location`
2. Check if Git is installed: `git --version`
3. Check if Node is installed: `node --version`
4. Check if Python is installed: `python --version`

**Still stuck?**
- Review [STEP_BY_STEP_DEPLOY.md](STEP_BY_STEP_DEPLOY.md)
- Check [RENDER_DEPLOYMENT.md](RENDER_DEPLOYMENT.md) troubleshooting section
- Open an issue on GitHub

---

**Save this file for quick reference during deployment! 📌**
