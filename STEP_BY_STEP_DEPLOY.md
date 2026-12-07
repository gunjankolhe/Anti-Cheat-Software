# 🎯 Step-by-Step Deployment Guide (5 Minutes)

**Goal:** Get your ProctorPulse application live with a shareable URL

**What you'll get:** `https://your-app-name.onrender.com` - a live, working quiz platform

---

## 📋 Before You Start

**You need:**
1. This project folder open
2. PowerShell/Terminal access
3. A GitHub account
4. 5 minutes of your time

**You'll create (free):**
- Render account (https://render.com)
- PostgreSQL database (free tier)
- Web service (free tier)

---

## 🚀 Part 1: Push Code to GitHub (2 minutes)

### Step 1: Open PowerShell in Your Project Folder

```powershell
cd "g:\Workspace\Projects\FPL"
```

### Step 2: Initialize Git Repository

```powershell
git init
```

**Expected output:** `Initialized empty Git repository in g:/Workspace/Projects/FPL/.git/`

### Step 3: Stage All Files

```powershell
git add .
```

**What this does:** Prepares all your files for commit (except those in .gitignore)

### Step 4: Create Initial Commit

```powershell
git commit -m "Initial commit - ProctorPulse for Render deployment"
```

**Expected output:** List of files committed

### Step 5: Link to Your GitHub Repository

```powershell
git remote add origin https://github.com/gunjankolhe/Anti-Cheat-Software.git
```

### Step 6: Push to GitHub

```powershell
git branch -M main
git push -u origin main --force
```

**Expected output:** 
```
Enumerating objects: XX, done.
Counting objects: 100% (XX/XX), done.
...
To https://github.com/gunjankolhe/Anti-Cheat-Software.git
 * [new branch]      main -> main
```

### ✅ Verify on GitHub

1. Go to: https://github.com/gunjankolhe/Anti-Cheat-Software
2. You should see all your files (README.md, package.json, server.py, etc.)
3. **If you see files** → Success! Continue to Part 2

---

## 🗄️ Part 2: Create Database on Render (1 minute)

### Step 1: Sign Up for Render

1. Go to: https://render.com
2. Click **"Get Started for Free"**
3. Sign up with GitHub (easiest option)
4. Verify your email
5. You'll land on: https://dashboard.render.com

### Step 2: Create PostgreSQL Database

1. Click the blue **"New +"** button (top right)
2. Select **"PostgreSQL"** from the dropdown

### Step 3: Configure Database

Fill in EXACTLY:

| Field | Value | Notes |
|-------|-------|-------|
| **Name** | `proctorpulse-db` | (or your preference) |
| **Database** | `proctorpulse` | Leave default |
| **User** | `proctorpulse` | Leave default |
| **Region** | `Oregon` | Choose closest to you |
| **PostgreSQL Version** | `16` | Latest version |
| **Datadog API Key** | Leave empty | Optional |
| **Plan** | **Free** | Select the FREE option |

### Step 4: Create Database

1. Click green **"Create Database"** button at bottom
2. Wait 1-2 minutes while it provisions
3. Watch for status to change to green **"Available"**

### Step 5: Copy Database URL

**IMPORTANT:** You need the **Internal Database URL**

1. On the database page, scroll down to **"Connections"**
2. Find section labeled **"Internal Database URL"**
3. Click the **copy icon** (📋) next to the URL
4. The URL looks like:
   ```
   postgresql://proctorpulse:LONG_PASSWORD@dpg-xxxxx-a/proctorpulse?sslmode=require
   ```
5. **Keep this copied** - you'll paste it in Part 3!

### ✅ Database Created!

Your database is now ready. Status should show green **"Available"**.

---

## 🌐 Part 3: Create Web Service (2 minutes)

### Step 1: Create New Web Service

1. Go back to dashboard: https://dashboard.render.com
2. Click **"New +"** button again
3. Select **"Web Service"**

### Step 2: Connect GitHub Repository

1. Click **"Build and deploy from a Git repository"**
2. Click **"Next"**
3. If first time:
   - Click **"Connect GitHub"**
   - Authorize Render to access your repos
   - Select **"All repositories"** or just `Anti-Cheat-Software`
4. Find and click on **"Anti-Cheat-Software"** in the list
5. Click **"Connect"**

### Step 3: Configure Service - Basic Settings

Fill in these fields:

| Field | Value |
|-------|-------|
| **Name** | `proctorpulse` (or your preferred name) |
| **Region** | `Oregon` (same as your database) |
| **Branch** | `main` |
| **Root Directory** | Leave blank |
| **Runtime** | **Python 3** |
| **Build Command** | `chmod +x build.sh && ./build.sh` |
| **Start Command** | `python server.py` |
| **Plan** | **Free** |

### Step 4: Advanced Settings - Environment Variables

1. Scroll down and click **"Advanced"** to expand
2. Find **"Environment Variables"** section
3. Click **"Add Environment Variable"** and add each of these:

**Variable 1:**
```
Key: PORT
Value: 10000
```

**Variable 2:**
```
Key: PYTHON_VERSION
Value: 3.11.0
```

**Variable 3:**
```
Key: NODE_VERSION
Value: 20.11.0
```

**Variable 4:**
```
Key: INSTRUCTOR_PIN
Value: 9876
```
⚠️ **IMPORTANT:** Change `9876` to your own secure PIN!

**Variable 5:**
```
Key: DATABASE_URL
Value: [PASTE THE DATABASE URL YOU COPIED IN PART 2]
```
📋 **Paste the Internal Database URL here!**

### Step 5: Create Web Service

1. Scroll to bottom
2. Click green **"Create Web Service"** button
3. You'll be taken to the service logs page

---

## ⏳ Part 4: Wait for Deployment (5-8 minutes)

### What's Happening

Render is now:
1. ✅ Cloning your GitHub repository
2. ✅ Installing Python 3.11
3. ✅ Installing Node.js 20
4. ✅ Installing Python dependencies (`psycopg2-binary`, `gunicorn`)
5. ✅ Installing Node.js dependencies (React, Vite, etc.)
6. ✅ Building your React frontend (`npm run build`)
7. ✅ Starting Python server (`python server.py`)

### Watch the Logs

You'll see output like:
```
==> Cloning from https://github.com/gunjankolhe/Anti-Cheat-Software...
==> Downloading cache...
==> Installing Python dependencies...
==> Installing Node.js dependencies...
==> Building React frontend...
==> Starting Python server...
==> Build successful 🎉
==> Your service is live 🎉
```

### Success Indicators

**When you see:**
- ✅ `Build successful 🎉`
- ✅ `Your service is live 🎉`
- ✅ Green dot next to service name
- ✅ Status: **Live**

**You're ready!**

---

## 🎉 Part 5: Access Your Application

### Get Your URL

At the top of the service page, you'll see:

```
https://proctorpulse.onrender.com
```
(or whatever name you chose)

### Access Points

**1. Instructor Console:**
```
https://your-app-name.onrender.com/#instructor
```

**What to do:**
- Open this URL
- Enter your `INSTRUCTOR_PIN` (the one you set - e.g., `9876`)
- You'll see the instructor dashboard
- Try creating a quiz!

**2. Student Portal:**
```
https://your-app-name.onrender.com/
```

**What to do:**
- Open this URL
- Enter join code: `DEMO26` (sample quiz)
- Try taking the quiz
- Try switching tabs - see the anti-cheat in action!

### Test from Your Phone

1. Open the same URL on your phone: `https://your-app-name.onrender.com/`
2. It's mobile-responsive!
3. Try joining a quiz

---

## 📱 Share Your Application

**Your shareable URL:**
```
https://your-app-name.onrender.com
```

**Share with:**
- Students (for quiz portal)
- Colleagues (for testing)
- Anyone with the link!

**To share instructor access:**
- URL: `https://your-app-name.onrender.com/#instructor`
- PIN: `[YOUR_INSTRUCTOR_PIN]`

---

## ⚠️ Important: First Load Delay

**Free tier behavior:**
- After 15 minutes of inactivity, service "sleeps"
- First load takes 30-60 seconds to "wake up"
- Subsequent loads are instant
- This is normal for free tier!

**To eliminate cold starts:** Upgrade to Starter plan ($7/month)

---

## 🐛 Troubleshooting Common Issues

### Issue 1: Build Fails with Node.js Error

**Symptoms:** Build logs show Node.js errors during `npm install`

**Fix:**
1. Go to service **Settings**
2. Find `NODE_VERSION` environment variable
3. Change value from `20.11.0` to `18.19.0`
4. Click **"Save Changes"**
5. Render will automatically redeploy

### Issue 2: "Database Connection Failed"

**Symptoms:** Service starts but logs show database errors

**Fix:**
1. Go to service **Environment** tab
2. Check `DATABASE_URL` value
3. Make sure it's the **Internal Database URL** (not External)
4. Verify it ends with `?sslmode=require`
5. If wrong, update it and save (auto-redeploys)

### Issue 3: "Port Already in Use"

**Symptoms:** Service fails to start with port error

**Fix:**
1. Check `PORT` environment variable is set to `10000`
2. Never use port `8000` (reserved)
3. Save changes and redeploy

### Issue 4: Build Succeeds but Service Won't Start

**Fix:**
1. Check the logs for specific error message
2. Common causes:
   - Missing environment variables
   - Wrong `DATABASE_URL`
   - Python version mismatch
3. Try **"Manual Deploy"** → **"Clear build cache & deploy"**

### Issue 5: "This site can't be reached"

**Symptoms:** URL doesn't load at all

**Fix:**
1. Check service status - should be green **"Live"**
2. If status is red, check logs for errors
3. If status is yellow/deploying, wait for it to finish
4. Try the URL in incognito mode (clear cache)

---

## 🎓 What You've Accomplished

✅ Deployed a full-stack application to the cloud
✅ Set up PostgreSQL database with SSL
✅ Connected GitHub for auto-deployments
✅ Configured environment variables securely
✅ Got a shareable HTTPS URL
✅ Tested instructor and student portals

**You now have a live anti-cheat quiz platform anyone can access!**

---

## 🚀 Next Steps

**Customize Your Application:**
1. Create your own quizzes (instructor console)
2. Import questions from CSV
3. Test anti-cheat features
4. Share with real users

**Monitor Your Application:**
- **Dashboard:** https://dashboard.render.com
- **Logs:** Service page → Logs tab
- **Metrics:** Service page → Metrics tab

**Update Your Application:**
Whenever you push to GitHub `main` branch:
1. `git add .`
2. `git commit -m "Your changes"`
3. `git push origin main`
4. Render auto-deploys in 5-10 minutes!

---

## 💡 Pro Tips

1. **Bookmark your Render dashboard** for easy access
2. **Save your URL** somewhere safe
3. **Document your INSTRUCTOR_PIN** securely
4. **Enable email notifications** (Settings → Notifications)
5. **Test on different devices** (desktop, tablet, phone)
6. **Share the student URL publicly** - instructor URL privately

---

## 🎉 Congratulations!

You've successfully deployed ProctorPulse to Render!

**Your live application:**
```
https://your-app-name.onrender.com
```

**Need help?** 
- Check [RENDER_DEPLOYMENT.md](RENDER_DEPLOYMENT.md) for detailed docs
- Review [README.md](README.md) for features and usage
- Open an issue on GitHub

**Happy proctoring! 🎓✨**
