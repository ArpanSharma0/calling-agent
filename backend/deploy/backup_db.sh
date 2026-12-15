#!/usr/bin/env bash
# Daily backup of the QwickCall database.
#
#   bash backend/deploy/backup_db.sh             make a backup now
#   bash backend/deploy/backup_db.sh --install   also run it every night at 02:30 (cron)
#
# Reads the database address from backend/.env. Files go to ~/qwickcall-backups (readable only by you) and are kept for
# 14 days. Old files are removed only after a new backup has been checked.
#
# Optional settings (environment):
#   BACKUP_DIR=/path          where to keep the files
#   BACKUP_KEEP_DAYS=14       how long to keep them
#   BACKUP_COPY_TO=user@other-server:/path/   also copy each file there with scp. Recommended: a backup on the same
#                             server as the database is lost together with it.
#
# Restore into an EMPTY database (never over the live one):
#   pg_restore --no-owner --no-privileges -d "postgresql://user@host/new_database" FILE.dump
set -euo pipefail
umask 077

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${ENV_FILE:-$HERE/../.env}"
DIR="${BACKUP_DIR:-$HOME/qwickcall-backups}"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
PG_IMAGE="${BACKUP_PG_IMAGE:-postgres:16-alpine}"
case "$KEEP_DAYS" in ''|*[!0-9]*) echo "BACKUP_KEEP_DAYS must be a number" >&2; exit 1;; esac

mkdir -p "$DIR"

if [ "${1:-}" = "--install" ]; then
    line="30 2 * * * BACKUP_DIR='$DIR' BACKUP_KEEP_DAYS=$KEEP_DAYS BACKUP_COPY_TO='${BACKUP_COPY_TO:-}' bash '$HERE/backup_db.sh' >> '$DIR/backup.log' 2>&1"
    { crontab -l 2>/dev/null | grep -vF "$HERE/backup_db.sh" || true; echo "$line"; } | crontab -
    echo "Installed: runs every night at 02:30 (server time). Log: $DIR/backup.log"
fi

# The password is handed over through the environment, so it never shows up in the process list or the log
[ -f "$ENV_FILE" ] || { echo "Not found: $ENV_FILE" >&2; exit 1; }
eval "$(python3 - "$ENV_FILE" <<'PY'
import shlex, sys
from urllib.parse import unquote, urlsplit
url = ""
for line in open(sys.argv[1], encoding="utf-8"):
    k, _, v = line.strip().partition("=")
    if k.strip() == "SYNC_DATABASE_URL":
        url = v.strip().strip("'\"")
u = urlsplit(url)
if not (u.scheme.startswith("postgres") and u.hostname):
    sys.exit("SYNC_DATABASE_URL in .env is missing or not a PostgreSQL address")
for k, v in dict(PGHOST=u.hostname, PGPORT=str(u.port or 5432), PGUSER=unquote(u.username or ""),
                 PGPASSWORD=unquote(u.password or ""), PGDATABASE=u.path.lstrip("/")).items():
    print(f"export {k}={shlex.quote(v)}")
PY
)"
export PGCONNECT_TIMEOUT=15

# Use the installed tools when they are new enough for the server (16), otherwise the official Docker image
if command -v pg_dump >/dev/null && [ "$(pg_dump --version | grep -oE '[0-9]+' | head -1)" -ge 16 ] && [ -z "${BACKUP_PG_IMAGE:-}" ]; then
    pg() { "$@"; }
else
    pg() { docker run --rm -i --network host -e PGHOST -e PGPORT -e PGUSER -e PGPASSWORD -e PGDATABASE -e PGCONNECT_TIMEOUT "$PG_IMAGE" "$@"; }
fi

file="$DIR/qwickcall-$(date +%Y-%m-%d_%H%M%S).dump"
trap 'rm -f "$file.part"' EXIT
pg pg_dump --format=custom --no-owner --no-privileges > "$file.part"

# A backup that can't be read is worse than none: check it lists the main tables before keeping it
contents="$(pg pg_restore --list < "$file.part")"
for table in tenants calls knowledge_chunks; do
    grep -q "TABLE DATA public $table " <<< "$contents" || { echo "Backup check failed: no data for '$table'" >&2; exit 1; }
done
mv "$file.part" "$file"
echo "$(date '+%Y-%m-%d %H:%M:%S') backup OK: $file ($(du -h "$file" | cut -f1 | tr -d ' '))"

if [ -n "${BACKUP_COPY_TO:-}" ]; then
    scp -q -o BatchMode=yes "$file" "$BACKUP_COPY_TO" && echo "Copied to the second server"
fi
find "$DIR" -maxdepth 1 -type f -name 'qwickcall-????-??-??_??????.dump' -mtime +"$KEEP_DAYS" -delete
