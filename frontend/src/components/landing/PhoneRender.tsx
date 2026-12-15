import React, { useEffect, useRef, useState } from 'react';
import { Mic, PhoneOff, Volume2 } from 'lucide-react';

export interface CallLine {
  who: 'caller' | 'agent';
  text: string;
}

export interface PhoneControls {
  micOn: boolean;
  listening: boolean;
  speakerOn: boolean;
  onMic: () => void;
  onSpeaker: () => void;
  onEnd: () => void;
  micLabel?: string;
}

interface PhoneRenderProps {
  title: string;
  subtitle: string;
  lines: CallLine[];
  shown?: number;
  speaking?: boolean;
  compact?: boolean;
  lang?: string;
  /** Pastel orb shown as the caller-ID "photo" (mint, peach, lavender, sky, rose). */
  orb?: string;
  /** When given, the call buttons become real, accessible buttons. */
  controls?: PhoneControls;
  /** Rendered between the transcript and the call buttons (e.g. a text input or a hint). */
  inputSlot?: React.ReactNode;
  /** Two colours for the screen's gradient (the active counselor's tint). */
  tint?: [string, string];
  /** Changing this restarts the call timer from 00:00. */
  resetKey?: string | number;
  children?: React.ReactNode;
}

/** A photographic-style phone showing a live counselling call: the "product render" of the page. */
export const PhoneRender: React.FC<PhoneRenderProps> = ({
  title, subtitle, lines, shown, speaking = false, compact = false, lang, orb, tint, controls, inputSlot, resetKey, children,
}) => {
  const [seconds, setSeconds] = useState(37);
  const firstKey = useRef(true);
  useEffect(() => {
    if (firstKey.current) { firstKey.current = false; return; }
    setSeconds(0);
  }, [resetKey]);
  useEffect(() => {
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const visible = lines.slice(0, shown ?? lines.length);
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');
  const icon = compact ? 14 : 18;

  return (
    <div className={`ph ${compact ? 'ph-compact' : ''} ${speaking ? 'ph-speaking' : ''}`} aria-hidden={controls ? undefined : true}>
      <div className="ph-frame">
        <div className="ph-screen" style={tint ? ({ ['--t1' as string]: tint[0], ['--t2' as string]: tint[1] } as React.CSSProperties) : undefined}>
          <span className="ph-siri" aria-hidden="true" />
          <div className="ph-status" aria-hidden="true"><span>9:41</span><span className="ph-island" /><span className="ph-status-r">5G ▮▮▮</span></div>
          {children || (
            <>
              <div className="ph-call-head">
                {orb && <span className={`ph-avatar lp-avatar orb-${orb} ${speaking ? 'on' : ''}`} aria-hidden="true" />}
                <div className="ph-call-title">{title}</div>
                <div className="ph-call-sub">{subtitle} · <span aria-hidden="true">{mm}:{ss}</span></div>
                <div className={`ph-wave ${speaking ? 'on' : ''}`} aria-hidden="true">
                  {Array.from({ length: 24 }).map((_, i) => <i key={i} style={{ animationDelay: `${(i % 8) * 0.07}s` }} />)}
                </div>
              </div>
              <div className="ph-transcript" aria-live={controls ? 'polite' : undefined}>
                {visible.map((l, i) => (
                  <div key={`${i}-${l.text.slice(0, 12)}`} className={`ph-line ${l.who}`} lang={lang}>
                    {l.text}
                  </div>
                ))}
              </div>
              {inputSlot}
              {controls ? (
                <div className="ph-controls">
                  <button
                    type="button"
                    className={`${controls.micOn ? 'on' : ''} ${controls.listening ? 'listening' : ''}`}
                    onClick={controls.onMic}
                    aria-label={controls.micLabel || (controls.listening ? 'Stop listening' : 'Talk to the counselor')}
                    aria-pressed={controls.listening}
                  >
                    <Mic size={icon} />
                  </button>
                  <button
                    type="button"
                    className={controls.speakerOn ? 'on' : ''}
                    onClick={controls.onSpeaker}
                    aria-label={controls.speakerOn ? 'Turn the voice off' : 'Hear the counselor’s voice'}
                    aria-pressed={controls.speakerOn}
                  >
                    <Volume2 size={icon} />
                  </button>
                  <button type="button" className="end" onClick={controls.onEnd} aria-label="End call">
                    <PhoneOff size={icon} />
                  </button>
                </div>
              ) : (
                <div className="ph-controls" aria-hidden="true">
                  <span><Mic size={icon} /></span>
                  <span><Volume2 size={icon} /></span>
                  <span className="end"><PhoneOff size={icon} /></span>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
