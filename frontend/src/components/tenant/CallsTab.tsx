import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';
import type { CallRecord, CallTranscriptTurn } from '../../types';

export const CallsTab: React.FC = () => {
  const { currentTenant, showToast, setIsTestCallModalOpen } = useApp();
  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [selectedCall, setSelectedCall] = useState<CallRecord | null>(null);
  const [transcriptTurns, setTranscriptTurns] = useState<CallTranscriptTurn[]>([]);
  const [isLoadingTranscript, setIsLoadingTranscript] = useState<boolean>(false);

  const handleSelectCall = async (call: CallRecord) => {
    setSelectedCall(call);
    setIsLoadingTranscript(true);
    const turns = await apiClient.getCallTranscript(call.call_id);
    setTranscriptTurns(turns);
    setIsLoadingTranscript(false);
  };

  useEffect(() => {
    async function load() {
      const data = await apiClient.getRecentCalls(currentTenant.tenant_id);
      setCalls(data);
      if (data.length > 0) {
        handleSelectCall(data[0]);
      }
    }
    load();
  }, [currentTenant.tenant_id]);

  const handleDownloadTranscript = () => {
    if (!selectedCall) return;
    const content = transcriptTurns.length > 0
      ? transcriptTurns.map((t) => `[${t.timestamp || `Turn ${t.turn_index}`}] ${t.speaker.toUpperCase()}: ${t.text}`).join('\n\n')
      : `Summary: ${selectedCall.summary || 'No transcript text available'}`;
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `transcript_${selectedCall.call_id}.txt`;
    a.click();
    showToast('Call transcript downloaded from PostgreSQL logs!', 'success');
  };

  return (
    <div className="panel active">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>📞</span> Calls & Turn-by-Turn Audio Transcripts ({calls.length})
          </h2>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Real-time audio logs, caller sentiment, billable talktime duration, and sub-second reasoning turns from backend.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={async () => {
            const data = await apiClient.getRecentCalls(currentTenant.tenant_id);
            setCalls(data);
            showToast(`Loaded ${data.length} calls from database.`, 'info');
          }}
        >
          Refresh Logs 🔄
        </button>
      </div>

      <div className="responsive-grid-12" style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: '20px' }}>
        {/* Calls List */}
        <div style={{ gridColumn: 'span 5' }}>
          <div className="card" style={{ padding: '16px' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '12px', letterSpacing: '0.05em' }}>
              Telephony Logs ({calls.length})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '640px', overflowY: 'auto' }}>
              {calls.length === 0 ? (
                <div className="empty-state-box" style={{ padding: '36px 16px', margin: 0 }}>
                  <div className="empty-state-icon">📞</div>
                  <div className="empty-state-title">No Calls Recorded Yet</div>
                  <div className="empty-state-desc">
                    When callers connect to your virtual DID or you place outbound calls, transcripts and telemetry will appear here in real time.
                  </div>
                  <button
                    type="button"
                    className="btn btn-espresso btn-sm"
                    onClick={() => setIsTestCallModalOpen(true)}
                  >
                    Place Test Phone Call 🚀
                  </button>
                </div>
              ) : (
                calls.map((c) => {
                  const isSelected = selectedCall?.call_id === c.call_id;
                  return (
                    <div
                      key={c.call_id}
                      onClick={() => handleSelectCall(c)}
                      style={{
                        padding: '14px',
                        borderRadius: '12px',
                        border: isSelected ? '1.5px solid var(--border-focus)' : '1px solid var(--border)',
                        background: isSelected ? 'var(--bg-card)' : '#FFFFFF',
                        boxShadow: isSelected ? 'var(--shadow-md)' : 'var(--shadow-sm)',
                        cursor: 'pointer',
                        transition: 'all 0.16s ease',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ fontFamily: 'var(--font-mono)', fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                          {c.caller_number}
                        </strong>
                        <span className="badge badge-emerald" style={{ fontSize: '0.68rem', textTransform: 'uppercase' }}>
                          {c.outcome}
                        </span>
                      </div>

                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                        Handled by: <strong style={{ color: 'var(--brown)' }}>{c.agent_name || 'Aanya'}</strong>
                        {c.started_at && <span style={{ marginLeft: '8px' }}>• {new Date(c.started_at).toLocaleTimeString()}</span>}
                      </div>

                      <div style={{ marginTop: '10px', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem' }}>
                        <span style={{ color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
                          ⏱ {Math.floor(c.duration_seconds / 60)}m {c.duration_seconds % 60}s
                        </span>
                        <strong style={{ color: 'var(--emerald)', fontFamily: 'var(--font-mono)' }}>
                          ₹{c.cost_inr.toFixed(2)}
                        </strong>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Selected Call Transcript Inspector */}
        {!selectedCall && calls.length === 0 && (
          <div style={{ gridColumn: 'span 7' }}>
            <div className="card empty-state-box" style={{ height: '640px', justifyContent: 'center' }}>
              <div className="empty-state-icon">🎙️</div>
              <div className="empty-state-title">Turn-by-Turn Audio & Transcript Inspector</div>
              <div className="empty-state-desc">
                Select any recorded call from the ledger to inspect sub-second STT/TTS latency diagnostics, sentiment analysis, and full dialogue turn history.
              </div>
            </div>
          </div>
        )}

        {selectedCall && (
          <div style={{ gridColumn: 'span 7' }}>
            <div className="card" style={{ height: '680px', display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden' }}>
              {/* Header */}
              <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', background: '#FAF8F5', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '1.1rem' }}>📜</span>
                    <strong style={{ fontSize: '1rem', fontFamily: 'var(--font-mono)' }}>{selectedCall.caller_number}</strong>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>({selectedCall.call_id})</span>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Handled by {selectedCall.agent_name || 'Aanya'} • Airtime: {selectedCall.billable_minutes} min (₹{selectedCall.cost_inr.toFixed(2)})
                  </div>
                </div>

                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={handleDownloadTranscript}
                  style={{ fontSize: '0.78rem', padding: '5px 12px' }}
                >
                  📥 Export Text
                </button>
              </div>

              {/* Summary */}
              {selectedCall.summary && (
                <div style={{ padding: '12px 20px', background: 'var(--bg-surface-subtle)', borderBottom: '1px solid var(--border)', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  <strong style={{ color: 'var(--brown)' }}>AI Executive Summary: </strong>
                  {selectedCall.summary}
                </div>
              )}

              {/* Turns */}
              <div style={{ flex: 1, padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '14px', background: 'var(--bg-primary)' }}>
                {isLoadingTranscript ? (
                  <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                    Loading real transcript turns from database... ⏳
                  </div>
                ) : transcriptTurns.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                    No turn-by-turn dialogue logged for this call session yet.
                  </div>
                ) : (
                  transcriptTurns.map((turn) => {
                    const isCaller = turn.speaker === 'caller' || turn.speaker === 'user';
                    return (
                      <div
                        key={turn.turn_index}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: isCaller ? 'flex-end' : 'flex-start',
                        }}
                      >
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: '3px' }}>
                          <strong>{isCaller ? 'Caller' : (selectedCall.agent_name || 'Aanya')}</strong> • Turn {turn.turn_index}
                          {turn.latency_ms && (
                            <span style={{ marginLeft: '6px', color: 'var(--emerald)', fontWeight: 700 }}>
                              {turn.latency_ms}ms
                            </span>
                          )}
                        </div>
                        <div
                          style={{
                            maxWidth: '85%',
                            padding: '10px 16px',
                            borderRadius: isCaller ? '14px 14px 2px 14px' : '14px 14px 14px 2px',
                            fontSize: '0.84rem',
                            lineHeight: '1.45',
                            background: isCaller ? '#2B2118' : '#FFFFFF',
                            color: isCaller ? '#FAF8F5' : 'var(--text-primary)',
                            border: isCaller ? 'none' : '1px solid var(--border)',
                            boxShadow: 'var(--shadow-sm)',
                          }}
                        >
                          {turn.text}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
