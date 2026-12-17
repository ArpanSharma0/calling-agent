"""
6-digit codes sent by email: proving an address at sign-up, and getting back in after a forgotten password.

Only an HMAC of the code is stored (a plain hash of 6 digits could be reversed in a moment). A code expires after
10 minutes, works once, and dies after MAX_ATTEMPTS wrong tries. Asking for a new one cancels the earlier one.
"""
import hashlib
import hmac
import secrets
import uuid
from datetime import datetime, timedelta

from sqlalchemy import text

from app.config import settings
from app.db.session import sync_engine

SIGNUP, RESET = "signup", "reset"
LIFETIME = timedelta(minutes=10)
MAX_ATTEMPTS = 5


def _digest(code_id: str, code: str) -> str:
    return hmac.new(settings.JWT_SECRET_KEY.encode(), f"email-code:{code_id}:{code}".encode(), hashlib.sha256).hexdigest()


def issue(purpose: str, email: str) -> str:
    """A new code for this address; the caller emails it."""
    code, code_id, now = f"{secrets.randbelow(10 ** 6):06d}", uuid.uuid4().hex, datetime.utcnow()
    email = email.strip().lower()
    with sync_engine.begin() as conn:
        conn.execute(text("DELETE FROM email_codes WHERE expires_at < :old"), {"old": now - timedelta(days=1)})
        conn.execute(text("UPDATE email_codes SET used_at = :now WHERE purpose = :p AND email = :e AND used_at IS NULL"),
                     {"now": now, "p": purpose, "e": email})
        conn.execute(text("""
            INSERT INTO email_codes (code_id, purpose, email, code_hash, attempts, expires_at, created_at)
            VALUES (:id, :p, :e, :h, 0, :exp, :now)
        """), {"id": code_id, "p": purpose, "e": email, "h": _digest(code_id, code), "exp": now + LIFETIME, "now": now})
    return code


def check(purpose: str, email: str, code: str) -> bool:
    """True once for the right code. Every try is counted before it is compared, so parallel guesses can't get
    around the limit."""
    code = "".join(ch for ch in (code or "") if ch in "0123456789")
    if len(code) != 6:
        return False
    now = datetime.utcnow()
    with sync_engine.begin() as conn:
        row = conn.execute(text("""
            UPDATE email_codes SET attempts = attempts + 1
            WHERE purpose = :p AND email = :e AND used_at IS NULL AND expires_at > :now AND attempts < :max
            RETURNING code_id, code_hash
        """), {"p": purpose, "e": email.strip().lower(), "now": now, "max": MAX_ATTEMPTS}).fetchone()
        if not row or not hmac.compare_digest(row[1], _digest(row[0], code)):
            return False
        used = conn.execute(text("UPDATE email_codes SET used_at = :now WHERE code_id = :id AND used_at IS NULL"),
                            {"now": now, "id": row[0]})
        return used.rowcount == 1
