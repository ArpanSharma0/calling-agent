import React, { useEffect, useState } from 'react';
import { ArrowRight, Eye, EyeOff, Lock } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';
import { AuthShell } from './AuthShell';
import { navigate } from '../landing/router';

/** Opened from the welcome email (new client) or after a forgot-password code: choose a password, then go straight in. */
export const SetPasswordPage: React.FC = () => {
  const { completeLogin, showToast } = useApp();
  const token = new URLSearchParams(window.location.search).get('token') || '';
  const [info, setInfo] = useState<{ purpose: string; business_name: string; email: string } | null>(null);
  const [invalid, setInvalid] = useState<string | null>(token ? null : 'This link is incomplete. Open it again from your email.');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    apiClient.passwordLinkInfo(token).then((r) => (r.ok ? setInfo(r.data) : setInvalid(r.message)));
  }, [token]);

  const strong = password.length >= 8;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!strong) { setError('Use at least 8 characters.'); return; }
    if (password !== confirm) { setError('The two passwords don’t match.'); return; }
    setBusy(true);
    setError(null);
    const res = await apiClient.setPasswordWithLink(token, password);
    setBusy(false);
    if (res.ok === true) {
      // Drop the token from the address bar and history before going in
      window.history.replaceState(null, '', '/set-password');
      const t = res.data?.tenant;
      completeLogin(res.session, t ? { tenant_id: t.tenant_id, name: t.business_name, company_name: t.business_name, email: t.email, plan: t.plan, telephony_mode: t.telephony_mode } : undefined);
      showToast(info?.purpose === 'invite' ? 'Your password is set. Welcome to QwickCall.' : 'Your new password is saved.', 'success');
    } else if (res.ok === 'saved') {
      showToast(res.message, 'info');
      navigate('/login');
    } else {
      setError(res.message);
    }
  };

  const isInvite = info?.purpose === 'invite';

  return (
    <AuthShell switchTo={{ label: 'Sign in', path: '/login' }} asideTitle={isInvite ? <>Your counselor is<br />ready to meet you.</> : <>Back on the line<br />in a minute.</>}>
      {invalid ? (
        <div className="au-form">
          <h1>This link has expired.</h1>
          <p className="au-sub">{invalid}</p>
          <button type="button" className="au-submit" onClick={() => navigate('/forgot-password')}>Get a code by email</button>
          <p className="au-switch"><button type="button" onClick={() => navigate('/login')}>Back to sign in</button></p>
        </div>
      ) : !info ? (
        <div className="au-form"><p className="au-sub">Checking your link…</p></div>
      ) : (
        <form className="au-form" onSubmit={submit} noValidate>
          <h1>{isInvite ? 'Set your password.' : 'Choose a new password.'}</h1>
          <p className="au-sub">
            {isInvite ? <>Welcome to QwickCall, <b>{info.business_name}</b>. Choose a password for </> : <>For </>}
            <b>{info.email}</b>.
          </p>
          <label className="au-field">
            <span>New password</span>
            <div className="au-input">
              <Lock size={17} />
              <input type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" autoComplete="new-password" autoFocus />
              <button type="button" className="au-eye" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'}>
                {show ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            {password && <span className={`au-pw-hint ${strong ? 'ok' : ''}`}>{strong ? 'Looks good' : `${8 - password.length} more characters`}</span>}
          </label>
          <label className="au-field">
            <span>Confirm password</span>
            <div className="au-input">
              <Lock size={17} />
              <input type={show ? 'text' : 'password'} value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Type it again" autoComplete="new-password" />
            </div>
          </label>
          {error && <div className="au-error" role="alert">{error}</div>}
          <button type="submit" className="au-submit" disabled={busy} style={{ marginTop: 8 }}>
            {busy ? 'Saving…' : <>{isInvite ? 'Set password and sign in' : 'Save and sign in'} <ArrowRight size={17} /></>}
          </button>
        </form>
      )}
    </AuthShell>
  );
};
