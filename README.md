# 🎓 ProctorPulse - Anti-Cheat Quiz Platform

ProctorPulse is a mobile-first quiz and live proctoring platform with real-time anti-cheat monitoring. Built with React, TypeScript, Python, and PostgreSQL.

**Live Demo:** [Deploy your own in 5 minutes! →](#-quick-deployment-to-render)

## ✨ Features

### For Students
- 📱 Mobile-first responsive design
- ⚡ Real-time quiz taking with auto-save
- 🎯 Instant results and feedback
- 🔒 Device-bound sessions (no switching devices)

### For Instructors  
- 📊 Live monitoring dashboard
- 🚨 Anti-cheat violation tracking (tab switching, copy/paste, shortcuts)
- 📈 Analytics and exports (CSV, ZIP)
- 🎨 QR code generation for easy joining
- 📝 Bulk question import (CSV, XML)

### Anti-Cheat Monitoring
- **Tab/Window Switching** - Detects when students leave the quiz
- **Clipboard Monitoring** - Catches copy/paste attempts
- **Keyboard Shortcuts** - Blocks suspicious key combinations
- **Fullscreen Exit** - Alerts when students exit fullscreen
- **Window Resize** - Detects suspicious window changes
- **Auto-Lock** - Locks quiz after violation threshold

## 🚀 Quick Deployment to Render

Get your shareable URL in 5 minutes! **[→ See QUICK_START_RENDER.md](QUICK_START_RENDER.md)**

### Prerequisites
- GitHub account
- Render account (free tier: https://render.com)

### Super Quick Steps
1. **Push to GitHub:** `git push origin main`
2. **Create PostgreSQL DB** on Render (free tier)
3. **Create Web Service** on Render, connect GitHub repo
4. **Set environment variables** (DATABASE_URL, INSTRUCTOR_PIN, etc.)
5. **Deploy!** Get your URL: `https://your-app.onrender.com`

**Detailed guide:** [RENDER_DEPLOYMENT.md](RENDER_DEPLOYMENT.md)

## 💻 Local Development

Requirements: Node.js 20+ and Python 3.10+

### Quick Start
```bash
# 1. Install dependencies
npm install
pip install -r requirements.txt

# 2. Build frontend
npm run build

# 3. Start server
python server.py
```

### Access Points
- **Instructor Console:** http://127.0.0.1:8000/#instructor (PIN: `1234`)
- **Student Portal:** http://127.0.0.1:8000/
- **Demo Quiz:** Join code `DEMO26`
- **LAN Access:** Use your computer's IP for phone testing

### Development Mode
Run frontend dev server and Python backend simultaneously:
```bash
# Terminal 1 - Frontend (with hot reload)
npm run dev

# Terminal 2 - Backend
python server.py
```
Frontend runs at `http://127.0.0.1:5173` and proxies API to port 8000.

## 🗄️ Database Setup

### SQLite (Default - Local)
No setup needed! Uses `quiz_platform.db` automatically.

### PostgreSQL (Production)
1. Set `DATABASE_URL` environment variable:
   ```bash
   DATABASE_URL=postgresql://user:pass@host/db?sslmode=require
   ```
2. Start the server - schema auto-creates!

### Migrate SQLite → PostgreSQL
```bash
# Set DATABASE_URL first, then:
python migrate_sqlite_to_postgres.py
```

## 🛠️ Tech Stack

**Frontend:**
- React 19 + TypeScript
- Vite (build tool)
- Tailwind CSS (styling)
- Framer Motion (animations)
- Lucide React (icons)

**Backend:**
- Python 3.11+ (HTTP server)
- SQLite / PostgreSQL (database)
- psycopg2-binary (PostgreSQL driver)

**Deployment:**
- Render (web service + database)
- Vercel-compatible (alternative)

## 📁 Project Structure

```
ProctorPulse/
├── backend/           # Python HTTP handler & business logic
│   ├── app.py        # Core request handler
│   └── db.py         # Database layer (SQLite/PostgreSQL)
├── src/              # React TypeScript source
├── dist/             # Production build output
├── api/              # Vercel serverless entry point
├── server.py         # Local development server
├── build.sh          # Render build script
├── requirements.txt  # Python dependencies
├── package.json      # Node.js dependencies
└── render.yaml       # Render deployment config
```

## 🌐 Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | `8000` |
| `DATABASE_URL` | PostgreSQL connection string | SQLite (`quiz_platform.db`) |
| `INSTRUCTOR_PIN` | Instructor console password | `1234` |
| `PYTHON_VERSION` | Python version (Render) | `3.11.0` |
| `NODE_VERSION` | Node.js version (Render) | `20.11.0` |

**Security:** Never commit `.env` files! Use `.env.example` as template.

## 🔒 Security Best Practices

1. **Change default INSTRUCTOR_PIN** before deployment
2. **Use strong DATABASE_URL** passwords
3. **Enable 2FA** on hosting accounts
4. **Review environment variables** before going live
5. **Don't commit secrets** to Git

## 📊 Deployment Options

| Platform | Setup Time | Cost | Auto-Deploy |
|----------|------------|------|-------------|
| **Render** | 5 min | Free tier | ✅ Yes |
| Vercel | 3 min | Free tier | ✅ Yes |
| Railway | 5 min | Trial $5 | ✅ Yes |
| Heroku | 10 min | Paid | ✅ Yes |

**Recommended:** Render (best free tier, PostgreSQL included)

## 🐛 Troubleshooting

### Build Fails
- Check Node.js version (try 18 if 20 fails)
- Verify Python version (3.11+ required)
- Clear build cache and redeploy

### Database Connection Errors
- Use **Internal Database URL** on Render
- Ensure URL ends with `?sslmode=require`
- Wait for database to fully provision

### Cold Start Delays (Free Tier)
- First load takes 30-60s after inactivity
- Upgrade to paid tier to eliminate

### Port Binding Issues
- Ensure `PORT` env var is set correctly
- Check `server.py` reads `os.environ.get("PORT")`

## 📚 Documentation

- [Quick Start - Render Deployment](QUICK_START_RENDER.md)
- [Detailed Deployment Guide](RENDER_DEPLOYMENT.md)
- [Project Checklist](PROJECT_CHECKLIST.md)
- [How To Start](How%20To%20Start.docx)

## 🤝 Contributing

1. Fork the repository
2. Create feature branch (`git checkout -b feature/amazing`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing`)
5. Open Pull Request

## 📄 License

This project is licensed under the MIT License - see [LICENSE](LICENSE) file.

## 🙏 Acknowledgments

- Built with modern web technologies
- Inspired by real-world proctoring needs
- Designed for educators and students

## 📞 Support

- **Issues:** [GitHub Issues](https://github.com/gunjankolhe/Anti-Cheat-Software/issues)
- **Discussions:** [GitHub Discussions](https://github.com/gunjankolhe/Anti-Cheat-Software/discussions)

---

**Made with ❤️ for educators who care about academic integrity**

🚀 **[Deploy Now →](QUICK_START_RENDER.md)** | 📖 **[Full Guide →](RENDER_DEPLOYMENT.md)**
