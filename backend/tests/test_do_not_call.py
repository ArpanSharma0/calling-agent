"""Do Not Call list: no path may ring a listed number, and "don't call me again" on a call adds the caller."""
import asyncio

import pytest
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool

from app.services.tenant import do_not_call as D


@pytest.fixture
def eng(monkeypatch):
    e = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    D.ensure_table(e)
    monkeypatch.setattr(D, "sync_engine", e)
    return e


def test_any_way_of_writing_the_number_matches(eng):
    res = D.add("acme", ["98765 43210", "+91-9876543210", "12", "", "09123456789"])
    assert res == {"added": 2, "already_listed": 0, "invalid": ["12"]}
    for form in ("9876543210", "09876543210", "+919876543210", "919876543210"):
        assert D.is_blocked("acme", form)
    assert not D.is_blocked("other", "9876543210")          # each client has its own list
    assert D.add("acme", ["9876543210"])["already_listed"] == 1
    assert D.list_numbers("acme", "98765")["total"] == 1
    assert D.remove("acme", "09876543210") and not D.is_blocked("acme", "9876543210")


def test_client_with_two_ids_shares_one_list(eng):
    D.add("idigitalstudies", ["9876543210"])
    assert D.is_blocked("cl_idigitalstudie_82d5", "9876543210")


def test_phone_client_refuses_listed_number(eng):
    from app.core.audio.sip_client import AsteriskSipClient
    D.add("acme", ["9876543210"])
    client = object.__new__(AsteriskSipClient)               # no connection: must be refused before any of it is used
    with pytest.raises(D.DoNotCall):
        asyncio.run(client.make_outbound_call("+919876543210", tenant_id="acme"))


def test_crm_lead_on_the_list_is_not_queued(eng, monkeypatch):
    from app.services.integrations import crm
    monkeypatch.setattr(crm, "sync_engine", eng)             # has no queue table: inserting would fail
    D.add("acme", ["9876543210"])
    res = crm.enqueue_lead("acme", {"phone": "+919876543210"}, dict(crm.DEFAULT_SETTINGS))
    assert res["status"] == "do_not_call" and res["request_id"] is None


@pytest.mark.parametrize("said", [
    "don't call me again", "Please do not call me", "stop calling me", "never call this number", "remove my number",
    "take me off your calling list", "mujhe call mat karna", "dobara phone mat kijiye", "mujhe dobara call mat karo",
    "mera number hata do", "mera number list se delete kar dijiye", "मुझे कॉल मत करो", "मेरा नंबर हटा दो",
])
def test_stop_requests_are_recognised(said):
    assert D.asked_not_to_be_called(said)


@pytest.mark.parametrize("said", [
    "abhi call mat karo, kal karna", "don't call me now, call me tomorrow", "mujhe shaam ko call karna",
    "call me back please", "mujhe call karo", "aap dobara call karenge?", "mera number note kar lo",
    "don't call me before 5", "fees kitni hai", "can you call me again", "मुझे कल कॉल करना",
])
def test_other_requests_do_not_block_the_number(said):
    assert not D.asked_not_to_be_called(said)


def test_asking_on_a_call_adds_the_caller(eng, monkeypatch):
    import app.services.voice_agent.agent as AG
    for fn in ("log_transcript", "save_session"):
        monkeypatch.setattr(AG, fn, lambda *a, **k: None)
    agent = object.__new__(AG.VoiceAgent)
    agent.call_id, agent.tenant_id, agent.config = "sip_out_x", "acme", {"business_name": "Acme"}
    agent.session = {"state": "MAIN_LOOP", "turn_index": 2, "history": [], "language": "hi-IN", "caller_number": "+919876543210"}

    async def turn():
        return [x async for x in agent.stream_turn("mujhe dobara call mat karna")]
    out = asyncio.run(turn())
    assert len(out) == 1 and "call nahi aayegi" in out[0][0] and out[0][1] is False
    assert D.is_blocked("acme", "9876543210")

    agent.session["caller_number"] = "unknown"               # hidden caller ID: never claim it was removed
    out = asyncio.run(turn())
    assert "call nahi aayegi" not in out[0][0]
