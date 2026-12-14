import React, { useState } from 'react';
import { ArrowRight, Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';
import type { UserRole } from '../../types';
import { AuthShell } from './AuthShell';
import { navigate } from '../landing/router';

const ROLES: { id: UserRole; label: string }[] = [
  { id: 'tenant', label: 'Client' },
  { id: 'reseller', label: 'Partner' },
  { id: 'admin', label: 'Admin' },
];

export const LoginPage: React.FC = () => {
  const { showToast, completeLogin } = useApp();

  const [authRole, setAuthRole] = useState<UserRole>('tenant');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleRoleChange = (role: UserRole) => {
    setAuthRole(role);
    setErrorMessage(null);
    setPassword('');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password.trim()) {
      setErrorMessage('Enter your username or email and your password.');
      return;
    }
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const id = identifier.trim();
      let result =
        authRole === 'admin'
          ? await apiClient.loginAdmin(id, password, rememberMe)
          : authRole === 'reseller'
            ? await apiClient.loginReseller(id, password, rememberMe)
            : await apiClient.loginTenant(id, password, rememberMe);

      // Someone who typed admin or partner credentials on the Client tab is signed into the right portal
      if (!result.ok) {
        if (authRole !== 'admin' && (id.toLowerCase().includes('admin') || id === 'admin@qwickcall.ai')) {
          const adminResult = await apiClient.loginAdmin(id, password, rememberMe);
          if (adminResult.ok) { result = adminResult; setAuthRole('admin'); }
        } else if (authRole !== 'reseller' && (id.toLowerCase().includes('partner') || id.toLowerCase().includes('reseller'))) {
          const resResult = await apiClient.loginReseller(id, password, rememberMe);
          if (resResult.ok) { result = resResult; setAuthRole('reseller'); }
        }
      }

      if (result.ok) {
        const t = result.data?.tenant;
        completeLogin(
          result.session,
          t ? { tenant_id: t.tenant_id, name: t.business_name, company_name: t.business_name, email: t.email, plan: t.plan, telephony_mode: t.telephony_mode } : undefined,
        );
        setPassword('');
        showToast('Welcome back.', 'success');
      } else {
        setErrorMessage(result.message || 'Those details don’t match an account. Check them and try again.');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'We couldn’t reach the server. Try again in a moment.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthShell
      switchTo={{ label: 'Create account', path: '/signup' }}
      asideTitle={<>Your counselors are<br />on the line.</>}
    >
      <form className="au-form" onSubmit={handleLogin} noValidate>
        <h1>Sign in to QwickCall.</h1>
        <p className="au-sub">Welcome back. Choose your portal to continue.</p>

        <div className="au-seg" role="tablist" aria-label="Portal">
          {ROLES.map((r) => (
            <button key={r.id} type="button" role="tab" aria-selected={authRole === r.id} className={authRole === r.id ? 'on' : ''} onClick={() => handleRoleChange(r.id)}>
              {r.label}
            </button>
          ))}
        </div>

        <label className="au-field">
          <span>{authRole === 'tenant' ? 'Client ID or email' : 'Email'}</span>
          <div className="au-input">
            <Mail size={17} />
            <input
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder={authRole === 'tenant' ? 'did_9173… or you@company.com' : 'you@company.com'}
              autoComplete="username"
              autoFocus
            />
          </div>
        </label>

        <label className="au-field">
          <span>Password</span>
          <div className="au-input">
            <Lock size={17} />
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Your password"
              autoComplete="current-password"
            />
            <button type="button" className="au-eye" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </label>

        {authRole === 'tenant' && (
          <button type="button" className="au-forgot" onClick={() => navigate('/forgot-password')}>Forgot password?</button>
        )}

        <label className="au-check">
          <input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} />
          Keep me signed in on this device
        </label>

        {errorMessage && <div className="au-error" role="alert">{errorMessage}</div>}

        <button type="submit" className="au-submit" disabled={isLoading}>
          {isLoading ? 'Signing in…' : <>Sign in <ArrowRight size={17} /></>}
        </button>

        <p className="au-switch">New to QwickCall? <button type="button" onClick={() => navigate('/signup')}>Create a free account</button></p>
        <p className="au-fine"><ShieldCheck size={14} /> Each workspace’s data is isolated and secrets are encrypted at rest.</p>
      </form>
    </AuthShell>
  );
};
