import React from 'react';
import { useApp } from '../../context/AppContext';

export const Navbar: React.FC = () => {
  const {
    role,
    activeView,
    setActiveView,
    setIsTestCallModalOpen,
    setIsSellAgentModalOpen,
    setIsOnboardResellerModalOpen,
    isMobileSidebarOpen,
    setIsMobileSidebarOpen,
    logout,
    showToast,
    session,
  } = useApp();

  const getBreadcrumbTitle = () => {
    switch (activeView) {
      case 'overview':   return 'Client Workspace (All-In-One)';
      case 'agents':     return 'AI Agents & Inbound Phone Routing';
      case 'telemetry':  return 'Telemetry & Business KPIs';
      case 'leads':        return 'Sales Pipeline Leads CRM';
      case 'workflows':    return 'Workflows Automation';
      case 'integrations': return 'Integrations & Plan';
      case 'calls':        return 'Live Calls & Audio Transcripts';
      case 'livecall':   return 'Test Phone Call & Audio Lab';
      case 'knowledge':  return 'Knowledge Base & RAG Vectorizer';
      case 'telephony':  return 'Telephony DIDs & Asterisk Pool';
      case 'simulator':  return 'Interactive Voicebot Simulator';
      case 'whatsapp':   return 'WhatsApp AI Conversational Studio';
      default:           return 'Client Workspace';
    }
  };

  // ---------------------------------------------------------------------------
  // 1. SUPERADMIN TOPBAR
  // ---------------------------------------------------------------------------
  if (role === 'admin') {
    return (
      <header className="app-topbar">
        <div
          style={{
            maxWidth: '1720px',
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            margin: '0 auto',
            padding: '0 28px',
            boxSizing: 'border-box',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button
              type="button"
              className="hamburger-toggle-btn"
              onClick={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)}
              title="Toggle Navigation Menu"
              aria-label="Toggle Navigation Menu"
            >
              ☰
            </button>
            <div className="topbar-breadcrumb">
              <span className="crumb-root">Platform Root</span>
              <span className="crumb-sep">/</span>
              <span className="crumb-active">SuperAdmin Oversight</span>
            </div>
            <div className="topbar-badge-pill">
              <span className="live-pulse-dot"></span>
              <span>Global Infrastructure</span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                fontSize: '0.8rem',
                fontWeight: 650,
                color: 'var(--text-secondary)',
                background: '#FAF8F5',
                padding: '6px 12px',
                borderRadius: '8px',
                border: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                height: '34px',
                boxSizing: 'border-box',
              }}
            >
              👑 <span>{session?.email || 'Platform owner'} (Root)</span>
            </div>

            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setIsOnboardResellerModalOpen(true)}
              style={{
                padding: '7px 16px',
                fontSize: '0.84rem',
                fontWeight: 700,
                background: '#2B2118',
                color: '#FAF8F5',
                borderRadius: '8px',
                border: 'none',
                cursor: 'pointer',
                height: '34px',
              }}
            >
              + Onboard Partner Agency 🚀
            </button>

            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={logout}
              title="Sign out of SuperAdmin"
              style={{
                padding: '7px 12px',
                fontSize: '0.82rem',
                fontWeight: 650,
                color: 'var(--rose)',
                borderColor: 'rgba(158,55,48,0.25)',
                borderRadius: '8px',
                cursor: 'pointer',
                height: '34px',
              }}
            >
              🚪 Sign Out
            </button>
          </div>
        </div>
      </header>
    );
  }

  // ---------------------------------------------------------------------------
  // 2. RESELLER TOPBAR
  // ---------------------------------------------------------------------------
  if (role === 'reseller') {
    return (
      <header className="app-topbar">
        <div
          style={{
            maxWidth: '1720px',
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            margin: '0 auto',
            padding: '0 28px',
            boxSizing: 'border-box',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button
              type="button"
              className="hamburger-toggle-btn"
              onClick={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)}
              title="Toggle Navigation Menu"
              aria-label="Toggle Navigation Menu"
            >
              ☰
            </button>
            <div className="topbar-breadcrumb">
              <span className="crumb-root">Partner Agency</span>
              <span className="crumb-sep">/</span>
              <span className="crumb-active">Profit Engine</span>
            </div>
            <div className="topbar-badge-pill">
              <span className="live-pulse-dot"></span>
              <span>B2B Voice AI Distribution</span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                fontSize: '0.8rem',
                fontWeight: 650,
                color: 'var(--text-secondary)',
                background: '#FAF8F5',
                padding: '6px 12px',
                borderRadius: '8px',
                border: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                height: '34px',
                boxSizing: 'border-box',
              }}
            >
              🤝 <span>{session?.email || session?.resellerId}</span>
            </div>

            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setIsSellAgentModalOpen(true)}
              style={{
                padding: '7px 16px',
                fontSize: '0.84rem',
                fontWeight: 700,
                background: '#4F46E5',
                borderColor: '#4F46E5',
                color: '#FFFFFF',
                borderRadius: '8px',
                cursor: 'pointer',
                height: '34px',
                boxShadow: '0 2px 8px rgba(79,70,229,0.25)',
              }}
            >
              + Sell AI Agent 🚀
            </button>

            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={logout}
              title="Sign out of partner portal"
              style={{
                padding: '7px 12px',
                fontSize: '0.82rem',
                fontWeight: 650,
                color: 'var(--rose)',
                borderColor: 'rgba(158,55,48,0.25)',
                borderRadius: '8px',
                cursor: 'pointer',
                height: '34px',
              }}
            >
              🚪 Sign Out
            </button>
          </div>
        </div>
      </header>
    );
  }

  // ---------------------------------------------------------------------------
  // 3. TENANT TOPBAR (DEFAULT)
  // ---------------------------------------------------------------------------
  return (
    <header className="app-topbar">
      <div
        style={{
          maxWidth: '1720px',
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          margin: '0 auto',
          padding: '0 28px',
          boxSizing: 'border-box',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button
            type="button"
            className="hamburger-toggle-btn"
            onClick={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)}
            title="Toggle Navigation Menu"
            aria-label="Toggle Navigation Menu"
          >
            ☰
          </button>
          <div className="topbar-breadcrumb">
            <span className="crumb-root">Platform</span>
            <span className="crumb-sep">/</span>
            <span className="crumb-active">{getBreadcrumbTitle()}</span>
          </div>
          <div className="topbar-badge-pill">
            <span className="live-pulse-dot"></span>
            <span>Multi-Tenant Isolated</span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            className="btn btn-emerald btn-sm"
            onClick={() => setIsTestCallModalOpen(true)}
            style={{
              padding: '7px 15px',
              fontSize: '0.84rem',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              background: 'var(--emerald)',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: '8px',
              boxShadow: '0 1px 4px rgba(42,92,64,0.2)',
              cursor: 'pointer',
              height: '34px',
            }}
          >
            <span>📞</span> Test Call
          </button>

          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              setActiveView('leads');
              showToast('Ready to capture or review new lead records', 'info');
            }}
            style={{
              padding: '7px 15px',
              fontSize: '0.84rem',
              fontWeight: 700,
              background: '#2B2118',
              color: '#FAF8F5',
              borderRadius: '8px',
              border: 'none',
              cursor: 'pointer',
              height: '34px',
            }}
          >
            + New Sales Lead 📝
          </button>

          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={logout}
            title="Sign out of tenant workspace"
            style={{
              padding: '7px 12px',
              fontSize: '0.82rem',
              fontWeight: 650,
              color: 'var(--rose)',
              borderColor: 'rgba(158,55,48,0.25)',
              borderRadius: '8px',
              cursor: 'pointer',
              height: '34px',
            }}
          >
            🚪 Sign Out
          </button>
        </div>
      </div>
    </header>
  );
};
