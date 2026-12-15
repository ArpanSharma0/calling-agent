"""Shared test setup."""
import pytest


@pytest.fixture(autouse=True)
def _no_call_records(monkeypatch):
    """The configured database is the real one: practice conversations must not be saved there as client calls."""
    import app.services.voice_agent.agent as agent
    for fn in ("log_transcript", "log_call_start", "log_call_end"):
        monkeypatch.setattr(agent, fn, lambda *a, **k: None)
