import React from 'react';
import { AudioLines, Repeat } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';
import type { UserRole } from '../../types';
import { ADMIN_NAV, RESELLER_NAV, TENANT_NAV, initials } from './navModel';
import { CONSOLE_SECTIONS, navigate, usePathname } from '../landing/router';
import type { NavGroup } from './navModel';

const ROLE_LABEL: Record<UserRole, string> = { tenant: 'Client', reseller: 'Partner', admin: 'Admin' };

export const Sidebar: React.FC = () => {
  const {
    role, setRole, allowedRoles, session, activeView, setActiveView, currentTenant,
    activeTTS, setActiveTTS, systemStatus, isMobileSidebarOpen, setIsMobileSidebarOpen, showToast,
  } = useApp();

  const close = () => setIsMobileSidebarOpen(false);
  const path = usePathname();
  const consoleSections = CONSOLE_SECTIONS[role] || [];

  const go = (view: string) => {
    close();
    if (role === 'tenant') {
      setActiveView(view);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const target = consoleSections.find((x) => x.section === view);
    if (target) {
      navigate(target.path, { keepScroll: true });
      if (role === 'admin' || view === 'section-top') window.scrollTo({ top: 0 });
      else document.getElementById(view)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const switchRole = (next: UserRole) => {
    if (next === role) return;
    setRole(next);
    if (next === 'tenant') setActiveView('overview');
    close();
  };

  const cycleTts = async () => {
    const next = activeTTS.toLowerCase().includes('sarvam') ? 'deepgram' : 'sarvam';
    const res = await apiClient.setPlatformTtsEngine(next);
    if (res.success) setActiveTTS(next === 'sarvam' ? 'Sarvam Bulbul' : 'Deepgram Aura');
    showToast(res.message, res.success ? 'success' : 'error');
  };

  const groups: NavGroup[] = role === 'admin' ? ADMIN_NAV : role === 'reseller' ? RESELLER_NAV : TENANT_NAV;

  const workspaceName =
    role === 'admin' ? 'Platform control'
      : role === 'reseller' ? (session?.email || session?.resellerId || 'Partner account')
        : (currentTenant.name || currentTenant.tenant_id || 'Select a workspace');
  const workspaceMeta =
    role === 'tenant'
      ? (currentTenant.assigned_did || currentTenant.tenant_id || '—')
      : (session?.email || '');

  const healthy = systemStatus.sip_status === 'healthy';
  const ttsLabel = activeTTS.replace(/^⚡\s*/, '').replace(/\s*\(.*\)$/, '') || '—';

  return (
    <>
      {isMobileSidebarOpen && <div className="qc-backdrop" onClick={close} />}
      <aside className={`qc-sidebar ${isMobileSidebarOpen ? 'open' : ''}`} aria-label="Main navigation">
        <div className="qc-brand" onClick={() => go(role === 'tenant' ? 'overview' : 'section-top')}>
          <div className="qc-brand-mark"><AudioLines size={18} strokeWidth={2.4} /></div>
          <div>
            <div className="qc-brand-name">QwickCall</div>
            <div className="qc-brand-sub">{role === 'admin' ? 'Platform admin' : role === 'reseller' ? 'Partner portal' : 'AI voice agents'}</div>
          </div>
        </div>

        <div className="qc-workspace" title={workspaceName}>
          <div className="qc-avatar">{initials(workspaceName)}</div>
          <div style={{ minWidth: 0 }}>
            <div className="qc-workspace-name">{workspaceName}</div>
            <div className="qc-workspace-meta">{workspaceMeta}</div>
          </div>
        </div>

        <nav className="qc-nav">
          {groups.map((group) => (
            <div className="qc-nav-group" key={group.label}>
              <div className="qc-nav-label">{group.label}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = role === 'tenant'
                  ? activeView === item.view
                  : consoleSections.some((x) => x.section === item.view && x.path === path);
                return (
                  <button
                    key={item.view}
                    type="button"
                    className={`qc-nav-item ${active ? 'active' : ''}`}
                    onClick={() => go(item.view)}
                    aria-current={active ? 'page' : undefined}
                  >
                    <Icon />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}

          {role !== 'tenant' && allowedRoles.includes('tenant') && (
            <div className="qc-nav-group">
              <div className="qc-nav-label">Client workspaces</div>
              <button type="button" className="qc-nav-item" onClick={() => switchRole('tenant')}>
                <Repeat />
                <span>Open a client workspace</span>
              </button>
            </div>
          )}
        </nav>

        <div className="qc-sidebar-foot">
          {allowedRoles.length > 1 && (
            <div className="qc-segment" role="tablist" aria-label="Portal">
              {(['tenant', 'reseller', 'admin'] as UserRole[])
                .filter((r) => allowedRoles.includes(r))
                .map((r) => (
                  <button key={r} type="button" role="tab" aria-selected={role === r} className={role === r ? 'on' : ''} onClick={() => switchRole(r)}>
                    {ROLE_LABEL[r]}
                  </button>
                ))}
            </div>
          )}
          <div className="qc-status">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
              <span className={healthy ? 'live-pulse-dot' : ''} style={healthy ? { width: 7, height: 7 } : { width: 7, height: 7, borderRadius: 99, background: 'var(--amber)', display: 'inline-block' }} />
              {healthy ? 'Systems online' : 'Checking systems'}
            </span>
            {session?.role === 'admin' ? (
              <button type="button" onClick={cycleTts} title="Switch platform voice engine" style={{ border: 0, background: 'none', cursor: 'pointer', font: 'inherit', fontSize: 12, color: 'var(--brand)', fontWeight: 600 }}>
                {ttsLabel}
              </button>
            ) : (
              <b>{ttsLabel}</b>
            )}
          </div>
        </div>
      </aside>
    </>
  );
};
