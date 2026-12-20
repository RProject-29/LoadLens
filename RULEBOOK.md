# LoadLens — Rulebook & Engineering Log

Living governance document for **Team GMR** during **Winter Hacks (WeMakeDevs x AWS Builder Center)**.

---

## 1. Hackathon Rules & Submission Checklist
- **Event Window:** Dec 17, 2026 (8:00 AM IST) – Dec 20, 2026 (11:59 PM IST).
- **100% Fresh Codebase:** All application code, configs, and assets must be created within the hackathon window.
- **AWS Visibility:** AWS services (`Lambda`, `API Gateway`, `DynamoDB`, `CloudWatch`, `Amplify`, and optional `EventBridge`/`SNS`) must be visibly demonstrated in action in the demo video.
- **AI Tool Disclosure:** Every AI coding tool used must be logged in Section 3 below and disclosed in the final submission write-up.
- **Submission Package:**
  - Public GitHub repository (`loadlens-aws`)
  - Short project write-up
  - YouTube demo video under 3 minutes (Public or Unlisted; verify playback in a signed-out browser)
- **No Live Judging Call:** Judges evaluate strictly from the repo, write-up, and demo video—keep docs, UI, and logs self-explanatory.
- **Team Roles (Team GMR):**
  - **Rohit Patil:** Team Leader, Backend & AWS (`Lambda`, `API Gateway`, `DynamoDB`, `CloudWatch`, `SNS`/`EventBridge`)
  - **Mrunal Bhavsar:** Frontend & UI (`React`, `Vite`, `Tailwind`, `Recharts`)
  - **Gautami Desale:** Data, Edge-Case Testing & Demo/Write-up

---

## 2. Coding & API Conventions

### General & Git Hygiene
- Keep changes small, modular, and tied to the active build step.
- Never commit AWS access keys, secrets, `.env` files, or account-specific credentials.
- Keep `CONTEXT.md` and this `RULEBOOK.md` updated as milestones land.

### Backend (Python + AWS Lambda)
- Each Lambda lives in its own folder (`backend/optimizer/`, `backend/city_advisor/`) with a `lambda_function.py` entrypoint exposing `lambda_handler(event, context)`.
- Use `boto3` for DynamoDB table `LoadLensData` (`pk`, `sk` single-table design).
- Log key request metadata, scheduling outcomes, and errors to stdout so **Amazon CloudWatch** captures clean, demo-ready traces (never log sensitive user PII).
- Return standard API Gateway JSON responses with `statusCode`, CORS headers (`Access-Control-Allow-Origin: *`, `Content-Type: application/json`), and a JSON string `body`.
- **Units & Time Format:**
  - Power values use integer watts (`W`) internally (`breaker_limit_watts`, `watts`); kW labels are for UI display (`3 kW = 3000 W`).
  - Times use 24-hour `HH:MM` strings in local city time (`Asia/Kolkata`, IST); durations use integer minutes (`duration_mins`).
- **Optimizer Contract:**
  - Never return a schedule whose concurrent load exceeds `breaker_limit_watts`.
  - If feasible: return `status: "ok"` with staggered appliance time slots, peak load summary, and estimated cost/off-peak savings.
  - If physically impossible under the breaker limit and deadlines: return `status: "conflict"` with 1–2 concrete, actionable trade-off suggestions.

### Frontend (React + Vite + Tailwind + Recharts)
- Keep UI components modular under `frontend/src/components/` (`CityAdvisor`, `ApplianceForm`, `LoadChart`, `ConflictBanner`) and page views under `frontend/src/pages/`.
- Route all backend requests through `frontend/src/services/api.js` using `VITE_API_BASE_URL`.
- Load the Macro City Peak-Load Advisor immediately on initial render without gating behind a form.

### Seed Data (`data/`)
- Keep JSON files valid, UTF-8, and formatted with 2-space indentation.
- `data/cities_tariffs.json` holds peak/off-peak windows, rates, and 24-hour profiles for target Indian cities.
- `data/presets.json` holds realistic winter morning presets (`Hostel 3 kW`, `Home 5 kW`, `Family 7 kW`).

---

## 3. AI Tools Used Log
> **Rule Reminder:** Record every AI coding assistant/tool used during the hackathon here so nothing is missed in the final submission write-up.

| Date | Tool / Model | Purpose / Scope | Team Member |
| :--- | :--- | :--- | :--- |
| 2026-12-17 | Antigravity (Gemini 4 Hydrogen) | Project scaffolding, seed data, and backend/frontend implementation | Team GMR |

---

## 4. Dated Progress Log

### 2026-12-17
- **Step 1 — Project Scaffold & Seed Data:** Created base directory layout (`frontend/`, `backend/optimizer/`, `backend/city_advisor/`, `data/`), initialized `RULEBOOK.md` and `README.md`, authored `data/cities_tariffs.json` (Mumbai, Pune, Delhi, Bengaluru, Shirpur) and `data/presets.json` (Hostel 3 kW, Home 5 kW, Family 7 kW), and marked Step 1 complete in `CONTEXT.md`.
- **Step 2 — City Advisor Backend:** Created `backend/requirements.txt`, `backend/city_advisor/lambda_function.py` (DynamoDB `LoadLensData` reader with `USE_LOCAL_DATA` offline fallback, IST live peak/off-peak status, CORS, `Decimal` serialization, and CloudWatch JSON logs), and `backend/city_advisor/test_city_advisor.py` (6/6 unit tests passing).
- **Step 3 — Optimizer & Conflict Engine:** Created `backend/optimizer/lambda_function.py` (`POST /optimize` staggered scheduler, DynamoDB tariff lookup with `USE_LOCAL_DATA` fallback, timeline generator for Recharts, verified trade-off conflict suggestions, and CloudWatch JSON logs) and `backend/optimizer/test_optimizer.py` (6/6 unit tests passing).
- **Step 4 — DynamoDB Seeder & Local Dev Server:** Created `backend/seed_dynamodb.py` (idempotent `LoadLensData` table creation & `Decimal` batch seeder with `--dry-run`), `backend/local_server.py` (local HTTP bridge on port `8000` forwarding `/city-advisor` and `/optimize` to the Lambda handlers), and `backend/test_seed_and_server.py` (2/2 tests passing).
- **Step 5 — Frontend Scaffold & API Client:** Initialized `frontend/` with React 19, Vite 6, Tailwind CSS v4 (`@tailwindcss/vite`), Recharts, `.env.example`, `frontend/src/services/api.js` (`fetchCityAdvisor`, `optimizeSchedule`), and verified `npm --prefix frontend run build` (`1.56s`, `0` errors).
- **Step 6 — Macro City Peak-Load Advisor UI:** Created `frontend/src/components/CityAdvisor.jsx` (city selector, IST peak/off-peak status badges, tariff cards, winter action tip, demo hour switcher, and Recharts 24h tariff/load bar chart) and `frontend/src/pages/Dashboard.jsx`, wired into `frontend/src/App.jsx` (`npm --prefix frontend run build` passed in `4.10s`).
- **Step 7 — Micro Morning Load Scheduler UI:** Created `frontend/src/components/ApplianceForm.jsx` (preset pills, breaker limit & window inputs, appliance CRUD, simultaneous trip-risk meter, Test Conflict Demo button), `frontend/src/components/LoadChart.jsx` (Recharts step-load `AreaChart` with breaker `ReferenceLine`, savings KPIs, and switch on/off schedule cards), and `frontend/src/components/ConflictBanner.jsx` (one-click verified trade-off patches), integrated into `frontend/src/pages/Dashboard.jsx` (`npm --prefix frontend run build` passed in `4.09s`; 14/14 backend tests passing).
- **Step 8 — AWS Packaging & Deployment Documentation:** Created `backend/package_lambdas.py` (packages `city_advisor.zip` and `optimizer.zip` under `dist/lambdas/`), and completed `README.md` with AWS architecture, local dev instructions, DynamoDB/Lambda/API Gateway/Amplify deployment steps, API reference, and AI tools disclosure.
- **UI Light Theme Redesign:** Switched frontend (`index.html`, `index.css`, `Dashboard.jsx`, `CityAdvisor.jsx`, `ApplianceForm.jsx`, `LoadChart.jsx`, `ConflictBanner.jsx`) to a crisp Morning Frost light palette (`#F4F7FB` canvas, white elevated cards, Ocean Teal `#0F766E` primary accent, Emerald/Sky/Rose/Amber semantic states, `Plus Jakarta Sans` + `tabular-nums`); `vite build` passed in `4.21s`.
- **Mobile-First All-Ages Redesign & Illustrations:** Redesigned the frontend into a mobile-app shell (`Now`, `Appliances`, `Morning Plan`, `City Hours` sticky bottom nav on mobile, segmented tabs on tablet/desktop) using a warm Morning Linen (`#FAF6F0`) + Terracotta (`#EA580C`) + Sage (`#16A34A`) palette, 12-hour AM/PM times (`frontend/src/utils/formatters.js`), custom appliance SVGs (`ApplianceIcon.jsx`), generated editorial illustrations (`frontend/public/images/hero-morning.jpg`, `mcb-safe.jpg`), and `@rollup/wasm-node` override in `frontend/package.json` (`vite build` passed in `5.96s`).
- **Smartphone Frame Shell:** Wrapped the app in a realistic `412px` mobile phone frame on desktop (with status bar, Dynamic Island notch, inner scroll container, pinned bottom tab bar, and a `Phone View / Wide View` toggle) while remaining full-bleed on actual phones (`vite build` passed in `7.27s`).
- **Multilingual Switcher & Mood/Conflict Cartoons:** Added English / हिन्दी / मराठी (`EN | हिं | मर`) localization (`frontend/src/utils/i18n.js`) across all tabs and generated 4 flat cartoon illustrations (`status-cheap.jpg`, `status-normal.jpg`, `status-busy.jpg`, `conflict-busy.jpg` in `frontend/public/images/`) wired into `CityAdvisor.jsx` and `ConflictBanner.jsx` (`vite build` passed in `7.03s`).
- **Timed Alerts Lambda (Amazon SNS + EventBridge):** Added `backend/alerts/lambda_function.py` (`POST /alerts` dispatching SNS notifications, EventBridge events, and DynamoDB `ALERT#*` audit logs, with `USE_LOCAL_DATA` simulation fallback), `backend/alerts/test_alerts.py`, wired `/alerts` into `local_server.py`, `package_lambdas.py`, `api.js`, `LoadChart.jsx`, and `Dashboard.jsx`, and updated `README.md` for full 3-Lambda AWS deployment.
- **Fancy In-App & Browser Notification System:** Added `frontend/src/utils/notifications.js` (Web Audio 3-note chime + browser Notification API + schedule reminder builder) and `frontend/src/components/NotificationCenter.jsx` (animated smartphone push toast with progress bar + header notification bell drawer with EN/HI/MR localization), verified with `vite build`.
- **LoadLens Rebrand, AI Assistant & 2-Min Auto-Demo:** Renamed project to `LoadLens` across all files, added context-aware `AssistantDrawer.jsx` (`🤖 Ask AI` in English/Hindi/Marathi reading live city rates & schedules), and added an outside-frame `▶ Auto-Demo` (`2:00` walkthrough covering all features + live AI chat).
