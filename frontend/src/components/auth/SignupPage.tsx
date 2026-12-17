import React, { useState } from 'react';
import { ArrowRight, Building2, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';
import { AuthShell } from './AuthShell';
import { CodeStep } from './CodeStep';
import { navigate } from '../landing/router';

const TEAM_EMAIL = 'hello@qwickcall.ai';

const PERKS = [
  'Your own counselor in English, हिंदी and Hinglish',
  'Talk to it free in your browser',
  'Get a phone number when you’re ready',
  'Pay only for talk time',
];

export const SignupPage: React.FC = () => {
  const { completeLogin, showToast } = useApp();
  const [business, setBusiness] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [codeSent, setCodeSent] = useState(false);

  const strong = password.length >= 8;
  const address = email.trim().toLowerCase();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business.trim() || !email.trim() || !password) {
      setError('Fill in your business name, email and a password.');
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    if (!strong) {
      setError('Use at least 8 characters for your password.');
      return;
    }
    setBusy(true);
    setError(null);
    const res = await apiClient.sendSignupCode(address);
    setBusy(false);
    if (res.ok) setCodeSent(true);
    else setError(res.message);
  };

  const createAccount = async (code: string): Promise<string | null> => {
    const res = await apiClient.registerTenant(business.trim(), address, password, code);
    if (res.ok === true) {
      const t = res.data?.tenant;
      completeLogin(res.session, t ? { tenant_id: t.tenant_id, name: t.business_name, company_name: t.business_name, email: t.email, plan: t.plan } : undefined);
      showToast('Your workspace is ready. Let’s set up your first agent.', 'success');
      return null;
    }
    return res.message;
  };

  return (
    <AuthShell
      switchTo={{ label: 'Sign in', path: '/login' }}
      asideTitle={<>Your first counselor is<br />minutes away.</>}
      perks={PERKS}
    >
      {codeSent ? (
        <CodeStep
          title="Confirm your email."
          intro={<>We sent a 6-digit code to <b>{address}</b>. Enter it to create your account.</>}
          submitLabel="Create account"
          busyLabel="Creating your workspace…"
          onSubmit={createAccount}
          onResend={() => apiClient.sendSignupCode(address)}
          onBack={() => setCodeSent(false)}
        />
      ) : (
      <form className="au-form" onSubmit={submit} noValidate>
        <h1>Create your account.</h1>
        <p className="au-sub">Free to start. No card needed.</p>

        <label className="au-field">
          <span>Business name</span>
          <div className="au-input">
            <Building2 size={17} />
            <input value={business} onChange={(e) => setBusiness(e.target.value)} placeholder="Sunrise Academy" autoComplete="organization" autoFocus maxLength={200} />
          </div>
        </label>
        <label className="au-field">
          <span>Work email</span>
          <div className="au-input">
            <Mail size={17} />
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" autoComplete="email" />
          </div>
        </label>
        <label className="au-field">
          <span>Password</span>
          <div className="au-input">
            <Lock size={17} />
            <input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" autoComplete="new-password" />
            <button type="button" className="au-eye" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
          {password && <span className={`au-pw-hint ${strong ? 'ok' : ''}`}>{strong ? 'Looks good' : `${8 - password.length} more characters`}</span>}
        </label>

        {error && <div className="au-error" role="alert">{error}</div>}

        <button type="submit" className="au-submit" disabled={busy} style={{ marginTop: 8 }}>
          {busy ? 'Sending your code…' : <>Continue <ArrowRight size={17} /></>}
        </button>

        <div className="au-or" role="separator"><span>or</span></div>
        <a className="au-alt" href={`mailto:${TEAM_EMAIL}?subject=${encodeURIComponent('QwickCall: I’d like to talk to the team')}`}>
          <Mail size={17} /> Contact the QwickCall team
        </a>
        <p className="au-alt-note">Write to us at <a href={`mailto:${TEAM_EMAIL}`}>{TEAM_EMAIL}</a> for a guided setup or volume pricing.</p>

        <p className="au-switch">Already have an account? <button type="button" onClick={() => navigate('/login')}>Sign in</button></p>
        <p className="au-fine">QwickCall counselors are AI. You can test yours free before going live.</p>
      </form>
      )}
    </AuthShell>
  );
};
