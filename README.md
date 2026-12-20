# LoadLens

**A zero-hardware winter morning load scheduler and city peak-load advisor that prevents MCB trips and peak-tariff spikes for Indian homes and hostels.**

Built by **Team GMR** (**Rohit Patil**, **Mrunal Bhavsar**, **Gautami Desale**) for **Winter Hacks (WeMakeDevs × AWS Builder Center)**.

---

## Why LoadLens?

During Indian winter mornings, running high-wattage appliances simultaneously—such as a storage geyser (`2000 W`), room heater (`1500–2000 W`), electric kettle (`1500 W`), and induction cooktop (`1800 W`)—trips MCB breakers in `3 kW` hostels and `5 kW` homes and pushes usage into peak electricity tariff hours.

LoadLens solves this in pure software across two layers:
1. **Layer 1 — Macro City Peak-Load Advisor:** Loads immediately on page open with live IST peak/normal/off-peak grid status, active `₹/kWh` tariff rates, next off-peak window, actionable winter tips, and a 24-hour Recharts tariff/load curve for **Mumbai, Pune, Delhi, Bengaluru, and Shirpur**.
2. **Layer 2 — Micro Morning Load Scheduler & Smart Conflict Engine:** Takes an MCB breaker limit (`W`/`kW`), morning window, and appliances (`watts`, `duration_mins`, `ready_by`, `priority`, `flexible`) and computes a staggered, conflict-free schedule that never exceeds the breaker limit—or returns `status: "conflict"` with **1–2 verified, one-click trade-off suggestions** when a combination is physically impossible.

---

## AWS Architecture Overview

```text
User Browser
    │
    ▼
AWS Amplify (React + Vite + Tailwind v4 + Recharts)
    │  HTTPS (REST / JSON)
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
| **Amazon API Gateway** | Exposes `GET /city-advisor` and `POST /optimize` with CORS. |
| **AWS Lambda** | Python serverless handlers (`backend/city_advisor/`, `backend/optimizer/`, `backend/alerts/`). |
| **Amazon DynamoDB** | Single-table store (`LoadLensData`, keys `pk` / `sk`) seeded from `data/` + alert audit logs. |
| **Amazon SNS & EventBridge** | Sends morning appliance switch-on reminders and schedule activation events (`POST /alerts`). |
| **Amazon CloudWatch** | Captures structured JSON execution logs from all Lambda functions. |

---

## Repository Structure

```text
WinterHack/
├── frontend/                  # React + Vite + Tailwind v4 + Recharts UI
│   ├── src/components/        # CityAdvisor, ApplianceForm, LoadChart, ConflictBanner
│   ├── src/pages/             # Dashboard.jsx
│   └── src/services/api.js    # API Gateway client (VITE_API_BASE_URL)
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
└── README.md                  # Setup, AWS deployment & AI tools disclosure
```

---

## Local Development & Verification

### 1. Run Backend Unit Tests
```powershell
python -m unittest discover -s backend/city_advisor -v
python -m unittest discover -s backend/optimizer -v
python -m unittest backend/test_seed_and_server.py -v
```

### 2. Start Local API + Frontend
Terminal 1 (Local API on `http://127.0.0.1:8000` using `USE_LOCAL_DATA=true`):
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
1. Create an execution role with `AWSLambdaBasicExecutionRole` (for **CloudWatch Logs**), DynamoDB read/write permissions (`dynamodb:GetItem`, `dynamodb:Scan`, `dynamodb:PutItem`) on `LoadLensData`, plus `sns:Publish` and `events:PutEvents` for alerts.
2. Create an **Amazon SNS** topic (e.g., `LoadLensAlerts`) and subscribe your demo email address (confirm the subscription email).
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
4. Copy the Invoke URL (e.g., `https://<api-id>.execute-api.ap-south-1.amazonaws.com`).

### 4. Deploy Frontend to AWS Amplify
1. Connect the GitHub repository in **AWS Amplify** with app root `frontend/` (build command: `npm ci && npm run build`, output directory: `dist`).
2. Set environment variable `VITE_API_BASE_URL` to your API Gateway Invoke URL.
3. Open the Amplify URL and verify **Amazon CloudWatch** logs show `data_source: "dynamodb"` for both Lambdas.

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

---

## AI Tools Disclosure

- **Antigravity (Gemini 4 Hydrogen)** — Used by Team GMR during the hackathon window (`2026-12-17`) for scaffolding, backend Lambda logic, unit tests, React + Tailwind + Recharts frontend components, and documentation (tracked in [`RULEBOOK.md`](./RULEBOOK.md)).
