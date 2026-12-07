# ProctorPulse - Render Deployment Guide

This guide walks you through deploying ProctorPulse on Render with a shareable URL.

## Prerequisites
- A GitHub account
- A Render account (free tier works - sign up at https://render.com)

## Step-by-Step Deployment Instructions

### Step 1: Push Your Code to GitHub

1. Open PowerShell in the project directory
2. Initialize git and push to your repository:

```powershell
cd "g:\Workspace\Projects\FPL"
git init
git add .
git commit -m "Initial commit - ProctorPulse for Render deployment"
git remote add origin https://github.com/gunjankolhe/Anti-Cheat-Software.git
git branch -M main
git push -u origin main --force
```

### Step 2: Create PostgreSQL Database on Render

1. Go to https://dashboard.render.com
2. Click **"New +"** button → Select **"PostgreSQL"**
3. Configure:
   - **Name**: `proctorpulse-db`
   - **Database**: `proctorpulse`
   - **User**: `proctorpulse`
   - **Region**: Choose closest to you (e.g., Oregon)
   - **Plan**: **Free**
4. Click **"Create Database"**
5. Wait for the database to be created (~2-3 minutes)
6. Once ready, click on the database and find the **"Internal Database URL"** - keep this tab open

### Step 3: Create Web Service on Render

1. Go back to Render Dashboard
2. Click **"New +"** button → Select **"Web Service"**
3. Click **"Build and deploy from a Git repository"**
4. Connect your GitHub account if not already connected
5. Select the **`Anti-Cheat-Software`** repository
6. Configure the service:

   **Basic Settings:**
   - **Name**: `proctorpulse` (or your preferred name)
   - **Region**: Same as your database (e.g., Oregon)
   - **Branch**: `main`
   - **Root Directory**: Leave empty
   - **Runtime**: **Python 3**
   - **Build Command**: 
     ```bash
     chmod +x build.sh && ./build.sh
     ```
   - **Start Command**: 
     ```bash
     python server.py
     ```
   - **Plan**: **Free**

   **Environment Variables** (click "Advanced" → "Add Environment Variable"):
   
   Add these one by one:
   
   | Key | Value |
   |-----|-------|
   | `PORT` | `10000` |
   | `PYTHON_VERSION` | `3.11.0` |
   | `NODE_VERSION` | `20.11.0` |
   | `INSTRUCTOR_PIN` | `your_secure_pin` (e.g., `9876` - change this!) |
   | `DATABASE_URL` | Paste the **Internal Database URL** from Step 2 |

7. Click **"Create Web Service"**

### Step 4: Wait for Deployment

1. Render will start building your application
2. This takes 5-10 minutes (installing Node, Python, building React app)
3. Watch the logs in real-time - you'll see:
   - Installing Python dependencies
   - Installing Node.js dependencies
   - Building React frontend
   - Starting the server
4. When you see `==> Build successful!` and then `==> Your service is live`, you're ready!

### Step 5: Get Your Shareable URL

1. At the top of your service page, you'll see your URL:
   - Format: `https://proctorpulse.onrender.com` (or your chosen name)
2. **This is your shareable URL!**

### Step 6: Access Your Application

**For Instructors:**
- URL: `https://your-app-name.onrender.com/#instructor`
- Default PIN: Whatever you set in `INSTRUCTOR_PIN` (e.g., `9876`)

**For Students:**
- URL: `https://your-app-name.onrender.com/`
- Join Code: `DEMO26` (sample quiz)

### Step 7: Test the Deployment

1. Open instructor console: `https://your-app-name.onrender.com/#instructor`
2. Enter your PIN
3. Create a new quiz or use the demo quiz
4. Share the student URL with anyone

## Important Notes

### Free Tier Limitations
- **Cold starts**: Free tier services spin down after 15 minutes of inactivity
- **First load**: May take 30-60 seconds to wake up
- **Database**: 90-day expiration on free tier (you'll need to recreate)
- **Build minutes**: 500 minutes/month on free tier

### Upgrading for Production
If you need better performance:
1. Upgrade to **Starter** plan ($7/month per service)
2. This eliminates cold starts
3. Database becomes persistent

### Troubleshooting

**Build fails with Node.js errors:**
- Check the logs for the specific error
- Render might need Node.js 18 instead of 20
- Change `NODE_VERSION` to `18.19.0`

**Database connection errors:**
- Verify `DATABASE_URL` is correctly copied
- Ensure database is fully provisioned (green status)
- Check database URL includes `?sslmode=require` at the end

**Application loads but shows errors:**
- Check the application logs (Logs tab in Render)
- Verify all environment variables are set
- Try redeploying (Manual Deploy → "Clear build cache & deploy")

**Port binding errors:**
- Ensure `PORT` is set to `10000`
- Verify `server.py` uses `os.environ.get("PORT")`

## Security Recommendations

1. **Change INSTRUCTOR_PIN** from default value
2. **Don't commit** `.env` files with real credentials
3. **Use strong passwords** for database
4. **Enable two-factor authentication** on Render account

## Monitoring

- **Logs**: Check real-time logs in Render dashboard
- **Metrics**: View CPU, memory usage in Metrics tab
- **Alerts**: Set up email alerts for service downtime

## Updating Your Application

Whenever you push to GitHub `main` branch:
1. Render automatically detects the change
2. Triggers a new build and deployment
3. Takes 5-10 minutes
4. URL remains the same

## Need Help?

- Render Docs: https://render.com/docs
- Render Community: https://community.render.com
- Project Issues: https://github.com/gunjankolhe/Anti-Cheat-Software/issues

---

**Your deployment checklist:**
- [ ] Code pushed to GitHub
- [ ] PostgreSQL database created on Render
- [ ] Web service created and configured
- [ ] Environment variables set (especially DATABASE_URL)
- [ ] Build completed successfully
- [ ] Service is live (green status)
- [ ] Instructor console accessible
- [ ] Student portal accessible
- [ ] Shareable URL works
- [ ] Demo quiz loads correctly

**Once complete, your shareable URL will be:**
`https://[your-service-name].onrender.com`

Share this URL with anyone - they can access the student portal, and you can manage quizzes via the instructor console at `/#instructor`!
