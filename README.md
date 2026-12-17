# GeyserGuard

**A zero-hardware winter morning load scheduler and city peak-load advisor that prevents MCB trips and peak-tariff spikes for Indian homes and hostels.**

Built by **Team GMR** (Rohit Patil, Mrunal Bhavsar, Gautami Desale) for **Winter Hacks (WeMakeDevs x AWS Builder Center)**.

---

## Why GeyserGuard?

During Indian winter mornings, running high-wattage appliances simultaneously—such as a storage geyser (2000 W), room heater (1500–2000 W), electric kettle (1500 W), and induction cooktop (1800 W)—frequently trips MCB breakers in 3 kW hostels and 5 kW homes and pushes consumption into peak electricity tariff hours.

GeyserGuard solves this in pure software across two layers:
1. **Macro Layer — City Peak-Load Advisor:** Displays live peak vs. off-peak grid status, a 24-hour tariff/load curve, and actionable tips for the selected Indian city immediately on load.
2. **Micro Layer — Morning Load Scheduler & Conflict Engine:** Computes a staggered, conflict-free appliance schedule within your breaker limit (`W`/`kW`) and deadlines—or returns concrete, one-click trade-off suggestions when a combination is physically impossible.

---

## AWS Architecture Overview

```text
User Browser
    │
    ▼
AWS Amplify (React + Vite + Tailwind + Recharts)
    │  HTTPS (REST / JSON)
    ▼
Amazon API Gateway
    ├──► AWS Lambda: city_advisor  ──► Amazon DynamoDB (GeyserGuardData)
    └──► AWS Lambda: optimizer     ──► Amazon DynamoDB (GeyserGuardData)
            │
            ├──► Amazon CloudWatch (Structured logs & execution traces)
            └──► Amazon EventBridge + Amazon SNS (Optional timed alerts)
```

| AWS Service | Role in GeyserGuard |
| :--- | :--- |
| **AWS Amplify** | Hosts the React + Vite frontend (`frontend/`). |
| **Amazon API Gateway** | Exposes HTTP/REST endpoints to the frontend client. |
| **AWS Lambda** | Runs Python serverless functions for city tariff lookup (`backend/city_advisor/`) and morning load optimization (`backend/optimizer/`). |
| **Amazon DynamoDB** | Single-table store (`GeyserGuardData`, keys `pk` / `sk`) seeded from `data/`. |
| **Amazon CloudWatch** | Captures Lambda execution logs, conflict diagnostics, and latency metrics. |
| **Amazon EventBridge & SNS** | Optional scheduled reminders to switch appliances on/off on time. |

---

## Repository Structure

```text
WinterHack/
├── frontend/                  # React + Vite + Tailwind + Recharts UI
├── backend/
│   ├── optimizer/             # AWS Lambda: scheduling + conflict & trade-off engine
│   └── city_advisor/          # AWS Lambda: DynamoDB city peak/off-peak advisor
├── data/
│   ├── cities_tariffs.json    # 5 Indian cities: Mumbai, Pune, Delhi, Bengaluru, Shirpur
│   └── presets.json           # Hostel (3 kW), Home (5 kW), Family (7 kW) presets
├── CONTEXT.md                 # Living project context & architecture
├── RULEBOOK.md                # Hackathon rules, conventions, AI log & progress log
└── README.md                  # Project overview & AWS setup guide
```

---

## Setup & Deployment

> **Status:** Step 1 scaffold complete. Frontend, Lambda handlers, and AWS deployment instructions will be added in upcoming steps.

---

## AI Tools Disclosure

All AI coding tools used during development are tracked in [`RULEBOOK.md`](./RULEBOOK.md) and will be listed here prior to final submission.
