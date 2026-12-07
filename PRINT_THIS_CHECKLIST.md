# ✅ DEPLOYMENT CHECKLIST - Print & Check Off

**ProctorPulse → Render Deployment**

---

## 📋 PRE-DEPLOYMENT

- [ ] Project folder: `g:\Workspace\Projects\FPL`
- [ ] Node.js installed (check: `node --version`)
- [ ] Python installed (check: `python --version`)
- [ ] Git installed (check: `git --version`)
- [ ] GitHub account ready
- [ ] Render account created (https://render.com)
- [ ] Email verified on Render

---

## 1️⃣ PUSH TO GITHUB

### Commands to Run:
```powershell
cd "g:\Workspace\Projects\FPL"
git init
git add .
git commit -m "Deploy ProctorPulse to Render"
git remote add origin https://github.com/gunjankolhe/Anti-Cheat-Software.git
git branch -M main
git push -u origin main --force
```

### Verify:
- [ ] No errors in PowerShell
- [ ] Saw "Branch 'main' set up to track..."
- [ ] GitHub shows files at: https://github.com/gunjankolhe/Anti-Cheat-Software
- [ ] Can see `server.py`, `package.json`, `build.sh`, etc.

**✅ STEP 1 COMPLETE**

---

## 2️⃣ CREATE POSTGRESQL DATABASE

### Go To:
https://dashboard.render.com

### Actions:
- [ ] Clicked "New +" button
- [ ] Selected "PostgreSQL"

### Configuration:
- [ ] Name: `proctorpulse-db`
- [ ] Database: `proctorpulse` (default)
- [ ] User: `proctorpulse` (default)
- [ ] Region: `Oregon` (or closest)
- [ ] Plan: **Free** ✅
- [ ] Clicked "Create Database"

### Wait & Verify:
- [ ] Status changed to "Available" (green)
- [ ] Database page loaded successfully
- [ ] Found "Internal Database URL" section

### Copy Database URL:
- [ ] Clicked copy icon 📋 next to "Internal Database URL"
- [ ] URL format: `postgresql://proctorpulse:XXX@dpg-XXX/proctorpulse?sslmode=require`
- [ ] **Pasted URL somewhere safe** (need for Step 3)

**✅ STEP 2 COMPLETE**

---

## 3️⃣ CREATE WEB SERVICE

### Go To:
https://dashboard.render.com

### Actions:
- [ ] Clicked "New +" button
- [ ] Selected "Web Service"
- [ ] Clicked "Build and deploy from a Git repository"
- [ ] Clicked "Next"

### Connect GitHub:
- [ ] Connected GitHub account (if first time)
- [ ] Found "Anti-Cheat-Software" in repo list
- [ ] Clicked "Connect" next to repo

### Basic Configuration:
| Field | Value | Done? |
|-------|-------|-------|
| Name | `proctorpulse` | [ ] |
| Region | `Oregon` | [ ] |
| Branch | `main` | [ ] |
| Root Directory | (blank) | [ ] |
| Runtime | **Python 3** | [ ] |
| Build Command | `chmod +x build.sh && ./build.sh` | [ ] |
| Start Command | `python server.py` | [ ] |
| Plan | **Free** | [ ] |

### Environment Variables:
- [ ] Clicked "Advanced"
- [ ] Found "Environment Variables" section
- [ ] Clicked "Add Environment Variable"

**Variable 1:**
- [ ] Key: `PORT`
- [ ] Value: `10000`

**Variable 2:**
- [ ] Key: `PYTHON_VERSION`
- [ ] Value: `3.11.0`

**Variable 3:**
- [ ] Key: `NODE_VERSION`
- [ ] Value: `20.11.0`

**Variable 4:**
- [ ] Key: `INSTRUCTOR_PIN`
- [ ] Value: `9876` ⚠️ (Change to your own!)
- [ ] **Changed from default:** ___________

**Variable 5:**
- [ ] Key: `DATABASE_URL`
- [ ] Value: **[PASTED DATABASE URL FROM STEP 2]**
- [ ] Verified it ends with `?sslmode=require`

### Final Action:
- [ ] Scrolled to bottom
- [ ] Clicked "Create Web Service" (green button)
- [ ] Taken to service page with logs

**✅ STEP 3 COMPLETE**

---

## 4️⃣ WAIT FOR BUILD

### Watch Logs:
- [ ] Logs started appearing
- [ ] Saw "Cloning from GitHub..."
- [ ] Saw "Installing Python dependencies..."
- [ ] Saw "Installing Node.js dependencies..."
- [ ] Saw "Building React frontend..."
- [ ] Saw "Build successful 🎉"
- [ ] Saw "Your service is live 🎉"

### Verify Status:
- [ ] Green dot next to service name
- [ ] Status shows "Live"
- [ ] No red errors in logs

### Note Your URL:
**Service URL:** https://________________________.onrender.com

**✅ STEP 4 COMPLETE** (Time: ~5-10 minutes)

---

## 5️⃣ TEST INSTRUCTOR CONSOLE

### Access:
**URL:** https://________________________.onrender.com/#instructor

- [ ] URL loads (may take 30-60s first time)
- [ ] PIN entry screen appears
- [ ] Entered PIN: ___________
- [ ] Dashboard loaded successfully

### Test Features:
- [ ] "Create Quiz" button visible
- [ ] "Demo Quiz" (DEMO26) listed
- [ ] Can click "View" on demo quiz
- [ ] Live monitoring works
- [ ] No console errors (press F12 to check)

**✅ INSTRUCTOR CONSOLE WORKS**

---

## 6️⃣ TEST STUDENT PORTAL

### Access:
**URL:** https://________________________.onrender.com/

- [ ] Portal loads
- [ ] "Join Quiz" interface appears
- [ ] Join code input visible

### Test Demo Quiz:
- [ ] Entered join code: `DEMO26`
- [ ] Clicked "Join Quiz"
- [ ] Profile creation screen appears
- [ ] Entered test name and email
- [ ] Quiz loaded successfully
- [ ] Questions display correctly
- [ ] Timer is counting down

### Test Anti-Cheat:
- [ ] Switched to another tab → Got warning
- [ ] Tried to copy text → Detected
- [ ] Violation logged (check instructor dashboard)

**✅ STUDENT PORTAL WORKS**

---

## 7️⃣ TEST ON MOBILE

### Mobile Access:
**URL:** https://________________________.onrender.com/

- [ ] Opened on iPhone/Android
- [ ] Page is responsive (fits screen)
- [ ] Can tap buttons easily
- [ ] Can join quiz with code
- [ ] Quiz displays properly
- [ ] Can answer questions
- [ ] Touch scrolling works

**✅ MOBILE WORKS**

---

## 8️⃣ FINAL VERIFICATION

### URLs Work:
- [ ] Student Portal: https://[name].onrender.com/
- [ ] Instructor Console: https://[name].onrender.com/#instructor
- [ ] Both accessible from incognito/private window

### Functionality:
- [ ] Can create new quiz as instructor
- [ ] Can join quiz as student
- [ ] Anti-cheat monitoring active
- [ ] Violations logged correctly
- [ ] Quiz submission works
- [ ] Results display after submission

### Performance:
- [ ] First load completed (may be slow)
- [ ] Subsequent loads are fast
- [ ] No critical errors in logs

### Security:
- [ ] Changed INSTRUCTOR_PIN from default
- [ ] DATABASE_URL not visible in frontend
- [ ] HTTPS padlock visible in browser

**✅ ALL TESTS PASSED**

---

## 9️⃣ DOCUMENT & SHARE

### Save Information:
- [ ] Service URL: https://________________________
- [ ] Instructor PIN: ___________
- [ ] Database name: proctorpulse-db
- [ ] Render dashboard: https://dashboard.render.com
- [ ] GitHub repo: https://github.com/gunjankolhe/Anti-Cheat-Software

### Share:
- [ ] **Student URL** ready to share: ______________________________
- [ ] **Instructor URL** documented privately
- [ ] Tested URL with someone else

### Monitor:
- [ ] Bookmarked Render dashboard
- [ ] Enabled email notifications (Settings → Notifications)
- [ ] Know how to check logs (Service → Logs tab)

**✅ DOCUMENTED & READY TO SHARE**

---

## 🎉 DEPLOYMENT COMPLETE!

```
╔═══════════════════════════════════════════════════════════╗
║                                                           ║
║          🎉  CONGRATULATIONS! 🎉                         ║
║                                                           ║
║   Your ProctorPulse application is LIVE!                 ║
║                                                           ║
║   Student Portal:                                         ║
║   https://[your-name].onrender.com/                      ║
║                                                           ║
║   Instructor Console:                                     ║
║   https://[your-name].onrender.com/#instructor           ║
║                                                           ║
║   Share with anyone! No setup required on their end!     ║
║                                                           ║
╚═══════════════════════════════════════════════════════════╝
```

---

## 📌 POST-DEPLOYMENT NOTES

### Free Tier Reminders:
- [ ] Service sleeps after 15 min inactivity
- [ ] First load after sleep takes 30-60 seconds
- [ ] Database expires in 90 days (recreate or upgrade)
- [ ] 500 build minutes/month limit

### To Update Application:
```powershell
git add .
git commit -m "Your changes"
git push origin main
# Render auto-deploys in 5-10 minutes
```

### If Issues Occur:
- [ ] Check Render logs: Dashboard → Service → Logs
- [ ] Try "Clear build cache & deploy"
- [ ] Review RENDER_DEPLOYMENT.md troubleshooting
- [ ] Check environment variables are correct

---

## 🎯 SUCCESS METRICS

| Metric | Target | Actual |
|--------|--------|--------|
| Build time | < 10 min | _____ min |
| First load | < 60 sec | _____ sec |
| Subsequent loads | < 3 sec | _____ sec |
| Total deployment time | < 20 min | _____ min |

---

## 💡 UPGRADE PATH (Optional)

### When to Upgrade:
- [ ] Need faster response (no cold starts)
- [ ] Need persistent database (> 90 days)
- [ ] Need better performance
- [ ] Planning production use

### Upgrade To:
- **Web Service:** Starter ($7/month) → No cold starts
- **Database:** Standard ($7/month) → Persistent storage

---

## 📞 SUPPORT CONTACTS

**Render Support:**
- Dashboard: https://dashboard.render.com
- Docs: https://render.com/docs
- Community: https://community.render.com
- Status: https://status.render.com

**Project Documentation:**
- START_HERE.md
- QUICK_START_RENDER.md
- STEP_BY_STEP_DEPLOY.md
- RENDER_DEPLOYMENT.md
- COMMANDS_REFERENCE.md

---

## ✅ FINAL CHECKLIST

- [ ] All 9 sections completed above
- [ ] Application accessible via URL
- [ ] Tested on desktop and mobile
- [ ] Changed default INSTRUCTOR_PIN
- [ ] Documented all important information
- [ ] Shared URL with users
- [ ] Bookmarked Render dashboard
- [ ] Know how to update (git push)
- [ ] Know how to check logs
- [ ] Ready for production use!

---

**🎓 You're a deployment expert now! Great job! 🎉**

**Date Completed:** _____ / _____ / _________

**Time Taken:** _______ minutes

**Deployed By:** _____________________

**Notes:**
_____________________________________________________________
_____________________________________________________________
_____________________________________________________________

---

**Keep this checklist for future reference or for deploying other projects!**
