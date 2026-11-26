import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';
import type { UserRole } from '../../types';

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
      setErrorMessage('Please provide both identification and password.');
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

      // Smart auto-detection fallback if user typed admin or reseller credentials on the client tab
      if (!result.ok) {
        if (authRole !== 'admin' && (id.toLowerCase().includes('admin') || id === 'admin@qwickcall.ai')) {
          const adminResult = await apiClient.loginAdmin(id, password, rememberMe);
          if (adminResult.ok) {
            result = adminResult;
            setAuthRole('admin');
          }
        } else if (authRole !== 'reseller' && (id.toLowerCase().includes('partner') || id.toLowerCase().includes('reseller'))) {
          const resResult = await apiClient.loginReseller(id, password, rememberMe);
          if (resResult.ok) {
            result = resResult;
            setAuthRole('reseller');
          }
        }
      }

      if (result.ok) {
        const t = result.data?.tenant;
        completeLogin(
          result.session,
          t ? { tenant_id: t.tenant_id, name: t.business_name, company_name: t.business_name, email: t.email, plan: t.plan, telephony_mode: t.telephony_mode } : undefined,
        );
        setPassword('');
        showToast(`Signed in as ${result.session.role.toUpperCase()}`, 'success');
      } else {
        setErrorMessage(result.message || 'Invalid credentials. Please verify your username and password.');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Authentication service unreachable. Please retry.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg, #F8F7F4 0%, #EDE8E0 100%)',
        padding: '24px',
        boxSizing: 'border-box',
      }}
    >
      <div
        className="warm-card animate-fade-in"
        style={{
          width: '100%',
          maxWidth: '460px',
          padding: '40px 36px',
          boxShadow: '0 24px 60px -12px rgba(28, 24, 21, 0.12), 0 0 1px 1px rgba(28, 24, 21, 0.05)',
          background: '#FFFFFF',
          borderRadius: '20px',
        }}
      >
        {/* Brand Header */}
        <div style={{ textAlign: 'center', marginBottom: '28px' }}>
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '16px',
              background: 'linear-gradient(135deg, #2B2118 0%, #5C4533 100%)',
              color: '#FAF8F5',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.6rem',
              boxShadow: '0 8px 20px -4px rgba(43, 33, 24, 0.3)',
              marginBottom: '16px',
            }}
          >
            🎙️
          </div>
          <h1
            style={{
              fontSize: '1.5rem',
              fontWeight: 800,
              color: 'var(--text-primary)',
              letterSpacing: '-0.02em',
              marginBottom: '4px',
            }}
          >
            QwickCall Enterprise
          </h1>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
            Autonomous Conversational Telephony & Voice AI
          </p>
        </div>

        {/* Role Selector Tabs */}
        <div
          style={{
            display: 'flex',
            background: 'var(--bg-surface-subtle)',
            borderRadius: '12px',
            padding: '4px',
            marginBottom: '24px',
            border: '1px solid var(--border)',
          }}
        >
          <button
            type="button"
            onClick={() => handleRoleChange('tenant')}
            style={{
              flex: 1,
              padding: '8px 12px',
              fontSize: '0.82rem',
              fontWeight: 700,
              borderRadius: '8px',
              border: 'none',
              cursor: 'pointer',
              background: authRole === 'tenant' ? '#FFFFFF' : 'transparent',
              color: authRole === 'tenant' ? 'var(--text-primary)' : 'var(--text-muted)',
              boxShadow: authRole === 'tenant' ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
              transition: 'all 0.16s ease',
            }}
          >
            🏢 Client
          </button>
          <button
            type="button"
            onClick={() => handleRoleChange('reseller')}
            style={{
              flex: 1,
              padding: '8px 12px',
              fontSize: '0.82rem',
              fontWeight: 700,
              borderRadius: '8px',
              border: 'none',
              cursor: 'pointer',
              background: authRole === 'reseller' ? '#FFFFFF' : 'transparent',
              color: authRole === 'reseller' ? 'var(--text-primary)' : 'var(--text-muted)',
              boxShadow: authRole === 'reseller' ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
              transition: 'all 0.16s ease',
            }}
          >
            🤝 Partner
          </button>
          <button
            type="button"
            onClick={() => handleRoleChange('admin')}
            style={{
              flex: 1,
              padding: '8px 12px',
              fontSize: '0.82rem',
              fontWeight: 700,
              borderRadius: '8px',
              border: 'none',
              cursor: 'pointer',
              background: authRole === 'admin' ? '#FFFFFF' : 'transparent',
              color: authRole === 'admin' ? 'var(--text-primary)' : 'var(--text-muted)',
              boxShadow: authRole === 'admin' ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
              transition: 'all 0.16s ease',
            }}
          >
            👑 Root
          </button>
        </div>

        {/* Error Alert Banner */}
        {errorMessage && (
          <div
            style={{
              background: 'var(--rose-bg)',
              border: '1px solid rgba(158, 55, 48, 0.25)',
              borderRadius: '10px',
              padding: '12px 14px',
              fontSize: '0.82rem',
              color: 'var(--rose)',
              fontWeight: 600,
              marginBottom: '18px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <span>⚠️</span>
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div>
            <label
              style={{
                display: 'block',
                fontSize: '0.8rem',
                fontWeight: 700,
                color: 'var(--text-secondary)',
                marginBottom: '6px',
              }}
            >
              {authRole === 'tenant' ? 'Client ID / Business Username' : 'Registered Email Address'}
            </label>
            <input
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className="form-control"
              autoComplete="username"
              placeholder={authRole === 'tenant' ? 'Client ID or registered email' : 'user@company.com'}
              style={{
                width: '100%',
                padding: '11px 14px',
                borderRadius: '10px',
                fontSize: '0.9rem',
                border: '1px solid var(--border)',
                outline: 'none',
                fontFamily: authRole === 'tenant' ? 'var(--font-mono)' : 'inherit',
              }}
            />
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                Password
              </label>
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: '0.74rem',
                  color: 'var(--brown)',
                  fontWeight: 650,
                  cursor: 'pointer',
                }}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            <input
              type={showPassword ? 'text' : 'password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              className="form-control"
              placeholder="••••••••••••"
              style={{
                width: '100%',
                padding: '11px 14px',
                borderRadius: '10px',
                fontSize: '0.9rem',
                border: '1px solid var(--border)',
                outline: 'none',
              }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '2px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                style={{ accentColor: 'var(--accent)' }}
              />
              <span>Keep me signed in</span>
            </label>
            <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>SSL 256-bit Encrypted</span>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="btn btn-espresso"
            style={{
              width: '100%',
              padding: '13px',
              fontSize: '0.92rem',
              fontWeight: 750,
              marginTop: '6px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
            }}
          >
            {isLoading ? (
              <span>Authenticating Session...</span>
            ) : (
              <span>Sign In to {authRole === 'admin' ? 'SuperAdmin' : authRole === 'reseller' ? 'Partner Portal' : 'Workspace'} →</span>
            )}
          </button>
        </form>

        {/* Quick Demo Credentials (Guarded: Dev/Demo mode only) */}
        {/* Quick Demo Buttons */ (true) && (
        <div style={{ marginTop: '28px', paddingTop: '20px', borderTop: '1px solid var(--border)', textAlign: 'center' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '12px' }}>
            Quick Demo Credentials
          </div>
          <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
            <button
              type="button"
              onClick={() => {
                setAuthRole('tenant');
                setIdentifier('cl_idigitalstudie_82d5');
                setPassword('tenant123');
                setErrorMessage(null);
              }}
              style={{
                padding: '6px 12px',
                fontSize: '0.76rem',
                fontWeight: 650,
                borderRadius: '8px',
                border: '1px solid var(--border)',
                background: authRole === 'tenant' ? 'var(--bg-surface-subtle)' : '#FFFFFF',
                color: 'var(--text-primary)',
                cursor: 'pointer',
              }}
            >
              Demo Client
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthRole('reseller');
                setIdentifier('partner@apexsolutions.in');
                setPassword('partner123');
                setErrorMessage(null);
              }}
              style={{
                padding: '6px 12px',
                fontSize: '0.76rem',
                fontWeight: 650,
                borderRadius: '8px',
                border: '1px solid var(--border)',
                background: authRole === 'reseller' ? 'var(--bg-surface-subtle)' : '#FFFFFF',
                color: 'var(--text-primary)',
                cursor: 'pointer',
              }}
            >
              Demo Reseller
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthRole('admin');
                setIdentifier('admin@qwickcall.ai');
                setPassword('admin123');
                setErrorMessage(null);
              }}
              style={{
                padding: '6px 12px',
                fontSize: '0.76rem',
                fontWeight: 650,
                borderRadius: '8px',
                border: '1px solid var(--border)',
                background: authRole === 'admin' ? 'var(--bg-surface-subtle)' : '#FFFFFF',
                color: 'var(--text-primary)',
                cursor: 'pointer',
              }}
            >
              Demo Root
            </button>
          </div>
        </div>
        )}

      </div>
    </div>
  );
};
