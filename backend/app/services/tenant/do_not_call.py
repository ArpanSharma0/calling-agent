"""
Do Not Call list: numbers a client's AI agent must never ring.

Filled by the client (dashboard) and automatically when someone on a call says "don't call me again". It is checked when
a call is queued, again when it is dialled, and once more inside the phone client, so no path can skip it.

This is each client's own list. It is NOT the national TRAI/DND register, which has to be checked through the telecom
provider before promotional campaigns.
"""
import re
from datetime import datetime
from typing import Any, Dict, Iterable, List, Optional

from sqlalchemy import text

from app.db.session import sync_engine

MAX_PER_REQUEST = 5000


class DoNotCall(RuntimeError):
    """Raised instead of dialling a number that is on the client's Do Not Call list."""


def ensure_table(engine=None):
    with (engine or sync_engine).connect() as conn:
        conn.execute(text("""
            CREATE TABLE IF NOT EXISTS do_not_call (
                tenant_id VARCHAR(64) NOT NULL,
                phone VARCHAR(20) NOT NULL,
                source VARCHAR(32),
                note VARCHAR(255),
                created_at TIMESTAMP,
                PRIMARY KEY (tenant_id, phone)
            )"""))
        conn.commit()


def _norm(phone: Optional[str]) -> Optional[str]:
    from app.services.integrations.crm import normalize_phone
    return normalize_phone(phone)


def _owner(tenant_id: str) -> str:
    """One ID per client: some clients have an older alias ID too, and a number blocked under one must count for both."""
    from app.core.auth import tenant_alias_ids
    return sorted(tenant_alias_ids((tenant_id or "").strip()))[0]


def is_blocked(tenant_id: str, phone: str, engine=None) -> bool:
    """Database errors are raised, not swallowed: a call must not go out when the list can't be read."""
    number = _norm(phone)
    if not number:
        return False
    with (engine or sync_engine).connect() as conn:
        return conn.execute(text("SELECT 1 FROM do_not_call WHERE tenant_id = :t AND phone = :p"),
                            {"t": _owner(tenant_id), "p": number}).fetchone() is not None


def add(tenant_id: str, phones: Iterable[str], source: str = "dashboard", note: str = "", engine=None) -> Dict[str, Any]:
    good, invalid = {}, []
    for raw in phones:
        if not str(raw or "").strip():
            continue
        number = _norm(raw)
        if number:
            good[number] = True
        else:
            invalid.append(str(raw).strip()[:40])
    added = 0
    with (engine or sync_engine).connect() as conn:
        for number in good:
            added += max(0, conn.execute(text("""
                INSERT INTO do_not_call (tenant_id, phone, source, note, created_at)
                VALUES (:t, :p, :s, :n, :now) ON CONFLICT (tenant_id, phone) DO NOTHING
            """), {"t": _owner(tenant_id), "p": number, "s": source[:32], "n": (note or "")[:255], "now": datetime.utcnow()}).rowcount)
        conn.commit()
    return {"added": added, "already_listed": len(good) - added, "invalid": invalid}


def remove(tenant_id: str, phone: str, engine=None) -> bool:
    with (engine or sync_engine).connect() as conn:
        done = conn.execute(text("DELETE FROM do_not_call WHERE tenant_id = :t AND phone = :p"),
                            {"t": _owner(tenant_id), "p": _norm(phone) or phone}).rowcount
        conn.commit()
    return done > 0


def list_numbers(tenant_id: str, search: str = "", limit: int = 100, engine=None) -> Dict[str, Any]:
    digits = re.sub(r"\D", "", search or "")
    where, params = "tenant_id = :t", {"t": _owner(tenant_id)}
    if digits:
        where, params = where + " AND phone LIKE :q", {**params, "q": f"%{digits}%"}
    with (engine or sync_engine).connect() as conn:
        total = conn.execute(text(f"SELECT COUNT(*) FROM do_not_call WHERE {where}"), params).scalar()
        rows = conn.execute(text(f"SELECT phone, source, note, created_at FROM do_not_call WHERE {where} "
                                 "ORDER BY created_at DESC LIMIT :lim"), {**params, "lim": limit}).fetchall()
    from app.services.integrations.crm import _iso
    return {"total": int(total or 0),
            "numbers": [{"phone": r[0], "source": r[1], "note": r[2], "created_at": _iso(r[3])} for r in rows]}


# ---------------------------------------------------------------- "don't call me again", said on a call
# Deliberately narrow: "abhi call mat karo, kal karna" is a request for another time, not for never.
_LATER = re.compile(
    r"\b(?:now|today|tonight|tomorrow|later|right now|before|after|until|till|busy|morning|evening|afternoon|night|"
    r"abhi|aaj|kal|parso|baad|shaam|subah|raat|dopahar|baje|tab tak|jab tak|free)\b|अभी|आज|कल|बाद|शाम|सुबह|बजे", re.I)
_STOP = [re.compile(p, re.I) for p in (
    r"\b(?:don'?t|do not|never|stop)\s+(?:ever\s+)?(?:call|calling|phone|phoning|ring|ringing)\s+(?:me|us|this number|on this number|again)\b",
    r"\b(?:remove|delete|take)\s+(?:my|this)\s+(?:phone\s+|mobile\s+)?(?:number|contact)\b",
    r"\b(?:take|remove)\s+me\s+(?:off|from)\b.{0,20}\blist\b",
    r"\b(?:mujhe|mujhko|mereko|mere ko|hume|hamein|humko|dobara|dubara|phir se|aage se|kabhi|is number (?:par|pe))\b.{0,25}"
    r"\b(?:call|phone|fone)\s+(?:mat|na|nahi)\s*(?:kar|kij|kariy)\w*",
    r"\b(?:call|phone|fone)\s+(?:mat|na)\s*(?:kar|kij)\w*\s+(?:mujhe|dobara|dubara|phir se|aage se|kabhi)\b",
    r"\b(?:mera|hamara|ye|yeh)\s+(?:phone\s+|mobile\s+)?number\s+(?:\w+\s+){0,3}(?:hata|delete|remove|nikaal|nikal)\w*",
    r"(?:मुझे|दोबारा|दुबारा|फिर से|आगे से|कभी).{0,25}(?:कॉल|काल|फोन|फ़ोन)\s*(?:मत|ना|न)\s*(?:कर|कीज)",
    r"(?:मेरा|हमारा|ये|यह)\s*(?:फोन\s*|मोबाइल\s*)?नंबर.{0,20}(?:हटा|डिलीट|निकाल)",
)]


def asked_not_to_be_called(said: str) -> bool:
    t = (said or "").replace("’", "'")
    return not _LATER.search(t) and any(p.search(t) for p in _STOP)
