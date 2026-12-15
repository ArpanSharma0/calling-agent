# One image for the whole product: builds the dashboard (frontend/), then the API (backend/) that serves it.
# Build from the repository root: docker compose up -d --build
FROM node:22-slim AS dashboard
WORKDIR /frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN BUILD_OUT_DIR=/dashboard npm run build

# Use official lightweight Python 3.11 image
FROM python:3.11-slim

# Prevent Python from writing .pyc files and buffer stdout/stderr
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

# Install system dependencies (ffmpeg for audio processing support, libopus for WebRTC)
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    libopus-dev \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Set working directory
WORKDIR /app

# Install the exact, tested dependency versions (requirements.txt only has lower bounds, so a rebuild could pull
# a breaking release of websockets / groq / aiortc / av into production)
# The CPU build of torch: the server has no graphics card, and the default one adds several GB of NVIDIA libraries
COPY backend/requirements.txt backend/requirements.lock ./
RUN pip install --no-cache-dir --extra-index-url https://download.pytorch.org/whl/cpu -r requirements.lock

# Pre-cache HuggingFace SentenceTransformer model weights at build time (prevents startup timeouts)
# into a shared, world-readable cache so the unprivileged runtime user can load them
ENV HF_HOME=/opt/hf-cache
RUN python -c "from sentence_transformers import SentenceTransformer, CrossEncoder; SentenceTransformer('all-MiniLM-L6-v2'); CrossEncoder('cross-encoder/ms-marco-MiniLM-L-6-v2')"

# Copy application files
COPY backend/app/ ./app/
COPY backend/scripts/ ./scripts/
COPY backend/static/ ./static/
COPY backend/make_call.py ./
COPY --from=dashboard /dashboard/ ./static/

# Run as an unprivileged user; brochure uploads are written under /app/data
RUN useradd --create-home --uid 10001 qwickcall && mkdir -p /app/data && chown -R qwickcall /app/data \
    && chmod -R a+rX /opt/hf-cache
USER qwickcall

# The app folder is read-only for this user, so the SIP debug log goes to the data volume
ENV SIP_DEBUG_LOG=/app/data/sip_debug.log

# Uploaded brochures live here; mount a persistent volume (e.g. -v qwickcall-data:/app/data) or they are lost on redeploy
VOLUME ["/app/data"]

# Expose FastAPI server port
EXPOSE 8001

# Run uvicorn server in production mode
# --proxy-headers makes request.client the real caller behind a trusted reverse proxy (used by rate limiting);
# narrow FORWARDED_ALLOW_IPS to your proxy's address in production.
ENV FORWARDED_ALLOW_IPS="127.0.0.1"
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port 8001 --proxy-headers --forwarded-allow-ips \"$FORWARDED_ALLOW_IPS\""]
