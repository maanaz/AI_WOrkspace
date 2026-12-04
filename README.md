# AI Workspace

An interactive multi-agent AI engineering company simulator where aspiring AI engineers work as a **Junior AI Engineer** at **NexusAI Labs** alongside six distinct LLM-powered colleagues.

## Architecture Overview

- **Frontend**: React + TypeScript + Vite + Tailwind CSS (hosted on **Cloudflare Pages** free tier)
- **Backend**: Python 3.12 + FastAPI + Supervisor Multi-Agent Orchestrator (hosted on **Render** free tier)
- **Database & Auth**: **Supabase** PostgreSQL + Supabase Auth (JWT) + Row Level Security (RLS)
- **LLM Inference**: **Groq** API (server-side only, model-configurable via environment variables)

## Free-Tier Limitations (₹0 Budget)

1. **Render Free Web Service**: Spins down after ~15 minutes of inactivity; cold starts take 30–50 seconds.
2. **Groq Free Tier**: Rate-limited by RPM/TPM. Per-user daily message quotas and selective agent routing are enforced to prevent exhaustion.
3. **Supabase Free Tier**: 500 MB database, 50,000 monthly active users, pauses after 7 days of zero activity.
4. **Cloudflare Pages Free Tier**: Unlimited bandwidth for static assets, 500 builds/month.

## Local Setup (Phase 1)

1. Copy `.env.example` to `backend/.env` and `frontend/.env.local` and fill in your Supabase & Groq credentials.
2. Run SQL migrations in `supabase/migrations/001_initial_schema.sql` and `supabase/migrations/002_rls_policies.sql` inside your Supabase SQL Editor.
3. Backend:
   ```bash
   cd backend
   python -m venv .venv
   pip install -r requirements.txt
   uvicorn app.main:app --reload --port 8000
   ```
4. Frontend (requires Node.js 20+):
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
