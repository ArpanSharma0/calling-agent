"""Saving the brochure page must never delete or change a client's saved SMTP details by accident."""
import json

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.pool import StaticPool

from app.api.v1.portals import tenant_portal as tp
from app.core.secrets_box import decrypt_secret

AUTH = {"role": "tenant", "tenant_id": "t1", "sub": "t1"}


@pytest.fixture()
def save(monkeypatch):
    eng = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
    with eng.begin() as c:
        c.execute(text("CREATE TABLE tenant_config (config_id TEXT, tenant_id TEXT, version INT, business_rules TEXT, is_active BOOL)"))
        c.execute(text("INSERT INTO tenant_config VALUES ('c1','t1',1,'{}',1)"))
    monkeypatch.setattr(tp, "sync_engine", eng)
    monkeypatch.setattr(tp, "resolve_tenant_scope", lambda auth, tid: tid)

    def _save(**kw):
        tp.update_messaging_settings(tp.MessagingSettingsRequest(tenant_id="t1", **kw), AUTH)
        with eng.connect() as c:
            return json.loads(c.execute(text("SELECT business_rules FROM tenant_config")).scalar())
    _save(smtp_host="smtp.hostinger.com", smtp_port=465, smtp_user="a@b.in", smtp_password="secret")
    return _save


@pytest.mark.parametrize("hidden", [{}, {"smtp_host": "", "smtp_user": "", "smtp_password": ""}])
def test_saving_with_the_smtp_section_hidden_keeps_it(save, hidden):
    r = save(brochure_title="New title", **hidden)
    assert r["brochure_title"] == "New title"
    assert (r["smtp"]["host"], r["smtp"]["port"]) == ("smtp.hostinger.com", 465)
    assert decrypt_secret(r["smtp"]["password"]) == "secret"


def test_port_and_password_are_kept_when_left_out(save):
    s = save(smtp_host="smtp.hostinger.com", smtp_user="new@b.in", smtp_password="")["smtp"]
    assert s["port"] == 465 and s["user"] == "new@b.in" and decrypt_secret(s["password"]) == "secret"


def test_port_can_be_changed_and_smtp_removed_on_purpose(save):
    assert save(smtp_host="smtp.hostinger.com", smtp_port=587, smtp_user="a@b.in")["smtp"]["port"] == 587
    assert "smtp" not in save(remove_smtp=True)
