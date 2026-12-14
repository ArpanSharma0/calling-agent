import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';
import { navigate, usePathname } from '../landing/router';
import { AdminOverviewCharts } from './AdminOverviewCharts';
import type { FinancialOverview, Reseller, Tenant, TelephonyDID } from '../../types';

const inr2 = (n: number) => `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

type AdminPage = 'overview' | 'resellers' | 'clients' | 'numbers';

const PAGE_OF_PATH: Record<string, AdminPage> = {
  '/admin/resellers': 'resellers',
  '/admin/clients': 'clients',
  '/admin/numbers': 'numbers',
};

const PAGE_HEAD: Record<AdminPage, { title: string; sub: string }> = {
  overview: { title: 'Platform overview', sub: 'Revenue, margin, airtime and number inventory across every partner and client.' },
  resellers: { title: 'Reseller partners', sub: 'Partner agencies, their wholesale rates, wallets and logins.' },
  clients: { title: 'All clients', sub: 'Every client workspace, its rate, wallet and status.' },
  numbers: { title: 'Number pool', sub: 'Platform phone numbers and which client each is assigned to.' },
};

export const SuperAdminConsole: React.FC = () => {
  const page: AdminPage = PAGE_OF_PATH[usePathname()] || 'overview';
  const {
    showToast,
    isOnboardResellerModalOpen,
    setIsOnboardResellerModalOpen,
    isOnboardTenantModalOpen,
    setIsOnboardTenantModalOpen,
  } = useApp();

  const [overview, setOverview] = useState<FinancialOverview | null>(null);
  const [resellers, setResellers] = useState<Reseller[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [pool, setPool] = useState<TelephonyDID[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Pool Add Form
  const [newDid, setNewDid] = useState('');
  const [newVendor, setNewVendor] = useState('rpdigital');
  const [isAddingDid, setIsAddingDid] = useState(false);

  // Onboard Reseller Form
  const [resCompany, setResCompany] = useState('');
  const [resName, setResName] = useState('');
  const [resEmail, setResEmail] = useState('');
  const [resPassword, setResPassword] = useState('');
  const [resWholesale, setResWholesale] = useState(3.0);
  const [resCredit, setResCredit] = useState(1000.0);
  const [isSubmittingReseller, setIsSubmittingReseller] = useState(false);

  // Onboard Tenant Form
  const [tntName, setTntName] = useState('');
  const [tntEmail, setTntEmail] = useState('');
  const [tntReseller, setTntReseller] = useState('direct');
  const [tntPlan, setTntPlan] = useState('growth');
  const [tntRate, setTntRate] = useState(5.0);
  const [tntCredit, setTntCredit] = useState(500.0);
  const [tntAdvisor, setTntAdvisor] = useState('Aanya');
  const [tntEsc, setTntEsc] = useState('');
  const [tntAgentRole, setTntAgentRole] = useState('Customer Support Advisor');
  const [tntAgentLang, setTntAgentLang] = useState('en-IN');
  const [tntAgentGreeting, setTntAgentGreeting] = useState('');
  const [tntAgentPersona, setTntAgentPersona] = useState('');
  const [tntStep, setTntStep] = useState<1 | 2 | 3>(1);
  const [tntKbPdf, setTntKbPdf] = useState<File | null>(null);
  const [tntKbUrl, setTntKbUrl] = useState('');
  const [isEnhancingPrompt, setIsEnhancingPrompt] = useState(false);
  const [isSubmittingTenant, setIsSubmittingTenant] = useState(false);
  const [terminateTarget, setTerminateTarget] = useState<{ tenant_id: string; name: string } | null>(null);
  const [isTerminating, setIsTerminating] = useState(false);

  // Generic Edit Modal (Price / Topup / Password)
  const [editModal, setEditModal] = useState<{
    isOpen: boolean;
    targetType: 'reseller' | 'tenant';
    action: 'rate' | 'topup' | 'password';
    id: string;
    title: string;
    subtitle: string;
    label: string;
    prefix?: string;
    suffix?: string;
    value: string | number;
    presets: { label: string; value: number }[];
    hint: string;
  }>({
    isOpen: false,
    targetType: 'reseller',
    action: 'rate',
    id: '',
    title: '',
    subtitle: '',
    label: '',
    value: '',
    presets: [],
    hint: '',
  });

  const loadData = async () => {
    setIsLoading(true);
    const [ov, res, ten, po] = await Promise.all([
      apiClient.getAdminOverview(),
      apiClient.getAdminResellers(),
      apiClient.getAdminTenants(),
      apiClient.getTelephonyPool(),
    ]);
    setOverview(ov);
    setResellers(res);
    setTenants(ten);
    setPool(po);
    setIsLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAddNumberToPool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDid.trim()) return;

    setIsAddingDid(true);
    showToast(`Adding ${newDid.trim()} to platform telephony pool...`, 'info');
    const ok = await apiClient.addNumberToPool(newDid.trim(), newVendor);
    setIsAddingDid(false);

    if (ok) {
      showToast(`✓ DID ${newDid} added to inventory pool!`, 'success');
      setNewDid('');
      await loadData();
    } else {
      showToast(`Could not add ${newDid} to the pool.`, 'error');
    }
  };

  const handleOnboardResellerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resCompany.trim() || !resEmail.trim()) {
      showToast('Company name and partner email are required', 'error');
      return;
    }

    setIsSubmittingReseller(true);
    showToast(`Provisioning new Reseller Agency ${resCompany}...`, 'info');

    const res = await apiClient.createReseller({
      name: resName.trim() || resCompany.trim(),
      company_name: resCompany.trim(),
      email: resEmail.trim(),
      password: resPassword,
      wholesale_rate_per_min: resWholesale,
      initial_wallet_balance: resCredit,
    });

    setIsSubmittingReseller(false);

    if (res && (res.status === 'success' || res.reseller_id)) {
      showToast(`✓ Reseller ${resCompany} provisioned successfully!`, 'success');
      setIsOnboardResellerModalOpen(false);
      setResCompany('');
      setResName('');
      setResEmail('');
      await loadData();
    } else {
      showToast(res?.message || res?.detail || 'Reseller agency could not be provisioned.', 'error');
    }
  };

  /** After creating a client or resending their link: say where the password link went. If the email couldn't be
   *  sent, the link is copied so the admin can pass it on themselves. */
  const reportInvite = async (invite: { sent?: boolean; link?: string | null } | undefined, email: string) => {
    if (!invite) return;
    if (invite.sent) { showToast(`Password link emailed to ${email}.`, 'success'); return; }
    if (invite.link) {
      const copied = await navigator.clipboard?.writeText(invite.link).then(() => true, () => false);
      showToast(copied ? 'The email couldn’t be sent, so the password link is copied. Send it to the client yourself.'
                       : `The email couldn’t be sent. Password link: ${invite.link}`, 'warning');
    }
  };

  const handleOnboardTenantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tntName.trim() || !tntEmail.trim()) {
      showToast('Company name and work email are required', 'error');
      return;
    }

    setIsSubmittingTenant(true);
    showToast(`Launching enterprise tenant workspace for ${tntName}...`, 'info');

    const res = await apiClient.createAdminTenant({
      business_name: tntName.trim(),
      email: tntEmail.trim(),
      reseller_id: tntReseller === 'direct' ? null : tntReseller,
      plan: tntPlan,
      rate_per_min: tntRate,
      initial_wallet_balance: tntCredit,
      advisor_name: tntAdvisor || 'Aanya',
      escalation_number: tntEsc.trim() || undefined,
      agent_role: tntAgentRole.trim() || 'Customer Support Advisor',
      agent_persona: tntAgentPersona.trim() || undefined,
      agent_greeting: tntAgentGreeting.trim() || undefined,
      agent_language: tntAgentLang,
    });

    setIsSubmittingTenant(false);

    if (res && (res.status === 'success' || res.tenant_id)) {
      const createdTid = res.tenant?.tenant_id || res.tenant_id;
      await reportInvite(res.invite, tntEmail.trim());
      if (createdTid && (tntKbPdf || tntKbUrl.trim())) {
        showToast('Indexing knowledge base into RAG…', 'info');
        const kbRes = await apiClient.adminOnboardTenantKnowledge(createdTid, tntKbPdf, tntKbUrl);
        if (kbRes.success) {
          showToast(`✓ Workspace, ${kbRes.chunks_ingested} knowledge chunks & first agent ready!`, 'success');
        } else {
          showToast(`Workspace created, but knowledge upload had an issue: ${kbRes.message}`, 'warning');
        }
      } else {
        showToast(`✓ Tenant workspace & first agent for ${tntName} launched!`, 'success');
      }
      setIsOnboardTenantModalOpen(false);
      setTntStep(1);
      setTntName('');
      setTntEmail('');
      setTntKbPdf(null);
      setTntKbUrl('');
      setTntAgentGreeting('');
      setTntAgentPersona('');
      await loadData();
    } else {
      showToast(res?.message || res?.detail || 'Tenant workspace could not be created.', 'error');
    }
  };

  const handleGenericEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { targetType, action, id, value } = editModal;

    if (targetType === 'reseller') {
      if (action === 'topup') {
        const amt = Number(value);
        showToast(`Adding ₹${amt} to agency ${id}...`, 'info');
        const ok = await apiClient.topupReseller(id, amt);
        if (ok) showToast(`✓ Added ₹${amt} to ${id}!`, 'success');
        else showToast('Update failed. Please check the value and try again.', 'error');
        setEditModal((prev) => ({ ...prev, isOpen: false }));
        await loadData();
      } else if (action === 'rate') {
        const rate = Number(value);
        showToast(`Updating wholesale rate for ${id}...`, 'info');
        const ok = await apiClient.updateResellerRate(id, rate);
        if (ok) showToast(`✓ Updated wholesale rate to ₹${rate}/min!`, 'success');
        else showToast('Update failed. Please check the value and try again.', 'error');
        setEditModal((prev) => ({ ...prev, isOpen: false }));
        await loadData();
      } else if (action === 'password') {
        const pwd = String(value);
        showToast(`Updating password for ${id}...`, 'info');
        const ok = await apiClient.updateResellerPassword(id, pwd);
        if (ok) showToast(`✓ Password updated for ${id}!`, 'success');
        else showToast('Update failed. Please check the value and try again.', 'error');
        setEditModal((prev) => ({ ...prev, isOpen: false }));
        await loadData();
      }
    } else {
      // tenant
      if (action === 'topup') {
        const amt = Number(value);
        showToast(`Adding ₹${amt} to tenant ${id}...`, 'info');
        const ok = await apiClient.topupTenantWallet(id, amt);
        if (ok) showToast(`✓ Credited ₹${amt} to ${id}!`, 'success');
        else showToast('Update failed. Please check the value and try again.', 'error');
        setEditModal((prev) => ({ ...prev, isOpen: false }));
        await loadData();
      } else if (action === 'rate') {
        const rate = Number(value);
        showToast(`Updating retail rate for ${id}...`, 'info');
        const ok = await apiClient.updateTenantRate(id, rate);
        if (ok) showToast(`✓ Updated retail rate to ₹${rate}/min!`, 'success');
        else showToast('Update failed. Please check the value and try again.', 'error');
        setEditModal((prev) => ({ ...prev, isOpen: false }));
        await loadData();
      } else if (action === 'password') {
        const pwd = String(value);
        showToast(`Updating client password for ${id}...`, 'info');
        const ok = await apiClient.updateTenantPassword(id, pwd);
        if (ok) showToast(`✓ Password updated for ${id}!`, 'success');
        else showToast('Update failed. Please check the value and try again.', 'error');
        setEditModal((prev) => ({ ...prev, isOpen: false }));
        await loadData();
      }
    }
  };

  return (
    <div id="panel-admin" className="panel active">
      {isLoading && !overview && (
        <div style={{ textAlign: 'center', padding: '36px', color: 'var(--text-muted)' }}>
          Loading SuperAdmin cluster infrastructure...
        </div>
      )}

      {/* ── 1. SUPERADMIN HEADER ROW ── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            {PAGE_HEAD[page].title}
          </h2>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            {PAGE_HEAD[page].sub}
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          {page === 'overview' && <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setIsOnboardResellerModalOpen(true)}
            style={{ padding: '7px 16px', fontWeight: 700, background: 'var(--accent)', color: '#FFFFFF' }}
          >
            + Onboard Partner Agency
          </button>}
          {page === 'overview' && <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={async () => {
              await loadData();
              showToast('Refreshed platform data', 'info');
            }}
          >
            Refresh
          </button>}
        </div>
      </div>

      {page === 'overview' && (<>
      {/* ── 2. STAT METRICS GRID (MATCHING ADMIN.HTML) ── */}
      <div className="stat-grid" style={{ marginBottom: '20px' }}>
        <div className="stat-card">
          <div className="stat-label">Billed to clients</div>
          <div className="stat-val">{inr2(overview?.gross_revenue_inr ?? 0)}</div>
          <div className="stat-sub">All time, across every client</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Platform profit</div>
          <div className="stat-val">{inr2(overview?.platform_net_profit_inr ?? 0)}</div>
          <div className="stat-sub">After calling cost and partner commission</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Call minutes</div>
          <div className="stat-val">{(overview?.gross_airtime_minutes ?? 0).toLocaleString('en-IN')}</div>
          <div className="stat-sub">Cost ₹{(overview?.base_cost_per_min ?? 2).toFixed(2)} per minute</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Active clients</div>
          <div className="stat-val">{overview?.total_tenants_active ?? tenants.filter((t) => t.status === 'active').length}</div>
          <div className="stat-sub">{overview?.total_resellers_active ?? resellers.length} partner{(overview?.total_resellers_active ?? resellers.length) === 1 ? '' : 's'}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Free numbers</div>
          <div className="stat-val">{overview?.available_dids ?? pool.filter((d) => d.status === 'available').length}</div>
          <div className="stat-sub">of {overview?.total_dids ?? pool.length} in the pool</div>
        </div>
      </div>

        <AdminOverviewCharts overview={overview} tenants={tenants} pool={pool} />

        <div className="adm-links">
          {([
            { to: '/admin/resellers', title: 'Reseller partners', meta: `${resellers.length} partner${resellers.length === 1 ? '' : 's'}`, sub: 'Wholesale rates, wallets and logins' },
            { to: '/admin/clients', title: 'All clients', meta: `${tenants.filter((t) => t.status !== 'terminated').length} active of ${tenants.length}`, sub: 'Rates, wallets and workspace status' },
            { to: '/admin/numbers', title: 'Number pool', meta: `${pool.filter((d) => d.status === 'available').length} free of ${pool.length}`, sub: 'Assign phone numbers to clients' },
            { to: '/admin/features', title: 'Plans & features', meta: 'Limits and requests', sub: 'Approve feature requests per client' },
          ]).map((l) => (
            <button key={l.to} type="button" className="card adm-link" onClick={() => { navigate(l.to); window.scrollTo({ top: 0 }); }}>
              <span className="adm-link-title">{l.title}</span>
              <span className="adm-link-meta">{l.meta}</span>
              <span className="adm-link-sub">{l.sub}</span>
            </button>
          ))}
        </div>
      </>)}

      {page === 'resellers' && (<>
      {/* ── 3. RESELLER PARTNERS TABLE (#section-admin-resellers) ── */}
      <div id="section-admin-resellers" className="card" style={{ marginBottom: '20px' }}>
        <div className="card-header">
          <div>
            <h3>Partner agencies</h3>
            <p>{resellers.length} partner{resellers.length === 1 ? '' : 's'} on the platform</p>
          </div>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setIsOnboardResellerModalOpen(true)}
              style={{ background: 'var(--accent)', color: '#FFFFFF' }}
            >
              + Onboard Partner Agency
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={async () => {
                await loadData();
                showToast('Refreshed partner agencies', 'info');
              }}
            >
              Refresh
            </button>
          </div>
        </div>

        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Partner Agency</th>
                <th>Reseller UID</th>
                <th>Wholesale Rate</th>
                <th>Prepaid Wallet</th>
                <th>Sub-Clients</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {resellers.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '24px' }}>
                    No partner agencies registered yet. Click "+ Onboard Partner Agency" to provision one!
                  </td>
                </tr>
              ) : (
                resellers.map((r) => {
                  const wholesale = Number(r.wholesale_rate_per_min || 3).toFixed(2);
                  const wallet = Number(r.wallet_balance || 0).toFixed(2);

                  return (
                    <tr key={r.reseller_id}>
                      <td>
                        <strong>{r.company_name}</strong>
                        <br />
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {r.name} • {r.email}
                        </span>
                      </td>
                      <td>
                        <code style={{ color: 'var(--cyan)', fontFamily: 'var(--font-mono)' }}>{r.reseller_id}</code>
                      </td>
                      <td>
                        <strong style={{ color: 'var(--brand)' }}>₹{wholesale}/min</strong>
                      </td>
                      <td style={{ color: 'var(--emerald)', fontWeight: 700 }}>₹{wallet}</td>
                      <td>
                        <span className="badge badge-indigo">{r.sub_clients_count || 1} Clients</span>
                      </td>
                      <td>
                        <span className={`badge ${r.status === 'active' ? 'badge-emerald' : 'badge-amber'}`}>
                          {r.status || 'active'}
                        </span>
                      </td>
                      <td>
                        <div className="adm-actions">
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => {
                              setEditModal({
                                isOpen: true,
                                targetType: 'reseller',
                                action: 'topup',
                                id: r.reseller_id,
                                title: 'Top Up Reseller Partner Credit',
                                subtitle: `Allocate wholesale prepaid talktime to agency partner: ${r.reseller_id}`,
                                label: 'Topup Amount (INR)',
                                prefix: '₹',
                                suffix: 'INR',
                                value: 1000,
                                presets: [
                                  { label: '+₹500', value: 500 },
                                  { label: '+₹1,000', value: 1000 },
                                  { label: '+₹2,500', value: 2500 },
                                  { label: '+₹5,000', value: 5000 },
                                ],
                                hint: 'Funds the agency prepaid wallet pool from which all sub-client live telephony traffic is billed.',
                              });
                            }}
                            style={{ fontSize: '0.72rem', padding: '4px 8px' }}
                          >
                            + Credit
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => {
                              setEditModal({
                                isOpen: true,
                                targetType: 'reseller',
                                action: 'rate',
                                id: r.reseller_id,
                                title: 'Update Wholesale Base Rate',
                                subtitle: `Configure platform base cost charged to partner: ${r.reseller_id}`,
                                label: 'Wholesale Base Rate (INR per minute)',
                                prefix: '₹',
                                suffix: '/min',
                                value: Number(r.wholesale_rate_per_min || 3.0),
                                presets: [
                                  { label: '₹2.50/m', value: 2.5 },
                                  { label: '₹3.00/m', value: 3.0 },
                                  { label: '₹3.50/m', value: 3.5 },
                                  { label: '₹4.00/m', value: 4.0 },
                                ],
                                hint: 'The fixed wholesale price charged by the platform for each connected telephony minute.',
                              });
                            }}
                            style={{ fontSize: '0.72rem', padding: '4px 8px' }}
                          >
                            Rate
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => {
                              setEditModal({
                                isOpen: true,
                                targetType: 'reseller',
                                action: 'password',
                                id: r.reseller_id,
                                title: 'Reset Reseller Portal Password',
                                subtitle: `Update authentication password for partner: ${r.company_name}`,
                                label: 'New Password',
                                value: '',
                                presets: [],
                                hint: 'Client agency will immediately use this password to access their profit portal.',
                              });
                            }}
                            style={{ fontSize: '0.72rem', padding: '4px 8px', borderColor: 'var(--brand)', color: 'var(--brand)' }}
                            title="Reset login password"
                          >
                            Password
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      </>)}

      {page === 'clients' && (<>
      {/* ── 4. ALL TENANTS TABLE (#section-admin-tenants) ── */}
      <div id="section-admin-tenants" className="card" style={{ marginBottom: '20px' }}>
        <div className="card-header">
          <div>
            <h3>Client workspaces</h3>
            <p>{tenants.length} workspace{tenants.length === 1 ? '' : 's'}, direct and through partners</p>
          </div>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setIsOnboardTenantModalOpen(true)}
              style={{ background: 'var(--accent)', color: '#FFFFFF' }}
            >
              + Onboard New Tenant
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={async () => {
                await loadData();
                showToast('Refreshed tenants list', 'info');
              }}
            >
              Refresh
            </button>
          </div>
        </div>

        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Client</th>
                <th>Plan</th>
                <th>Attribution</th>
                <th>Assigned DID</th>
                <th>Rate</th>
                <th>Credits</th>
                <th>Traffic</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {tenants.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '24px' }}>
                    No enterprise tenants provisioned yet. Click "+ Onboard New Tenant" to launch one!
                  </td>
                </tr>
              ) : (
                tenants.map((t) => {
                  const retail = Number(t.rate_per_min || 5).toFixed(2);
                  const wallet = Number(t.wallet_balance || 0).toFixed(2);
                  const isDirect = !t.reseller_id;

                  return (
                    <tr key={t.tenant_id}>
                      <td>
                        <strong>{t.name || t.company_name}</strong>
                        <br />
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{t.email}</span>
                        <div className="pf-mono">{t.tenant_id}</div>
                      </td>
                      <td>
                        <span className="badge badge-indigo" style={{ textTransform: 'uppercase', fontSize: '0.7rem' }}>
                          {t.plan || 'starter'}
                        </span>
                      </td>
                      <td>
                        {isDirect ? (
                          <span className="badge badge-cyan">Platform Direct</span>
                        ) : (
                          <span className="badge badge-indigo" title={`UID: ${t.reseller_id}`}>
                            {t.reseller_name || t.reseller_id}
                          </span>
                        )}
                      </td>
                      <td>
                        <code style={{ color: 'var(--brand)', fontFamily: 'var(--font-mono)' }}>
                          {t.assigned_did || 'Unassigned'}
                        </code>
                      </td>
                      <td>{retail}/min</td>
                      <td style={{ color: t.wallet_balance < 0 ? 'var(--rose)' : t.wallet_balance > 100 ? 'var(--emerald)' : 'var(--amber)', fontWeight: 700 }}>
                        {wallet}
                      </td>
                      <td>
                        {Number(t.total_airtime_minutes ?? 0).toFixed(1)}m
                        {t.total_calls ? ` (${t.total_calls} calls)` : ''}
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            t.status === 'terminated'
                              ? 'badge-rose'
                              : t.status === 'suspended'
                              ? 'badge-amber'
                              : 'badge-emerald'
                          }`}
                        >
                          {t.status || 'active'}
                        </span>
                      </td>
                      <td>
                        <div className="adm-actions adm-actions-2">
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => {
                              setEditModal({
                                isOpen: true,
                                targetType: 'tenant',
                                action: 'topup',
                                id: t.tenant_id,
                                title: 'Add credits',
                                subtitle: `Add credits to ${t.name || t.tenant_id} (1 credit = ₹1)`,
                                label: 'Credits to add',
                                prefix: '',
                                suffix: 'credits',
                                value: 500,
                                presets: [
                                  { label: '+500', value: 500 },
                                  { label: '+1,000', value: 1000 },
                                  { label: '+2,500', value: 2500 },
                                ],
                                hint: 'Shows in the client’s credit history as “Credits added”. Calls use credits by the second at the client’s rate.',
                              });
                            }}
                            style={{ fontSize: '0.72rem', padding: '4px 8px' }}
                          >
                            + Credit
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => {
                              setEditModal({
                                isOpen: true,
                                targetType: 'tenant',
                                action: 'rate',
                                id: t.tenant_id,
                                title: 'Calling rate',
                                subtitle: `Credits charged per minute of call for ${t.name || t.tenant_id}`,
                                label: 'Credits per minute',
                                prefix: '',
                                suffix: 'credits/min',
                                value: Number(t.rate_per_min || 5.0),
                                presets: [
                                  { label: '4/min', value: 4.0 },
                                  { label: '5/min', value: 5.0 },
                                  { label: '6/min', value: 6.0 },
                                ],
                                hint: 'Charged by the second: at 5 credits/min, a 2-minute call uses 10 credits.',
                              });
                            }}
                            style={{ fontSize: '0.72rem', padding: '4px 8px' }}
                          >
                            Rate
                          </button>
                          {t.admin_workspace_access && t.status === 'active' && (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={async () => {
                                const r = await apiClient.openClientWorkspace(t.tenant_id);
                                showToast(r.message, r.ok ? 'success' : 'error');
                              }}
                              style={{ fontSize: '0.72rem', padding: '4px 8px', borderColor: 'var(--brand)', color: 'var(--brand)' }}
                              title="Open this client's dashboard in a new tab, signed in as the client"
                            >
                              Open workspace
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={async () => {
                              const r = await apiClient.sendClientLoginLink(t.tenant_id);
                              if (!r.ok) { showToast(r.message, 'error'); return; }
                              await reportInvite({ sent: !r.link, link: r.link }, t.email || '');
                            }}
                            style={{ fontSize: '0.72rem', padding: '4px 8px', borderColor: 'var(--brand)', color: 'var(--brand)' }}
                            title="Email the client a link to set a new password"
                          >
                            Send login link
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={async () => {
                              const nextStatus = t.status === 'active' ? 'suspended' : 'active';
                              const res = await apiClient.updateTenantStatus(t.tenant_id, nextStatus);
                              showToast(res.message, res.success ? 'success' : 'error');
                              if (res.success) await loadData();
                            }}
                            style={{ fontSize: '0.72rem', padding: '4px 8px' }}
                            title={t.status === 'active' ? 'Suspend client access' : 'Reactivate client'}
                          >
                            {t.status === 'active' ? 'Suspend' : 'Activate'}
                          </button>
                          {t.status !== 'terminated' && (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() =>
                                setTerminateTarget({
                                  tenant_id: t.tenant_id,
                                  name: t.name || t.company_name || t.tenant_id,
                                })
                              }
                              style={{
                                fontSize: '0.72rem',
                                padding: '4px 8px',
                                color: 'var(--rose)',
                                borderColor: 'rgba(158, 55, 48, 0.4)',
                              }}
                              title="Terminate client workspace"
                            >
                              Terminate
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      </>)}

      {page === 'numbers' && (<>
      {/* ── 5. MASTER DID INVENTORY POOL (#section-admin-pool) ── */}
      <div id="section-admin-pool" className="card">
        <div className="card-header">
          <div>
            <h3>Phone numbers</h3>
            <p>Add numbers to the pool, then assign them to clients.</p>
          </div>
        </div>

        <form onSubmit={handleAddNumberToPool} style={{ display: 'flex', gap: '12px', marginBottom: '20px', flexWrap: 'wrap' }}>
          <input
            type="text"
            className="form-control"
            placeholder="+91XXXXXXXXXX or extension"
            value={newDid}
            onChange={(e) => setNewDid(e.target.value)}
            style={{ maxWidth: '240px', fontFamily: 'var(--font-mono)' }}
            required
          />
          <select
            className="form-control"
            value={newVendor}
            onChange={(e) => setNewVendor(e.target.value)}
            style={{ maxWidth: '180px' }}
          >
            <option value="rpdigital">RP Digital Asterisk</option>
            <option value="exotel">Exotel BYOC</option>
          </select>
          <button
            type="submit"
            disabled={isAddingDid}
            className="btn btn-primary btn-sm"
            style={{ background: 'var(--accent)', color: '#FFFFFF' }}
          >
            {isAddingDid ? 'Adding...' : '+ Add Number to Pool'}
          </button>
        </form>

        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Virtual Number</th>
                <th>Carrier / Gateway</th>
                <th>Pool Status</th>
                <th>Assigned Tenant</th>
                <th>Routing State</th>
              </tr>
            </thead>
            <tbody>
              {pool.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '20px' }}>
                    Loading inventory pool...
                  </td>
                </tr>
              ) : (
                pool.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <code style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: '0.86rem' }}>
                        {p.did_number}
                      </code>
                    </td>
                    <td>{p.provider}</td>
                    <td>
                      <span className={`badge ${p.status === 'assigned' ? 'badge-indigo' : 'badge-emerald'}`} style={{ textTransform: 'capitalize' }}>
                        {p.status}
                      </span>
                    </td>
                    <td>
                      {p.assigned_tenant_id ? (
                        <span>
                          <strong>{p.business_name || p.assigned_tenant_id}</strong>
                          <br />
                          <code style={{ fontSize: '0.72rem', color: 'var(--cyan)' }}>{p.assigned_tenant_id}</code>
                        </span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>Unassigned Pool</span>
                      )}
                    </td>
                    <td>
                      <span className="badge badge-emerald" style={{ fontSize: '0.72rem' }}>
                        Active Inbound SIP
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      </>)}

      {/* ── 6. ONBOARD RESELLER PARTNER MODAL ── */}
      {isOnboardResellerModalOpen && (
        <div
          className="modal-backdrop active"
          style={{ zIndex: 99999, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsOnboardResellerModalOpen(false);
          }}
        >
          <div className="modal-container" style={{ maxWidth: '580px', width: '92%', maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="modal-header">
              <div className="modal-title-group">
                <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }}>Provision New Reseller Partner Agency</h3>
                <p style={{ margin: '4px 0 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  Set agency wholesale pricing agreement and create partner portal credentials
                </p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setIsOnboardResellerModalOpen(false)}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleOnboardResellerSubmit}>
              <div className="modal-body" style={{ padding: '20px 24px' }}>
                <div className="form-group" style={{ marginBottom: '14px' }}>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: '6px' }}>
                    Agency / Company Name *
                  </label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. Nexus Digital Media"
                    value={resCompany}
                    onChange={(e) => setResCompany(e.target.value)}
                    required
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px' }}
                  />
                </div>

                <div className="form-group" style={{ marginBottom: '14px' }}>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: '6px' }}>
                    Primary Contact Name *
                  </label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. Vikramaditya Rathore"
                    value={resName}
                    onChange={(e) => setResName(e.target.value)}
                    required
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px' }}
                  />
                </div>

                <div className="form-group" style={{ marginBottom: '14px' }}>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: '6px' }}>
                    Partner Work Email *
                  </label>
                  <input
                    type="email"
                    className="form-control"
                    placeholder="partner@nexusmedia.in"
                    value={resEmail}
                    onChange={(e) => setResEmail(e.target.value)}
                    required
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px' }}
                  />
                </div>

                <div className="form-group" style={{ marginBottom: '14px' }}>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: '6px' }}>
                    Portal Login Password
                  </label>
                  <input
                    type="password"
                    className="form-control"
                    placeholder="At least 8 characters"
                    value={resPassword}
                    onChange={(e) => setResPassword(e.target.value)}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px' }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '8px' }}>
                  <div className="form-group">
                    <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: '6px' }}>
                      Wholesale Base Rate (INR / min) *
                    </label>
                    <input
                      type="number"
                      className="form-control"
                      value={resWholesale}
                      step="any"
                      min="0.01"
                      onChange={(e) => setResWholesale(parseFloat(e.target.value) || 0)}
                      required
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px' }}
                    />
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginTop: '4px' }}>
                      The fixed cost charged by Platform Owner.
                    </span>
                  </div>

                  <div className="form-group">
                    <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: '6px' }}>
                      Initial Prepaid Credit (INR)
                    </label>
                    <input
                      type="number"
                      className="form-control"
                      value={resCredit}
                      step="any"
                      min="1"
                      onChange={(e) => setResCredit(parseFloat(e.target.value) || 0)}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px' }}
                    />
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginTop: '4px' }}>
                      Partner wallet airtime balance.
                    </span>
                  </div>
                </div>
              </div>

              <div style={{ padding: '16px 24px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end', gap: '10px', background: '#FFFFFF' }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setIsOnboardResellerModalOpen(false)}
                  style={{ padding: '8px 18px' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReseller}
                  className="btn btn-primary"
                  style={{ padding: '9px 20px', background: 'var(--accent)', color: '#FFFFFF' }}
                >
                  {isSubmittingReseller ? 'Provisioning...' : 'Provision Reseller Agency'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── 7. ONBOARD TENANT MODAL ── */}
      {isOnboardTenantModalOpen && (
        <div
          className="modal-backdrop active"
          style={{ zIndex: 99999, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsOnboardTenantModalOpen(false);
          }}
        >
          <div className="modal-container" style={{ maxWidth: '620px', width: '92%', maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="modal-header">
              <div className="modal-title-group">
                <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }}>Onboard Enterprise Tenant (Admin)</h3>
                <p style={{ margin: '4px 0 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  Provision voicebot workspace and bind to a Reseller Partner or Direct
                </p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setIsOnboardTenantModalOpen(false)}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleOnboardTenantSubmit}>
              {/* 3-Step Indicator */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', padding: '14px 24px 0', background: 'var(--bg-surface-subtle)', borderBottom: '1px solid var(--border)' }}>
                {[
                  { num: 1 as const, label: '1. Account & Plan' },
                  { num: 2 as const, label: '2. Knowledge Base' },
                  { num: 3 as const, label: '3. First AI Agent' },
                ].map((s) => (
                  <button
                    key={s.num}
                    type="button"
                    onClick={() => {
                      if (s.num > 1 && (!tntName.trim() || !tntEmail.trim())) {
                        showToast('Fill Company Name and Work Email first.', 'warning');
                        return;
                      }
                      setTntStep(s.num);
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      borderBottom: tntStep === s.num ? '3px solid var(--accent)' : '3px solid transparent',
                      padding: '8px 4px 12px',
                      fontSize: '0.82rem',
                      fontWeight: tntStep === s.num ? 800 : 600,
                      color: tntStep === s.num ? 'var(--text-primary)' : 'var(--text-muted)',
                      cursor: 'pointer',
                    }}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <div className="modal-body" style={{ padding: '20px 24px' }}>
                {tntStep === 1 && (
                  <>
                    <div className="form-group" style={{ marginBottom: '14px' }}>
                      <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: '6px' }}>
                        Company / Brand Name *
                      </label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. Apex Health Clinic"
                        value={tntName}
                        onChange={(e) => setTntName(e.target.value)}
                        required
                        style={{ width: '100%', padding: '9px 12px', borderRadius: '8px' }}
                      />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '14px' }}>
                      <div className="form-group">
                        <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: '6px' }}>
                          Tenant Work Email *
                        </label>
                        <input
                          type="email"
                          className="form-control"
                          placeholder="admin@apexhealth.in"
                          value={tntEmail}
                          onChange={(e) => setTntEmail(e.target.value)}
                          required
                          style={{ width: '100%', padding: '9px 12px', borderRadius: '8px' }}
                        />
                      </div>

                      <div className="form-group">
                        <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: '6px' }}>
                          Login
                        </label>
                        <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', lineHeight: 1.45, margin: '8px 0 0' }}>
                          We’ll email them a link to set their own password. You never see or set it.
                        </p>
                      </div>
                    </div>

                    <div className="form-group" style={{ marginBottom: '14px' }}>
                      <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: '6px' }}>
                        Partner / Reseller Attribution
                      </label>
                      <select
                        className="form-control"
                        value={tntReseller}
                        onChange={(e) => setTntReseller(e.target.value)}
                        style={{ width: '100%', padding: '9px 12px', borderRadius: '8px' }}
                      >
                        <option value="direct">Direct Platform Client (No Reseller)</option>
                        {resellers.map((r) => (
                          <option key={r.reseller_id} value={r.reseller_id}>
                            {r.company_name} ({r.reseller_id})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '14px' }}>
                      <div className="form-group">
                        <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: '6px' }}>
                          Plan Tier
                        </label>
                        <select
                          className="form-control"
                          value={tntPlan}
                          onChange={(e) => setTntPlan(e.target.value)}
                          style={{ width: '100%', padding: '9px 12px', borderRadius: '8px' }}
                        >
                          <option value="growth">Growth Plan</option>
                          <option value="starter">Starter Plan</option>
                          <option value="enterprise">Enterprise BYOC</option>
                        </select>
                      </div>

                      <div className="form-group">
                        <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: '6px' }}>
                          Retail Selling Rate (INR / min)
                        </label>
                        <input
                          type="number"
                          className="form-control"
                          value={tntRate}
                          step="any"
                          min="0.01"
                          onChange={(e) => setTntRate(parseFloat(e.target.value) || 0)}
                          required
                          style={{ width: '100%', padding: '9px 12px', borderRadius: '8px' }}
                        />
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                      <div className="form-group">
                        <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: '6px' }}>
                          Initial Prepaid Credit (INR)
                        </label>
                        <input
                          type="number"
                          className="form-control"
                          value={tntCredit}
                          step="any"
                          min="1"
                          onChange={(e) => setTntCredit(parseFloat(e.target.value) || 0)}
                          style={{ width: '100%', padding: '9px 12px', borderRadius: '8px' }}
                        />
                      </div>

                      <div className="form-group">
                        <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: '6px' }}>
                          Human Escalation Number
                        </label>
                        <input
                          type="text"
                          className="form-control"
                          value={tntEsc}
                          onChange={(e) => setTntEsc(e.target.value)}
                          placeholder="+91XXXXXXXXXX"
                          style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', fontFamily: 'var(--font-mono)' }}
                        />
                      </div>
                    </div>
                  </>
                )}

                {tntStep === 2 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <div style={{ padding: '14px', borderRadius: '12px', border: '1px solid var(--border)', background: 'var(--bg-surface-subtle)' }}>
                      <div style={{ fontWeight: 800, fontSize: '0.9rem', marginBottom: '4px' }}>📚 Upload Company Knowledge PDF</div>
                      <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '0 0 10px' }}>
                        Upload a brochure, pricing sheet, or FAQ PDF. It will be chunked and indexed strictly for{' '}
                        <strong>{tntName || 'this client'}</strong>.
                      </p>
                      <input
                        type="file"
                        accept=".pdf"
                        className="form-control"
                        onChange={(e) => setTntKbPdf(e.target.files?.[0] || null)}
                      />
                      {tntKbPdf && (
                        <div style={{ fontSize: '0.78rem', color: 'var(--emerald)', marginTop: '6px', fontWeight: 600 }}>
                          ✓ Selected: {tntKbPdf.name}
                        </div>
                      )}
                    </div>

                    <div style={{ padding: '14px', borderRadius: '12px', border: '1px solid var(--border)', background: 'var(--bg-surface-subtle)' }}>
                      <div style={{ fontWeight: 800, fontSize: '0.9rem', marginBottom: '4px' }}>🌐 Or Crawl Website URL</div>
                      <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '0 0 10px' }}>
                        Optional: paste their website URL to automatically extract and index company info into RAG.
                      </p>
                      <input
                        type="text"
                        className="form-control"
                        value={tntKbUrl}
                        onChange={(e) => setTntKbUrl(e.target.value)}
                        placeholder="https://example.com"
                        style={{ width: '100%', padding: '9px 12px', borderRadius: '8px' }}
                      />
                    </div>
                  </div>
                )}

                {tntStep === 3 && (
                  <div
                    style={{
                      padding: '14px',
                      borderRadius: '12px',
                      border: '1px solid var(--border)',
                      background: 'var(--bg-surface-subtle)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                      <div>
                        <div style={{ fontSize: '0.9rem', fontWeight: 800 }}>🤖 Setup First AI Agent</div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                          Creates their default voice agent immediately on launch
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={isEnhancingPrompt}
                        onClick={async () => {
                          setIsEnhancingPrompt(true);
                          const enhanced = await apiClient.enhanceAgentPrompt(
                            {
                              prompt: tntAgentPersona,
                              business_name: tntName.trim() || 'our company',
                              agent_name: tntAdvisor.trim() || 'Aanya',
                              role_title: tntAgentRole.trim() || 'Customer Support Advisor',
                              language: tntAgentLang,
                            },
                            true
                          );
                          setIsEnhancingPrompt(false);
                          if (enhanced) {
                            setTntAgentPersona(enhanced.enhanced_prompt);
                            if (!tntAgentGreeting.trim() && enhanced.suggested_greeting) {
                              setTntAgentGreeting(enhanced.suggested_greeting);
                            }
                            showToast('✨ Prompt enhanced for voice calls!', 'success');
                          } else {
                            showToast('Could not enhance prompt right now.', 'error');
                          }
                        }}
                        style={{ fontSize: '0.76rem', padding: '5px 10px' }}
                      >
                        {isEnhancingPrompt ? 'Enhancing…' : '✨ Enhance Prompt'}
                      </button>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px', marginBottom: '12px' }}>
                      <div className="form-group">
                        <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '5px' }}>
                          Agent Name
                        </label>
                        <input
                          type="text"
                          className="form-control"
                          value={tntAdvisor}
                          onChange={(e) => setTntAdvisor(e.target.value)}
                          placeholder="e.g. Aanya"
                          style={{ width: '100%', padding: '8px 10px', borderRadius: '8px' }}
                        />
                      </div>
                      <div className="form-group">
                        <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '5px' }}>
                          Agent Role
                        </label>
                        <input
                          type="text"
                          className="form-control"
                          value={tntAgentRole}
                          onChange={(e) => setTntAgentRole(e.target.value)}
                          placeholder="e.g. Admissions Counselor"
                          style={{ width: '100%', padding: '8px 10px', borderRadius: '8px' }}
                        />
                      </div>
                      <div className="form-group">
                        <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '5px' }}>
                          Language
                        </label>
                        <select
                          className="form-control"
                          value={tntAgentLang}
                          onChange={(e) => setTntAgentLang(e.target.value)}
                          style={{ width: '100%', padding: '8px 10px', borderRadius: '8px' }}
                        >
                          <option value="en-IN">English (India)</option>
                          <option value="hi-IN">Hindi / Hinglish</option>
                        </select>
                      </div>
                    </div>

                    <div className="form-group" style={{ marginBottom: '12px' }}>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '5px' }}>
                        First Turn Welcome Greeting
                      </label>
                      <input
                        type="text"
                        className="form-control"
                        value={tntAgentGreeting}
                        onChange={(e) => setTntAgentGreeting(e.target.value)}
                        placeholder={`Hello! This is ${tntAdvisor || 'Aanya'} from ${tntName || 'our team'}. How can I help you today?`}
                        style={{ width: '100%', padding: '8px 10px', borderRadius: '8px' }}
                      />
                    </div>

                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '5px' }}>
                        Agent System Prompt / Persona (type a short idea &amp; click ✨ Enhance Prompt)
                      </label>
                      <textarea
                        rows={4}
                        className="form-control"
                        value={tntAgentPersona}
                        onChange={(e) => setTntAgentPersona(e.target.value)}
                        placeholder="e.g. Answer questions about dental appointments, clinic hours, and book consultations."
                        style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div style={{ padding: '16px 24px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', background: '#FFFFFF' }}>
                <div>
                  {tntStep > 1 && (
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => setTntStep((tntStep - 1) as 1 | 2 | 3)}
                      style={{ padding: '8px 16px' }}
                    >
                      ← Back
                    </button>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '10px' }}>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => {
                      setIsOnboardTenantModalOpen(false);
                      setTntStep(1);
                    }}
                    style={{ padding: '8px 18px' }}
                  >
                    Cancel
                  </button>
                  {tntStep < 3 ? (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        if (tntStep === 1 && (!tntName.trim() || !tntEmail.trim())) {
                          showToast('Please enter Company Name and Work Email.', 'warning');
                          return;
                        }
                        setTntStep((tntStep + 1) as 1 | 2 | 3);
                      }}
                      style={{ padding: '9px 20px', background: 'var(--accent)', color: '#FFFFFF' }}
                    >
                      {tntStep === 1 ? 'Next: Knowledge Base →' : 'Next: Setup Agent →'}
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={isSubmittingTenant}
                      className="btn btn-primary"
                      style={{ padding: '9px 20px', background: 'var(--accent)', color: '#FFFFFF' }}
                    >
                      {isSubmittingTenant ? 'Launching...' : 'Launch Tenant Workspace'}
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── 8. GENERIC ADMIN EDIT MODAL ── */}
      {editModal.isOpen && (
        <div
          className="modal-backdrop active"
          style={{ zIndex: 100000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditModal((prev) => ({ ...prev, isOpen: false }));
          }}
        >
          <div className="modal-container" style={{ maxWidth: '480px', width: '92%' }}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  className="toast-icon-badge info"
                  style={{ width: '38px', height: '38px', fontSize: '1.15rem', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(245,158,11,0.15)', color: '#D97706', borderRadius: '8px' }}
                >
                 
                </div>
                <div className="modal-title-group">
                  <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 700 }}>{editModal.title}</h3>
                  <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    {editModal.subtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setEditModal((prev) => ({ ...prev, isOpen: false }))}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleGenericEditSubmit}>
              <div className="modal-body" style={{ padding: '20px 24px' }}>
                <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '8px' }}>
                  {editModal.label}
                </label>

                {editModal.action === 'password' ? (
                  <input
                    type="text"
                    className="form-control"
                    value={editModal.value}
                    onChange={(e) => setEditModal((prev) => ({ ...prev, value: e.target.value }))}
                    required
                    style={{ width: '100%', padding: '10px 14px', fontSize: '0.95rem' }}
                  />
                ) : (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'stretch',
                      borderRadius: '10px',
                      border: '1.5px solid var(--border)',
                      background: '#FFFFFF',
                      overflow: 'hidden',
                      boxShadow: '0 1px 3px rgba(35, 25, 15, 0.04)',
                    }}
                  >
                    {editModal.prefix && (
                      <span
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: '0 14px',
                          background: '#FFFFFF',
                          borderRight: '1px solid var(--border)',
                          fontWeight: 750,
                          color: 'var(--brown)',
                          fontSize: '1rem',
                          userSelect: 'none',
                        }}
                      >
                        {editModal.prefix}
                      </span>
                    )}
                    <input
                      type="number"
                      step="any"
                      value={editModal.value}
                      onChange={(e) => setEditModal((prev) => ({ ...prev, value: parseFloat(e.target.value) || 0 }))}
                      required
                      style={{
                        flex: 1,
                        border: 'none',
                        outline: 'none',
                        padding: '11px 14px',
                        fontSize: '1.05rem',
                        fontWeight: 700,
                        background: '#FFFFFF',
                        color: 'var(--text-primary)',
                        fontFamily: 'inherit',
                        minWidth: 0,
                      }}
                    />
                    {editModal.suffix && (
                      <span
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: '0 14px',
                          background: '#FFFFFF',
                          borderLeft: '1px solid var(--border)',
                          fontWeight: 650,
                          color: 'var(--text-muted)',
                          fontSize: '0.84rem',
                          userSelect: 'none',
                        }}
                      >
                        {editModal.suffix}
                      </span>
                    )}
                  </div>
                )}

                {/* Presets if any */}
                {editModal.presets.length > 0 && (
                  <div style={{ marginTop: '12px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {editModal.presets.map((p) => {
                      const isSelected = editModal.value === p.value;
                      return (
                        <button
                          key={p.label}
                          type="button"
                          className={isSelected ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'}
                          onClick={() => setEditModal((prev) => ({ ...prev, value: p.value }))}
                          style={{
                            fontSize: '0.78rem',
                            padding: '5px 12px',
                            fontWeight: 650,
                            borderRadius: '8px',
                            ...(isSelected ? { background: 'var(--accent)', color: '#FFFFFF', borderColor: 'var(--accent)' } : {}),
                          }}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div
                  style={{
                    marginTop: '14px',
                    fontSize: '0.8rem',
                    color: 'var(--text-muted)',
                    lineHeight: '1.45',
                    background: '#FFFFFF',
                    padding: '10px 14px',
                    borderRadius: '10px',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '8px',
                  }}
                >
                  
                  <span>{editModal.hint}</span>
                </div>
              </div>

              <div style={{ padding: '14px 24px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end', gap: '10px', background: '#FFFFFF' }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setEditModal((prev) => ({ ...prev, isOpen: false }))}
                  style={{ padding: '8px 18px' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ padding: '8px 22px', background: 'var(--accent)', color: '#FFFFFF' }}
                >
                  Confirm & Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── TERMINATE CLIENT CONFIRMATION MODAL ── */}
      {terminateTarget && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && !isTerminating) setTerminateTarget(null);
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
              width: '100%',
              maxWidth: '460px',
              padding: 0,
              overflow: 'hidden',
              background: '#FFFFFF',
              borderRadius: '16px',
              boxShadow: '0 24px 48px -12px rgba(28, 24, 21, 0.25)',
            }}
          >
            <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border)', background: 'var(--bg-surface-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--rose)' }}>
                  Terminate Client Workspace
                </h3>
                <p style={{ margin: '3px 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  {terminateTarget.name} (<code>{terminateTarget.tenant_id}</code>)
                </p>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={isTerminating}
                onClick={() => setTerminateTarget(null)}
              >
                ✕
              </button>
            </div>

            <div style={{ padding: '20px 24px', fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              <p style={{ margin: '0 0 12px' }}>
                Are you sure you want to terminate <strong>{terminateTarget.name}</strong>? This action will immediately:
              </p>
              <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <li>Disable dashboard &amp; API login for this client</li>
                <li>Deactivate all of their AI voice agents &amp; workflows</li>
                <li>Release any assigned pool phone numbers back to inventory</li>
              </ul>
            </div>

            <div style={{ padding: '14px 24px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end', gap: '10px', background: '#FFFFFF' }}>
              <button
                type="button"
                className="btn btn-outline"
                disabled={isTerminating}
                onClick={() => setTerminateTarget(null)}
                style={{ padding: '8px 18px' }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={isTerminating}
                onClick={async () => {
                  setIsTerminating(true);
                  const res = await apiClient.updateTenantStatus(terminateTarget.tenant_id, 'terminated');
                  setIsTerminating(false);
                  setTerminateTarget(null);
                  showToast(res.message, res.success ? 'success' : 'error');
                  if (res.success) await loadData();
                }}
                style={{
                  padding: '8px 20px',
                  background: 'var(--rose)',
                  borderColor: 'var(--rose)',
                  color: '#FFFFFF',
                }}
              >
                {isTerminating ? 'Terminating...' : 'Terminate Client'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
