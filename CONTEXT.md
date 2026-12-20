# LoadLens — Project Context & Architecture

## 1. Hackathon & Submission Constraints
- **Event:** Winter Hacks (WeMakeDevs x AWS Builder Center)
- **Window:** Dec 17, 2026 (8:00 AM IST) – Dec 20, 2026 (11:59 PM IST)
- **Team:** Team GMR
  - **Rohit Patil** — Team Leader, Backend & AWS (`Lambda`, `API Gateway`, `DynamoDB`, `CloudWatch`, optional `SNS`/`EventBridge`)
  - *
  - 100% fresh codebase created during the hackathon window.
  - Must visibly show AWS services in action inside the final demo video (not just mentioned in text).
  - Must list every AI coding tool used in the final submission write-up.
  - Final submission: public GitHub repo + short write-up + YouTube demo video under 3 minutes (Public or Unlisted, verified in a signed-out browser).
  - No live judging call — judges score strictly from the submitted repo, write-up, and demo video.
- **Judging Criteria:** Idea & Impact, Built on AWS, Design & Usability, Execution, Demo Video.

## 2. Product Overview
- **Name:** LoadLens (100% software web app — zero hardware or smart plugs required).
- **Problem:** In Indian winter mornings, running high-wattage appliances simultaneously (geyser, room heater, electric kettle, induction) trips MCB/breakers (especially in 3 kW hostels and 5 kW homes) and pushes households into peak electricity tariff hours.
- **Solution:** A two-layer smart home energy & winter appliance advisor:
  1. **Macro Layer — City Peak-Load Advisor:** Displays current peak vs. off-peak grid status, a 24-hour tariff/load chart, and one-line action tips for the selected city immediately on page load (no form required first).
  2. **Micro Layer — Morning Load Scheduler:** Takes a breaker limit (W/kW), morning time window, and appliances (name, watts, duration, target ready-by time, priority) and computes a staggered, conflict-free schedule that never exceeds the breaker limit.
  3. **Smart Conflict Detection & Trade-Off Suggestions:** If the requested schedule is physically impossible under the breaker limit and deadlines, return `status: "conflict"` with 1–2 concrete, one-click trade-off suggestions (e.g., shifting a flexible appliance later or adjusting duration) instead of failing silently or breaking the wattage limit.
  4. **Optional Timed Alerts:** "Activate Schedule / Test Alert" flow using `EventBridge` / `Amazon SNS` to notify users when to switch appliances on/off.

## 3. Tech Stack & AWS Services
- **Frontend:** React.js (Vite) + Tailwind CSS + Recharts, hosted on **AWS Amplify**.
- **Backend:** Python on **AWS Lambda** (`boto3` for DynamoDB), exposed via **Amazon API Gateway** (REST/HTTP API).
- **Database:** **Amazon DynamoDB** (single table `LoadLensData` with partition key `pk` and sort key `sk`).
- **Observability:** **Amazon CloudWatch** logs (also shown in demo video).
- **Optional Alerts:** **Amazon EventBridge** + **Amazon SNS** (email/SMS reminders).

## 4. Repository Structure
```text
loadlens-aws/
├── frontend/                  # React + Vite + Tailwind + Recharts
│   ├── src/
│   │   ├── components/        # CityAdvisor, ApplianceForm, LoadChart, ConflictBanner
│   │   ├── pages/             # Dashboard.jsx
│   │   └── services/api.js    # API Gateway client
│   └── package.json
├── backend/                   # Python AWS Lambda functions
│   ├── optimizer/
│   │   └── lambda_function.py # Scheduling + conflict detection & trade-off engine
│   ├── city_advisor/
│   │   └── lambda_function.py # Reads DynamoDB city peak/off-peak profiles
│   └── requirements.txt
├── data/                      # Seed JSON for DynamoDB
│   ├── cities_tariffs.json    # Indian cities peak/off-peak windows & rates
│   └── presets.json           # Hostel (3kW), Home (5kW), Family (7kW) presets
├── CONTEXT.md                 # Living project context (keep updated)
├── RULEBOOK.md                # Living coding standards, hackathon rules & progress log
└── README.md                  # Setup, AWS architecture & AI tools disclosure
```

## 5. Build Progress
- [x] **Step 1 — Scaffold & Seed Data (2026-12-17):** Created `frontend/`, `backend/optimizer/`, `backend/city_advisor/`, and `data/`; initialized `RULEBOOK.md` and `README.md`; created `data/cities_tariffs.json` (Mumbai, Pune, Delhi, Bengaluru, Shirpur) and `data/presets.json` (Hostel 3 kW, Home 5 kW, Family 7 kW).
- [x] **Step 2 — City Advisor Backend (2026-12-17):** Added `backend/requirements.txt`, `backend/city_advisor/lambda_function.py` (`GET /city-advisor` reading `LoadLensData` in DynamoDB with `USE_LOCAL_DATA` offline fallback and IST peak/off-peak calculations), and `backend/city_advisor/test_city_advisor.py` (6/6 tests passing).
- [x] **Step 3 — Optimizer & Conflict Engine (2026-12-17):** Added `backend/optimizer/lambda_function.py` (`POST /optimize` breaker-safe staggered scheduler, tariff-aware slot scoring, timeline output, and verified `status: "conflict"` trade-off suggestions) and `backend/optimizer/test_optimizer.py` (6/6 tests passing).
- [x] **Step 4 — DynamoDB Seeder & Local Dev API Server (2026-12-17):** Added `backend/seed_dynamodb.py` (`LoadLensData` seeder with `--create-table` and `--dry-run`), `backend/local_server.py` (local HTTP bridge for `/city-advisor` and `/optimize`), and `backend/test_seed_and_server.py` (2/2 tests passing).
- [x] **Step 5 — Frontend Scaffold & API Client (2026-12-17):** Created `frontend/` (React, Vite, Tailwind CSS v4, Recharts), `frontend/.env.example`, and `frontend/src/services/api.js` (`fetchCityAdvisor`, `optimizeSchedule`); verified `npm --prefix frontend run build`.
- [x] **Step 6 — Macro City Peak-Load Advisor UI (2026-12-17):** Built `frontend/src/components/CityAdvisor.jsx` (live IST peak/off-peak KPIs, city selector, demo hour presets, and Recharts 24h grid load chart) and `frontend/src/pages/Dashboard.jsx` wired into `frontend/src/App.jsx`.
- [x] **Step 7 — Micro Morning Load Scheduler UI (2026-12-17):** Built `frontend/src/components/ApplianceForm.jsx`, `frontend/src/components/LoadChart.jsx`, and `frontend/src/components/ConflictBanner.jsx`, integrated into `frontend/src/pages/Dashboard.jsx` with one-click trade-off patching (`vite build` + 14/14 backend tests passing).
- [x] **Step 8 — AWS Packaging & Deployment Docs (2026-12-17):** Added `backend/package_lambdas.py` (`dist/lambdas/*.zip`) and updated `README.md` with local dev, AWS DynamoDB/Lambda/API Gateway/Amplify setup, API contract, and AI tools disclosure.
- [x] **Step 9 — Mobile-First All-Ages UI, Cartoons, Localization & SNS/EventBridge Alerts (2026-12-19):** Added smartphone preview frame, warm light palette, English/Hindi/Marathi switcher, 6 custom illustrations, and `backend/alerts/lambda_function.py` (`POST /alerts` for Amazon SNS + EventBridge).
