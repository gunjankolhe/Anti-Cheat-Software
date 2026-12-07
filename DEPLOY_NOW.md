# 🚀 DEPLOY NOW - Quick Reference Card

**Keep this open while deploying!**

---

## ⚡ STEP 1: Push to GitHub (Copy & Paste)

```powershell
cd "g:\Workspace\Projects\FPL"
git init
git add .
git commit -m "Deploy ProctorPulse to Render"
git remote add origin https://github.com/gunjankolhe/Anti-Cheat-Software.git
git branch -M main
git push -u origin main --force
```

**Expected:** "Branch 'main' set up to track remote branch 'main'"

✅ **Done?** Verify at: https://github.com/gunjankolhe/Anti-Cheat-Software

---

## 🗄️ STEP 2: Create Database on Render

**URL:** https://dashboard.render.com

**Actions:**
1. Click **"New +"** → Select **"PostgreSQL"**
2. Fill in:
   - **Name:** `proctorpulse-db`
   - **Database:** `proctorpulse` (default)
   - **User:** `proctorpulse` (default)
   - **Region:** `Oregon` (or closest)
   - **Plan:** **Free**
3. Click **"Create Database"**
4. Wait for status: **"Available"** (green)

**📋 COPY THIS:**
- Find **"Internal Database URL"** (not External!)
- Click copy icon 📋
- Format: `postgresql://proctorpulse:XXXXX@dpg-xxxxx/proctorpulse?sslmode=require`
- **Keep this for Step 3!**

✅ **Done?** Database shows green "Available" status

---

## 🌐 STEP 3: Create Web Service on Render

**URL:** https://dashboard.render.com

**Actions:**
1. Click **"New +"** → Select **"Web Service"**
2. Click **"Build and deploy from a Git repository"**
3. Connect GitHub → Select **"Anti-Cheat-Software"**
4. Click **"Connect"**

**Configure Service:**

| Field | Value |
|-------|-------|
| **Name** | `proctorpulse` (or your choice) |
| **Region** | `Oregon` (same as database) |
| **Branch** | `main` |
| **Root Directory** | (leave blank) |
| **Runtime** | **Python 3** |
| **Build Command** | `chmod +x build.sh && ./build.sh` |
| **Start Command** | `python server.py` |
| **Plan** | **Free** |

**Add Environment Variables:**

Click **"Advanced"** → **"Add Environment Variable"** (5 times):

```
Key: PORT
Value: 10000
```

```
Key: PYTHON_VERSION
Value: 3.11.0
```

```
Key: NODE_VERSION
Value: 20.11.0
```

```
Key: INSTRUCTOR_PIN
Value: 9876
```
⚠️ **CHANGE THIS to your own PIN!**

```
Key: DATABASE_URL
Value: [PASTE THE DATABASE URL FROM STEP 2]
```
📋 **Paste the Internal Database URL here!**

**Final Action:**
- Click **"Create Web Service"** (green button at bottom)

✅ **Done?** Build logs start appearing

---

## ⏳ STEP 4: Wait for Build (5-10 minutes)

**Watch for these in logs:**

```
==> Cloning from GitHub...
==> Installing Python dependencies...
==> Installing Node.js dependencies...
==> Building React frontend...
==> Build successful 🎉
==> Your service is live 🎉
```

**Success indicators:**
- ✅ Green dot next to service name
- ✅ Status: **"Live"**
- ✅ No error messages in logs

---

## 🎉 STEP 5: Access Your Application

**Your URL:** `https://[your-service-name].onrender.com`

(Find it at the top of service page)

---

## 📱 Test Your Deployment

### Instructor Console
```
URL: https://[your-service-name].onrender.com/#instructor
PIN: [Your INSTRUCTOR_PIN]
```

**Test checklist:**
- [ ] Can access with PIN
- [ ] Dashboard loads
- [ ] Can see "Create Quiz" button
- [ ] Demo quiz (`DEMO26`) is visible

### Student Portal
```
URL: https://[your-service-name].onrender.com/
```

**Test checklist:**
- [ ] Portal loads
- [ ] Can enter join code
- [ ] Enter `DEMO26`
- [ ] Quiz loads correctly
- [ ] Can answer questions
- [ ] Try switching tabs (should detect!)

### Mobile Test
- [ ] Open URL on phone
- [ ] Responsive design works
- [ ] Can join and take quiz

---

## 🐛 Quick Troubleshooting

| Problem | Quick Fix |
|---------|-----------|
| **Build fails** | Try `NODE_VERSION = 18.19.0` |
| **Database error** | Check you used **Internal** URL |
| **Port error** | Verify `PORT = 10000` |
| **Won't start** | Check logs, verify all env vars set |
| **Slow first load** | Normal! Cold start on free tier (30-60s) |

**Still stuck?**
→ Open **RENDER_DEPLOYMENT.md** for detailed troubleshooting

---

## ✅ Success Checklist

- [ ] Code pushed to GitHub
- [ ] Database created and "Available"
- [ ] Web service created
- [ ] All 5 environment variables set
- [ ] Build completed successfully
- [ ] Service status: "Live" (green)
- [ ] Instructor console accessible
- [ ] Student portal accessible
- [ ] Demo quiz works
- [ ] Mobile responsive

---

## 🎯 Your Live URLs

**Public (share with anyone):**
```
https://[your-service-name].onrender.com
```

**Instructor Dashboard:**
```
https://[your-service-name].onrender.com/#instructor
```

**Demo Quiz:**
- Join Code: `DEMO26`

---

## 🔄 To Update Later

Whenever you make changes:
```powershell
git add .
git commit -m "Describe your changes"
git push origin main
```

Render auto-deploys in 5-10 minutes!

---

## 📞 Need Help?

**During deployment:**
- **STEP_BY_STEP_DEPLOY.md** - Detailed walkthrough
- **COMMANDS_REFERENCE.md** - Command cheat sheet

**After deployment:**
- **README.md** - Feature documentation
- **RENDER_DEPLOYMENT.md** - Troubleshooting guide

**Check logs:**
- Render Dashboard → Your Service → Logs tab

---

## 💡 Remember

1. **First load is slow** (free tier cold start - 30-60s)
2. **Change INSTRUCTOR_PIN** before sharing!
3. **Bookmark Render dashboard**
4. **Save your service URL**
5. **Test on mobile** before going live

---

## 🎉 You're Ready!

**Current Step:** Copy commands from Step 1 above

**Next:** Follow Steps 2-3 on Render dashboard

**Result:** Live application in 15 minutes!

**Good luck! 🚀**

---

**Keep this tab open while deploying for quick reference!**
