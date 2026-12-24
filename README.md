# CREDITWISE

**An editorial personal credit & financial intelligence platform** — uniting a responsive React website, a Manifest V3 Chrome Extension, and a FastAPI + PostgreSQL + Pandas + Scikit-learn backend.

Designed around warm ivory paper surfaces, deep forest green, muted sage, lime highlights, and charcoal typography — deliberately avoiding conventional blue fintech dashboards.

---

## What's Inside

### 1. Website (`frontend/` — React.js + Vite + Recharts)
All 9 pages are connected to the live FastAPI backend:

1. **Landing (`/`)** — Editorial introduction, interactive live preview, integration overview, Chrome Extension setup, and security manifesto.
2. **Overview (`/overview`)** — Consolidated cash, liabilities, CreditWise habit estimate, cashflow area chart, category breakdown, connected accounts, upcoming obligations, ML anomaly watch, and recent ledger entries.
3. **My Banks (`/banks`)** — Multi-bank accounts grouped across **HDFC, SBI, ICICI, and Axis**, supporting three linking methods:
   - Authorised Account Aggregator consent-handle workflow (purpose-bound, time-limited, revocable)
   - CSV / text-based PDF bank statement uploads (normalized via Pandas, raw file discarded immediately)
   - Simulated demo dataset (clearly badged everywhere)
4. **Transactions (`/transactions`)** — Full search, bank/category/direction/recurring/anomaly filters, summary cashflow strip, inline category editing, pagination, and real CSV export.
5. **Payment Radar (`/payment-radar`)** — Interactive monthly calendar + obligation timeline for EMIs, credit card bills, utilities, rent, and subscriptions with ML confidence scores, mark-paid toggles, manual additions, and ML refresh.
6. **Credit Health (`/credit-health`)** — Custom SVG utilisation gauge, CreditWise internal habit estimate (300–900, transparently labeled as not an official bureau pull), paydown-to-30%/10% math, per-card exposure, 6-month timeliness chart, and risk drivers.
7. **AI Credit Coach (`/coach`)** — Prioritised recommendation briefings + conversational assistant powered by an optional OpenAI-compatible LLM API with a rich, deterministic rule-based fallback.
8. **What-If Simulator (`/simulator`)** — Interactive sliders across five decision models (*Card Payoff*, *New Loan EMI*, *Extra EMI Prepay*, *Spending Cut*, *Income Change*) with baseline vs projected KPIs, 12-month trajectory curves, and saved scenario comparisons.
9. **Settings & Privacy (`/settings`)** — Security posture summary, alert threshold & LLM opt-in preferences, explicit consent manager with one-click revocation, security audit log, full JSON export, and permanent data/account deletion (requiring `DELETE` confirmation).

### 2. Chrome Extension (`extension/` — Manifest V3)
- **Financial overview popup**: Credit Health estimate, utilisation bar, liquid cash, next 30-day obligations, alert feed, and dashboard launch.
- **Upcoming payment & utilisation notifications**: `chrome.alarms` background service worker polls `/api/analytics/alerts` and updates the badge counter.
- **Supported bank contextual companion**: Minimal floating Shadow-DOM pill on `hdfcbank.com`, `onlinesbi.sbi`, `sbi.co.in`, `icicibank.com`, and `axisbank.com` showing cached read-only utilisation. **Zero DOM scraping, zero form/credential reading.**
- **Minimal permissions**: `storage`, `alarms`, `notifications` + localhost API host permissions only.

### 3. Backend (`backend/` — FastAPI + SQLAlchemy + PostgreSQL + Pandas + Scikit-learn)
- **Database**: PostgreSQL is the primary configured database (`DATABASE_URL`). If PostgreSQL isn't running locally and `USE_SQLITE_FALLBACK=true`, it automatically falls back to a local SQLite dev database so every workflow still runs cleanly.
- **ML & Data Intelligence**:
  - `services/normalizer.py`: Pandas bank statement normalizer (HDFC, SBI, ICICI, Axis, generic CSV), merchant cleaner, SHA-256 deduplication hash, category classifier.
  - `services/parser.py`: Real CSV (auto-detecting header rows) and text-based PDF statement parser (`pypdf`).
  - `services/intelligence.py`: Scikit-learn `IsolationForest` anomaly detection, recurring payment interval/amount stability clustering, obligation prediction, utilisation math, repayment risk diagnostics, and CreditWise habit scoring.
  - `services/simulator.py`: Reducing-balance EMI amortization, card revolving interest math, DTI impact, and 12-month trajectories.
  - `services/coach.py`: OpenAI-compatible LLM integration (when `LLM_API_KEY` is configured and user opts in) + data-driven rule-based fallback.
  - `services/aggregator.py`: Consent-handle lifecycle adapter designed for Sahamati/AA sandbox flows.

---

## Security & Privacy Principles

- **Explicit consent first**: Registration, AA linking, statement uploads, and demo linking all record explicit consent entries viewable and revocable under **Settings**.
- **Encryption at rest**: Sensitive handles are encrypted with **Fernet (AES-128-CBC + HMAC-SHA256)**.
- **Strong authentication**: Passwords hashed with **PBKDF2-HMAC-SHA256** (310,000 iterations, per-user random salt); sessions signed with **HS256 JWT**.
- **Strictly read-only**: Never collects bank passwords, PINs, or OTPs. Never scrapes private banking DOMs. Never initiates payments.
- **Full data erasure**: One-click JSON export and permanent `DELETE`-confirmed wipe/account deletion.

---

## Setup Instructions

## Local Development

#### 1. Start Backend (FastAPI)

```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt
copy .env.example .env   # Windows (use cp on macOS/Linux)
```

Edit `backend/.env`:
- Set `DATABASE_URL` to your PostgreSQL instance (e.g. `postgresql+psycopg2://creditwise:password@localhost:5432/creditwise`), **or** leave `USE_SQLITE_FALLBACK=true` for zero-setup local evaluation.
- Replace `SECRET_KEY` with a strong random string.
- Optionally set `LLM_API_KEY`, `LLM_API_BASE`, and `LLM_MODEL` to enable external LLM replies in the AI Credit Coach.

Initialize and run the server:

```bash
python init_db.py
uvicorn app.main:app --reload --port 8000
```

Interactive API documentation is available at `http://127.0.0.1:8000/docs`.

#### 2. Start Frontend (React + Vite)

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Click **Launch Interactive Demo** to explore HDFC, SBI, ICICI, and Axis sample accounts immediately (all simulated entries are clearly badged).

You can also test CSV statement uploads using the included sample file:
`samples/hdfc_sample_statement.csv`

#### 3. Load the Chrome Extension (Manifest V3)

1. Open Chrome and navigate to `chrome://extensions`.
2. Toggle **Developer mode** ON (top right).
3. Click **Load unpacked** and choose the `extension/` directory inside this repo.
4. Click the **CreditWise** icon in Chrome's toolbar.
5. Click **Open Demo Workspace** (or sign in with your registered email & password).
6. Make sure the FastAPI backend is running on `http://127.0.0.1:8000` (configurable inside **Backend Endpoint Settings** in the popup).

---

## Running Tests

### Backend API & Intelligence Test Suite

```bash
cd backend
pytest -v
```

Tests cover health check, consent enforcement, registration/login, demo workspace seeding, Pandas & Scikit-learn intelligence endpoints, CSV normalization & deduplication, AA consent lifecycle, AI Credit Coach rule-based fallback, What-If Simulator projections, CSV export, JSON vault export, and permanent account deletion.

### Frontend Production Build

```bash
cd frontend
npm run build
```

---

## Disclaimer

CreditWise's **Estimated Habit Score (300–900)** is an internal analytical model derived from connected utilization, debt-to-income, and repayment history metrics. It is **not** an official CIBIL/Experian/Equifax bureau score. All sample bank accounts (HDFC, SBI, ICICI, Axis) in Demo Mode are simulated and explicitly labeled throughout the UI.
