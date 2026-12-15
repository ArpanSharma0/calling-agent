import React, { useState } from 'react';
import { ArrowRight, Mail, MailCheck } from 'lucide-react';
import { apiClient } from '../../services/api';
import { AuthShell } from './AuthShell';
import { navigate } from '../landing/router';

/** Forgot password: the client enters their email and gets a one-time reset link. */
export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      setError('Enter the email address you sign in with.');
      return;
    }
    setBusy(true);
    setError(null);
    const res = await apiClient.forgotPassword(email.trim().toLowerCase());
    setBusy(false);
    if (res.ok) setSent(true);
    else setError(res.message);
  };

  return (
    <AuthShell switchTo={{ label: 'Sign in', path: '/login' }} asideTitle={<>Back on the line<br />in a minute.</>}>
      {sent ? (
        <div className="au-form">
          <span className="au-done-icon"><MailCheck size={26} /></span>
          <h1>Check your email.</h1>
          <p className="au-sub">
            If <b>{email.trim()}</b> has a QwickCall account, we’ve sent it a link to choose a new password. The link works once and expires in 1 hour.
          </p>
          <button type="button" className="au-submit" onClick={() => navigate('/login')}>Back to sign in</button>
          <p className="au-switch">Didn’t get it? Check spam, or <button type="button" onClick={() => setSent(false)}>send it again</button></p>
        </div>
      ) : (
        <form className="au-form" onSubmit={submit} noValidate>
          <h1>Forgot your password?</h1>
          <p className="au-sub">Enter your email and we’ll send you a link to choose a new one.</p>
          <label className="au-field">
            <span>Email</span>
            <div className="au-input">
              <Mail size={17} />
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" autoComplete="email" autoFocus />
            </div>
          </label>
          {error && <div className="au-error" role="alert">{error}</div>}
          <button type="submit" className="au-submit" disabled={busy} style={{ marginTop: 8 }}>
            {busy ? 'Sending…' : <>Send reset link <ArrowRight size={17} /></>}
          </button>
          <p className="au-switch">Remembered it? <button type="button" onClick={() => navigate('/login')}>Sign in</button></p>
        </form>
      )}
    </AuthShell>
  );
};
