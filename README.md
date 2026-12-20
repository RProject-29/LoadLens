# LoadLens

**A zero-hardware winter morning load scheduler and city peak-load advisor that prevents MCB trips and peak-tariff spikes for Indian homes and hostels.**

Built by **Team GMR** for **Winter Hacks (WeMakeDevs × AWS Builder Center)**.

---

## Live Demo & Submission Links

- **Public GitHub Repository:** https://github.com/RProject-29/LoadLens
- **Live Deployed App (AWS Amplify):** _Pending AWS Amplify deployment_
- **Demo Video (YouTube, < 3 min):** _Pending YouTube upload (verify in signed-out browser)_

---

## Problem & Solution

During Indian winter mornings, running high-wattage appliances simultaneously—such as a storage geyser (`2000 W`), room heater (`1500–2000 W`), electric kettle (`1500 W`), and induction cooktop (`1800 W`)—trips MCB breakers in `3 kW` hostels and `5 kW` homes and pushes usage into peak electricity tariff hours.

**LoadLens** solves this in 100% software (zero smart plugs or IoT hardware required):
1. **Macro Layer — City Peak-Load Advisor:** Loads immediately on page open with live IST peak/normal/off-peak grid status, active `₹/kWh` tariff rates, next off-peak window, winter action tips, and a 24-hour Recharts tariff/load curve for **Mumbai, Pune, Delhi, Bengaluru, and Shirpur**.
2. **Micro Layer — Morning Load Scheduler (Red vs. Green Load Balancing):**
   - **Red (Before):** Shows the unscheduled simultaneous load (e.g., `4,700 W` on a `3,000 W` hostel circuit) that would trip the MCB.
   - **Green (After):** Computes a staggered, conflict-free 12-hour morning routine (`2,000 W` max) that never crosses the breaker limit line and prefers cheaper off-peak hours.
3. **Smart Conflict Detection & Trade-Off Suggestions:** When requested deadlines are physically impossible under the breaker limit, `optimizer` returns `status: "conflict"` with **1–2 mathematically verified, one-click trade-off patches** instead of failing silently or breaking the wattage limit.
4. **All-Ages Mobile-First UX & Alerts:** Features a smartphone-friendly layout, **English / हिन्दी / मराठी** language switcher, visual cartoons, an in-app **`Ask AI`** helper, animated push notifications with chime, and **Amazon SNS + EventBridge** morning reminders.

---

## AWS Architecture

```text
User Browser
    │
    ▼
AWS Amplify (React + Vite + Tailwind v4 + Recharts)
    │  HTTPS (JSON / CORS)
    ▼
Amazon API Gateway (HTTP API)
    ├──► GET  /city-advisor ──► AWS Lambda: city_advisor ──► Amazon DynamoDB (LoadLensData)
    ├──► POST /optimize     ──► AWS Lambda: optimizer    ──► Amazon DynamoDB (LoadLensData)
    └──► POST /alerts       ──► AWS Lambda: alerts       ──► Amazon SNS + EventBridge + DynamoDB
                                        │
                                        └──► Amazon CloudWatch (Structured JSON Logs)
```

| AWS Service | Role in LoadLens |
| :--- | :--- |
| **AWS Amplify** | Hosts the React + Vite frontend (`frontend/`). |
| **Amazon API Gateway** | Exposes `GET /city-advisor`, `POST /optimize`, and `POST /alerts` over HTTPS with CORS. |
| **AWS Lambda** | Runs 3 Python serverless handlers (`backend/city_advisor/`, `backend/optimizer/`, `backend/alerts/`). |
| **Amazon DynamoDB** | Single-table store (`LoadLensData`, keys `pk` / `sk`) for city tariffs (`CITY#*`), presets (`PRESET#*`), and alert audit logs (`ALERT#*`). |
| **Amazon SNS** | Publishes morning appliance switch-on/off reminders (`sns:Publish`) to email/SMS subscribers. |
| **Amazon EventBridge** | Emits `MorningScheduleActivated` events (`events:PutEvents`) and supports scheduled `aws.events` triggers into `alerts`. |
| **Amazon CloudWatch** | Captures structured JSON execution logs (`service`, `level`, `timestamp_ist`, schedule metrics) from all 3 Lambdas. |

---

## Repository Structure

```text
LoadLens/
├── frontend/                  # React + Vite + Tailwind v4 + Recharts mobile-first UI
│   ├── public/images/         # Custom warm editorial & mood/conflict cartoons
│   ├── src/
│   │   ├── components/        # CityAdvisor, ApplianceForm, LoadChart, ConflictBanner, AssistantDrawer, NotificationCenter, ApplianceIcon
│   │   ├── pages/             # Dashboard.jsx (with Phone/Wide view & 2-min Auto-Demo)
│   │   ├── services/api.js    # API Gateway client (VITE_API_BASE_URL)
│   │   └── utils/             # formatters.js, i18n.js (EN/HI/MR), notifications.js
│   ├── .env.example
│   └── package.json
├── backend/
│   ├── city_advisor/          # Lambda: GET /city-advisor + unit tests
│   ├── optimizer/             # Lambda: POST /optimize + conflict engine + unit tests
│   ├── alerts/                # Lambda: POST /alerts (Amazon SNS + EventBridge) + unit tests
│   ├── seed_dynamodb.py       # Idempotent DynamoDB table creator & Decimal seeder
│   ├── local_server.py        # Local HTTP bridge for offline/dev testing
│   ├── package_lambdas.py     # Builds dist/lambdas/*.zip for AWS Lambda upload
│   └── requirements.txt       # boto3>=1.34.0
├── data/
│   ├── cities_tariffs.json    # Mumbai, Pune, Delhi, Bengaluru, Shirpur tariff profiles
│   └── presets.json           # Hostel (3 kW), Home (5 kW), Family (7 kW) presets
├── CONTEXT.md                 # Living project context & progress checklist
├── RULEBOOK.md                # Hackathon rules, conventions, AI log & progress log
└── README.md                  # Setup, AWS architecture & AI tools disclosure
```

---

## Local Development & Verification

### 1. Run All Backend Unit Tests (`17` tests)
```powershell
python -m unittest discover -s backend/city_advisor -v
python -m unittest discover -s backend/optimizer -v
python -m unittest discover -s backend/alerts -v
python -m unittest backend/test_seed_and_server.py -v
```

### 2. Start Local API + Frontend
Terminal 1 (Local API on `http://127.0.0.1:8000` with `USE_LOCAL_DATA=true`):
```powershell
python backend/local_server.py
```
*(Pass `--use-aws` once your AWS credentials and `LoadLensData` table are configured.)*

Terminal 2 (Frontend on `http://localhost:5173`):
```powershell
cd frontend
npm install
npm run dev
```

---

## AWS Deployment Guide

### 1. Seed Amazon DynamoDB (`LoadLensData`)
Preview items offline first:
```powershell
python backend/seed_dynamodb.py --dry-run
```
Create the `LoadLensData` table (`pk` HASH, `sk` RANGE, `PAY_PER_REQUEST`) and upsert all 8 seed items (`5` cities + `3` presets):
```powershell
pip install -r backend/requirements.txt
python backend/seed_dynamodb.py --create-table --region ap-south-1
```

### 2. Package & Deploy AWS Lambda Functions
Generate deployment zip bundles (`dist/lambdas/city_advisor.zip`, `dist/lambdas/optimizer.zip`, and `dist/lambdas/alerts.zip`):
```powershell
python backend/package_lambdas.py
```
In AWS Lambda (`ap-south-1`, runtime **Python 3.12** or **Python 3.13**):
1. Create an IAM role with `AWSLambdaBasicExecutionRole` (**CloudWatch Logs**), DynamoDB access (`dynamodb:GetItem`, `dynamodb:Scan`, `dynamodb:PutItem`) on `LoadLensData`, plus `sns:Publish` and `events:PutEvents`.
2. Create an **Amazon SNS** topic (`LoadLensAlerts`) and confirm an email subscription.
3. Create three functions (`loadlens-city-advisor`, `loadlens-optimizer`, `loadlens-alerts`), upload their `.zip` bundles, set handler to `lambda_function.lambda_handler`, and configure:
   - `DYNAMODB_TABLE=LoadLensData` on all 3 Lambdas
   - `SNS_TOPIC_ARN=<your-sns-topic-arn>` and `EVENTBRIDGE_BUS_NAME=default` on `loadlens-alerts`

### 3. Configure Amazon API Gateway
1. Create an **HTTP API** in Amazon API Gateway.
2. Add routes:
   - `GET /city-advisor` → `loadlens-city-advisor`
   - `POST /optimize` → `loadlens-optimizer`
   - `POST /alerts` → `loadlens-alerts`
3. Enable CORS (`Allow-Origin: *`, `Allow-Methods: GET, POST, OPTIONS`, `Allow-Headers: Content-Type, Authorization`).
4. Copy the Invoke URL (`https://<api-id>.execute-api.ap-south-1.amazonaws.com`).

### 4. Deploy Frontend to AWS Amplify
1. Connect the GitHub repository in **AWS Amplify** with app root `frontend/` (build command: `npm ci && npm run build`, output directory: `dist`).
2. Set environment variable `VITE_API_BASE_URL` to your API Gateway Invoke URL.
3. Open the Amplify URL and verify **Amazon CloudWatch** logs show `data_source: "dynamodb"` for all 3 Lambdas.

---

## API Contract Quick Reference

- **`GET /city-advisor?city=pune&include_presets=true`**
  - Optional testing query params: `hour=7` or `time=07:30`
  - Returns `status: "ok"`, `data_source`, `advisor` (live IST status + 24h `hourly_profile`), `available_cities`, and `presets`.
- **`POST /optimize`**
  ```json
  {
    "city_id": "pune",
    "breaker_limit_watts": 3000,
    "window": { "start": "06:00", "end": "09:00" },
    "appliances": [
      { "id": "geyser", "name": "Storage Geyser (15L)", "watts": 2000, "duration_mins": 20, "ready_by": "07:30", "priority": "high", "flexible": false },
      { "id": "kettle", "name": "Electric Kettle", "watts": 1500, "duration_mins": 10, "ready_by": "07:45", "priority": "high", "flexible": true }
    ]
  }
  ```
  - Returns `status: "ok"` (staggered `schedule`, `timeline`, `summary`) or `status: "conflict"` with 1–2 verified one-click `suggestions`.
- **`POST /alerts`**
  - Accepts `{ "city_id": "pune", "contact": "...", "schedule": [...] }` and dispatches morning reminder alerts via **Amazon SNS** + **Amazon EventBridge** (or `local_simulated` when `USE_LOCAL_DATA=true`).

---

## Team GMR

| Member | Role |
| :--- | :--- |
| **Rohit Patil** | Team Leader, Backend & AWS (`Lambda`, `API Gateway`, `DynamoDB`, `CloudWatch`, `SNS`, `EventBridge`) |
| **Mrunal Bhavsar** | Frontend & UI (`React`, `Vite`, `Tailwind CSS`, `Recharts`) |
| **Gautami Desale** | Data, Edge-Case Testing & Demo / Write-up |

---

## AI Tools Disclosure

- **Antigravity (Gemini models)** — Used by Team GMR during the hackathon window (`2026-12-17` – `2026-12-20`) for project scaffolding, Python AWS Lambda logic, unit tests, React + Tailwind + Recharts UI components, custom illustrations, and documentation (tracked in [`RULEBOOK.md`](./RULEBOOK.md)).
