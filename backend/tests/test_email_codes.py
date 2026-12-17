"""Emailed 6-digit codes: sign-up needs one, and a forgotten password is recovered with one."""
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.pool import StaticPool

from app.api.v1.portals import tenant_portal
from app.core import rate_limit
from app.db.models import EmailCode
from app.main import app
from app.services.tenant import account_links, email_codes as C
from tests.test_uat_handover_fixes import _SIGNUP_SCHEMA

client = TestClient(app)
EMAIL = "new@example.com"


@pytest.fixture
def eng(monkeypatch):
    e = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    EmailCode.__table__.create(e)
    with e.begin() as conn:
        for stmt in _SIGNUP_SCHEMA:
            conn.execute(text(stmt))
        conn.execute(text("ALTER TABLE tenants ADD COLUMN created_at TIMESTAMP"))
    for mod in (C, account_links, tenant_portal):
        monkeypatch.setattr(mod, "sync_engine", e)
    monkeypatch.setattr(tenant_portal.ent, "assign_plan_for_new_tenant", lambda *a, **k: None)
    rate_limit._BUCKETS.clear()
    yield e
    rate_limit._BUCKETS.clear()


@pytest.fixture
def mail(monkeypatch):
    sent = []
    monkeypatch.setattr(account_links, "send_account_email_sync", lambda to, subj, *a: sent.append((to, subj[:6])) or True)
    return sent


def _tenants(eng):
    with eng.connect() as conn:
        return conn.execute(text("SELECT COUNT(*) FROM tenants")).scalar()


def _register(code):
    return client.post("/api/v1/tenant/register", json={
        "business_name": "New Co", "email": EMAIL, "password": "Str0ng-Passw0rd!", "code": code})


def test_code_works_once_for_its_own_email_and_purpose(eng):
    code = C.issue(C.SIGNUP, EMAIL)
    assert not C.check(C.SIGNUP, "other@example.com", code)
    assert not C.check(C.RESET, EMAIL, code)
    assert C.check(C.SIGNUP, " New@Example.com ", code)
    assert not C.check(C.SIGNUP, EMAIL, code)


def test_code_is_not_stored_readably(eng):
    code = C.issue(C.SIGNUP, EMAIL)
    with eng.connect() as conn:
        assert code not in str(conn.execute(text("SELECT purpose, email, code_hash FROM email_codes")).fetchall())


def test_five_wrong_tries_kill_the_code(eng):
    code = C.issue(C.SIGNUP, EMAIL)
    wrong = "000000" if code != "000000" else "111111"
    for _ in range(C.MAX_ATTEMPTS):
        assert not C.check(C.SIGNUP, EMAIL, wrong)
    assert not C.check(C.SIGNUP, EMAIL, code)


def test_expired_and_replaced_codes_fail(eng):
    old, new = C.issue(C.RESET, EMAIL), C.issue(C.RESET, EMAIL)
    if old != new:
        assert not C.check(C.RESET, EMAIL, old)
    with eng.begin() as conn:
        conn.execute(text("UPDATE email_codes SET expires_at = :t"), {"t": datetime.utcnow() - timedelta(seconds=1)})
    assert not C.check(C.RESET, EMAIL, new)


def test_signup_creates_the_account_only_with_the_emailed_code(eng, mail):
    assert client.post("/api/v1/tenant/register/code", json={"email": EMAIL}).status_code == 200
    (to, code), = mail
    assert to == EMAIL
    for bad in ("", "12", "abcdef", "000000" if code != "000000" else "111111"):
        assert _register(bad).status_code == 400
    assert _tenants(eng) == 0
    assert _register(code).status_code == 200
    assert _tenants(eng) == 1
    assert client.post("/api/v1/tenant/register/code", json={"email": EMAIL}).status_code == 409


def test_signup_says_so_when_the_email_cannot_be_sent(eng, monkeypatch):
    monkeypatch.setattr(account_links, "send_account_email_sync", lambda *a: False)
    assert client.post("/api/v1/tenant/register/code", json={"email": EMAIL}).status_code == 503


def test_unknown_email_gets_the_same_forgot_answer_and_no_mail(eng, mail):
    r = client.post("/api/v1/tenant/password/forgot", json={"email": "nobody@example.com"})
    assert r.status_code == 200 and mail == []
    r = client.post("/api/v1/tenant/password/verify-code", json={"email": "nobody@example.com", "code": "123456"})
    assert r.status_code == 400
