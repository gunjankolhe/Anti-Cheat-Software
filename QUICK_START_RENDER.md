# 🚀 Quick Start - Deploy ProctorPulse to Render

## 5-Minute Deployment (Exact Steps)

### Step 1️⃣: Push to GitHub (2 minutes)

```powershell
# Run these commands in PowerShell from the project directory
cd "g:\Workspace\Projects\FPL"

# Initialize and push
git init
git add .
git commit -m "Deploy ProctorPulse to Render"
git remote add origin https://github.com/gunjankolhe/Anti-Cheat-Software.git
git branch -M main
git push -u origin main --force
```

### Step 2️⃣: Create Database on Render (1 minute)

1. Go to: https://dashboard.render.com (sign up if needed)
2. Click **"New +"** → **"PostgreSQL"**
3. Fill in:
   - Name: `proctorpulse-db`
   - Region: `Oregon` (or closest to you)
   - Plan: `Free`
4. Click **"Create Database"**
5. **COPY the "Internal Database URL"** (you'll need it in Step 3)

### Step 3️⃣: Create Web Service (2 minutes)

1. Click **"New +"** → **"Web Service"**
2. Connect GitHub and select `Anti-Cheat-Software` repo
3. Fill in these EXACT values:

**Service Settings:**
```
Name: proctorpulse
Region: Oregon (same as database)
Branch: main
Runtime: Python 3
```

**Build & Start:**
```
Build Command: chmod +x build.sh && ./build.sh
Start Command: python server.py
```

**Environment Variables** (click "Add Environment Variable" for each):
```
PORT = 10000
PYTHON_VERSION = 3.11.0
NODE_VERSION = 20.11.0
INSTRUCTOR_PIN = 9876
DATABASE_URL = [paste the Internal Database URL from Step 2]
```

4. Click **"Create Web Service"**

### Step 4️⃣: Wait & Access (5-10 minutes)

- Watch the build logs
- When you see "Your service is live 🎉"
- Your URL: `https://proctorpulse.onrender.com` (or your chosen name)

---

## 🎯 Access Points

**Instructor Console:**
```
https://your-app-name.onrender.com/#instructor
PIN: 9876 (or whatever you set)
```

**Student Portal:**
```
https://your-app-name.onrender.com/
Demo Join Code: DEMO26
```

---

## ⚠️ Important Notes

1. **First load takes 30-60 seconds** (free tier cold start)
2. **Service sleeps after 15 min of inactivity** (free tier)
3. **Database expires in 90 days** (free tier)
4. **Change INSTRUCTOR_PIN** before sharing!

---

## 🔥 Troubleshooting

**Build fails?**
- Check you pushed latest code to GitHub
- Verify `build.sh` has execute permissions
- Try Node 18: Change `NODE_VERSION` to `18.19.0`

**Can't connect to database?**
- Copy the **Internal Database URL** (not External)
- Make sure it ends with `?sslmode=require`
- Database must be fully provisioned (green indicator)

**Service won't start?**
- Check logs for specific error
- Verify `PORT` is `10000`
- Try "Clear build cache & deploy"

---

## 🎉 You're Done!

Share your URL: `https://proctorpulse.onrender.com`

Anyone can access it - no setup required!
