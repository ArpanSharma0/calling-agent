import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, LogOut, Menu, PhoneOutgoing, Plus, Search, Settings2, Wallet, Layers } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ADMIN_NAV, findTenantItem, initials } from './navModel';
import { CONSOLE_SECTIONS, navigate, usePathname } from '../landing/router';

export const OPEN_COMMAND_PALETTE = 'qc:open-command-palette';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);

export const Navbar: React.FC = () => {
  const {
    role, activeView, setActiveView, currentTenant, session, logout,
    setIsTestCallModalOpen, setIsSellAgentModalOpen, setIsOnboardResellerModalOpen,
    isMobileSidebarOpen, setIsMobileSidebarOpen,
  } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [menuOpen]);

  const path = usePathname();
  const item = role === 'tenant' ? findTenantItem(activeView) : undefined;
  const adminSection = role === 'admin' ? CONSOLE_SECTIONS.admin.find((x) => x.path === path) : undefined;
  const adminItem = adminSection ? ADMIN_NAV.flatMap((g) => g.items).find((i) => i.view === adminSection.section) : undefined;
  const title =
    adminItem ? adminItem.title
      : role === 'admin' ? 'Platform overview'
      : role === 'reseller' ? 'Partner overview'
        : item?.title || 'Home';
  const subtitle =
    adminItem ? adminItem.description
      : role === 'admin' ? 'Revenue, partners, clients and number inventory'
      : role === 'reseller' ? 'Your clients, margins and wallet'
        : item?.description || '';

  const balance = Number(currentTenant.wallet_balance || 0);
  const lowBalance = role === 'tenant' && !!currentTenant.tenant_id && balance < 50;
  const who = session?.email || session?.tenantId || session?.resellerId || 'Account';

  return (
    <header className="qc-topbar">
      <div className="qc-topbar-inner">
        <button
          type="button"
          className="qc-icon-btn qc-hamburger"
          onClick={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)}
          aria-label="Open navigation"
        >
          <Menu />
        </button>

        <div className="qc-title">
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>

        <div className="qc-topbar-actions">
          <button type="button" className="qc-search" onClick={() => window.dispatchEvent(new Event(OPEN_COMMAND_PALETTE))} aria-label="Search and jump to">
            <Search />
            <span>Search or jump to…</span>
            <span className="qc-kbd">{isMac ? '⌘' : 'Ctrl'} K</span>
          </button>

          {role === 'tenant' && session?.openedByAdmin && (
            <span className="qc-chip warn" title={`Opened from the admin console by ${session.openedByAdmin}. Changes here apply to the client's real workspace.`}>
              Admin view
            </span>
          )}

          {role === 'tenant' && currentTenant.tenant_id && (
            <button type="button" className={`qc-chip qc-hide-sm ${lowBalance ? 'warn' : ''}`} title="Your credits (1 credit = ₹1). Click to recharge." onClick={() => { setActiveView('credits'); window.scrollTo({ top: 0 }); }} style={{ cursor: 'pointer', font: 'inherit' }}>
              <Wallet />
              {balance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} credits
            </button>
          )}

          {role === 'tenant' && currentTenant.tenant_id && (
            <button type="button" className="btn btn-outline btn-sm" onClick={() => { setActiveView('credits'); window.scrollTo({ top: 0 }); }} style={{ height: 36 }} title="Add credits (1 credit = ₹1)">
              <Plus size={15} /> <span className="qc-hide-sm">Add credits</span>
            </button>
          )}

          {role === 'tenant' && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setIsTestCallModalOpen(true)} style={{ height: 36 }}>
              <PhoneOutgoing size={15} /> <span className="qc-hide-sm">Test call</span>
            </button>
          )}
          {role === 'reseller' && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setIsSellAgentModalOpen(true)} style={{ height: 36 }}>
              <Plus size={15} /> <span className="qc-hide-sm">New client</span>
            </button>
          )}
          {role === 'admin' && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setIsOnboardResellerModalOpen(true)} style={{ height: 36 }}>
              <Plus size={15} /> <span className="qc-hide-sm">New partner</span>
            </button>
          )}

          <div className="qc-menu" ref={menuRef}>
            <button type="button" className="qc-chip" onClick={() => setMenuOpen((o) => !o)} aria-haspopup="menu" aria-expanded={menuOpen} style={{ paddingLeft: 6 }}>
              <span className="qc-avatar" style={{ width: 26, height: 26, borderRadius: 8, fontSize: 11 }}>{initials(who)}</span>
              <ChevronDown size={14} />
            </button>
            {menuOpen && (
              <div className="qc-menu-pop" role="menu">
                <div className="qc-menu-head">
                  <b>{role === 'admin' ? 'Platform admin' : role === 'reseller' ? 'Partner' : (currentTenant.name || 'Client')}</b>
                  <span>{who}</span>
                </div>
                {role === 'tenant' && (
                  <button type="button" role="menuitem" className="qc-menu-item" onClick={() => { setActiveView('integrations'); setMenuOpen(false); }}>
                    <Layers /> Plan & features
                  </button>
                )}
                {role === 'tenant' && (
                  <button type="button" role="menuitem" className="qc-menu-item" onClick={() => { setActiveView('telephony'); setMenuOpen(false); }}>
                    <Settings2 /> Phone & routing settings
                  </button>
                )}
                {role === 'admin' && (
                  <button type="button" role="menuitem" className="qc-menu-item" onClick={() => { setMenuOpen(false); navigate('/admin/features'); }}>
                    <Layers /> Plans & features
                  </button>
                )}
                <button type="button" role="menuitem" className="qc-menu-item danger" onClick={() => { setMenuOpen(false); logout(); }}>
                  <LogOut /> Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
