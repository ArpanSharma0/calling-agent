"""
Client password links.

Nobody sets a client's password for them. When an admin or partner creates a client, the client gets a welcome
email with a link to choose their own password. A client who forgets theirs gets a 6-digit code by email
(see email_codes.py); the right code is exchanged for a reset token that the same set-password page uses.

Each link holds a random one-time token. Only its sha256 is stored, it expires (welcome: 7 days, reset: 1 hour),
it works once, and using any link cancels the client's other open links.
"""
import hashlib
import html
import secrets
import smtplib
import ssl
from datetime import datetime, timedelta
from email.message import EmailMessage
from typing import Any, Dict, Optional

import httpx
from sqlalchemy import text

from app.config import settings
from app.db.session import sync_engine
from app.services.tenant import email_codes

LIFETIME = {"invite": timedelta(days=7), "reset": timedelta(hours=1)}


def _hash(token: str) -> str:
    return hashlib.sha256((token or "").encode()).hexdigest()


def app_url() -> str:
    """The dashboard's public address. Always from configuration, never from the request: a forged Host or
    Origin header must not be able to point a client's password link at someone else's site."""
    return (settings.APP_URL or settings.BASE_URL or "http://localhost:8001").rstrip("/")


def create_token(tenant_id: str, purpose: str, created_by: str = "") -> str:
    """A new one-time token for this client; their earlier open ones of the same kind stop working."""
    token = secrets.token_urlsafe(32)
    now = datetime.utcnow()
    with sync_engine.begin() as conn:
        conn.execute(text("UPDATE password_links SET used_at = :now WHERE tenant_id = :tid AND purpose = :p AND used_at IS NULL"),
                     {"now": now, "tid": tenant_id, "p": purpose})
        conn.execute(text("""
            INSERT INTO password_links (token_hash, tenant_id, purpose, expires_at, created_by, created_at)
            VALUES (:h, :tid, :p, :exp, :by, :now)
        """), {"h": _hash(token), "tid": tenant_id, "p": purpose, "exp": now + LIFETIME[purpose], "by": created_by[:128], "now": now})
    return token


def create_link(tenant_id: str, purpose: str, created_by: str = "") -> str:
    return f"{app_url()}/set-password?token={create_token(tenant_id, purpose, created_by)}"


def look_up(token: str) -> Optional[Dict[str, Any]]:
    """The client a link belongs to, if the link is still valid."""
    if not token or len(token) > 200:
        return None
    with sync_engine.connect() as conn:
        row = conn.execute(text("""
            SELECT l.tenant_id, l.purpose, l.expires_at, l.used_at, t.business_name, t.email, t.status
            FROM password_links l JOIN tenants t ON t.tenant_id = l.tenant_id
            WHERE l.token_hash = :h
        """), {"h": _hash(token)}).fetchone()
    if not row or row[3] is not None or row[2] < datetime.utcnow():
        return None
    return {"tenant_id": row[0], "purpose": row[1], "business_name": row[4] or row[0], "email": row[5] or "", "status": row[6]}


def use_link(token: str, password_hash: str) -> Optional[str]:
    """Sets the password and spends the link (and every other open link for this client). Returns the tenant id,
    or None when the link is unknown, used or expired. Safe against two submits of the same link."""
    now = datetime.utcnow()
    with sync_engine.begin() as conn:
        row = conn.execute(text("""
            UPDATE password_links SET used_at = :now
            WHERE token_hash = :h AND used_at IS NULL AND expires_at > :now
            RETURNING tenant_id
        """), {"now": now, "h": _hash(token)}).fetchone()
        if not row:
            return None
        tenant_id = row[0]
        conn.execute(text("UPDATE tenants SET password_hash = :pwd WHERE tenant_id = :tid"), {"pwd": password_hash, "tid": tenant_id})
        conn.execute(text("UPDATE password_links SET used_at = :now WHERE tenant_id = :tid AND used_at IS NULL"),
                     {"now": now, "tid": tenant_id})
    return tenant_id


# ── Account email (sent by QwickCall itself, not through a client's own mail settings) ──────────────────────

def _button(label: str, link: str) -> str:
    e = html.escape
    return f"""<tr><td style="padding-bottom:28px"><a href="{e(link)}" style="display:inline-block;background:#0066cc;color:#fff;text-decoration:none;font-size:16px;font-weight:500;padding:13px 26px;border-radius:980px">{e(label)}</a></td></tr>
<tr><td style="font-size:13px;line-height:1.5;color:#6e6e73;padding-bottom:8px">If the button doesn't work, copy this link into your browser:<br><a href="{e(link)}" style="color:#0066cc;word-break:break-all">{e(link)}</a></td></tr>"""


def _code(code: str) -> str:
    return ('<tr><td style="padding-bottom:28px"><div style="background:#f5f5f7;border-radius:14px;padding:20px;text-align:center;'
            f'font-size:34px;font-weight:600;letter-spacing:10px">{html.escape(code)}</div></td></tr>')


def _layout(title: str, intro: str, action: str, footer: str) -> str:
    e = html.escape
    return f"""<!doctype html><html><body style="margin:0;background:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#1d1d1f">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border-radius:18px;padding:36px 32px">
<tr><td style="font-size:15px;font-weight:600;letter-spacing:-.2px;padding-bottom:24px">QwickCall</td></tr>
<tr><td style="font-size:24px;font-weight:600;letter-spacing:-.4px;line-height:1.25;padding-bottom:12px">{e(title)}</td></tr>
<tr><td style="font-size:16px;line-height:1.5;color:#424245;padding-bottom:28px">{intro}</td></tr>
{action}
<tr><td style="font-size:13px;line-height:1.5;color:#6e6e73;padding-top:16px;border-top:1px solid #e8e8ed">{e(footer)}</td></tr>
</table></td></tr></table></body></html>"""


def _smtp_send(msg: EmailMessage) -> None:
    with smtplib.SMTP(settings.SMTP_HOST, int(settings.SMTP_PORT or 587), timeout=15) as s:
        s.starttls(context=ssl.create_default_context())
        s.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
        s.send_message(msg)


def send_account_email_sync(to_email: str, subject: str, body_text: str, body_html: str) -> bool:
    """Send one account email through the platform's own mail settings. Returns True when handed to the provider."""
    provider = (settings.EMAIL_PROVIDER or "mock").lower()
    try:
        if provider == "sendgrid" and settings.SENDGRID_API_KEY:
            payload = {
                "personalizations": [{"to": [{"email": to_email}]}],
                "from": {"email": settings.SENDGRID_FROM_EMAIL or settings.SMTP_FROM_EMAIL, "name": "QwickCall"},
                "subject": subject,
                "content": [{"type": "text/plain", "value": body_text}, {"type": "text/html", "value": body_html}],
            }
            res = httpx.post("https://api.sendgrid.com/v3/mail/send", json=payload, timeout=10.0,
                             headers={"Authorization": f"Bearer {settings.SENDGRID_API_KEY}"})
            if res.status_code in (200, 202):
                return True
            print(f"[AccountEmail] SendGrid {res.status_code}: {res.text[:200]}")
            return False
        if provider == "smtp" and settings.SMTP_USER and settings.SMTP_PASSWORD:
            msg = EmailMessage()
            msg["Subject"] = subject
            msg["From"] = f"QwickCall <{settings.SMTP_FROM_EMAIL or settings.SMTP_USER}>"
            msg["To"] = to_email
            msg.set_content(body_text)
            msg.add_alternative(body_html, subtype="html")
            _smtp_send(msg)
            return True
        print(f"[AccountEmail] No email provider configured; not sent to {to_email}")  # the subject may hold a code
        return False
    except Exception as e:
        print(f"[AccountEmail] Could not send to {to_email}: {type(e).__name__}: {e}")
        return False


def send_welcome(tenant_id: str, email: str, business_name: str, invited_by: str = "") -> Dict[str, Any]:
    """Welcome email with a link to set the first password. Returns {sent, link}; the caller shows the link to the
    admin/partner only when the email could not be sent, so they can pass it on themselves."""
    link = create_link(tenant_id, "invite", created_by=invited_by)
    name = html.escape(business_name or "your business")
    sent = send_account_email_sync(
        email,
        "Set up your QwickCall account",
        f"Your QwickCall workspace for {business_name} is ready.\n\nChoose your password to sign in:\n{link}\n\n"
        f"This link works once and expires in 7 days. Your client ID is {tenant_id}.",
        _layout("Your QwickCall workspace is ready.",
                f"An account has been created for <b>{name}</b>. Choose a password to sign in and meet your AI counselor.",
                _button("Set your password", link),
                f"This link works once and expires in 7 days. You can sign in with this email or your client ID, {tenant_id}."),
    )
    return {"sent": sent, "link": None if sent else link}


def _active_tenant(email: str):
    with sync_engine.connect() as conn:
        return conn.execute(text("""
            SELECT tenant_id, business_name, email FROM tenants
            WHERE LOWER(email) = LOWER(:e) AND COALESCE(status, 'active') = 'active'
            ORDER BY created_at LIMIT 1
        """), {"e": email}).fetchone()


def send_signup_code(email: str) -> bool:
    """Sign-up: a code that proves the address is theirs. False when the email could not be sent."""
    code = email_codes.issue(email_codes.SIGNUP, email)
    return send_account_email_sync(
        email,
        f"{code} is your QwickCall code",
        f"Your QwickCall sign-up code is {code}\n\nIt works once and expires in 10 minutes. Never share it with anyone. "
        "If you didn't try to create an account, ignore this email.",
        _layout("Confirm your email.", "Enter this code to finish creating your QwickCall account.", _code(code),
                "This code works once and expires in 10 minutes. Never share it with anyone. If you didn't try to create an account, ignore this email."),
    )


def send_reset_code(email: str) -> None:
    """Forgot password: emails a code if this address belongs to an active client. Says nothing either way."""
    row = _active_tenant(email)
    if not row:
        return
    code = email_codes.issue(email_codes.RESET, email)
    send_account_email_sync(
        row[2],
        f"{code} is your QwickCall code",
        f"We got a request to reset the password for {row[1] or row[0]}.\n\nYour code is {code}\n\n"
        "It works once and expires in 10 minutes. Never share it with anyone. If you didn't ask for this, ignore this email: "
        "your password stays the same.",
        _layout("Reset your password.",
                f"We got a request to reset the password for <b>{html.escape(row[1] or row[0])}</b>. Enter this code to continue.",
                _code(code),
                "This code works once and expires in 10 minutes. Never share it with anyone. If you didn't ask for this, ignore this email: your password stays the same."),
    )


def exchange_reset_code(email: str, code: str) -> Optional[str]:
    """The right code gives a one-time token to set a new password with; None for a wrong or expired code."""
    if not email_codes.check(email_codes.RESET, email, code):
        return None
    row = _active_tenant(email)
    return create_token(row[0], "reset", created_by="forgot-password") if row else None
