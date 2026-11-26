import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useApp } from '../../context/AppContext';
import { apiClient, getSession } from '../../services/api';

interface TranscriptTurn {
  sender: 'user' | 'agent';
  text: string;
  time: string;
  latency_ms?: number;
}

const VAD_THRESHOLD = 0.012; // RMS threshold for speech detection (works for quiet/laptop mics)
const SILENCE_MS = 1100;     // Stop recording after 1.1s of silence
const MIN_RECORD_MS = 350;   // Ignore tiny clicks/pops

export const LiveCallLab: React.FC = () => {
  const { currentTenant, showToast } = useApp();
  const [isInCall, setIsInCall] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const [turns, setTurns] = useState<TranscriptTurn[]>([]);
  const [inputText, setInputText] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [micLevelPct, setMicLevelPct] = useState(0);
  const [lastLatency, setLastLatency] = useState<number | null>(null);
  const [labSessionId, setLabSessionId] = useState<string | null>(null);

  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Refs for live audio & VAD loop
  const isInCallRef = useRef(false);
  const isMutedRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const isProcessingRef = useRef(false);
  const sessionIdRef = useRef<string | null>(null);
  const tenantIdRef = useRef(currentTenant.tenant_id);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const vadTimerRef = useRef<number | null>(null);
  const recordStartRef = useRef<number>(0);
  const lastSpeechRef = useRef<number>(0);
  const isRecordingRef = useRef(false);

  useEffect(() => { isInCallRef.current = isInCall; }, [isInCall]);
  useEffect(() => { isMutedRef.current = isMuted; }, [isMuted]);
  useEffect(() => { isSpeakingRef.current = isSpeaking; }, [isSpeaking]);
  useEffect(() => { isProcessingRef.current = isProcessing; }, [isProcessing]);
  useEffect(() => { sessionIdRef.current = labSessionId; }, [labSessionId]);
  useEffect(() => { tenantIdRef.current = currentTenant.tenant_id; }, [currentTenant.tenant_id]);

  useEffect(() => {
    let timer: any;
    if (isInCall) {
      timer = setInterval(() => setCallDuration((prev) => prev + 1), 1000);
    } else {
      setCallDuration(0);
    }
    return () => clearInterval(timer);
  }, [isInCall]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns]);

  // Real-time microphone oscilloscope
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let step = 0;
    const dataArray = new Uint8Array(64);

    const render = () => {
      canvas.width = canvas.parentElement?.clientWidth || 400;
      canvas.height = 70;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const width = canvas.width;
      const height = canvas.height;
      const bars = Math.floor(width / 6);

      if (isInCall && !isMuted && analyserRef.current) {
        analyserRef.current.getByteFrequencyData(dataArray);
      }

      for (let i = 0; i < bars; i++) {
        const x = i * 6;
        let wave = 0.06;
        if (isInCall && isSpeaking) {
          wave = Math.sin(step * 0.14 + i * 0.28) * 0.4 + 0.45;
        } else if (isInCall && !isMuted && analyserRef.current) {
          const bin = dataArray[i % dataArray.length] || 0;
          wave = Math.max(0.06, (bin / 255) * 0.95);
        }
        const barHeight = Math.max(3, wave * height * 0.85);
        const y = (height - barHeight) / 2;

        ctx.fillStyle =
          isInCall && (isSpeaking || !isMuted)
            ? i % 3 === 0
              ? '#2A5C40'
              : '#8C5E3C'
            : '#D8D2C6';
        ctx.fillRect(x, y, 3, barHeight);
      }

      step++;
      animId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animId);
  }, [isInCall, isMuted, isSpeaking]);

  const stopAllAudio = useCallback(() => {
    if (vadTimerRef.current) {
      window.clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    isRecordingRef.current = false;
    setIsRecordingVoice(false);
    setMicLevelPct(0);

    try {
      window.speechSynthesis?.cancel();
    } catch {
      // ignore
    }
    if (activeAudioRef.current) {
      try {
        activeAudioRef.current.pause();
        activeAudioRef.current.src = '';
      } catch {
        // ignore
      }
      activeAudioRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
      analyserRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopAllAudio();
    };
  }, [stopAllAudio]);

  const speakAgentReply = useCallback(async (text: string) => {
    if (!text) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
    if (activeAudioRef.current) {
      try {
        activeAudioRef.current.pause();
      } catch {
        // ignore
      }
      activeAudioRef.current = null;
    }

    setIsSpeaking(true);
    isSpeakingRef.current = true;

    let finished = false;
    let safetyTimer: number | null = null;
    const done = () => {
      if (finished) return;
      finished = true;
      if (safetyTimer) window.clearTimeout(safetyTimer);
      setIsSpeaking(false);
      isSpeakingRef.current = false;
    };
    // Safety net in case browser audio.onended or speechSynthesis.onend never fires
    safetyTimer = window.setTimeout(done, Math.max(4000, text.length * 85));

    try {
      const audioUrl = await apiClient.previewAgentVoice(text.slice(0, 300));
      if (audioUrl && isInCallRef.current) {
        const audio = new Audio(audioUrl);
        activeAudioRef.current = audio;
        audio.onended = () => {
          URL.revokeObjectURL(audioUrl);
          activeAudioRef.current = null;
          done();
        };
        audio.onerror = () => {
          URL.revokeObjectURL(audioUrl);
          activeAudioRef.current = null;
          done();
        };
        await audio.play();
        return;
      }
    } catch {
      // fallback to browser speechSynthesis
    }

    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-IN';
      u.rate = 1.02;
      u.onend = done;
      u.onerror = done;
      window.speechSynthesis.speak(u);
    } catch {
      done();
    }
  }, []);

  const sendAudioBlob = useCallback(
    async (blob: Blob) => {
      if (!sessionIdRef.current || !isInCallRef.current) return;
      setIsProcessing(true);
      isProcessingRef.current = true;
      const t0 = performance.now();
      try {
        const form = new FormData();
        form.append('session_id', sessionIdRef.current);
        if (tenantIdRef.current) form.append('tenant_id', tenantIdRef.current);
        const ext = blob.type.includes('wav') ? 'wav' : 'webm';
        form.append('file', blob, `voice.${ext}`);

        const token = getSession()?.token || '';
        const res = await fetch('/api/sim/audio_turn', {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: form,
        });
        const data = await res.json();
        const latency = Math.round(performance.now() - t0);
        if (!res.ok) {
          showToast(data?.detail || 'Voice transcription failed.', 'error');
          return;
        }
        const heard = (data.user_speech || '').trim();
        if (!heard || heard === "I didn't say anything") {
          return;
        }
        setLastLatency(latency);
        setTurns((prev) => [
          ...prev,
          { sender: 'user', text: heard, time: new Date().toLocaleTimeString() },
          { sender: 'agent', text: data.reply || '', time: new Date().toLocaleTimeString(), latency_ms: latency },
        ]);
        if (data.reply) {
          await speakAgentReply(data.reply);
        }
      } catch (err: any) {
        showToast(err?.message || 'Error sending voice audio.', 'error');
      } finally {
        setIsProcessing(false);
        isProcessingRef.current = false;
      }
    },
    [showToast, speakAgentReply]
  );

  const startRecording = useCallback(() => {
    if (!streamRef.current || isRecordingRef.current) return;
    try {
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';
      const mr = mimeType
        ? new MediaRecorder(streamRef.current, { mimeType })
        : new MediaRecorder(streamRef.current);
      chunksRef.current = [];
      mr.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      mr.onstop = () => {
        const dur = Date.now() - recordStartRef.current;
        isRecordingRef.current = false;
        setIsRecordingVoice(false);
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
        chunksRef.current = [];
        if (dur >= MIN_RECORD_MS && blob.size > 1000 && isInCallRef.current && !isMutedRef.current) {
          sendAudioBlob(blob);
        }
      };
      mediaRecorderRef.current = mr;
      recordStartRef.current = Date.now();
      lastSpeechRef.current = Date.now();
      isRecordingRef.current = true;
      setIsRecordingVoice(true);
      mr.start(200);
    } catch (err: any) {
      showToast(err?.message || 'Could not start microphone recorder.', 'error');
    }
  }, [sendAudioBlob, showToast]);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
  }, []);

  const startVadLoop = useCallback(() => {
    if (vadTimerRef.current) window.clearInterval(vadTimerRef.current);
    const timeData = new Float32Array(256);

    vadTimerRef.current = window.setInterval(() => {
      if (!isInCallRef.current || isMutedRef.current || !analyserRef.current) {
        setMicLevelPct(0);
        if (isRecordingRef.current) stopRecording();
        return;
      }

      analyserRef.current.getFloatTimeDomainData(timeData);
      let sum = 0;
      for (let i = 0; i < timeData.length; i++) {
        sum += timeData[i] * timeData[i];
      }
      const rms = Math.sqrt(sum / timeData.length);
      setMicLevelPct(Math.min(100, Math.round(rms * 500)));

      if (isSpeakingRef.current || isProcessingRef.current) {
        if (isRecordingRef.current) stopRecording();
        return;
      }

      const now = Date.now();
      if (rms >= VAD_THRESHOLD) {
        lastSpeechRef.current = now;
        if (!isRecordingRef.current) {
          startRecording();
        }
      } else if (isRecordingRef.current && now - lastSpeechRef.current >= SILENCE_MS) {
        stopRecording();
      }
    }, 60);
  }, [startRecording, stopRecording]);

  const handleStartCall = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') await ctx.resume();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
    } catch {
      showToast('Microphone access blocked. Allow mic permission or type below.', 'warning');
    }

    const started = await apiClient.startSimulatorSession(currentTenant.tenant_id);
    if (!started) {
      stopAllAudio();
      showToast('Could not start a call session. Please try again.', 'error');
      return;
    }
    setLabSessionId(started.session_id);
    sessionIdRef.current = started.session_id;
    setIsInCall(true);
    isInCallRef.current = true;
    setIsMuted(false);
    isMutedRef.current = false;
    startVadLoop();
    showToast('In-browser test call connected. Speak into your microphone!', 'success');

    if (started.greeting) {
      setTurns([{ sender: 'agent', text: started.greeting, time: new Date().toLocaleTimeString() }]);
      speakAgentReply(started.greeting);
    }
  };

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    isMutedRef.current = nextMuted;
    if (streamRef.current) {
      streamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !nextMuted;
      });
    }
    if (nextMuted && isRecordingRef.current) {
      stopRecording();
    }
  };

  const handleEndCall = () => {
    isInCallRef.current = false;
    setIsInCall(false);
    setIsSpeaking(false);
    setIsProcessing(false);
    setLabSessionId(null);
    stopAllAudio();
    showToast('Test call ended.', 'info');
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || isProcessing) return;
    const query = inputText.trim();
    setInputText('');
    setTurns((prev) => [...prev, { sender: 'user', text: query, time: new Date().toLocaleTimeString() }]);
    setIsProcessing(true);
    const res = await apiClient.sendSimulatorTurn(sessionIdRef.current, query, tenantIdRef.current);
    if (res.session_id) {
      setLabSessionId(res.session_id);
      sessionIdRef.current = res.session_id;
    }
    setIsProcessing(false);
    if (!res.ok) {
      showToast(res.reply, 'error');
      return;
    }
    setLastLatency(res.latency_ms ?? null);
    setTurns((prev) => [
      ...prev,
      { sender: 'agent', text: res.reply, time: new Date().toLocaleTimeString(), latency_ms: res.latency_ms },
    ]);
    await speakAgentReply(res.reply);
  };

  return (
    <div className="panel active">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>📞</span> In-Browser Live Call Testing Lab & Audio Oscilloscope
          </h2>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Real-time browser microphone call using Deepgram STT + Groq LLM + Neural TTS.
          </p>
        </div>
        <span className="badge badge-emerald" style={{ fontSize: '0.78rem' }}>Live Mic + Deepgram STT</span>
      </div>

      <div className="responsive-grid-12" style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: '20px' }}>
        {/* Softphone Pod */}
        <div style={{ gridColumn: 'span 5' }}>
          <div className="card" style={{ textAlign: 'center' }}>
            <div
              style={{
                width: '72px',
                height: '72px',
                borderRadius: '50%',
                background: isInCall ? 'var(--emerald-bg)' : '#FAF8F5',
                border: isInCall ? '2px solid var(--emerald)' : '1px solid var(--border)',
                margin: '0 auto 14px auto',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '2rem',
                color: isInCall ? 'var(--emerald)' : 'var(--text-muted)',
              }}
            >
              📞
            </div>

            <h3 style={{ margin: '0 0 4px 0' }}>
              {isInCall ? 'Call Active (Connected)' : 'Softphone Standby'}
            </h3>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: 0 }}>
              {!isInCall
                ? 'Click Connect to begin microphone conversation'
                : isMuted
                ? 'Microphone muted'
                : isRecordingVoice
                ? '🎙️ Hearing your voice… (pause 1s to send)'
                : isProcessing
                ? '⏳ Transcribing & thinking…'
                : isSpeaking
                ? '🔊 Agent speaking…'
                : '👂 Listening — speak into your microphone'}
            </p>

            {/* Waveform */}
            <div style={{ margin: '20px 0 10px', padding: '10px', background: '#FAF8F5', borderRadius: '12px', border: '1px solid var(--border)' }}>
              <canvas ref={canvasRef} style={{ width: '100%', height: '70px', display: 'block' }}></canvas>
              <div style={{ height: '5px', background: '#E5DFD5', borderRadius: '99px', marginTop: '8px', overflow: 'hidden' }}>
                <div
                  style={{
                    height: '100%',
                    width: `${micLevelPct}%`,
                    background: isRecordingVoice ? 'var(--emerald)' : 'var(--brown)',
                    transition: 'width 60ms linear',
                  }}
                />
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '6px' }}>
                {isInCall ? `Mic input level: ${micLevelPct}%` : 'Oscilloscope Idle'}
              </div>
            </div>

            {isInCall && !isMuted && !isProcessing && !isSpeaking && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => (isRecordingVoice ? stopRecording() : startRecording())}
                style={{ marginBottom: '12px', width: '100%' }}
              >
                {isRecordingVoice ? 'Send Voice Now ⏫' : '🎙️ Record Voice Manually'}
              </button>
            )}

            {/* Metrics */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '20px' }}>
              <div style={{ padding: '10px', background: '#FAF8F5', borderRadius: '10px', border: '1px solid var(--border)' }}>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>
                  Airtime Duration
                </div>
                <div style={{ fontSize: '1.2rem', fontWeight: 800, fontFamily: 'var(--font-mono)', marginTop: '2px' }}>
                  {Math.floor(callDuration / 60).toString().padStart(2, '0')}:{(callDuration % 60).toString().padStart(2, '0')}
                </div>
              </div>

              <div style={{ padding: '10px', background: '#FAF8F5', borderRadius: '10px', border: '1px solid var(--border)' }}>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>
                  Pipeline Latency
                </div>
                <div style={{ fontSize: '1.2rem', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--emerald)', marginTop: '2px' }}>
                  {lastLatency ? `${lastLatency}ms` : '—'}
                </div>
              </div>
            </div>

            {/* Controls */}
            {!isInCall ? (
              <button
                type="button"
                className="btn btn-emerald"
                onClick={handleStartCall}
                style={{ width: '100%', padding: '12px', fontSize: '0.92rem', fontWeight: 700, background: 'var(--emerald)', color: '#FFFFFF' }}
              >
                ⚡ Connect In-Browser Live Call
              </button>
            ) : (
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={handleToggleMute}
                  style={{ flex: 1 }}
                >
                  {isMuted ? 'Unmute 🎙️' : 'Mute 🔇'}
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={handleEndCall}
                  style={{ flex: 1, background: 'var(--rose)', color: '#FFFFFF', border: 'none' }}
                >
                  Hang Up 🔴
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Live Transcript Stream */}
        <div style={{ gridColumn: 'span 7' }}>
          <div className="card" style={{ height: '560px', display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', background: '#FAF8F5', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                Live Bidirectional Dialogue Transcript
              </div>
              <span className="badge badge-indigo">AI Voice Agent</span>
            </div>

            <div style={{ flex: 1, padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px', background: 'var(--bg-primary)' }}>
              {turns.length === 0 ? (
                <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  <div style={{ fontSize: '2.5rem', marginBottom: '8px' }}>⚡</div>
                  <p>Click &ldquo;Connect In-Browser Live Call&rdquo; and speak into your microphone.</p>
                </div>
              ) : (
                turns.map((turn, idx) => {
                  const isUser = turn.sender === 'user';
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
                        <strong>{isUser ? 'You (Mic)' : 'AI Agent'}</strong> • {turn.time}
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
                          borderRadius: isUser ? '14px 14px 2px 14px' : '14px 14px 14px 2px',
                          fontSize: '0.84rem',
                          lineHeight: '1.45',
                          background: isUser ? '#2B2118' : '#FFFFFF',
                          color: isUser ? '#FAF8F5' : 'var(--text-primary)',
                          border: isUser ? 'none' : '1px solid var(--border)',
                          boxShadow: 'var(--shadow-sm)',
                        }}
                      >
                        {turn.text}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={transcriptEndRef} />
            </div>

            {/* Input Bar (fallback if mic isn't used) */}
            <form onSubmit={handleSendMessage} style={{ padding: '12px 16px', borderTop: '1px solid var(--border)', background: '#FFFFFF', display: 'flex', gap: '8px' }}>
              <input
                type="text"
                disabled={!isInCall}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={
                  isInCall
                    ? 'Speak into your mic, or type here…'
                    : 'Connect call first to converse…'
                }
                className="form-control"
                style={{ flex: 1 }}
              />
              <button
                type="submit"
                disabled={!isInCall || !inputText.trim() || isProcessing}
                className="btn btn-primary"
              >
                Send 💬
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
