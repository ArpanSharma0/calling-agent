import React, { useEffect, useState } from 'react';
import { ArrowRight, MailCheck } from 'lucide-react';

const RESEND_WAIT_S = 30;

/** "Enter the code we emailed you", used by sign-up and forgot password. */
export const CodeStep: React.FC<{
  title: string;
  intro: React.ReactNode;
  submitLabel: string;
  busyLabel: string;
  /** Returns an error message, or null once the code was accepted. */
  onSubmit: (code: string) => Promise<string | null>;
  onResend: () => Promise<{ ok: boolean; message: string }>;
  onBack: () => void;
}> = ({ title, intro, submitLabel, busyLabel, onSubmit, onResend, onBack }) => {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(RESEND_WAIT_S);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (code.length !== 6) { setError('Enter the 6-digit code from your email.'); return; }
    setBusy(true);
    setError(null);
    const message = await onSubmit(code);
    setBusy(false);
    if (message) setError(message);
  };

  const resend = async () => {
    setWait(RESEND_WAIT_S);
    setCode('');
    setError(null);
    const res = await onResend();
    if (!res.ok) setError(res.message);
  };

  return (
    <form className="au-form" onSubmit={submit} noValidate>
      <span className="au-done-icon"><MailCheck size={26} /></span>
      <h1>{title}</h1>
      <p className="au-sub">{intro}</p>
      <label className="au-field">
        <span>6-digit code</span>
        <div className="au-input au-code">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="000000"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
          />
        </div>
      </label>
      {error && <div className="au-error" role="alert">{error}</div>}
      <button type="submit" className="au-submit" disabled={busy} style={{ marginTop: 8 }}>
        {busy ? busyLabel : <>{submitLabel} <ArrowRight size={17} /></>}
      </button>
      <p className="au-switch">
        Didn’t get it? Check spam, or{' '}
        <button type="button" onClick={resend} disabled={wait > 0}>{wait > 0 ? `send a new code in ${wait}s` : 'send a new code'}</button>
      </p>
      <p className="au-switch" style={{ marginTop: 8 }}><button type="button" onClick={onBack}>Use a different email</button></p>
    </form>
  );
};
