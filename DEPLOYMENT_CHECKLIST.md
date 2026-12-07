# ✅ ProctorPulse Deployment Checklist

## Pre-Deployment (Local)

- [ ] All code is working locally
- [ ] `npm install` completed successfully
- [ ] `npm run build` creates `dist/` folder
- [ ] `python server.py` runs without errors
- [ ] Instructor console accessible at `/#instructor`
- [ ] Student portal accessible at `/`
- [ ] Demo quiz works with join code `DEMO26`

## GitHub Setup

- [ ] Git initialized in project folder
- [ ] All files staged (`git add .`)
- [ ] Initial commit created
- [ ] Remote origin set to GitHub repo
- [ ] Code pushed to `main` branch
- [ ] Verify all files visible on GitHub (except gitignored ones)

## Render Account Setup

- [ ] Render account created (https://render.com)
- [ ] Email verified
- [ ] Dashboard accessible (https://dashboard.render.com)

## Database Creation (Render)

- [ ] New PostgreSQL database created
- [ ] Database name: `proctorpulse-db`
- [ ] Region selected (closest to you)
- [ ] Free plan selected
- [ ] Database status: **Available** (green)
- [ ] **Internal Database URL** copied to clipboard

## Web Service Configuration (Render)

**Basic Settings:**
- [ ] New Web Service created
- [ ] GitHub account connected
- [ ] Repository `Anti-Cheat-Software` selected
- [ ] Service name: `proctorpulse` (or custom)
- [ ] Branch: `main`
- [ ] Runtime: Python 3
- [ ] Region: Same as database
- [ ] Plan: Free

**Build & Deploy Commands:**
- [ ] Build Command: `chmod +x build.sh && ./build.sh`
- [ ] Start Command: `python server.py`

**Environment Variables Added:**
- [ ] `PORT` = `10000`
- [ ] `PYTHON_VERSION` = `3.11.0`
- [ ] `NODE_VERSION` = `20.11.0`
- [ ] `INSTRUCTOR_PIN` = `[YOUR_SECURE_PIN]` ⚠️ Change from default!
- [ ] `DATABASE_URL` = `[INTERNAL_DB_URL_FROM_STEP_ABOVE]`

## Deployment

- [ ] "Create Web Service" button clicked
- [ ] Build started (watch logs)
- [ ] Python dependencies installed
- [ ] Node.js dependencies installed
- [ ] React frontend built successfully
- [ ] Build status: **Success** ✅
- [ ] Service status: **Live** (green)

## Post-Deployment Testing

**Get Your URL:**
- [ ] Service URL noted: `https://[your-service-name].onrender.com`

**Test Instructor Console:**
- [ ] Open `https://[your-url].onrender.com/#instructor`
- [ ] Enter your `INSTRUCTOR_PIN`
- [ ] Dashboard loads successfully
- [ ] Can create new quiz
- [ ] Can see demo quiz (`DEMO26`)

**Test Student Portal:**
- [ ] Open `https://[your-url].onrender.com/`
- [ ] Student interface loads
- [ ] Can enter join code `DEMO26`
- [ ] Can start quiz
- [ ] Anti-cheat features work (try switching tabs)

**Test from Mobile:**
- [ ] Open URL on phone
- [ ] Interface is mobile-responsive
- [ ] Can join quiz
- [ ] Can complete quiz

## Share Your Application

- [ ] Copy shareable URL
- [ ] Test URL in incognito/private window
- [ ] Share with testers/users
- [ ] Document instructor PIN securely
- [ ] Provide instructions to users

## Monitoring & Maintenance

- [ ] Bookmark Render dashboard
- [ ] Enable email notifications (Settings → Notifications)
- [ ] Check logs periodically (Logs tab)
- [ ] Monitor service health (Metrics tab)
- [ ] Note free tier limitations:
  - [ ] Cold starts after 15 min inactivity
  - [ ] Database expires in 90 days (free tier)
  - [ ] 500 build minutes/month limit

## Optional: Upgrade to Paid Tier

If needed for production use:
- [ ] Upgrade web service to Starter ($7/mo)
- [ ] Upgrade database to Standard ($7/mo)
- [ ] Benefits: No cold starts, persistent DB, better performance

## Troubleshooting (If Issues Occur)

**Build Failures:**
- [ ] Check build logs for specific errors
- [ ] Try changing `NODE_VERSION` to `18.19.0`
- [ ] Verify `build.sh` has correct permissions
- [ ] Try "Clear build cache & deploy"

**Database Connection Issues:**
- [ ] Verify `DATABASE_URL` is **Internal** URL (not External)
- [ ] Check URL ends with `?sslmode=require`
- [ ] Ensure database is fully provisioned
- [ ] Restart web service

**Service Won't Start:**
- [ ] Check application logs
- [ ] Verify all environment variables are set
- [ ] Ensure `PORT` is `10000`
- [ ] Check Python/Node versions

**Cold Start Issues:**
- [ ] Expected on free tier (30-60s delay)
- [ ] Upgrade to Starter plan to eliminate
- [ ] Or keep service active with periodic pings

---

## 🎉 Deployment Complete!

**Your Live URLs:**

**Public (Shareable):**
```
https://[your-service-name].onrender.com
```

**Instructor Console:**
```
https://[your-service-name].onrender.com/#instructor
PIN: [YOUR_INSTRUCTOR_PIN]
```

**Student Portal:**
```
https://[your-service-name].onrender.com/
Demo Join Code: DEMO26
```

---

**Share this URL with anyone - no setup required on their end!**

Need help? Check:
- [QUICK_START_RENDER.md](QUICK_START_RENDER.md) - Fast deployment guide
- [RENDER_DEPLOYMENT.md](RENDER_DEPLOYMENT.md) - Detailed instructions
- [README.md](README.md) - Full documentation

**Pro tip:** Bookmark your Render dashboard and service URL for easy access!
