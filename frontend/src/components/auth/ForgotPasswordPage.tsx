import React, { useState } from 'react';
import { ArrowRight, Mail } from 'lucide-react';
import { apiClient } from '../../services/api';
import { AuthShell } from './AuthShell';
import { CodeStep } from './CodeStep';
import { navigate } from '../landing/router';

/** Forgot password: email → 6-digit code → the set-password page, which signs them in. */
export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const address = email.trim().toLowerCase();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      setError('Enter the email address you sign in with.');
      return;
    }
    setBusy(true);
    setError(null);
    const res = await apiClient.forgotPassword(address);
    setBusy(false);
    if (res.ok) setSent(true);
    else setError(res.message);
  };

  const verify = async (code: string): Promise<string | null> => {
    const res = await apiClient.verifyResetCode(address, code);
    if (!res.ok) return res.message;
    navigate(`/set-password?token=${encodeURIComponent(res.token)}`, { replace: true });
    return null;
  };

  return (
    <AuthShell switchTo={{ label: 'Sign in', path: '/login' }} asideTitle={<>Back on the line<br />in a minute.</>}>
      {sent ? (
        <CodeStep
          title="Check your email."
          intro={<>If <b>{address}</b> has a QwickCall account, we’ve sent it a 6-digit code. It expires in 10 minutes.</>}
          submitLabel="Continue"
          busyLabel="Checking…"
          onSubmit={verify}
          onResend={() => apiClient.forgotPassword(address)}
          onBack={() => setSent(false)}
        />
      ) : (
        <form className="au-form" onSubmit={submit} noValidate>
          <h1>Forgot your password?</h1>
          <p className="au-sub">Enter your email and we’ll send you a 6-digit code.</p>
          <label className="au-field">
            <span>Email</span>
            <div className="au-input">
              <Mail size={17} />
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" autoComplete="email" autoFocus />
            </div>
          </label>
          {error && <div className="au-error" role="alert">{error}</div>}
          <button type="submit" className="au-submit" disabled={busy} style={{ marginTop: 8 }}>
            {busy ? 'Sending…' : <>Send code <ArrowRight size={17} /></>}
          </button>
          <p className="au-switch">Remembered it? <button type="button" onClick={() => navigate('/login')}>Sign in</button></p>
        </form>
      )}
    </AuthShell>
  );
};
