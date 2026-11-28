import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useApp } from '../../context/AppContext';
import { apiClient, getSession } from '../../services/api';

interface TranscriptTurn {
  sender: 'user' | 'agent';
  text: string;
  time: string;
  latency_ms?: number;
}

// Voice activity detection that adapts to the room. It keeps measuring the background level (the noise floor) and
// only treats sound well above it as the caller, so steady noise, distant chatter and fans don't keep the mic open.
const VAD_TICK_MS = 30;
const VAD_MIN_ON = 0.008;    // never treat anything quieter than this as speech, even in a silent room
const VAD_ON_RATIO = 4;      // speech starts at about 12 dB above the noise floor (a close voice, not the room)
const VAD_OFF_RATIO = 1.8;   // and counts as stopped once it falls back to about 5 dB above it
const SILENCE_MS = 700;      // end of the caller's turn after 0.7s back at background level
const MIN_VOICED_MS = 350;   // a turn needs at least this much real speech (drops coughs, door bangs, stray chatter)
const END_PEAK_RATIO = 0.3;  // or counts as stopped once it falls well below the caller's own peak in this turn
const MAX_TURN_MS = 15000;   // never hold the mic open longer than this, whatever the room is doing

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
  const recordStreamRef = useRef<MediaStream | null>(null); // band-passed mic audio, sent to speech-to-text
  const voiceIdRef = useRef<string>('default');              // the agent's configured voice for this test call
  const voicedMsRef = useRef(0);
  // Agent voice: sentences are queued as they stream in, each starts downloading at once, and they play in order
  const speechRef = useRef<{ gen: number; items: HTMLAudioElement[]; closed: boolean }>({ gen: 0, items: [], closed: true });

  useEffect(() => { isInCallRef.current = isInCall; }, [isInCall]);
  useEffect(() => { isMutedRef.current = isMuted; }, [isMuted]);
  useEffect(() => { isSpeakingRef.current = isSpeaking; }, [isSpeaking]);
  useEffect(() => { isProcessingRef.current = isProcessing; }, [isProcessing]);
  useEffect(() => { sessionIdRef.current = labSessionId; }, [labSessionId]);
  // Leaving the Test Lab (or closing the tab) mid-call still closes the call
  useEffect(() => {
    const close = () => {
      if (isInCallRef.current && sessionIdRef.current) apiClient.endSimulatorSession(sessionIdRef.current);
      sessionIdRef.current = null;
    };
    window.addEventListener('pagehide', close);
    return () => { window.removeEventListener('pagehide', close); close(); };
  }, []);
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
              : 'var(--brand)'
            : 'var(--border)';
        ctx.fillRect(x, y, 3, barHeight);
      }

      step++;
      animId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animId);
  }, [isInCall, isMuted, isSpeaking]);

  /** Stop any agent speech now (also drops sentences still downloading). */
  const stopSpeech = () => {
    const sp = speechRef.current;
    sp.gen += 1;
    sp.closed = true;
    [...sp.items, activeAudioRef.current].forEach((a) => {
      if (!a) return;
      a.onended = null; a.onerror = null;
      try { a.pause(); a.removeAttribute('src'); a.load(); } catch { /* ignore */ }
    });
    sp.items = [];
    activeAudioRef.current = null;
    setIsSpeaking(false);
    isSpeakingRef.current = false;
  };
  const playNextSpeech = (gen: number) => {
    const sp = speechRef.current;
    if (gen !== sp.gen) return;
    const a = sp.items.shift();
    if (!a) {
      activeAudioRef.current = null;
      if (sp.closed) { setIsSpeaking(false); isSpeakingRef.current = false; }
      return; // more sentences are still on the way
    }
    activeAudioRef.current = a;
    a.onended = () => playNextSpeech(gen);
    a.onerror = () => playNextSpeech(gen);
    a.play().catch(() => playNextSpeech(gen));
  };
  /** Start a new agent reply; returns its id for queueSpeech/endSpeech. The mic stays paused while it plays. */
  const beginSpeech = () => {
    stopSpeech();
    const sp = speechRef.current;
    sp.closed = false;
    setIsSpeaking(true);
    isSpeakingRef.current = true;
    return sp.gen;
  };
  // Spoken in the voice configured on the agent, exactly as on a phone call
  const queueSpeech = (gen: number, text: string) => {
    const sp = speechRef.current;
    if (gen !== sp.gen || !text.trim()) return;
    const a = new Audio(apiClient.labVoiceUrl(text, voiceIdRef.current));
    a.preload = 'auto';
    sp.items.push(a);
    if (!activeAudioRef.current) playNextSpeech(gen);
  };
  const endSpeech = (gen: number) => {
    const sp = speechRef.current;
    if (gen !== sp.gen) return;
    sp.closed = true;
    if (!activeAudioRef.current && !sp.items.length) playNextSpeech(gen);
  };
  const speakAgentReply = (text: string) => {
    if (!text) return;
    const gen = beginSpeech();
    (text.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g) || [text]).forEach((x) => queueSpeech(gen, x.trim()));
    endSpeech(gen);
  };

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

    stopSpeech();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (recordStreamRef.current) {
      recordStreamRef.current.getTracks().forEach((t) => t.stop());
      recordStreamRef.current = null;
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

  const sendAudioBlob = useCallback(
    async (blob: Blob) => {
      if (!sessionIdRef.current || !isInCallRef.current) return;
      setIsProcessing(true);
      isProcessingRef.current = true;
      const t0 = performance.now();
      let gen = -1;
      let reply = '';
      let heard = '';
      try {
        const form = new FormData();
        form.append('session_id', sessionIdRef.current);
        if (tenantIdRef.current) form.append('tenant_id', tenantIdRef.current);
        const ext = blob.type.includes('wav') ? 'wav' : 'webm';
        form.append('file', blob, `voice.${ext}`);

        const token = getSession()?.token || '';
        const res = await fetch('/api/sim/audio_turn/stream', {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: form,
        });
        if (!res.ok || !res.body) {
          const data = await res.json().catch(() => ({}));
          showToast(data?.detail || 'Voice transcription failed.', 'error');
          return;
        }
        // Read the streamed turn: speak each sentence the moment it arrives instead of waiting for the whole reply
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = '';
        let latency: number | null = null;
        for (;;) {
          const { value, done } = await reader.read();
          if (value) buf += dec.decode(value, { stream: true });
          let nl: number;
          while ((nl = buf.indexOf('\n')) !== -1) {
            const line = buf.slice(0, nl).trim();
            buf = buf.slice(nl + 1);
            if (!line) continue;
            const ev = JSON.parse(line) as { heard?: string; filler?: string; s?: string; done?: boolean; error?: string };
            if (ev.error) { showToast(ev.error, 'error'); break; }
            if (ev.heard !== undefined) {
              heard = ev.heard.trim();
              if (heard) setTurns((prev) => [...prev, { sender: 'user', text: heard, time: new Date().toLocaleTimeString() }]);
            }
            // The filler ("Understood.", "Let me check.") plays at once from the server's cache while the answer is written
            if (ev.filler && isInCallRef.current && gen < 0) {
              gen = beginSpeech();
              queueSpeech(gen, ev.filler);
              setIsProcessing(false);
              isProcessingRef.current = false;
            }
            if (ev.s && isInCallRef.current) {
              if (latency === null) {
                latency = Math.round(performance.now() - t0);
                setLastLatency(latency);
              }
              if (gen < 0) {
                gen = beginSpeech();
                setIsProcessing(false);
                isProcessingRef.current = false;
              }
              reply = reply ? `${reply} ${ev.s}` : ev.s;
              queueSpeech(gen, ev.s);
            }
          }
          if (done) break;
        }
        if (reply) {
          setTurns((prev) => [...prev, { sender: 'agent', text: reply, time: new Date().toLocaleTimeString(), latency_ms: latency ?? undefined }]);
        }
      } catch (err: any) {
        showToast(err?.message || 'Error sending voice audio.', 'error');
      } finally {
        if (gen >= 0) endSpeech(gen);
        setIsProcessing(false);
        isProcessingRef.current = false;
      }
    },
    [showToast]
  );

  const startRecording = useCallback(() => {
    const src = recordStreamRef.current || streamRef.current;
    if (!src || isRecordingRef.current) return;
    try {
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';
      const mr = mimeType
        ? new MediaRecorder(src, { mimeType })
        : new MediaRecorder(src);
      chunksRef.current = [];
      mr.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      mr.onstop = () => {
        const voiced = voicedMsRef.current;
        isRecordingRef.current = false;
        setIsRecordingVoice(false);
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
        chunksRef.current = [];
        if (voiced >= MIN_VOICED_MS && blob.size > 1000 && isInCallRef.current && !isMutedRef.current) {
          sendAudioBlob(blob);
        }
      };
      mediaRecorderRef.current = mr;
      recordStartRef.current = Date.now();
      lastSpeechRef.current = Date.now();
      voicedMsRef.current = 0;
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
    const timeData = new Float32Array(analyserRef.current?.fftSize || 1024);
    let floor = 0;              // running estimate of the background level
    let calibratedMs = 0;       // the first half second only learns the room
    let uiTick = 0;
    let peak = 0;               // the caller's voice level in the current turn

    vadTimerRef.current = window.setInterval(() => {
      if (!isInCallRef.current || isMutedRef.current || !analyserRef.current) {
        setMicLevelPct(0);
        if (isRecordingRef.current) stopRecording();
        return;
      }

      analyserRef.current.getFloatTimeDomainData(timeData);
      let sum = 0;
      for (let i = 0; i < timeData.length; i++) sum += timeData[i] * timeData[i];
      const rms = Math.sqrt(sum / timeData.length);
      if ((uiTick = (uiTick + 1) % 2) === 0) setMicLevelPct(Math.min(100, Math.round(rms * 500)));

      // Learn the background: drop quickly to quieter levels, rise only slowly (so the caller's own voice
      // never becomes the "background"). While recording, only near-floor frames may nudge it.
      if (calibratedMs < 500) {
        floor = calibratedMs === 0 ? rms : floor * 0.8 + rms * 0.2;
        calibratedMs += VAD_TICK_MS;
        return;
      }
      if (rms < floor) floor = floor * 0.85 + rms * 0.15;
      else if (!isRecordingRef.current || rms < floor * VAD_OFF_RATIO) floor = floor * 0.997 + rms * 0.003;
      const onLevel = Math.max(VAD_MIN_ON, floor * VAD_ON_RATIO);
      const offLevel = Math.max(VAD_MIN_ON * 0.75, floor * VAD_OFF_RATIO);

      if (isSpeakingRef.current || isProcessingRef.current) {
        if (isRecordingRef.current) stopRecording();
        return;
      }

      const now = Date.now();
      if (!isRecordingRef.current) {
        if (rms >= onLevel) {
          startRecording();
          voicedMsRef.current = VAD_TICK_MS;
          peak = rms;
        }
        return;
      }
      // Decaying peak of the caller's voice: if the room gets louder mid-sentence, the turn still ends when they stop
      peak = Math.max(rms, peak * 0.995);
      if (rms >= Math.max(offLevel, peak * END_PEAK_RATIO)) {
        lastSpeechRef.current = now;
        if (rms >= onLevel) voicedMsRef.current += VAD_TICK_MS;
      }
      if (now - lastSpeechRef.current >= SILENCE_MS || now - recordStartRef.current >= MAX_TURN_MS) {
        stopRecording();
      }
    }, VAD_TICK_MS);
  }, [startRecording, stopRecording]);

  const handleStartCall = async () => {
    try {
      // The browser's own noise suppression and echo cancellation; auto-gain off, because it turns the background
      // up whenever the caller pauses, which makes the end of a sentence hard to hear
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false, channelCount: 1 },
      });
      streamRef.current = stream;
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') await ctx.resume();
      const source = ctx.createMediaStreamSource(stream);
      // Keep only the speech band: cuts fan and traffic rumble below 150 Hz and hiss above 3.8 kHz,
      // for both the voice detector and the audio sent to speech-to-text
      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 150;
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 3800;
      source.connect(highpass);
      highpass.connect(lowpass);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      lowpass.connect(analyser);
      const dest = ctx.createMediaStreamDestination();
      lowpass.connect(dest);
      recordStreamRef.current = dest.stream;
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
    voiceIdRef.current = started.voice_id || 'default';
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
    if (sessionIdRef.current) apiClient.endSimulatorSession(sessionIdRef.current);
    sessionIdRef.current = null;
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
    speakAgentReply(res.reply);
  };

  return (
    <div className="panel active">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            In-Browser Live Call Testing Lab & Audio Oscilloscope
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
                background: isInCall ? 'var(--emerald-bg)' : '#FFFFFF',
                border: isInCall ? '2px solid var(--emerald)' : '1px solid var(--border)',
                margin: '0 auto 14px auto',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '2rem',
                color: isInCall ? 'var(--emerald)' : 'var(--text-muted)',
              }}
            >
             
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
                ? 'Hearing your voice… (pause 1s to send)'
                : isProcessing
                ? 'Transcribing & thinking…'
                : isSpeaking
                ? 'Agent speaking…'
                : 'Listening — speak into your microphone'}
            </p>

            {/* Waveform */}
            <div style={{ margin: '20px 0 10px', padding: '10px', background: '#FFFFFF', borderRadius: '12px', border: '1px solid var(--border)' }}>
              <canvas ref={canvasRef} style={{ width: '100%', height: '70px', display: 'block' }}></canvas>
              <div style={{ height: '5px', background: 'var(--border)', borderRadius: '99px', marginTop: '8px', overflow: 'hidden' }}>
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
                {isRecordingVoice ? 'Send Voice Now' : 'Record Voice Manually'}
              </button>
            )}

            {/* Metrics */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '20px' }}>
              <div style={{ padding: '10px', background: '#FFFFFF', borderRadius: '10px', border: '1px solid var(--border)' }}>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>
                  Airtime Duration
                </div>
                <div style={{ fontSize: '1.2rem', fontWeight: 800, fontFamily: 'var(--font-mono)', marginTop: '2px' }}>
                  {Math.floor(callDuration / 60).toString().padStart(2, '0')}:{(callDuration % 60).toString().padStart(2, '0')}
                </div>
              </div>

              <div style={{ padding: '10px', background: '#FFFFFF', borderRadius: '10px', border: '1px solid var(--border)' }}>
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
                Connect In-Browser Live Call
              </button>
            ) : (
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={handleToggleMute}
                  style={{ flex: 1 }}
                >
                  {isMuted ? 'Unmute' : 'Mute'}
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={handleEndCall}
                  style={{ flex: 1, background: 'var(--rose)', color: '#FFFFFF', border: 'none' }}
                >
                  Hang Up
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Live Transcript Stream */}
        <div style={{ gridColumn: 'span 7' }}>
          <div className="card" style={{ height: '560px', display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', background: '#FFFFFF', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                Live Bidirectional Dialogue Transcript
              </div>
              <span className="badge badge-indigo">AI Voice Agent</span>
            </div>

            <div style={{ flex: 1, padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px', background: 'var(--bg-primary)' }}>
              {turns.length === 0 ? (
                <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  <div style={{ fontSize: '2.5rem', marginBottom: '8px' }}></div>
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
                          background: isUser ? 'var(--accent)' : '#FFFFFF',
                          color: isUser ? '#FFFFFF' : 'var(--text-primary)',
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
                Send
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
