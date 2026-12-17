# GeyserGuard — Rulebook & Engineering Log

Living governance document for **Team GMR** during **Winter Hacks (WeMakeDevs x AWS Builder Center)**.

---

## 1. Hackathon Rules & Submission Checklist
- **Event Window:** Dec 17, 2026 (8:00 AM IST) – Dec 20, 2026 (11:59 PM IST).
- **100% Fresh Codebase:** All application code, configs, and assets must be created within the hackathon window.
- **AWS Visibility:** AWS services (`Lambda`, `API Gateway`, `DynamoDB`, `CloudWatch`, `Amplify`, and optional `EventBridge`/`SNS`) must be visibly demonstrated in action in the demo video.
- **AI Tool Disclosure:** Every AI coding tool used must be logged in Section 3 below and disclosed in the final submission write-up.
- **Submission Package:**
  - Public GitHub repository (`geyserguard-aws`)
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
- Use `boto3` for DynamoDB table `GeyserGuardData` (`pk`, `sk` single-table design).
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
| _TBD_ | _None logged yet_ | | |

---

## 4. Dated Progress Log

### 2026-12-17
- **Step 1 — Project Scaffold & Seed Data:** Created base directory layout (`frontend/`, `backend/optimizer/`, `backend/city_advisor/`, `data/`), initialized `RULEBOOK.md` and `README.md`, authored `data/cities_tariffs.json` (Mumbai, Pune, Delhi, Bengaluru, Shirpur) and `data/presets.json` (Hostel 3 kW, Home 5 kW, Family 7 kW), and marked Step 1 complete in `CONTEXT.md`.
