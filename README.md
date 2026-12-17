# QwickCall

AI voice agents that answer and make phone calls for businesses, in English, Hindi and Hinglish (plus Tamil, Telugu, Bengali, Marathi, Gujarati, Kannada, Malayalam and Punjabi). Each client gets their own agents, phone numbers, knowledge base, leads and prepaid credits.

| Folder | What it is |
|---|---|
| [`backend/`](backend/README.md) | FastAPI server: phone calls, AI, API, background jobs. Also serves the built website and dashboard |
| [`frontend/`](frontend/README.md) | React website, sign-up and sign-in, and the client, partner and admin dashboards |

## What it does
- **Calls:** answers inbound calls and places outbound ones over RP Digital (SIP), with Exotel as a second carrier. Callers can interrupt, ask for a person, or ask not to be called again.
- **Answers from the client's own facts:** uploaded PDFs and website pages. The agent is told not to invent fees, dates or promises.
- **After the call:** summary, transcript, lead status, brochure by email or WhatsApp, CRM updates and workflows.
- **Accounts:** sign-up with an emailed code, forgotten password with an emailed code, and a one-time link by email for clients added by an admin or partner.
- **Business side:** plans and limits, prepaid credits (Razorpay), partners (resellers) with their own rates, and a Do Not Call list.

## Run on your computer
You need Python 3.9+ (3.11 in production), Node 22+, PostgreSQL and `backend/.env`.
```bash
# Backend
cd backend
python3 -m venv venv && venv/bin/pip install -r requirements.txt
cp .env.example .env                       # then fill it in; skip this if you already have a .env
venv/bin/python -m app.db.init_db          # new, empty database only: creates the tables
venv/bin/python -m uvicorn app.main:app --host 0.0.0.0 --port 8001

# Website and dashboard, in a second terminal: built into the backend (again after every frontend change)
cd frontend
npm ci
npm run build
```
Open http://localhost:8001. While working on the frontend, `npm run dev` gives live reload on http://localhost:3000.

> If `.env` holds the live phone line and database, your computer answers real calls and changes real data.

## Deploy
First time, on the server:
```bash
git clone <this-repo> /opt/qwickcall
cd /opt/qwickcall
# copy backend/.env from a safe place to /opt/qwickcall/backend/.env
docker compose up -d --build
```
Every update after that:
```bash
cd /opt/qwickcall && git pull && docker compose up -d --build
```
**Run only one copy of the app at a time** (server or laptop): both would answer the same phone line.

Before going live, go through the [go-live checklist](backend/README.md#go-live-checklist).

## Tests
```bash
cd backend
venv/bin/pip install -r requirements-dev.txt
venv/bin/python -m pytest -q
```
Some tests add temporary clients to the database in `backend/.env`, so point it at a test database.

## Secrets
`backend/.env` holds every password and key. It is never committed: share it through a password manager, not chat or email.

---
Proprietary and confidential.
