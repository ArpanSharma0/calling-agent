import React, { useState, useRef, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';

interface Turn {
  sender: 'user' | 'agent';
  text: string;
  latency_ms?: number;
}

export const VoicebotSimulator: React.FC = () => {
  const { currentTenant, showToast, activeTTS } = useApp();
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [inputText, setInputText] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);

  const stopAudio = () => {
    try {
      window.speechSynthesis?.cancel();
    } catch {}
    if (activeAudioRef.current) {
      try {
        activeAudioRef.current.pause();
        activeAudioRef.current.src = '';
      } catch {}
      activeAudioRef.current = null;
    }
  };

  const speakNeerja = (text: string, onAudioStart?: () => void) => {
    if (!text) {
      onAudioStart?.();
      return;
    }
    stopAudio();
    let shown = false;
    const reveal = () => {
      if (shown) return;
      shown = true;
      onAudioStart?.();
    };
    const fallbackReveal = window.setTimeout(reveal, 950);

    const params = new URLSearchParams({
      text: text.slice(0, 300),
      voice_engine: 'edge-tts',
      voice_id: 'en-IN-NeerjaNeural',
      language: 'en-IN',
    });
    const audio = new Audio(`/api/sim/preview-tts?${params.toString()}`);
    activeAudioRef.current = audio;
    audio.onplaying = () => {
      window.clearTimeout(fallbackReveal);
      reveal();
    };
    audio.onended = () => {
      activeAudioRef.current = null;
    };
    audio.onerror = () => {
      window.clearTimeout(fallbackReveal);
      reveal();
      activeAudioRef.current = null;
      try {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'en-IN';
        window.speechSynthesis.speak(u);
      } catch {}
    };
    audio.play().catch(() => {
      window.clearTimeout(fallbackReveal);
      reveal();
    });
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns, isProcessing]);

  const startSession = async () => {
    stopAudio();
    setSessionId(null);
    setTurns([]);
    setSummary(null);
    if (!currentTenant.tenant_id) return;
    const started = await apiClient.startSimulatorSession(currentTenant.tenant_id);
    if (started) {
      setSessionId(started.session_id);
      if (started.greeting) setTurns([{ sender: 'agent', text: started.greeting }]);
    } else {
      showToast('Could not start a simulator session.', 'error');
    }
  };

  useEffect(() => {
    startSession();
  }, [currentTenant.tenant_id]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || isProcessing) return;

    const userMsg = inputText.trim();
    setInputText('');
    setTurns((prev) => [...prev, { sender: 'user', text: userMsg }]);

    setIsProcessing(true);
    const res = await apiClient.sendSimulatorTurn(
      sessionId,
      userMsg,
      currentTenant.tenant_id
    );
    if (res.session_id) setSessionId(res.session_id);
    if (!res.ok) {
      showToast(res.reply, 'error');
      setIsProcessing(false);
      return;
    }

    speakNeerja(res.reply, () => {
      setTurns((prev) => [
        ...prev,
        {
          sender: 'agent',
          text: res.reply,
          latency_ms: res.latency_ms,
        },
      ]);
      setIsProcessing(false);
    });
  };

  const handleEndAndSummarize = async () => {
    if (!sessionId) return;
    setIsSummarizing(true);
    showToast('Generating AI Executive Brief...', 'info');
    const brief = await apiClient.summarizeSession(sessionId);
    setSummary(brief || null);
    setIsSummarizing(false);
    showToast(brief ? 'AI Executive Brief generated!' : 'Summary unavailable for this session.', brief ? 'success' : 'warning');
  };

  const handleReset = async () => {
    await startSession();
    showToast('Simulator session reset.', 'info');
  };

  return (
    <div className="panel active">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            Voicebot Sandbox & Simulator (Connected to Backend AI Engine)
          </h2>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Turn-by-turn conversational flow powered by Groq LLM + Ingested RAG Knowledge ({currentTenant.name}).
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={handleReset}
          >
            Reset
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleEndAndSummarize}
            disabled={isSummarizing}
          >
            {isSummarizing ? 'Summarizing...' : 'Summarize Call'}
          </button>
        </div>
      </div>

      <div className="responsive-grid-12" style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: '20px' }}>
        {/* Simulator Chat Stream */}
        <div style={{ gridColumn: 'span 8' }}>
          <div className="card" style={{ height: '620px', display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '14px 20px', background: '#FFFFFF', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.85rem', fontWeight: 700 }}>
                Active Session: <code style={{ fontFamily: 'var(--font-mono)' }}>{sessionId || '—'}</code>
              </span>
              <span className="badge badge-emerald">Groq + RAG Hot</span>
            </div>

            <div style={{ flex: 1, padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '14px', background: 'var(--bg-primary)' }}>
              {turns.map((t, idx) => {
                const isUser = t.sender === 'user';
                return (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: isUser ? 'flex-end' : 'flex-start',
                    }}
                  >
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: '3px' }}>
                      <strong>{isUser ? 'Caller' : 'Aanya (AI Agent)'}</strong>
                      {t.latency_ms && (
                        <span style={{ marginLeft: '6px', color: 'var(--emerald)', fontWeight: 700 }}>
                          {t.latency_ms}ms
                        </span>
                      )}
                    </div>
                    <div
                      style={{
                        maxWidth: '85%',
                        padding: '10px 16px',
                        borderRadius: isUser ? '14px 14px 2px 14px' : '14px 14px 14px 2px',
                        fontSize: '0.86rem',
                        lineHeight: '1.45',
                        background: isUser ? 'var(--accent)' : '#FFFFFF',
                        color: isUser ? '#FFFFFF' : 'var(--text-primary)',
                        border: isUser ? 'none' : '1px solid var(--border)',
                        boxShadow: 'var(--shadow-sm)',
                      }}
                    >
                      {t.text}
                    </div>
                  </div>
                );
              })}
              {isProcessing && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                  <span>Aanya is thinking with Groq reasoning...</span>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            <form onSubmit={handleSend} style={{ padding: '16px', borderTop: '1px solid var(--border)', background: '#FFFFFF', display: 'flex', gap: '10px' }}>
              <input
                type="text"
                placeholder="Say or type a message (e.g. 'What are the digital marketing course fees?')..."
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                className="form-control"
                style={{ flex: 1 }}
              />
              <button type="submit" className="btn btn-primary" disabled={isProcessing}>
                Send
              </button>
            </form>
          </div>
        </div>

        {/* Intelligence Sidebar */}
        <div style={{ gridColumn: 'span 4' }}>
          <div className="card" style={{ marginBottom: '16px' }}>
            <div className="card-header">
              <h3 style={{ margin: 0 }}>Live Engine Metrics</h3>
            </div>
            <div style={{ fontSize: '0.82rem', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Reasoning Model:</span>
                <strong style={{ fontFamily: 'var(--font-mono)' }}>Groq LLaMA 3.3 70B</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Active Voice:</span>
                <strong style={{ color: 'var(--emerald)' }}>{activeTTS}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Knowledge Base:</span>
                <strong style={{ color: 'var(--brown)' }}>14 PostgreSQL Chunks</strong>
              </div>
            </div>
          </div>

          {summary && (
            <div className="card" style={{ background: '#FFFFFF', border: '1.5px solid var(--border-focus)' }}>
              <div className="card-header">
                <h3 style={{ margin: 0 }}>AI Executive Brief</h3>
                <span className="badge badge-emerald">Generated</span>
              </div>
              <p style={{ fontSize: '0.82rem', lineHeight: '1.5', color: 'var(--text-primary)', margin: 0 }}>
                {summary}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
