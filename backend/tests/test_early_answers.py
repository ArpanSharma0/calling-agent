"""Answers prepared while the caller is finishing: used only for exactly the same turn, dropped otherwise."""
import asyncio
from types import SimpleNamespace as NS

import pytest

import app.services.ai.llm_service as L
from app.services.voice_agent.turn_taking import SpeculativeTranscriber


class FakeStream:
    def __init__(self, text, limit=250000, delay=0.0):
        self.text, self.closed, self.delay = text, False, delay
        self.response = NS(headers={"x-ratelimit-limit-tokens": str(limit), "x-ratelimit-remaining-tokens": str(limit)})

    async def __aiter__(self):
        for w in self.text.split(" "):
            await asyncio.sleep(self.delay)
            yield NS(choices=[NS(delta=NS(content=w + " "))])

    async def close(self):
        self.closed = True


@pytest.fixture
def groq(monkeypatch):
    calls = []

    async def create(**kw):
        calls.append(FakeStream(f"Answer number {len(calls) + 1} is ready for you now."))
        calls[-1].messages = kw["messages"]
        return calls[-1]
    monkeypatch.setattr(L, "get_async_groq_client", lambda: NS(chat=NS(completions=NS(create=create))))
    monkeypatch.setattr(L, "_build_voice_messages", lambda s, q: ("", [
        {"role": "system", "content": s.get("language", "")}, {"role": "user", "content": q}]))
    monkeypatch.setattr(L.settings, "GROQ_API_KEY", "x")
    monkeypatch.setattr(L, "_GROQ_CAPACITY", {})
    monkeypatch.setattr(L, "_GROQ_RATE_LIMITED_UNTIL", {})
    monkeypatch.setattr(L, "_PREPARED", {})
    return calls


async def _answer(session, q):
    return " ".join([s async for s in L.call_llm_stream(session, q)])


def test_same_turn_uses_the_prepared_answer(groq):
    async def go():
        s = {"call_id": "c1", "language": "hi-IN"}
        L.prepare_reply(s, dict(s), "fees kitni hai")
        await asyncio.sleep(0.02)
        return await _answer(s, "fees kitni hai"), s
    text, s = asyncio.run(go())
    assert "number 1" in text and len(groq) == 1             # one AI request, not two
    assert s["llm_tokens_in"] >= 0 and not L._PREPARED


@pytest.mark.parametrize("change", [{"q": "placement kaisa hai"}, {"lang": "en-IN"}])
def test_any_difference_drops_it(groq, change):
    async def go():
        s = {"call_id": "c1", "language": "hi-IN"}
        L.prepare_reply(s, dict(s), "fees kitni hai")
        await asyncio.sleep(0.02)
        s["language"] = change.get("lang", "hi-IN")
        out = await _answer(s, change.get("q", "fees kitni hai"))
        await asyncio.sleep(0.02)
        return out
    assert "number 2" in asyncio.run(go())
    assert groq[0].closed                                    # Groq is told to stop writing the dropped one


def test_failed_preparation_falls_back_to_the_normal_path(groq, monkeypatch):
    real = L._open_groq_stream
    n = []

    async def flaky(*a):
        n.append(1)
        if len(n) == 1:
            raise RuntimeError("boom")
        return await real(*a)
    monkeypatch.setattr(L, "_open_groq_stream", flaky)

    async def go():
        s = {"call_id": "c1", "language": "hi-IN"}
        L.prepare_reply(s, dict(s), "fees kitni hai")
        return await _answer(s, "fees kitni hai")
    assert "ready for you" in asyncio.run(go())


def test_off_on_the_free_plan_and_on_after_the_upgrade(groq, monkeypatch):
    monkeypatch.setattr(L, "EARLY_ANSWERS", "auto")
    assert not L.early_answers_enabled()                     # limit not known yet
    L._note_groq_capacity(L.GROQ_PRIMARY_MODEL, FakeStream("", limit=8000))
    assert not L.early_answers_enabled()
    L._note_groq_capacity(L.GROQ_PRIMARY_MODEL, FakeStream("", limit=250000))
    assert L.early_answers_enabled()
    L._GROQ_CAPACITY[L.GROQ_PRIMARY_MODEL] = (250000, 20000)  # busy: keep the rest for real answers
    assert not L.early_answers_enabled()
    monkeypatch.setattr(L, "EARLY_ANSWERS", "off")
    assert not L.early_answers_enabled()


def test_transcriber_signals_early_text_and_resumed_speech():
    log = []

    async def stt(audio, dictating):
        return "fees kitni hai", "hi-IN"

    async def go():
        t = SpeculativeTranscriber(stt, on_early_text=lambda *a: log.append(a), on_dropped=lambda: log.append("drop"))
        t.speculate(b"1")
        await asyncio.sleep(0.01)
        assert log[-1] == ("fees kitni hai", "hi-IN")
        t.invalidate()                                       # caller kept talking
        assert log[-1] == "drop"
        log.clear()
        t.speculate(b"2")
        await t.finalize(b"2", True)                         # turn ended before the text was in: nothing to prepare
        await asyncio.sleep(0.01)
        assert ("fees kitni hai", "hi-IN") not in log
        log.clear()
        t.speculate(b"3", dictating=True)                    # phone numbers / emails are still being read out
        await asyncio.sleep(0.01)
        assert log == ["drop"]
    asyncio.run(go())


def _agent(session):
    import app.services.voice_agent.agent as AG
    a = object.__new__(AG.VoiceAgent)
    a.call_id, a.tenant_id, a.config = "c1", "acme", {"business_name": "Acme"}
    a.session = {"call_id": "c1", "tenant_id": "acme", "state": "MAIN_LOOP", "turn_index": 3, "language": "en-IN",
                 "config": a.config, "history": [{"role": "assistant", "content": "How can I help?"}], **session}
    return a


@pytest.mark.parametrize("said,lang", [("what are your fees for the course", "en-IN"), ("fees kitni hai batao", "hi-IN"), ("haan", "en-IN")])
def test_prepared_prompt_equals_the_real_turns_prompt(groq, monkeypatch, said, lang):
    """End to end through the agent with the real prompt builder: the early answer must actually be usable."""
    import importlib, app.services.voice_agent.agent as AG
    monkeypatch.undo()
    calls = []

    async def create(**kw):
        calls.append(FakeStream("This is the one answer for you."))
        return calls[-1]
    monkeypatch.setattr(L, "get_async_groq_client", lambda: NS(chat=NS(completions=NS(create=create))))
    monkeypatch.setattr(L, "_prepare_grounded_knowledge_context", lambda *a, **k: "Fees are flexible.")
    monkeypatch.setattr(L, "EARLY_ANSWERS", "on")
    monkeypatch.setattr(L.settings, "GROQ_API_KEY", "x")
    monkeypatch.setattr(L.settings, "ENABLE_SEMANTIC_ANSWER_CACHE", False)
    monkeypatch.setattr(L.settings, "SEMANTIC_CACHE_AUTO_PROMOTE", False)
    for fn in ("log_transcript", "save_session", "log_call_end"):
        monkeypatch.setattr(AG, fn, lambda *a, **k: None)
    a = _agent({})

    async def go():
        before = (a.session["turn_index"], len(a.session["history"]), a.session["language"])
        assert a.prepare_answer(said, lang)
        await asyncio.sleep(0.05)
        assert before == (a.session["turn_index"], len(a.session["history"]), a.session["language"])  # nothing saved yet
        a.session["language"] = lang                         # what the phone handler does at the end of the turn
        return [x[0] async for x in a.stream_turn(said)]
    assert asyncio.run(go()) == ["This is the one answer for you."] and len(calls) == 1


def test_fixed_line_turns_prepare_nothing(monkeypatch):
    monkeypatch.setattr(L, "EARLY_ANSWERS", "on")
    monkeypatch.setattr(L.settings, "GROQ_API_KEY", "x")
    monkeypatch.setattr(L, "prepare_reply", lambda *a: pytest.fail("should not prepare"))
    for said in ("bye", "what is your name", "connect me to a human", "mujhe dobara call mat karna", "hindi please"):
        assert _agent({}).prepare_answer(said) is False, said
    assert _agent({"state": "LEAD_CAPTURE"}).prepare_answer("what are your fees") is False
