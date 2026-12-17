import React, { useEffect, useState } from 'react';
import { ArrowRight, Building2, FileText, MessageCircle, PhoneOutgoing, X, FlaskConical } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { Navbar } from './components/layout/Navbar';
import { Sidebar } from './components/layout/Sidebar';
import { CommandPalette } from './components/layout/CommandPalette';
import { ToastContainer } from './components/common/ToastContainer';
import { VoiceOrb } from './components/ui/VoiceOrb';
import { apiClient } from './services/api';

// Tenant workspace
import { OverviewTab } from './components/tenant/OverviewTab';
import { HomeTab } from './components/tenant/HomeTab';
import { AgentsTab } from './components/tenant/AgentsTab';
import { CallsTab } from './components/tenant/CallsTab';
import { LeadsTab } from './components/tenant/LeadsTab';
import { KnowledgeBaseTab } from './components/tenant/KnowledgeBaseTab';
import { TelephonyTab } from './components/tenant/TelephonyTab';
import { LiveCallLab } from './components/tenant/LiveCallLab';
import { WorkflowsTab } from './components/tenant/WorkflowsTab';
import { IntegrationsTab } from './components/tenant/IntegrationsTab';

// Admin and reseller consoles
import { SuperAdminConsole } from './components/admin/SuperAdminConsole';
import { AdminFeatures } from './components/admin/AdminFeatures';
import { CreditsTab } from './components/tenant/CreditsTab';
import { ResellerConsole } from './components/reseller/ResellerConsole';

import { VoicebotSimulator } from './components/simulator/VoicebotSimulator';
import { LoginPage } from './components/auth/LoginPage';
import { SignupPage } from './components/auth/SignupPage';
import { ForgotPasswordPage } from './components/auth/ForgotPasswordPage';
import { SetPasswordPage } from './components/auth/SetPasswordPage';
import { LandingPage } from './components/landing/LandingPage';
import {
  CONSOLE_SECTIONS, isAuthPath, legacySectionPath, navigate, roleBasePath, roleFromPath, usePathname, viewFromPath,
} from './components/landing/router';
import { initials } from './components/layout/navModel';

const WhatsAppPanel: React.FC = () => {
  const { setActiveView } = useApp();
  return (
    <>
      <div className="qc-hero" style={{ display: 'flex', alignItems: 'center', gap: 24, flexWrap: 'wrap' }}>
        <div style={{ width: 56, height: 56, borderRadius: 16, background: 'rgba(37, 211, 102, .16)', display: 'grid', placeItems: 'center', color: '#25D366' }}>
          <MessageCircle size={28} />
        </div>
        <div style={{ flex: 1, minWidth: 240 }}>
          <h2>WhatsApp assistant</h2>
          <p>Your agent answers WhatsApp messages sent to your business number using the same knowledge base, and sends your brochure when a customer asks for it.</p>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
        {[
          { icon: FileText, title: 'Brochure delivery', body: 'Upload your brochure once. Callers and chat users get it on WhatsApp or email on request.', cta: 'Set up brochure', view: 'knowledge' },
          { icon: FlaskConical, title: 'Try the conversation', body: 'Type to your agent the way a WhatsApp customer would and review the summary it writes.', cta: 'Open text simulator', view: 'simulator' },
          { icon: MessageCircle, title: 'Turn it on', body: 'The WhatsApp assistant is part of your plan. Request access if it is not enabled yet.', cta: 'Plan & features', view: 'integrations' },
        ].map(({ icon: Icon, title, body, cta, view }) => (
          <div className="card" key={title} style={{ marginBottom: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ width: 36, height: 36, borderRadius: 10, background: 'var(--brand-soft)', color: 'var(--brand)', display: 'grid', placeItems: 'center' }}><Icon size={18} /></div>
            <h3 style={{ fontSize: 15, fontWeight: 700 }}>{title}</h3>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.55, flex: 1 }}>{body}</p>
            <button type="button" className="btn btn-outline btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => setActiveView(view)}>
              {cta} <ArrowRight size={14} />
            </button>
          </div>
        ))}
      </div>
    </>
  );
};

const WorkspacePicker: React.FC = () => {
  const { allTenants, switchTenant } = useApp();
  return (
    <>
      <div className="qc-hero">
        <h2>Choose a client workspace</h2>
        <p>Open any client you manage to configure agents, review calls and leads, or run a test call on their line.</p>
      </div>
      {allTenants.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
          <Building2 size={28} style={{ marginBottom: 8 }} />
          <div>No client workspaces are available to this account yet.</div>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14 }}>
          {allTenants.map((t) => (
            <button
              key={t.tenant_id}
              type="button"
              className="card stat-card-hover"
              onClick={() => switchTenant(t.tenant_id)}
              style={{ marginBottom: 0, textAlign: 'left', cursor: 'pointer', display: 'flex', gap: 12, alignItems: 'center', font: 'inherit' }}
            >
              <span className="qc-avatar" style={{ width: 40, height: 40, borderRadius: 12 }}>{initials(t.name || t.tenant_id)}</span>
              <span style={{ minWidth: 0, flex: 1 }}>
                <span style={{ display: 'block', fontWeight: 650, fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.name || t.tenant_id}</span>
                <span style={{ display: 'block', fontSize: 12, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{t.assigned_did || t.tenant_id}</span>
              </span>
              <ArrowRight size={16} color="var(--text-muted)" />
            </button>
          ))}
        </div>
      )}
    </>
  );
};

/** Replaces the current URL (no extra history entry) and renders nothing. */
const Redirect: React.FC<{ to: string }> = ({ to }) => {
  useEffect(() => { navigate(to, { replace: true }); }, [to]);
  return null;
};

const NotFound: React.FC<{ signedIn: boolean; home: string }> = ({ signedIn, home }) => (
  <div className="qc-404">
    <VoiceOrb size={120} state="idle" />
    <span className="qc-404-code">404</span>
    <h1>This page doesn’t exist</h1>
    <p>The link may be old or mistyped. Let’s get you back on track.</p>
    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
      <button type="button" className="btn btn-primary" onClick={() => navigate('/')}>Go to the homepage</button>
      {signedIn && <button type="button" className="btn btn-outline" onClick={() => navigate(home)}>Open your dashboard</button>}
    </div>
  </div>
);

const PortalShell: React.FC = () => {
  const {
    isAuthenticated, role, activeView, setActiveView,
    isTestCallModalOpen, setIsTestCallModalOpen, currentTenant, showToast,
  } = useApp();

  const [testPhoneNumber, setTestPhoneNumber] = useState('');
  const [isCalling, setIsCalling] = useState(false);
  const path = usePathname();
  const { session } = useApp();
  const home = roleBasePath(session?.role || 'tenant');
  const portal = roleFromPath(path);

  // /partner/clients: scroll (admin pages are separate pages) the console to that section once it has rendered
  useEffect(() => {
    if (!isAuthenticated || portal !== 'reseller') return;
    const entry = (CONSOLE_SECTIONS[portal] || []).find((x) => x.path === path);
    if (!entry || entry.section === 'section-top') return;
    const t = setTimeout(() => document.getElementById(entry.section)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350);
    return () => clearTimeout(t);
  }, [path, portal, isAuthenticated]);

  const withToasts = (page: React.ReactNode) => (
    <>
      {page}
      <ToastContainer />
    </>
  );

  // Public pages: the landing page is always at /, whether or not you are signed in
  if (path === '/') return withToasts(<LandingPage />);
  const section = legacySectionPath(path);
  if (section) return <Redirect to={section} />;

  const auth = isAuthPath(path);
  // A password link works even while someone is signed in on this browser: it signs in as the link's client
  if (auth === 'set-password') return withToasts(<SetPasswordPage />);
  if (auth) {
    if (isAuthenticated) return <Redirect to={home} />;
    return withToasts(auth === 'login' ? <LoginPage /> : auth === 'forgot' ? <ForgotPasswordPage /> : <SignupPage />);
  }

  if (!portal) return withToasts(<NotFound signedIn={isAuthenticated} home={home} />);

  // Dashboard pages need a session: go to sign-in, then come back here
  if (!isAuthenticated) return <Redirect to={`/login?next=${encodeURIComponent(path)}`} />;

  // A portal this account can't open (e.g. a client typing /admin) goes to its own home
  if (!allowedFor(session?.role, portal)) return <Redirect to={home} />;

  // Unknown client screen (e.g. /app/typo) falls back to the client home
  if (portal === 'tenant' && path !== '/app' && !viewFromPath(path)) return <Redirect to="/app" />;

  const handlePhoneChange = (val: string) => {
    let cleaned = val.trim().replace(/[\s\-().]/g, '');
    if (cleaned.startsWith('+91')) cleaned = cleaned.slice(3);
    else if (cleaned.startsWith('91') && cleaned.length > 10) cleaned = cleaned.slice(2);
    else if (cleaned.startsWith('0') && cleaned.length > 10) cleaned = cleaned.slice(1);
    setTestPhoneNumber(cleaned.replace(/\D/g, '').slice(0, 10));
  };

  const handleTriggerTestCall = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = testPhoneNumber.replace(/\D/g, '');
    if (digits.length !== 10) {
      showToast('Enter a valid 10-digit mobile number.', 'warning');
      return;
    }
    if (isCalling) return;
    const fullTargetNumber = `+91${digits}`;
    setIsCalling(true);
    try {
      const res = await apiClient.triggerOutboundCall(fullTargetNumber, currentTenant.tenant_id);
      if (res.success) {
        setIsTestCallModalOpen(false);
        showToast(res.message || `Calling ${fullTargetNumber}…`, 'success');
      } else {
        showToast(res.message || `Couldn't call ${fullTargetNumber}.`, 'error');
      }
    } catch (err: any) {
      showToast(err?.message || `Couldn't call ${fullTargetNumber}.`, 'error');
    } finally {
      setIsCalling(false);
    }
  };

  const renderView = () => {
    if (role === 'admin') return path.startsWith('/admin/features') ? <AdminFeatures /> : <SuperAdminConsole />;
    if (role === 'reseller') return <ResellerConsole />;
    if (!currentTenant.tenant_id) return <WorkspacePicker />;

    switch (activeView) {
      case 'overview':     return <HomeTab />;
      case 'agents':       return <AgentsTab />;
      case 'telemetry':    return <OverviewTab />;
      case 'calls':        return <CallsTab />;
      case 'leads':        return <LeadsTab />;
      case 'workflows':    return <WorkflowsTab />;
      case 'integrations': return <IntegrationsTab />;
      case 'knowledge':    return <KnowledgeBaseTab />;
      case 'telephony':    return <TelephonyTab />;
      case 'livecall':     return <LiveCallLab />;
      case 'simulator':    return <VoicebotSimulator />;
      case 'whatsapp':     return <WhatsAppPanel />;
      case 'credits':      return <CreditsTab />;
      default:             return <HomeTab />;
    }
  };

  const ready = testPhoneNumber.length === 10;

  return (
    <div className="app-layout">
      <Sidebar />
      <div className="app-main">
        <Navbar />
        <main className="app-viewport" key={`${role}:${activeView}`}>
          {renderView()}
        </main>
      </div>

      <CommandPalette />
      <ToastContainer />

      {isTestCallModalOpen && (
        <div className="modal-backdrop active" onMouseDown={(e) => { if (e.target === e.currentTarget) setIsTestCallModalOpen(false); }}>
          <div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="tc-title" style={{ maxWidth: 440, padding: 0, overflow: 'hidden' }}>
            <div style={{ background: 'var(--stage)', padding: '28px 24px 22px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, position: 'relative' }}>
              <button
                type="button"
                onClick={() => setIsTestCallModalOpen(false)}
                aria-label="Close"
                style={{ position: 'absolute', top: 12, right: 12, background: 'rgba(255,255,255,.08)', border: 0, color: '#fff', width: 30, height: 30, borderRadius: 8, cursor: 'pointer', display: 'grid', placeItems: 'center' }}
              >
                <X size={16} />
              </button>
              <VoiceOrb size={96} state={isCalling ? 'speaking' : 'idle'} />
              <div style={{ textAlign: 'center', color: '#fff' }}>
                <h3 id="tc-title" style={{ fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em' }}>Get a call from your agent</h3>
                <p style={{ fontSize: 13, color: 'rgba(255,255,255,.62)', marginTop: 4 }}>
                  {currentTenant.name}{currentTenant.assigned_did ? ` · from ${currentTenant.assigned_did}` : ''}
                </p>
              </div>
            </div>

            <form onSubmit={handleTriggerTestCall} style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <label htmlFor="tc-phone" style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-secondary)' }}>Your mobile number</label>
              <div style={{ display: 'flex', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden', background: '#fff', marginTop: -6 }}>
                <span style={{ padding: '0 12px', display: 'flex', alignItems: 'center', background: 'var(--bg-surface-subtle)', borderRight: '1px solid var(--border)', fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: 14 }}>+91</span>
                <input
                  id="tc-phone"
                  type="tel"
                  inputMode="numeric"
                  required
                  autoFocus
                  value={testPhoneNumber}
                  onChange={(e) => handlePhoneChange(e.target.value)}
                  placeholder="98765 43210"
                  maxLength={14}
                  style={{ flex: 1, border: 0, outline: 0, padding: '12px 14px', fontSize: 16, fontFamily: 'var(--font-mono)', letterSpacing: '.04em', background: 'transparent', color: 'var(--text-primary)' }}
                />
                <span style={{ padding: '0 12px', display: 'flex', alignItems: 'center', fontSize: 12, fontWeight: 600, color: ready ? 'var(--emerald)' : 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                  {testPhoneNumber.length}/10
                </span>
              </div>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: -4 }}>Your agent dials this number from your workspace line. The call is billed to your wallet.</p>
              <button type="submit" disabled={isCalling || !ready} className="btn btn-gradient" style={{ padding: '12px', fontSize: 14.5 }}>
                <PhoneOutgoing size={16} /> {isCalling ? 'Dialing…' : ready ? `Call +91 ${testPhoneNumber}` : 'Call my phone'}
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => { setIsTestCallModalOpen(false); setActiveView('livecall'); }}
              >
                <FlaskConical size={15} /> Test in the browser instead
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

function allowedFor(sessionRole: string | undefined, portal: string): boolean {
  // Mirrors rolesFor() in AppContext: admins open admin + client workspaces, partners open partner + client
  if (sessionRole === 'admin') return portal === 'admin' || portal === 'tenant';
  if (sessionRole === 'reseller') return portal === 'reseller' || portal === 'tenant';
  return portal === 'tenant';
}

function App() {
  return (
    <AppProvider>
      <PortalShell />
    </AppProvider>
  );
}

export default App;
