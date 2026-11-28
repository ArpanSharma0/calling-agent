import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { CornerDownLeft, LogOut, PhoneOutgoing, Repeat, Search, UserPlus, Building2, Handshake, Hash } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ADMIN_NAV, RESELLER_NAV, TENANT_NAV } from './navModel';
import { OPEN_COMMAND_PALETTE } from './Navbar';
import { CONSOLE_SECTIONS, navigate } from '../landing/router';
import type { UserRole } from '../../types';

interface Command {
  id: string;
  section: string;
  title: string;
  description?: string;
  icon: LucideIcon;
  keywords?: string;
  run: () => void;
}

/** ⌘K / Ctrl+K: search every page, workspace and action from anywhere. */
export const CommandPalette: React.FC = () => {
  const {
    role, setRole, allowedRoles, setActiveView, allTenants, switchTenant, logout,
    setIsTestCallModalOpen, setIsSellAgentModalOpen, setIsOnboardResellerModalOpen, setIsOnboardTenantModalOpen,
  } = useApp();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener(OPEN_COMMAND_PALETTE, onOpen);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener(OPEN_COMMAND_PALETTE, onOpen);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSel(0);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const commands = useMemo<Command[]>(() => {
    const out: Command[] = [];
    const goTenant = (view: string) => () => {
      if (role !== 'tenant') setRole('tenant');
      setActiveView(view);
      window.scrollTo({ top: 0 });
    };
    const scrollTo = (id: string) => () => {
      if (id === 'admin-features') { navigate('/admin/features'); return; }
      const target = (CONSOLE_SECTIONS[role] || []).find((x) => x.section === id);
      if (target) navigate(target.path, { keepScroll: true });
      if (role === 'admin' || id === 'section-top') { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
    };

    if (role === 'tenant') {
      TENANT_NAV.forEach((g) => g.items.forEach((i) => out.push({
        id: `nav:${i.view}`, section: 'Go to', title: i.title, description: i.description, icon: i.icon,
        keywords: `${i.label} ${i.keywords || ''}`, run: goTenant(i.view),
      })));
      out.push({ id: 'act:test', section: 'Actions', title: 'Place a test call', description: 'Your agent calls your phone', icon: PhoneOutgoing, keywords: 'call phone dial', run: () => setIsTestCallModalOpen(true) });
      out.push({ id: 'act:lead', section: 'Actions', title: 'Add a lead', description: 'Open the leads board', icon: UserPlus, keywords: 'crm prospect', run: goTenant('leads') });
      out.push({ id: 'act:num', section: 'Actions', title: 'Get a phone number', description: 'Assign a number from the pool', icon: Hash, keywords: 'did number', run: goTenant('telephony') });
    } else {
      const nav = role === 'admin' ? ADMIN_NAV : RESELLER_NAV;
      nav.forEach((g) => g.items.forEach((i) => out.push({
        id: `nav:${i.view}`, section: 'Go to', title: i.title, description: i.description, icon: i.icon, run: scrollTo(i.view),
      })));
      if (role === 'admin') {
        out.push({ id: 'act:partner', section: 'Actions', title: 'Onboard a partner', icon: Handshake, keywords: 'reseller agency', run: () => setIsOnboardResellerModalOpen(true) });
        out.push({ id: 'act:client', section: 'Actions', title: 'Onboard a client', icon: Building2, keywords: 'tenant business', run: () => setIsOnboardTenantModalOpen(true) });
      }
      if (role === 'reseller') {
        out.push({ id: 'act:sell', section: 'Actions', title: 'Add a new client', icon: UserPlus, keywords: 'sell agent tenant', run: () => setIsSellAgentModalOpen(true) });
      }
    }

    if ((role !== 'tenant' && allowedRoles.includes('tenant')) || (role === 'tenant' && allTenants.length > 1)) {
      allTenants.slice(0, 50).forEach((t) => out.push({
        id: `ws:${t.tenant_id}`, section: 'Workspaces', title: t.name || t.tenant_id, description: t.tenant_id, icon: Building2,
        keywords: `${t.tenant_id} ${t.assigned_did || ''}`,
        run: () => { setRole('tenant'); switchTenant(t.tenant_id); setActiveView('overview'); },
      }));
    }

    (['tenant', 'reseller', 'admin'] as UserRole[])
      .filter((r) => r !== role && allowedRoles.includes(r))
      .forEach((r) => out.push({
        id: `role:${r}`, section: 'Account', title: `Switch to ${r === 'tenant' ? 'client workspace' : r === 'reseller' ? 'partner portal' : 'admin'}`,
        icon: Repeat, run: () => { setRole(r); if (r === 'tenant') setActiveView('overview'); },
      }));
    out.push({ id: 'acct:logout', section: 'Account', title: 'Sign out', icon: LogOut, keywords: 'logout exit', run: logout });
    return out;
  }, [role, allowedRoles, allTenants, setRole, setActiveView, switchTenant, logout,
      setIsTestCallModalOpen, setIsSellAgentModalOpen, setIsOnboardResellerModalOpen, setIsOnboardTenantModalOpen]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    const terms = q.split(/\s+/);
    return commands.filter((c) => {
      const hay = `${c.title} ${c.description || ''} ${c.keywords || ''} ${c.section}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
  }, [commands, query]);

  useEffect(() => { setSel(0); }, [query]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-idx="${sel}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [sel]);

  if (!open) return null;

  const runAt = (idx: number) => {
    const c = results[idx];
    if (!c) return;
    setOpen(false);
    c.run();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); runAt(sel); }
  };

  let lastSection = '';
  return (
    <div className="qc-cmdk-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
      <div className="qc-cmdk" role="dialog" aria-modal="true" aria-label="Command palette" onKeyDown={onKeyDown}>
        <div className="qc-cmdk-input">
          <Search />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pages, workspaces and actions…"
            aria-label="Search"
          />
          <span className="qc-kbd">Esc</span>
        </div>
        <div className="qc-cmdk-list" ref={listRef}>
          {results.length === 0 && <div className="qc-cmdk-empty">No matches for “{query}”.</div>}
          {results.map((c, idx) => {
            const Icon = c.icon;
            const header = c.section !== lastSection ? <div className="qc-cmdk-section" key={`h-${c.section}`}>{c.section}</div> : null;
            lastSection = c.section;
            return (
              <React.Fragment key={c.id}>
                {header}
                <button
                  type="button"
                  data-idx={idx}
                  className={`qc-cmdk-item ${idx === sel ? 'sel' : ''}`}
                  onMouseEnter={() => setSel(idx)}
                  onClick={() => runAt(idx)}
                >
                  <span className="ico"><Icon /></span>
                  <span style={{ minWidth: 0 }}>
                    <div className="t">{c.title}</div>
                    {c.description && <div className="d">{c.description}</div>}
                  </span>
                  {idx === sel && <CornerDownLeft size={14} style={{ marginLeft: 'auto', color: 'var(--text-muted)' }} />}
                </button>
              </React.Fragment>
            );
          })}
        </div>
        <div className="qc-cmdk-foot">
          <span><span className="qc-kbd">↑↓</span> move</span>
          <span><span className="qc-kbd">↵</span> open</span>
          <span><span className="qc-kbd">Esc</span> close</span>
        </div>
      </div>
    </div>
  );
};
