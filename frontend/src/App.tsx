import React, { useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Navbar } from './components/layout/Navbar';
import { Sidebar } from './components/layout/Sidebar';
import { ToastContainer } from './components/common/ToastContainer';
import { apiClient } from './services/api';

// Tenant Workspace Tabs
import { OverviewTab } from './components/tenant/OverviewTab';
import { AgentsTab } from './components/tenant/AgentsTab';
import { CallsTab } from './components/tenant/CallsTab';
import { LeadsTab } from './components/tenant/LeadsTab';
import { KnowledgeBaseTab } from './components/tenant/KnowledgeBaseTab';
import { TelephonyTab } from './components/tenant/TelephonyTab';
import { LiveCallLab } from './components/tenant/LiveCallLab';
import { WorkflowsTab } from './components/tenant/WorkflowsTab';
import { IntegrationsTab } from './components/tenant/IntegrationsTab';

// Admin and Reseller Consoles
import { SuperAdminConsole } from './components/admin/SuperAdminConsole';
import { ResellerConsole } from './components/reseller/ResellerConsole';

// Simulator
import { VoicebotSimulator } from './components/simulator/VoicebotSimulator';

// Authentication
import { LoginPage } from './components/auth/LoginPage';

const PortalShell: React.FC = () => {
  const {
    isAuthenticated,
    role,
    activeView,
    setActiveView,
    isTestCallModalOpen,
    setIsTestCallModalOpen,
    currentTenant,
    allTenants,
    switchTenant,
    showToast,
  } = useApp();

  const [testPhoneNumber, setTestPhoneNumber] = useState('');
  const [isCalling, setIsCalling] = useState(false);

  if (!isAuthenticated) {
    return (
      <>
        <LoginPage />
        <ToastContainer />
      </>
    );
  }

  const handlePhoneChange = (val: string) => {
    // Strip spaces, dashes, brackets, dots
    let cleaned = val.trim().replace(/[\s\-\(\)\.]/g, '');
    // If user typed/pasted with +91, 91 (length > 10), or leading 0 (length > 10), strip prefix
    if (cleaned.startsWith('+91')) {
      cleaned = cleaned.slice(3);
    } else if (cleaned.startsWith('91') && cleaned.length > 10) {
      cleaned = cleaned.slice(2);
    } else if (cleaned.startsWith('0') && cleaned.length > 10) {
      cleaned = cleaned.slice(1);
    }
    // Keep only digits, max 10
    const digitsOnly = cleaned.replace(/\D/g, '').slice(0, 10);
    setTestPhoneNumber(digitsOnly);
  };

  const handleTriggerTestCall = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = testPhoneNumber.replace(/\D/g, '');
    if (!digits) {
      showToast('Please enter your 10-digit mobile number.', 'warning');
      return;
    }
    if (digits.length !== 10) {
      showToast('Please enter a valid 10-digit mobile number.', 'warning');
      return;
    }
    if (isCalling) return;

    const fullTargetNumber = `+91${digits}`;
    setIsCalling(true);
    showToast(`Dispatching outbound Asterisk SIP call to ${fullTargetNumber}...`, 'info');
    
    try {
      const res = await apiClient.triggerOutboundCall(fullTargetNumber, currentTenant.tenant_id);
      setIsCalling(false);
      setIsTestCallModalOpen(false);
      if (res.success) {
        showToast(res.message || `Call initiated to ${fullTargetNumber}! Session ID: ${res.call_id || 'active'}`, 'success');
      } else {
        showToast(res.message || `Failed to initiate call to ${fullTargetNumber}.`, 'error');
      }
    } catch (err: any) {
      setIsCalling(false);
      setIsTestCallModalOpen(false);
      showToast(err?.message || `Failed to dispatch call to ${fullTargetNumber}.`, 'error');
    }
  };

  const renderView = () => {
    if (role === 'admin') {
      return <SuperAdminConsole />;
    }

    if (role === 'reseller') {
      return <ResellerConsole />;
    }

    // Role: Tenant. Admins and resellers must pick a client workspace first.
    if (!currentTenant.tenant_id) {
      return (
        <div className="card" style={{ padding: '24px' }}>
          <h3 style={{ marginBottom: '8px' }}>Select a client workspace</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginBottom: '16px' }}>
            Choose the tenant you want to manage.
          </p>
          {allTenants.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>No client workspaces are available to this account.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {allTenants.map((t) => (
                <button
                  key={t.tenant_id}
                  type="button"
                  className="btn btn-outline"
                  style={{ justifyContent: 'space-between', display: 'flex' }}
                  onClick={() => switchTenant(t.tenant_id)}
                >
                  <span>{t.name || t.tenant_id}</span>
                  <code style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem' }}>{t.tenant_id}</code>
                </button>
              ))}
            </div>
          )}
        </div>
      );
    }

    switch (activeView) {
      case 'overview':    return <OverviewTab />;
      case 'agents':      return <AgentsTab />;
      case 'telemetry':   return <OverviewTab />;
      case 'calls':       return <CallsTab />;
      case 'leads':       return <LeadsTab />;
      case 'workflows':   return <WorkflowsTab />;
      case 'integrations': return <IntegrationsTab />;
      case 'knowledge':   return <KnowledgeBaseTab />;
      case 'telephony':   return <TelephonyTab />;
      case 'livecall':    return <LiveCallLab />;
      case 'simulator':   return <VoicebotSimulator />;
      case 'whatsapp':    return (
        <div className="card">
          <div className="card-header">
            <div>
              <h3>💬 WhatsApp AI Conversational Studio</h3>
              <p>Meta Cloud API native integration with brochure dispatch and multi-turn qualification.</p>
            </div>
          </div>
          <div style={{ padding: '24px', textAlign: 'center' }}>
            <div style={{ fontSize: '3rem', marginBottom: '16px' }}>📱</div>
            <h4 style={{ fontWeight: 800, marginBottom: '8px' }}>Direct WhatsApp Channel Connected</h4>
            <p style={{ color: 'var(--text-muted)', maxWidth: '520px', margin: '0 auto 20px auto', fontSize: '0.88rem' }}>
              Your callers receive immediate follow-up brochures, admission links, and pricing quotes via WhatsApp upon call completion.
            </p>
          </div>
        </div>
      );
      default:            return <OverviewTab />;
    }
  };

  return (
    <div className="app-layout">
      {/* Authentic fixed left sidebar */}
      <Sidebar />

      {/* Main app viewport */}
      <div className="app-main">
        <Navbar />
        <main className="app-viewport">
          {renderView()}
        </main>
      </div>

      {/* Global Toast Container */}
      <ToastContainer />

      {/* Test Phone Call Modal */}
      {isTestCallModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsTestCallModalOpen(false);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(28, 24, 21, 0.6)',
            backdropFilter: 'blur(6px)',
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div
            className="card"
            style={{
              maxWidth: '460px',
              width: '100%',
              padding: '24px',
              boxShadow: 'var(--shadow-lg)',
              animation: 'fadeIn 0.2s ease-out',
            }}
          >
            <div className="card-header" style={{ marginBottom: '16px', paddingBottom: '12px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem' }}>📞 Test Outbound Phone Call</h3>
                <div style={{ fontSize: '0.78rem', color: 'var(--brown)', fontWeight: 700, marginTop: '2px' }}>
                  {currentTenant.name} ({currentTenant.assigned_did})
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsTestCallModalOpen(false)}
                style={{ background: 'transparent', border: 'none', fontSize: '1.2rem', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleTriggerTestCall} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Enter Destination Mobile Phone Number *
                </label>
                
                {/* Prefix + Number Input Group */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'stretch',
                    border: '1.5px solid var(--border)',
                    borderRadius: '10px',
                    overflow: 'hidden',
                    background: 'var(--bg-card)',
                    transition: 'border-color 0.16s ease, box-shadow 0.16s ease',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '0 12px',
                      background: 'var(--bg-surface-subtle)',
                      borderRight: '1.5px solid var(--border)',
                      color: 'var(--text-primary)',
                      fontWeight: 700,
                      fontSize: '0.92rem',
                      fontFamily: 'var(--font-mono, monospace)',
                      userSelect: 'none',
                    }}
                    title="Country Code: India (+91) Default"
                  >
                    <span style={{ fontSize: '1rem', lineHeight: 1 }}>🇮🇳</span>
                    <span>+91</span>
                  </div>

                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    value={testPhoneNumber}
                    onChange={(e) => handlePhoneChange(e.target.value)}
                    placeholder="98765 43210"
                    style={{
                      flex: 1,
                      border: 'none',
                      outline: 'none',
                      background: 'transparent',
                      fontFamily: 'var(--font-mono, monospace)',
                      fontSize: '1.02rem',
                      letterSpacing: '0.04em',
                      padding: '10px 14px',
                      color: 'var(--text-primary)',
                    }}
                    maxLength={14}
                    autoFocus
                  />

                  {testPhoneNumber && (
                    <button
                      type="button"
                      onClick={() => setTestPhoneNumber('')}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--text-muted)',
                        padding: '0 12px',
                        cursor: 'pointer',
                        fontSize: '0.85rem',
                      }}
                      title="Clear number"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* Helper info & digit counter */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px' }}>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    Destination: <strong style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-mono, monospace)' }}>+91 {testPhoneNumber || 'XXXXXXXXXX'}</strong>
                  </span>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      color: testPhoneNumber.length === 10 ? 'var(--emerald)' : 'var(--text-muted)',
                      fontFamily: 'var(--font-mono, monospace)',
                    }}
                  >
                    {testPhoneNumber.length === 10 ? '✓ Ready' : `${testPhoneNumber.length}/10 digits`}
                  </span>
                </div>

                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>
                  Dials this number from your workspace line ({currentTenant.assigned_did || 'assigned line'}). Billed to tenant wallet.
                </span>
              </div>

              <button
                type="submit"
                disabled={isCalling || testPhoneNumber.length !== 10}
                className="btn btn-primary"
                style={{
                  width: '100%',
                  padding: '12px',
                  fontWeight: 700,
                  fontSize: '0.95rem',
                  background: testPhoneNumber.length === 10 ? '#2B2118' : 'var(--accent)',
                  marginTop: '4px',
                  cursor: isCalling || testPhoneNumber.length !== 10 ? 'not-allowed' : 'pointer',
                  opacity: isCalling || testPhoneNumber.length !== 10 ? 0.65 : 1,
                  transition: 'all 0.15s ease',
                }}
              >
                {isCalling
                  ? 'Dialing Asterisk Gateway...'
                  : testPhoneNumber.length === 10
                  ? `📞 Call +91 ${testPhoneNumber} Now 🚀`
                  : '📞 Call My Phone Now 🚀'}
              </button>
            </form>

            <div style={{ marginTop: '18px', paddingTop: '16px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Want in-browser audio & conversational lab?</span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setIsTestCallModalOpen(false);
                  setActiveView('livecall');
                }}
                style={{ fontSize: '0.76rem' }}
              >
                Open Call Lab 🧪
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

function App() {
  return (
    <AppProvider>
      <PortalShell />
    </AppProvider>
  );
}

export default App;
