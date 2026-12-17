# QwickCall backend

FastAPI server for the whole product: live phone calls, AI answers, the API, background jobs, and the built website and dashboard.

- [How a call works](#how-a-call-works)
- [Features](#features)
- [Set up](#set-up)
- [Settings](#settings)
- [Deploy](#deploy) and [go-live checklist](#go-live-checklist)
- [Folders](#folders)
- [API](#api)
- [Tests and tools](#tests-and-tools)

## How a call works
```mermaid
flowchart LR
    Caller([Caller]) <--> Carrier["RP Digital (SIP)<br/>or Exotel"]
    Carrier <--> Turn["Turn taking<br/>pauses, interruptions"]
    Turn --> STT["Speech to text<br/>Sarvam, backup Deepgram"]
    STT --> LLM["Answer<br/>Groq, then Gemini,<br/>then built-in replies"]
    KB["Client's knowledge base"] --> LLM
    LLM --> TTS["Voice<br/>Sarvam, backup Edge"]
    TTS --> Carrier
    LLM -.-> After["After the call<br/>summary, lead, CRM,<br/>workflows, billing"]
```
1. The dialled number decides which client and which agent answers.
2. When the caller stops talking, their words are transcribed. The knowledge base is searched on the server itself (`all-MiniLM-L6-v2` plus a reranker), with no outside service.
3. The model writes a short reply, which is spoken sentence by sentence as it arrives.
4. If a provider stalls or fails, the next one takes over, so the caller is not left in silence.

**Models:** `openai/gpt-oss-20b` on Groq, with `openai/gpt-oss-120b` when it is rate-limited, then Gemini Flash Lite if `GEMINI_API_KEY` is set. Sarvam `saaras:v3` listens and `bulbul:v3` speaks (voice `ritu`).

**Faster replies:** on a Groq plan with at least 30,000 tokens a minute, the answer is prepared while the caller is finishing (`LLM_EARLY_ANSWERS=auto`). It switches itself on after an upgrade.

**Measured on 16 Dec 2026** (simulated calls on the free Groq plan, no phone-line delay): first sound about 0.5 s with fillers on; the answer itself about 1.6 s (middle value), slowest 3.2 s. Replies averaged 24 words.

**Cost:** the target is an average of ₹2.00 a minute (±0.20) for Groq and Sarvam together; the server and RP Digital are not counted. Each call's cost is saved in `call_costs`. See the average with `venv/bin/python scripts/cost_report.py`.

## Features
| Area | What it does |
|---|---|
| Agents | Several agents per client, each with its own name, role, voice, language, greeting and transfer number. Any number can be pointed at any agent |
| Languages | English, Hindi and Hinglish, following the caller. Also Tamil, Telugu, Bengali, Marathi, Gujarati, Kannada, Malayalam and Punjabi |
| Knowledge | PDFs and website pages, kept separate for each client |
| People | Transfers to a person when asked. If the plan has no transfer, or nobody is free, it takes details for a callback |
| Do Not Call | Numbers on a client's list are never dialled. Saying "don't call me again" adds the caller |
| Brochure | Sent by email or WhatsApp during the call |
| CRM | Leads come in by webhook and are called within calling hours; results go back. Connectors: Zoho, LeadSquared, Freshsales, HubSpot, Pipedrive, Bitrix24 |
| Workflows | Steps after a new lead or an inbound call: AI call, wait, if/else, CRM, Google Sheets and Calendar, email, WhatsApp, Slack |
| Chat | Website chat and a WhatsApp bot using the same knowledge |
| Plans | Trial, Starter, Growth, Business, Enterprise: features and limits per client, with admin overrides. Clients with no plan set are unlimited |
| Credits | 1 credit = ₹1. An outbound call needs at least 15 credits and an inbound one 10. Online recharge through Razorpay |
| Partners | Resellers with their own branding, wholesale rate and clients |

### Accounts and passwords
| When | What happens |
|---|---|
| Sign-up | A 6-digit code is emailed. The account is created only with the right code, on the trial plan with 0 credits |
| Forgotten password | A 6-digit code is emailed, then the client chooses a new password |
| Admin or partner adds a client | A one-time link is emailed and the client chooses their password. If the email can't be sent, the link is shown to the admin instead |

Codes last 10 minutes, work once and stop after 5 wrong tries. Welcome links last 7 days. Only hashes are stored. Signing in with the right password needs no code. Admins and partners have no emailed reset: use `scripts/set_password.py`.

## Set up
You need Python 3.9+ (production uses 3.11) and PostgreSQL. Redis is optional.
```bash
python3 -m venv venv
venv/bin/pip install -r requirements.txt
cp .env.example .env                     # then fill it in
venv/bin/python -m app.db.init_db        # new, empty database: creates the tables and the admin account
venv/bin/python -m uvicorn app.main:app --host 0.0.0.0 --port 8001
```
Build the dashboard from `../frontend` with `npm ci && npm run build`. Then open http://localhost:8001, or http://localhost:8001/docs for the API.

Startup adds the newer tables by itself (credits, orders, codes, password links, call costs, CRM queue, plans, workflows, Do Not Call). `init_db` creates the rest and is safe to run again after an update.

## Settings
Everything is read from `.env`. [`.env.example`](.env.example) lists the common ones and [`app/config.py`](app/config.py) has the full list with defaults.

**Needed**
| Setting | Notes |
|---|---|
| `DATABASE_URL`, `SYNC_DATABASE_URL` | The same database twice: `postgresql+asyncpg://…` and `postgresql://…` |
| `JWT_SECRET_KEY` | 32+ random characters. Production will not start without it |
| `GROQ_API_KEY` | Answers. The free plan allows only about 5 to 8 calls a day |
| `SARVAM_API_KEY` | Listening and speaking. Set `STT_ENGINE=sarvam` and `TTS_ENGINE=sarvam` |
| `RPDIGITAL_SIP_USER`, `RPDIGITAL_SIP_PASSWORD`, `RPDIGITAL_ASTERISK_HOST`, `RPDIGITAL_ASTERISK_PORT`, `RPDIGITAL_ASTERISK_PATH`, `RPDIGITAL_DID_NUMBER` | The main phone line |
| `APP_URL` | Public https address of the dashboard. Links in account emails use it |
| `BASE_URL` | Public https address for webhooks. Also used for email links when `APP_URL` is empty |
| `EMAIL_PROVIDER`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL` | `EMAIL_PROVIDER=smtp` or `sendgrid`. Sign-up and forgotten passwords need working email. For Gmail, use an app password |
| `ENVIRONMENT` | `production` on the server (Docker sets it) |

**Recommended**
| Setting | Notes |
|---|---|
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Platform admin sign-in |
| `SECRETS_ENCRYPTION_KEY` | Encrypts clients' saved passwords and tokens. Set it before going live and keep it safe |
| `DEEPGRAM_API_KEY`, `GEMINI_API_KEY` | Backups for listening and for answers |
| `REDIS_URL` | Optional answer cache, off unless `ENABLE_SEMANTIC_ANSWER_CACHE=true` |
| `DEFAULT_TENANT_ID` | Client that handles calls and chats nobody owns. Empty: they are refused |
| `EXOTEL_WEBHOOK_TOKEN` | Needed if Exotel is used. Without it, Exotel webhooks are open to anyone |
| `WHATSAPP_PROVIDER`, `WHATSAPP_APP_SECRET` | `meta` or `twilio`. The default, `mock`, sends nothing |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Online recharge |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Workflow step "Add row to Google Sheet" |

**Fine tuning**
| Setting | Default | What it does |
|---|---|---|
| `ENABLE_CONVERSATIONAL_FILLERS` | `false` | Short "Ji" or "Okay" while the answer is being prepared |
| `LLM_EARLY_ANSWERS` | `auto` | `on`, `off` or `auto` (see above) |
| `LLM_MAX_SPOKEN_WORDS`, `LLM_MAX_SPOKEN_CHARS` | `50`, `280` | Longest reply on a call |
| `SARVAM_STT_TIMEOUT_S`, `SARVAM_CONNECT_TIMEOUT_S`, `SARVAM_FIRST_AUDIO_TIMEOUT_S` | `1.5` | How long to wait for Sarvam before using the backup |
| `BARGE_IN_ENERGY_THRESHOLD` | `800` | How loud a caller must be to interrupt |
| `MAX_CALL_DURATION_SECONDS` | `900` | Longest call |

## Deploy
One Docker image holds the dashboard and the API. Run these from the repository root:
```bash
docker compose up -d --build
docker compose logs -f qwickcall-app
```
- `deploy/setup_vps.sh` prepares a new Ubuntu or Debian server. `deploy/nginx.conf` is the web server config; change `yourdomain.com` in it.
- The app listens only on `127.0.0.1:8001`, so nginx must be in front of it.
- PostgreSQL and Redis are not included: they are the ones in `.env`.
- **One process only.** No `--workers`, no second copy. Phone line registration, live calls and rate limits are kept in memory.

### Go-live checklist
- [ ] Groq on a paid plan, and enough Sarvam credit
- [ ] `APP_URL` and `BASE_URL` set to the real https domain
- [ ] `ENVIRONMENT=production`, with strong `JWT_SECRET_KEY`, `SECRETS_ENCRYPTION_KEY` and `ADMIN_PASSWORD`
- [ ] A sign-up code and a welcome email arrive in the inbox, and the welcome link opens
- [ ] Razorpay live keys and the webhook `https://<your-domain>/api/v1/payments/razorpay/webhook`
- [ ] Database and Redis not reachable from the public internet
- [ ] Nightly backup on: `bash deploy/backup_db.sh --install`
- [ ] Every other copy of the app stopped, including on laptops
- [ ] 5 or 6 real test calls, then check the answers, the delay and `scripts/cost_report.py`

## Folders
```
backend/
├── app/
│   ├── main.py              Startup, background workers, pages
│   ├── config.py            All settings
│   ├── api/v1/
│   │   ├── telephony/       RP Digital and Exotel audio, outbound calls
│   │   ├── portals/         Client, partner and admin APIs; credits, plans, Do Not Call
│   │   ├── integrations/    CRM webhook and connectors
│   │   ├── workflows/       Workflow API
│   │   ├── chat/            Website chat, WhatsApp, landing page demo
│   │   ├── analytics/       Dashboard numbers
│   │   └── simulator/       Test lab in the browser
│   ├── core/                Sign-in, encryption, rate limits, live sessions, SIP client and audio
│   ├── services/
│   │   ├── ai/              Answers, speech to text, voices, languages
│   │   ├── voice_agent/     Conversation flow, turn taking, fillers, lead capture
│   │   ├── knowledge/       Search, PDF reading, answer cache
│   │   ├── tenant/          Clients, credits, plans, email codes, password links, Do Not Call
│   │   ├── integrations/    CRM call queue and connectors
│   │   ├── workflows/       Workflow engine and steps
│   │   ├── messaging/       Brochures by email and WhatsApp
│   │   └── telemetry/       Call records, costs, summaries
│   ├── db/                  Tables, connections, init_db
│   └── routers/             Old import paths, kept for compatibility
├── deploy/                  Server setup, nginx, database backup
├── docs/                    UAT handover notes (Nov 2026; some points have been fixed since)
├── scripts/                 Cost report, passwords, client set-up
├── static/                  Built dashboard (not committed) and two standalone pages
└── tests/
```

## API
Interactive docs are at `/docs`. Signed-in calls send `Authorization: Bearer <token>`, and each client can only reach their own data.

**Accounts**
| Method | Path | What it does |
|---|---|---|
| POST | `/api/v1/tenant/register/code` | Sign-up, step 1: emails a 6-digit code |
| POST | `/api/v1/tenant/register` | Sign-up, step 2: creates the account. Needs the `code` |
| POST | `/api/v1/tenant/login` | Client sign-in |
| POST | `/api/v1/tenant/password/forgot` | Emails a reset code if the address has an account |
| POST | `/api/v1/tenant/password/verify-code` | Swaps the code for a one-time token |
| POST | `/api/v1/tenant/password/set` | Sets the password with that token or a welcome link, and signs in |
| POST | `/api/v1/admin/login`, `/api/v1/reseller/login` | Admin and partner sign-in |

**Client workspace**
| Path | What it covers |
|---|---|
| `/api/v1/tenant/details/{tenant_id}` | Profile, balance, numbers |
| `/api/v1/tenant/{tenant_id}/agents` | Create, change and delete agents |
| `/api/v1/tenant/upload-knowledge-pdf`, `/api/v1/tenant/scrape-website`, `/api/v1/tenant/knowledge` | Knowledge base |
| `/api/v1/tenant/available-numbers`, `/api/v1/tenant/assign-number`, `/api/v1/tenant/assign-agent-to-did` | Phone numbers |
| `/api/v1/tenant/leads` | Leads |
| `/api/v1/tenant/do-not-call` | Do Not Call list |
| `/api/v1/tenant/credits`, `/api/v1/tenant/credits/order`, `/api/v1/tenant/credits/verify` | Balance and recharge |
| `/api/v1/tenant/entitlements`, `/api/v1/tenant/feature-requests` | Plan, limits and requests for more |

**Calls**
| Method | Path | What it does |
|---|---|---|
| POST | `/api/call/outbound` | Place an AI call |
| GET | `/api/call/recent`, `/api/call/active-calls` | Past and live calls |
| GET | `/api/call/{call_id}/transcript` | Transcript |
| WebSocket | `/sip/stream` | RP Digital audio (internal) |
| WebSocket | `/media-stream`, `/exotel/stream` | Exotel audio |
| GET, POST | `/exotel/voicebot-connect`, `/exotel/passthru` | Exotel applets (with `?token=`) |

**CRM, workflows, chat and payments**
| Path | What it does |
|---|---|
| `/api/v1/crm/webhook/{tenant_id}` | A CRM sends a lead, the AI calls it |
| `/api/v1/crm/connectors`, `/api/v1/crm/settings`, `/api/v1/crm/requests` | CRM connections, settings and call queue |
| `/api/v1/workflows`, `/api/v1/workflows/hook/{workflow_id}` | Workflows, and the address that receives their leads |
| `/api/v1/chat/start`, `/api/v1/chat/message`, `/api/v1/chat/stream` | Website chat |
| `/api/v1/whatsapp/webhook` | WhatsApp messages |
| `/api/v1/payments/razorpay/webhook` | Razorpay payments |

**Admin and partners**
| Path | What it covers |
|---|---|
| `/api/v1/admin/overview`, `/api/v1/admin/system-health` | Platform numbers and status |
| `/api/v1/admin/tenants`, `/api/v1/admin/resellers`, `/api/v1/admin/pool` | Clients, partners, phone numbers |
| `/api/v1/admin/entitlements`, `/api/v1/admin/feature-requests` | Plans, limits and requests |
| `/api/v1/admin/tenants/{tenant_id}/login-link`, `/api/v1/reseller/clients/{tenant_id}/login-link` | Email a client a new password link |
| `/api/v1/reseller/overview`, `/api/v1/reseller/clients`, `/api/v1/reseller/branding` | Partner console |

`GET /health` is the public health check.

## Tests and tools
```bash
venv/bin/pip install -r requirements-dev.txt
venv/bin/python -m pytest -q
```
Some tests add temporary clients to the database in `.env`, so use a test database.

| Command | What it does |
|---|---|
| `venv/bin/python scripts/cost_report.py 7` | Average cost per minute over the last 7 days |
| `venv/bin/python scripts/set_password.py admin <email>` | Set a password (`tenant`, `reseller` or `admin`) |
| `bash deploy/backup_db.sh` | Back up the database now (`--install` for every night at 02:30) |
| `venv/bin/python make_call.py <number>` | Exotel-only test call. **It really rings the number** |

Client-specific scripts in `scripts/` (`activate_*`, `ingest_*`) change live client data: read them before running.

---
Proprietary and confidential.
