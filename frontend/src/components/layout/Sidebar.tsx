import React from 'react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';

export const Sidebar: React.FC = () => {
  const {
    role,
    setRole,
    allowedRoles,
    session,
    activeView,
    setActiveView,
    setIsTestCallModalOpen,
    setIsSellAgentModalOpen,
    setIsOnboardResellerModalOpen,
    setIsOnboardTenantModalOpen,
    activeTTS,
    setActiveTTS,
    isMobileSidebarOpen,
    setIsMobileSidebarOpen,
    showToast,
  } = useApp();

  // Platform-wide voice engine; the server only lets SuperAdmins change it
  const handleTtsCycle = async () => {
    if (session?.role !== 'admin') {
      showToast('Only the platform owner can change the voice engine.', 'warning');
      return;
    }
    const next = activeTTS.includes('Sarvam') ? 'deepgram' : 'sarvam';
    const res = await apiClient.setPlatformTtsEngine(next);
    if (res.success) {
      setActiveTTS(next === 'sarvam' ? '⚡ Sarvam Bulbul (Hindi/Eng)' : '⚡ Deepgram Aura');
    }
    showToast(res.message, res.success ? 'success' : 'error');
  };

  const scrollToSection = (id: string) => {
    setIsMobileSidebarOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleNav = (view: string) => {
    setActiveView(view);
    setIsMobileSidebarOpen(false);
  };

  // ---------------------------------------------------------------------------
  // 1. SUPERADMIN SIDEBAR
  // ---------------------------------------------------------------------------
  if (role === 'admin') {
    return (
      <>
        {isMobileSidebarOpen && (
          <div
            className="sidebar-mobile-backdrop"
            onClick={() => setIsMobileSidebarOpen(false)}
          />
        )}
        <aside className={`app-sidebar ${isMobileSidebarOpen ? 'open' : ''}`}>
        {/* BRAND / LOGO (GOLD / AMBER ROOT) */}
        <div
          className="sidebar-brand"
          onClick={() => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          style={{ cursor: 'pointer' }}
        >
          <div
            className="sidebar-brand-icon"
            style={{
              background: 'rgba(245, 158, 11, 0.15)',
              borderColor: 'rgba(245, 158, 11, 0.4)',
              color: '#F59E0B',
            }}
          >
            👑
          </div>
          <div className="sidebar-brand-info">
            <div className="sidebar-brand-title">
              QwickCall <span style={{ color: '#F59E0B' }}>Root</span>
            </div>
            <div className="sidebar-brand-tagline">SuperAdmin Control Center</div>
          </div>
        </div>

        {/* SIDEBAR NAVIGATION */}
        <nav className="sidebar-nav">
          <div className="sidebar-nav-heading">PLATFORM OVERSIGHT</div>
          <button
            type="button"
            className="sidebar-nav-item active"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            <span className="nav-item-icon">📊</span>
            <span className="nav-item-text">Platform Overview</span>
            <span className="nav-item-badge">Active</span>
          </button>

          <button
            type="button"
            className="sidebar-nav-item"
            onClick={() => scrollToSection('section-admin-resellers')}
          >
            <span className="nav-item-icon">🤝</span>
            <span className="nav-item-text">Reseller Partners</span>
          </button>

          <button
            type="button"
            className="sidebar-nav-item"
            onClick={() => scrollToSection('section-admin-tenants')}
          >
            <span className="nav-item-icon">🏢</span>
            <span className="nav-item-text">All Tenants</span>
          </button>

          <button
            type="button"
            className="sidebar-nav-item"
            onClick={() => {
              if (allowedRoles.includes('tenant')) {
                setRole('tenant');
                setActiveView('workflows');
                setIsMobileSidebarOpen(false);
              }
            }}
          >
            <span className="nav-item-icon">🔀</span>
            <span className="nav-item-text">Workflows</span>
          </button>

          <button
            type="button"
            className="sidebar-nav-item"
            onClick={() => { window.location.href = '/admin/features'; }}
          >
            <span className="nav-item-icon">🧩</span>
            <span className="nav-item-text">Plans &amp; Features</span>
          </button>

          <button
            type="button"
            className="sidebar-nav-item"
            onClick={() => scrollToSection('section-admin-pool')}
          >
            <span className="nav-item-icon">📞</span>
            <span className="nav-item-text">Master DID Pool</span>
          </button>

          <div className="sidebar-nav-heading">SYSTEM PORTALS</div>
          {allowedRoles.includes('reseller') && (
            <button
              type="button"
              className="sidebar-nav-item"
              onClick={() => {
                setRole('reseller');
                showToast('Switched to Reseller Agency View', 'info');
              }}
            >
              <span className="nav-item-icon">↗️</span>
              <span className="nav-item-text">Reseller Agency View</span>
            </button>
          )}

          {allowedRoles.includes('tenant') && (
            <button
              type="button"
              className="sidebar-nav-item"
              onClick={() => {
                setRole('tenant');
                setActiveView('overview');
                showToast('Switched to Tenant Workspace', 'info');
              }}
            >
              <span className="nav-item-icon">🏢</span>
              <span className="nav-item-text">Tenant Workspace</span>
            </button>
          )}

          {allowedRoles.includes('tenant') && (
            <button
              type="button"
              className="sidebar-nav-item"
              onClick={() => {
                setRole('tenant');
                setActiveView('whatsapp');
                showToast('Switched to WhatsApp AI Studio', 'info');
              }}
            >
              <span className="nav-item-icon">💬</span>
              <span className="nav-item-text">WhatsApp AI Studio</span>
            </button>
          )}

          <div className="sidebar-nav-heading">PORTAL ROLE</div>
          <div style={{ display: 'flex', gap: '4px', padding: '0 6px', marginBottom: '8px' }}>
            {allowedRoles.includes('tenant') && (
              <button
                type="button"
                onClick={() => {
                  setRole('tenant');
                  showToast('Switched to Tenant Workspace', 'info');
                }}
                className="btn btn-sm btn-outline"
                style={{ flex: 1, padding: '5px 4px', fontSize: '0.78rem', fontWeight: 700 }}
              >
                Tenant
              </button>
            )}
            {allowedRoles.includes('reseller') && (
              <button
                type="button"
                onClick={() => {
                  setRole('reseller');
                  showToast('Switched to Reseller Portal', 'info');
                }}
                className="btn btn-sm btn-outline"
                style={{ flex: 1, padding: '5px 4px', fontSize: '0.78rem', fontWeight: 700 }}
              >
                Reseller
              </button>
            )}
            {allowedRoles.includes('admin') && (
              <button
                type="button"
                onClick={() => {
                  setRole('admin');
                }}
                className="btn btn-sm btn-primary"
                style={{ flex: 1, padding: '5px 4px', fontSize: '0.78rem', fontWeight: 700 }}
              >
                Admin
              </button>
            )}
          </div>

          <div className="sidebar-nav-heading">QUICK ACTIONS</div>
          <button
            type="button"
            className="sidebar-action-item"
            onClick={() => setIsOnboardResellerModalOpen(true)}
            style={{ fontWeight: 650, fontSize: '0.84rem', padding: '8px 12px' }}
          >
            <span className="nav-item-icon">🤝</span>
            <span className="nav-item-text">Onboard Partner Agency</span>
          </button>
          <button
            type="button"
            className="sidebar-action-item"
            onClick={() => setIsOnboardTenantModalOpen(true)}
            style={{ fontWeight: 650, fontSize: '0.84rem', padding: '8px 12px' }}
          >
            <span className="nav-item-icon">🏢</span>
            <span className="nav-item-text">Onboard New Tenant</span>
          </button>
          <button
            type="button"
            className="sidebar-action-item"
            onClick={() => {
              scrollToSection('section-admin-pool');
              const input = document.getElementById('adm-new-number');
              if (input) input.focus();
            }}
            style={{ fontWeight: 650, fontSize: '0.84rem', padding: '8px 12px' }}
          >
            <span className="nav-item-icon">📞</span>
            <span className="nav-item-text">Add Number to Pool</span>
          </button>
        </nav>

        {/* SIDEBAR FOOTER TELEMETRY & CONTROLS */}
        <div className="sidebar-footer" style={{ padding: '12px 14px' }}>
          <div className="sidebar-status-box" style={{ padding: '9px 11px' }}>
            <div className="sidebar-status-row">
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span className="live-pulse-dot" style={{ width: '7px', height: '7px' }}></span>
                <span style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.82rem' }}>
                  Asterisk SIP Engine
                </span>
              </div>
              <span className="badge badge-emerald" style={{ fontSize: '0.68rem', padding: '2px 7px', fontWeight: 750 }}>
                200 OK
              </span>
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '4px', display: 'flex', justifyContent: 'space-between' }}>
              <span>Account: <code style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-primary)' }}>08239</code></span>
              <span style={{ color: 'var(--brown)', fontWeight: 600 }}>Root Isolation</span>
            </div>
          </div>

          <div className="sidebar-tts-row" style={{ padding: '8px 11px', marginTop: '8px' }}>
            <div>
              <div style={{ fontSize: '0.68rem', fontWeight: 750, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Active TTS
              </div>
              <div style={{ fontSize: '0.84rem', fontWeight: 750, color: 'var(--brown)' }}>
                {activeTTS}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={handleTtsCycle}
              style={{ fontSize: '0.76rem', padding: '4px 10px', fontWeight: 650 }}
            >
              Switch
            </button>
          </div>
        </div>
      </aside>
    </>
    );
  }

  // ---------------------------------------------------------------------------
  // 2. RESELLER PARTNER SIDEBAR
  // ---------------------------------------------------------------------------
  if (role === 'reseller') {
    return (
      <>
        {isMobileSidebarOpen && (
          <div
            className="sidebar-mobile-backdrop"
            onClick={() => setIsMobileSidebarOpen(false)}
          />
        )}
        <aside className={`app-sidebar ${isMobileSidebarOpen ? 'open' : ''}`}>
        {/* BRAND / LOGO (INDIGO PARTNER) */}
        <div
          className="sidebar-brand"
          onClick={() => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          style={{ cursor: 'pointer' }}
        >
          <div
            className="sidebar-brand-icon"
            style={{
              background: 'rgba(99, 102, 241, 0.15)',
              borderColor: 'rgba(99, 102, 241, 0.4)',
              color: '#6366F1',
            }}
          >
            🤝
          </div>
          <div className="sidebar-brand-info">
            <div className="sidebar-brand-title">
              QwickCall <span style={{ color: '#6366F1' }}>Partner</span>
            </div>
            <div className="sidebar-brand-tagline">Agency Profit Engine</div>
          </div>
        </div>

        {/* SIDEBAR NAVIGATION */}
        <nav className="sidebar-nav">
          <div className="sidebar-nav-heading">AGENCY BUSINESS</div>
          <button
            type="button"
            className="sidebar-nav-item active"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            <span className="nav-item-icon">📈</span>
            <span className="nav-item-text">Margin Engine</span>
            <span className="nav-item-badge">Active</span>
          </button>

          <button
            type="button"
            className="sidebar-nav-item"
            onClick={() => scrollToSection('section-reseller-clients')}
          >
            <span className="nav-item-icon">🏢</span>
            <span className="nav-item-text">Sub-Client Accounts</span>
          </button>

          <button
            type="button"
            className="sidebar-nav-item"
            onClick={() => {
              if (allowedRoles.includes('tenant')) {
                setRole('tenant');
                setActiveView('workflows');
                setIsMobileSidebarOpen(false);
              }
            }}
          >
            <span className="nav-item-icon">🔀</span>
            <span className="nav-item-text">Workflows</span>
          </button>

          <div className="sidebar-nav-heading">COMMERCIAL ACTIONS</div>
          <button
            type="button"
            className="sidebar-action-item"
            onClick={() => setIsSellAgentModalOpen(true)}
            style={{ fontWeight: 650, fontSize: '0.84rem', padding: '8px 12px' }}
          >
            <span className="nav-item-icon">🚀</span>
            <span className="nav-item-text">Sell AI Agent to Tenant</span>
          </button>
          <button
            type="button"
            className="sidebar-action-item"
            onClick={() => {
              window.dispatchEvent(new CustomEvent('refresh-reseller-data'));
              showToast('Refreshed partner profit margins', 'info');
            }}
            style={{ fontWeight: 650, fontSize: '0.84rem', padding: '8px 12px' }}
          >
            <span className="nav-item-icon">🔄</span>
            <span className="nav-item-text">Refresh Margins</span>
          </button>

          <div className="sidebar-nav-heading">PORTAL ROLE</div>
          <div style={{ display: 'flex', gap: '4px', padding: '0 6px', marginBottom: '8px' }}>
            {allowedRoles.includes('tenant') && (
              <button
                type="button"
                onClick={() => {
                  setRole('tenant');
                  showToast('Switched to Tenant Workspace', 'info');
                }}
                className="btn btn-sm btn-outline"
                style={{ flex: 1, padding: '5px 4px', fontSize: '0.78rem', fontWeight: 700 }}
              >
                Tenant
              </button>
            )}
            {allowedRoles.includes('reseller') && (
              <button
                type="button"
                onClick={() => {
                  setRole('reseller');
                }}
                className="btn btn-sm btn-primary"
                style={{ flex: 1, padding: '5px 4px', fontSize: '0.78rem', fontWeight: 700 }}
              >
                Reseller
              </button>
            )}
            {allowedRoles.includes('admin') && (
              <button
                type="button"
                onClick={() => {
                  setRole('admin');
                  showToast('Switched to SuperAdmin Portal', 'info');
                }}
                className="btn btn-sm btn-outline"
                style={{ flex: 1, padding: '5px 4px', fontSize: '0.78rem', fontWeight: 700 }}
              >
                Admin
              </button>
            )}
          </div>

          <div className="sidebar-nav-heading">CLIENT SPACES</div>
          {allowedRoles.includes('tenant') && (
            <button
              type="button"
              className="sidebar-nav-item"
              onClick={() => {
                setRole('tenant');
                setActiveView('overview');
                showToast('Switched to Tenant Workspace', 'info');
              }}
            >
              <span className="nav-item-icon">🏢</span>
              <span className="nav-item-text">Tenant Workspace</span>
            </button>
          )}

          {allowedRoles.includes('tenant') && (
            <button
              type="button"
              className="sidebar-nav-item"
              onClick={() => {
                setRole('tenant');
                setActiveView('whatsapp');
                showToast('Switched to WhatsApp AI Studio', 'info');
              }}
            >
              <span className="nav-item-icon">💬</span>
              <span className="nav-item-text">WhatsApp AI Studio</span>
            </button>
          )}
        </nav>

        {/* SIDEBAR FOOTER TELEMETRY & CONTROLS */}
        <div className="sidebar-footer" style={{ padding: '12px 14px' }}>
          <div className="sidebar-status-box" style={{ padding: '9px 11px' }}>
            <div className="sidebar-status-row">
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span className="live-pulse-dot" style={{ width: '7px', height: '7px' }}></span>
                <span style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.82rem' }}>
                  Wholesale Partner Pool
                </span>
              </div>
              <span className="badge badge-indigo" style={{ fontSize: '0.68rem', padding: '2px 7px', fontWeight: 750 }}>
                Active
              </span>
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '4px', display: 'flex', justifyContent: 'space-between' }}>
              <span>Account: <code style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-primary)' }}>{session?.resellerId || '—'}</code></span>
              <span style={{ color: 'var(--emerald)', fontWeight: 600 }}>100% Margins</span>
            </div>
          </div>
        </div>
      </aside>
    </>
    );
  }

  // ---------------------------------------------------------------------------
  // 3. TENANT SIDEBAR (DEFAULT)
  // ---------------------------------------------------------------------------
  return (
    <>
      {isMobileSidebarOpen && (
        <div
          className="sidebar-mobile-backdrop"
          onClick={() => setIsMobileSidebarOpen(false)}
        />
      )}
      <aside className={`app-sidebar ${isMobileSidebarOpen ? 'open' : ''}`}>
      {/* BRAND / LOGO */}
      <div
        className="sidebar-brand"
        onClick={() => handleNav('overview')}
        style={{ cursor: 'pointer' }}
      >
        <div className="sidebar-brand-icon">⚡</div>
        <div className="sidebar-brand-info">
          <div className="sidebar-brand-title">
            QwickCall <span style={{ color: 'var(--brown)' }}>AI</span>
          </div>
          <div className="sidebar-brand-tagline">Autonomous Voice Platform</div>
        </div>
      </div>

      {/* SIDEBAR NAVIGATION */}
      <nav className="sidebar-nav">
        <div className="sidebar-nav-heading">WORKSPACE SECTIONS</div>
        <button
          type="button"
          className={`sidebar-nav-item ${activeView === 'overview' ? 'active' : ''}`}
          onClick={() => handleNav('overview')}
        >
          <span className="nav-item-icon">📊</span>
          <span className="nav-item-text">All-In-One Overview</span>
          {activeView === 'overview' && <span className="nav-item-badge">Active</span>}
        </button>

        <button
          type="button"
          className={`sidebar-nav-item ${activeView === 'agents' ? 'active' : ''}`}
          onClick={() => handleNav('agents')}
        >
          <span className="nav-item-icon">🤖</span>
          <span className="nav-item-text">AI Agents & DIDs</span>
          {activeView === 'agents' && <span className="nav-item-badge">Active</span>}
        </button>

        <button
          type="button"
          className={`sidebar-nav-item ${activeView === 'telemetry' ? 'active' : ''}`}
          onClick={() => handleNav('telemetry')}
        >
          <span className="nav-item-icon">📈</span>
          <span className="nav-item-text">Telemetry & KPIs</span>
          {activeView === 'telemetry' && <span className="nav-item-badge">Active</span>}
        </button>

        <button
          type="button"
          className={`sidebar-nav-item ${activeView === 'leads' ? 'active' : ''}`}
          onClick={() => handleNav('leads')}
        >
          <span className="nav-item-icon">🎯</span>
          <span className="nav-item-text">Leads CRM Pipeline</span>
          {activeView === 'leads' && <span className="nav-item-badge">Active</span>}
        </button>

        <button
          type="button"
          className={`sidebar-nav-item ${activeView === 'workflows' ? 'active' : ''}`}
          onClick={() => handleNav('workflows')}
        >
          <span className="nav-item-icon">🔀</span>
          <span className="nav-item-text">Workflows</span>
          {activeView === 'workflows' && <span className="nav-item-badge">Active</span>}
        </button>

        <button
          type="button"
          className={`sidebar-nav-item ${activeView === 'integrations' ? 'active' : ''}`}
          onClick={() => handleNav('integrations')}
        >
          <span className="nav-item-icon">🧩</span>
          <span className="nav-item-text">Integrations &amp; Plan</span>
          {activeView === 'integrations' && <span className="nav-item-badge">Active</span>}
        </button>

        <button
          type="button"
          className={`sidebar-nav-item ${activeView === 'calls' ? 'active' : ''}`}
          onClick={() => handleNav('calls')}
        >
          <span className="nav-item-icon">📞</span>
          <span className="nav-item-text">Calls & Transcripts</span>
          {activeView === 'calls' && <span className="nav-item-badge">Active</span>}
        </button>

        <button
          type="button"
          className={`sidebar-nav-item ${activeView === 'livecall' ? 'active' : ''}`}
          onClick={() => handleNav('livecall')}
        >
          <span className="nav-item-icon">📞</span>
          <span className="nav-item-text">Test Call & Lab</span>
          {activeView === 'livecall' && <span className="nav-item-badge">Active</span>}
        </button>

        <button
          type="button"
          className={`sidebar-nav-item ${activeView === 'knowledge' ? 'active' : ''}`}
          onClick={() => handleNav('knowledge')}
        >
          <span className="nav-item-icon">📚</span>
          <span className="nav-item-text">Knowledge Base & RAG</span>
          {activeView === 'knowledge' && <span className="nav-item-badge">Active</span>}
        </button>

        <div className="sidebar-nav-heading">CHANNELS & TESTING</div>
        <button
          type="button"
          className={`sidebar-nav-item ${activeView === 'whatsapp' ? 'active' : ''}`}
          onClick={() => handleNav('whatsapp')}
        >
          <span className="nav-item-icon">💬</span>
          <span className="nav-item-text">WhatsApp AI Studio</span>
          <span className="badge badge-emerald" style={{ fontSize: '0.78rem', padding: '2px 8px', fontWeight: 800 }}>LIVE</span>
        </button>
        <button
          type="button"
          className={`sidebar-nav-item ${activeView === 'simulator' ? 'active' : ''}`}
          onClick={() => handleNav('simulator')}
        >
          <span className="nav-item-icon">⚡</span>
          <span className="nav-item-text">Voicebot Simulator</span>
        </button>

        <div className="sidebar-nav-heading">PORTAL ROLE</div>
        <div style={{ display: 'flex', gap: '4px', padding: '0 6px', marginBottom: '8px' }}>
          {allowedRoles.includes('tenant') && (
            <button
              type="button"
              onClick={() => {
                setRole('tenant');
                setIsMobileSidebarOpen(false);
              }}
              className="btn btn-sm btn-primary"
              style={{ flex: 1, padding: '5px 4px', fontSize: '0.78rem', fontWeight: 700 }}
            >
              Tenant
            </button>
          )}
          {allowedRoles.includes('reseller') && (
            <button
              type="button"
              onClick={() => {
                setRole('reseller');
                setIsMobileSidebarOpen(false);
                showToast('Switched to Reseller Portal', 'info');
              }}
              className="btn btn-sm btn-outline"
              style={{ flex: 1, padding: '5px 4px', fontSize: '0.78rem', fontWeight: 700 }}
            >
              Reseller
            </button>
          )}
          {allowedRoles.includes('admin') && (
            <button
              type="button"
              onClick={() => {
                setRole('admin');
                setIsMobileSidebarOpen(false);
                showToast('Switched to SuperAdmin Portal', 'info');
              }}
              className="btn btn-sm btn-outline"
              style={{ flex: 1, padding: '5px 4px', fontSize: '0.78rem', fontWeight: 700 }}
            >
              Admin
            </button>
          )}
        </div>

        <div className="sidebar-nav-heading">QUICK ACTIONS</div>
        <button
          type="button"
          className="sidebar-action-item"
          onClick={() => {
            setIsMobileSidebarOpen(false);
            setIsTestCallModalOpen(true);
          }}
          style={{ borderLeft: '3px solid var(--emerald)', fontWeight: 650, fontSize: '0.84rem', padding: '8px 12px' }}
        >
          <span className="nav-item-icon" style={{ fontSize: '1rem' }}>📞</span>
          <span className="nav-item-text" style={{ color: 'var(--emerald)' }}>Test Phone Call</span>
        </button>
        <button
          type="button"
          className="sidebar-action-item"
          onClick={() => handleNav('telephony')}
          style={{ fontSize: '0.84rem', padding: '8px 12px' }}
        >
          <span className="nav-item-icon" style={{ fontSize: '1rem' }}>⚙️</span>
          <span className="nav-item-text">Telephony DIDs</span>
        </button>
        <button
          type="button"
          className="sidebar-action-item"
          onClick={() => {
            setActiveView('leads');
            showToast('Open Leads tab to add or review prospects', 'info');
          }}
          style={{ fontSize: '0.84rem', padding: '8px 12px' }}
        >
          <span className="nav-item-icon" style={{ fontSize: '1rem' }}>📝</span>
          <span className="nav-item-text">New Sales Lead</span>
        </button>
      </nav>

      {/* SIDEBAR FOOTER TELEMETRY & CONTROLS */}
      <div className="sidebar-footer" style={{ padding: '12px 14px' }}>
        <div className="sidebar-status-box" style={{ padding: '9px 11px' }}>
          <div className="sidebar-status-row">
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span className="live-pulse-dot" style={{ width: '7px', height: '7px' }}></span>
              <span style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.82rem' }}>
                Asterisk SIP Engine
              </span>
            </div>
            <span className="badge badge-emerald" style={{ fontSize: '0.68rem', padding: '2px 7px', fontWeight: 750 }}>
              200 OK
            </span>
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '4px', display: 'flex', justifyContent: 'space-between' }}>
            <span>Account: <code style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-primary)' }}>08239</code></span>
            <span style={{ color: 'var(--brown)', fontWeight: 600 }}>RAM RAG</span>
          </div>
        </div>

        <div className="sidebar-tts-row" style={{ padding: '8px 11px', marginTop: '8px' }}>
          <div>
            <div style={{ fontSize: '0.68rem', fontWeight: 750, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              Active TTS
            </div>
            <div style={{ fontSize: '0.84rem', fontWeight: 750, color: 'var(--brown)' }}>
              {activeTTS}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={handleTtsCycle}
            style={{ fontSize: '0.76rem', padding: '4px 10px', fontWeight: 650 }}
          >
            Switch
          </button>
        </div>
      </div>
    </aside>
  </>
  );
};
