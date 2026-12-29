# BriefReady — Round 2 Working Prototype

> **Turn a vague client request into a clear, agreed brief.**  
> Built by **Team Ukdiche Modak** (VIT Pune • AIDS • 2nd Year) for **HackTheFuture Hackathon (Powered by BuildX)**.

BriefReady sits between a client's rough first message and the start of development — verifying confirmed requirements against the client's exact words, spotting missing critical gaps, suggesting editable optional upgrades, curating real reference websites, asking only necessary plain-language questions, and exporting a **PDF Brief** or a **zero-login Interactive Client Form**.

---

## Features Built in Round 2

- **Auth (Register + Login + Instant Judge Demo)**
  - Real JWT-based **Register / Sign in / Sign out** (`Flask-JWT-Extended` + salted password hashes).
  - One-click **"Open Instant Demo Workspace"** button so judges can explore pre-loaded briefs with zero signup friction.
  - Zero-login shareable Client Form links (`/client/:shareToken`).
- **6-Step AI Scoping Pipeline**
  1. **Privacy Masking** — Automatically masks phone numbers, emails, and card-like numbers *before* sending text to Gemini AI.
  2. **Gemini API Structured JSON Analysis** (`gemini-3.8-flash` via REST, when `GEMINI_API_KEY` is set).
  3. **Anti-Hallucination Quote Verification** — Every `Confirmed` item is checked in Python against the client's raw text; unverified items are demoted to *Unclear* with `"Needs review"`.
  4. **Deterministic Readiness Score (0–100%)** — Computed in code and updates live when clients reply.
  5. **Curated Reference Websites (5–6 → pick up to 3)** — Real verified websites across 6 domains (no dead hallucinated links).
  6. **Zero-Crash Rule Engine Fallback** — Works 100% seamlessly even without an API key or if rate-limited.
- **Exact Freelancer Pricing Rule**
  - By default, **only Advanced / Optional features** display an editable **Extra Amount (₹)** field.
  - Every `Confirmed`, `Unclear`, and `Missing` card stays uncluttered — with a **`"+ Add extra amount"`** button if the freelancer chooses to price a specific item.
- **Smart Plain-Language Client Questions**
  - Simple, everyday wording with zero tech jargon.
  - Only generated for real gaps/unclear items — try the **"Clear Detailed Clinic"** preset to see BriefReady skip unnecessary questions!
- **Manual OR AI Prompt Refinement + Undo**
  - Edit any card, price, importance %, reference site, or question directly, **OR** type a natural-language prompt (e.g., `"Add WhatsApp ordering as optional for ₹3,500"` or `"Make questions simpler"`), with live changelog and **Undo**.
- **2 Client Formats**
  - **Format 1: Downloadable PDF Brief** (`jsPDF` + `jspdf-autotable`).
  - **Format 2: Interactive Client Form Link** (checkboxes, Yes/No/Later upgrade toggles, **live ₹ total**, Inspiration site likes, Scope Approval checkbox, WhatsApp message copy).
- **Change-Request Guard Tab**
  - Log post-approval asks (e.g., *"Add live delivery rider tracking"*) with extra ₹ cost & + extra days, keeping the agreed brief protected.
- **Plain-Language Glossary & DPDP User Control**
  - Explains technical terms simply; deleting a brief permanently revokes its shared client link.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 18 + Vite + Tailwind CSS v3 + `lucide-react` + `jsPDF` |
| **Backend** | Python 3.12 + Flask + SQLAlchemy + Flask-JWT-Extended + Pytest |
| **Database** | PostgreSQL (Neon / Supabase) via `DATABASE_URL`, automatic SQLite fallback locally |
| **AI Engine** | Google Gemini API (`GEMINI_API_KEY`) + Built-in Python Rule Engine fallback |
| **Hosting (Free)** | Vercel (Frontend) + Render (Backend) + Neon/Supabase (PostgreSQL) |

---

## Quick Start (Run Locally)

### 1. Start the Backend (Flask API)
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env             # Optional: add your GEMINI_API_KEY
python app.py
```
Backend runs at `http://127.0.0.1:5000` (health check: `/api/health`).

### 2. Run Backend Tests
```bash
cd backend
python -m pytest -v
```

### 3. Start the Frontend (React + Vite)
In a second terminal:
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser!

> **Tip:** Without a `GEMINI_API_KEY`, BriefReady runs cleanly in **Rule Engine Fallback** mode so everything works immediately out of the box. Paste your free key from [Google AI Studio](https://aistudio.google.com/) into `backend/.env` to switch on **Gemini AI Live**!

---

## Deploy a Live Working Link (Free — 5 Minutes)

### Step 1: Free PostgreSQL Database (Neon or Supabase)
1. Create a free project on **Neon** (https://neon.tech) or **Supabase** (https://supabase.com).
2. Copy the PostgreSQL connection string (`postgresql://...`).

### Step 2: Deploy Backend on Render
1. Push this folder to a GitHub repository.
2. Go to **Render** (https://render.com) → **New → Web Service** (or use `backend/render.yaml` Blueprint).
3. Set **Root Directory:** `backend`
4. **Build Command:** `pip install -r requirements.txt`
5. **Start Command:** `gunicorn app:app --bind 0.0.0.0:$PORT --workers 2 --timeout 120`
6. Add Environment Variables:
   - `SECRET_KEY` = random long string
   - `JWT_SECRET_KEY` = random long string
   - `DATABASE_URL` = your Neon/Supabase PostgreSQL URL
   - `GEMINI_API_KEY` = your Google AI Studio key *(optional)*
   - `CORS_ORIGINS` = `https://your-vercel-app.vercel.app` *(add after Step 3)*
7. Copy your deployed backend URL (e.g., `https://briefready-api.onrender.com`).

### Step 3: Deploy Frontend on Vercel
1. Go to **Vercel** (https://vercel.com) → **Add New Project** → import the same GitHub repo.
2. Set **Root Directory:** `frontend` (Framework: **Vite**).
3. Add Environment Variable:
   - `VITE_API_URL` = `https://briefready-api.onrender.com/api`
4. Deploy! (`frontend/vercel.json` automatically configures SPA rewrites so `/client/:shareToken` works directly.)
5. Go back to Render and update `CORS_ORIGINS` with your final Vercel URL.

---

## Round 3 Roadmap (Full Production Project)
- Full role-based logins for **Freelancer, Client, and Small Team (2–10 members)**
- Team handoff view with **feature owner** & **"done when"** acceptance criteria
- Priority queue dashboard sorted by urgency & deadline
- **Format 3:** Direct Google Forms API sync + expiring private share links
- Advanced version diffing & audit logs

## Team handoffs (v4)
Open the app URL with #team after signing in. New tables are created on startup. Invite codes are single-use, email-bound, 48h.
Test (PowerShell): cd backend; python -m pytest
Limits: no email verification, rate limiting or migrations tool; the frontend is build-checked only.

## About Feature + Feature Video
Each optional feature has two options, on your dashboard and on the client form. Nothing needs typing.
- **About Feature:** what it does, how it can help and its price. The text is written by Gemini when first opened and then saved, so each feature uses one request unless you reword it. The price always comes from your brief. On the client form it also has three quick questions and a short question box. Gemini answers through the Flask backend, so the API key stays on the server. If Gemini is off, busy, or its reply contains a link, a promise, a timeline or a price that is not in the brief, a fixed answer is used.
- **Feature Video:** finds one short overview video (40 seconds to 8 minutes, coding tutorials filtered out) and plays it in the page. This needs `YOUTUBE_API_KEY` in the backend: in Google Cloud Console, enable *YouTube Data API v3* and create an API key. The default quota is about 100 searches a day; results are saved for 30 days and shared by all briefs. If there is no exact overview, a related video (technical ones allowed, up to 20 minutes) is played with a "Reference video" notice. Without a key, or if nothing related is found, a YouTube search link is offered. To fix a particular video, use *Use my own video*.
- **Saved default videos:** add links you have watched to `DEFAULT_VIDEOS` in `backend/feature_help.py`. They ship empty.
- **Limit:** 10 client questions per brief (`CLIENT_QUESTION_LIMIT`). Your own test questions count too.
- **Follow up:** questions appear in the *Client Replies* tab (reload the page to see new ones).

## Payment stages
The plan is optional and off by default; **Remove from client form** hides it at any time and keeps the records. On a brief, click **Add payment plan**, fill in (days available, normal days, stages, UPI ID) and save it. The rush charge is 15%, 30% or 50% when less time is allowed than normal. The price and stages lock when the client approves. Clients pay by UPI directly to you; tick **Received** after checking your bank. BriefReady does not verify or hold money.

## Invoices
The **Invoice** box on a brief downloads a PDF for the whole project or one payment stage. It does not calculate GST or other tax.

## Revision limit
In **Change Guard**, add a free revision limit and save it before the client approves. Bugs are free, revision rounds are free up to the limit and period, and new features are paid. Clients accept or decline paid changes from their link.
