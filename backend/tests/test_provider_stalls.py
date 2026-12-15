"""A voice or transcription provider that stops answering must not leave the caller in silence: backups take over fast."""
import asyncio
import time

import app.services.ai.tts_engine as T
from app.services.voice_agent.turn_taking import SpeculativeTranscriber


def test_stalled_sarvam_voice_hands_over_quickly(monkeypatch):
    class DeadWs:
        async def send(self, m): pass
        async def recv(self): await asyncio.sleep(60)
        async def close(self): pass

    class Pool:
        fresh = []

        async def acquire(self, lang, speaker=None, fresh=False):
            self.fresh.append(fresh)
            return T._SarvamSocket(DeadWs()), True

        def release(self, *a, **k): pass

    async def edge(text, **k):
        yield b"\x01\x10" * 320
    monkeypatch.setattr(T, "SARVAM_SOCKET_POOL", Pool())
    monkeypatch.setattr(T, "SARVAM_FIRST_AUDIO_TIMEOUT_S", 0.1)
    monkeypatch.setattr(T, "_stream_edge_tts_pcm", edge)
    monkeypatch.setattr(T, "_ENGINE_DOWN_UNTIL", {})
    monkeypatch.setattr(T.settings, "TTS_ENGINE", "sarvam")
    monkeypatch.setattr(T.settings, "SARVAM_API_KEY", "x")
    line = "Ye ek bilkul nayi line hai jo kabhi boli nahi gayi."

    async def speak():
        return b"".join([c async for c in T.stream_synthesize_pcm(line)])
    t = time.perf_counter()
    assert asyncio.run(speak()) and time.perf_counter() - t < 1.0
    assert Pool.fresh == [False, True]                       # the retry doesn't take another dead pooled connection
    assert not T.is_tts_cached(line)                         # the backup voice isn't replayed later as Sarvam's
    asyncio.run(speak())
    assert len(Pool.fresh) == 2                              # next sentence goes straight to the backup


def test_transcription_that_cannot_be_cancelled_does_not_hold_up_the_turn():
    async def stuck(audio, dictating):
        try:
            await asyncio.sleep(30)
        except asyncio.CancelledError:
            await asyncio.sleep(2)                           # e.g. closing a connection on a dead network
            raise

    async def go():
        t = time.perf_counter()
        out = await SpeculativeTranscriber(stuck, timeout_s=0.1).finalize(b"1", False)
        return out, time.perf_counter() - t
    out, took = asyncio.run(go())
    assert out == ("", "") and took < 1.0


def test_fixed_unclear_lines_are_saved_at_startup(monkeypatch):
    said = []

    async def fake(text, **k):
        said.append(text)
        yield b"\0" * 640

    async def noop(*a, **k): pass
    monkeypatch.setattr(T, "stream_synthesize_pcm", fake)
    monkeypatch.setattr(T.SARVAM_SOCKET_POOL, "prewarm", noop)
    asyncio.run(T._warmup_tts())
    for lang in ("en-IN", "hi-IN"):
        assert T.get_still_unclear_message(lang) in said and T.get_unclear_meaning_message(lang) in said
