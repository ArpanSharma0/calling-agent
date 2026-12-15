# QwickCall

AI voice agent platform.

| Folder | What it is |
|---|---|
| `backend/` | FastAPI server: calls, AI, API. Also serves the dashboard. Details in `backend/README.md` |
| `frontend/` | React dashboard and website |

## Run on your computer
```bash
# Backend (needs backend/.env; copy backend/.env.example to start)
cd backend
python3 -m venv venv && venv/bin/pip install -r requirements.txt
venv/bin/python -m uvicorn app.main:app --host 0.0.0.0 --port 8001

# Dashboard: build it into the backend (after every frontend change)
cd frontend
npm ci
npm run build
```
While working on the dashboard, `npm run dev` gives live reload on http://localhost:3000.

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
Run only one copy of the app at a time (server or laptop): both would answer the same phone line.

## Tests
```bash
cd backend && venv/bin/python -m pytest tests
```
