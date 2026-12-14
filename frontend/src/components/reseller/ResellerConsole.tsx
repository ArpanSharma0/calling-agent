import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';
import type { ResellerOverview, Tenant } from '../../types';

export const ResellerConsole: React.FC = () => {
  const {
    showToast,
    session,
    switchTenant,
    setRole,
    setActiveView,
    isSellAgentModalOpen,
    setIsSellAgentModalOpen,
  } = useApp();

  const [overview, setOverview] = useState<ResellerOverview | null>(null);
  const [clients, setClients] = useState<Tenant[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Modal states for Sell Agent
  const [sellBizName, setSellBizName] = useState('');
  const [sellEmail, setSellEmail] = useState('');
  const [sellRetailRate, setSellRetailRate] = useState(5.0);
  const [sellPlan, setSellPlan] = useState('growth');
  const [sellAdvisorName, setSellAdvisorName] = useState('Aanya');
  const [sellInitialWallet, setSellInitialWallet] = useState(500.0);
  const [sellEscNumber, setSellEscNumber] = useState('+917022721098');
  const [isSubmittingSell, setIsSubmittingSell] = useState(false);

  // Generic Edit Modal (Price / Topup)
  const [editModal, setEditModal] = useState<{
    isOpen: boolean;
    type: 'rate' | 'topup';
    tenantId: string;
    title: string;
    subtitle: string;
    label: string;
    prefix: string;
    suffix: string;
    value: number;
    presets: { label: string; value: number }[];
    hint: string;
  }>({
    isOpen: false,
    type: 'rate',
    tenantId: '',
    title: '',
    subtitle: '',
    label: '',
    prefix: '₹',
    suffix: '/min',
    value: 5.0,
    presets: [],
    hint: '',
  });

  const loadData = async () => {
    setIsLoading(true);
    const [ov, cl] = await Promise.all([
      apiClient.getResellerOverview(),
      apiClient.getResellerClients(),
    ]);
    setOverview(ov);
    setClients(cl);
    setIsLoading(false);
  };

  useEffect(() => {
    loadData();

    const handleExternalRefresh = () => {
      loadData();
    };
    window.addEventListener('refresh-reseller-data', handleExternalRefresh);
    return () => {
      window.removeEventListener('refresh-reseller-data', handleExternalRefresh);
    };
  }, []);

  const wholesaleRate = overview?.metrics.wholesale_rate_per_min || 3.0;
  const currentMargin = Math.max(0, sellRetailRate - wholesaleRate);
  const currentMarginPercent = sellRetailRate > 0 ? Math.round((currentMargin / sellRetailRate) * 100) : 0;

  /** Where the client's password link went. If the email couldn't be sent, the link is copied to pass on by hand. */
  const reportInvite = async (invite: { sent?: boolean; link?: string | null } | undefined, email: string) => {
    if (!invite) return;
    if (invite.sent) { showToast(`Password link emailed to ${email}.`, 'success'); return; }
    if (invite.link) {
      const copied = await navigator.clipboard?.writeText(invite.link).then(() => true, () => false);
      showToast(copied ? 'The email couldn’t be sent, so the password link is copied. Send it to your client yourself.'
                       : `The email couldn’t be sent. Password link: ${invite.link}`, 'warning');
    }
  };

  const handleSellAgentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sellBizName.trim() || !sellEmail.trim()) {
      showToast('Client company name and email are required', 'error');
      return;
    }

    setIsSubmittingSell(true);
    showToast(`Provisioning autonomous AI Agent for ${sellBizName}...`, 'info');

    const res = await apiClient.resellerSellAgent({
      business_name: sellBizName.trim(),
      email: sellEmail.trim(),
      retail_rate_per_min: sellRetailRate,
      plan: sellPlan,
      advisor_name: sellAdvisorName.trim() || 'Aanya',
      initial_wallet_balance: sellInitialWallet,
      escalation_number: sellEscNumber.trim(),
    });

    setIsSubmittingSell(false);

    if (res && (res.status === 'success' || res.tenant_id)) {
      showToast(`✓ Provisioned ${sellBizName} with ₹${sellRetailRate}/min (+₹${currentMargin.toFixed(2)}/min profit)!`, 'success');
      await reportInvite(res.invite, sellEmail.trim());
      setIsSellAgentModalOpen(false);
      setSellBizName('');
      setSellEmail('');
      await loadData();
    } else {
      showToast(res?.message || res?.detail || 'Client could not be provisioned.', 'error');
    }
  };

  const handleOpenPriceModal = (tenantId: string, currentRate: number) => {
    setEditModal({
      isOpen: true,
      type: 'rate',
      tenantId,
      title: 'Update Retail Selling Rate',
      subtitle: `Configure per-minute retail price charged to client: ${tenantId}`,
      label: 'Retail Selling Rate (INR per minute)',
      prefix: '₹',
      suffix: '/min',
      value: currentRate,
      presets: [
        { label: '₹4.00/m', value: 4.0 },
        { label: '₹5.00/m', value: 5.0 },
        { label: '₹6.00/m', value: 6.0 },
        { label: '₹7.50/m', value: 7.5 },
      ],
      hint: `Your wholesale cost is locked at ₹${wholesaleRate.toFixed(2)}/min. Setting this higher increases your pure profit margin!`,
    });
  };

  const handleOpenTopupModal = (tenantId: string) => {
    setEditModal({
      isOpen: true,
      type: 'topup',
      tenantId,
      title: 'Add credits',
      subtitle: `Add credits to ${tenantId} (1 credit = ₹1)`,
      label: 'Credits to add',
      prefix: '',
      suffix: 'credits',
      value: 500,
      presets: [
        { label: '+500', value: 500 },
        { label: '+1,000', value: 1000 },
        { label: '+2,500', value: 2500 },
        { label: '+5,000', value: 5000 },
      ],
      hint: 'Moved from your partner wallet. Calls use the client’s credits by the second at your selling rate.',
    });
  };

  const handleEditModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(editModal.value);
    if (isNaN(val) || val <= 0) {
      showToast('Please enter a valid positive number', 'error');
      return;
    }

    if (editModal.type === 'rate') {
      showToast(`Updating retail price for ${editModal.tenantId}...`, 'info');
      const ok = await apiClient.updateClientRateReseller(editModal.tenantId, val);
      if (ok) {
        showToast(`✓ Updated retail price to ₹${val.toFixed(2)}/min!`, 'success');
        setEditModal((prev) => ({ ...prev, isOpen: false }));
        await loadData();
      } else {
        showToast('Price update failed. Check the rate and try again.', 'error');
      }
    } else {
      showToast(`Adding ₹${val} credit to ${editModal.tenantId}...`, 'info');
      const ok = await apiClient.topupClientReseller(editModal.tenantId, val);
      if (ok) {
        showToast(`✓ Added ₹${val} talktime to ${editModal.tenantId}!`, 'success');
        setEditModal((prev) => ({ ...prev, isOpen: false }));
        await loadData();
      } else {
        showToast('Top-up failed. Check your partner wallet balance and try again.', 'error');
      }
    }
  };

  return (
    <div id="panel-reseller" className="panel active">
      {/* ── 1. RESELLER PROFIT ENGINE HERO BANNER ── */}
      <div className="reseller-hero-banner">
        <div className="reseller-hero-top">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h2
                id="reseller-name"
                style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}
              >
                {overview?.company_name || 'Apex AI Voice Solutions'}
              </h2>
              <span className="badge badge-indigo" id="reseller-id-sub">
                Partner UID: {overview?.reseller_id || session?.resellerId || '—'}
              </span>
            </div>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', margin: '4px 0 0 0' }}>
              Wholesale B2B Voice AI Distribution Engine — You buy at fixed wholesale price, set your retail margin, and keep 100% of the difference!
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setIsSellAgentModalOpen(true)}
            style={{
              padding: '10px 20px',
              fontWeight: 700,
              background: 'var(--brand)',
              borderColor: 'var(--brand)',
              color: '#FFFFFF',
              boxShadow: 'none',
              cursor: 'pointer',
            }}
          >
            + Sell AI Agent to Tenant
          </button>
        </div>

        {/* VISUAL MARGIN CHAIN */}
        <div className="reseller-profit-chain">
          <div className="profit-step">
            <span className="profit-step-title">Your Wholesale Buy Rate</span>
            <span className="profit-step-val" style={{ color: 'var(--brand)' }} id="reseller-wholesale-rate">
              ₹{wholesaleRate.toFixed(2)}/min
            </span>
          </div>
          <span className="profit-step-arrow"></span>
          <div className="profit-step">
            <span className="profit-step-title">Avg Retail Selling Price</span>
            <span className="profit-step-val" style={{ color: 'var(--cyan)' }} id="reseller-avg-retail">
              ₹{(overview?.metrics?.avg_retail_rate_per_min ?? 0).toFixed(2)}/min
            </span>
          </div>
          <span className="profit-step-arrow"></span>
          <div className="profit-step">
            <span className="profit-step-title">Your Pure Net Margin</span>
            <span className="profit-step-val" style={{ color: 'var(--emerald)' }} id="reseller-avg-margin">
              +₹{(overview?.metrics?.avg_margin_per_min ?? 0).toFixed(2)}/min
            </span>
          </div>
        </div>
      </div>

      {/* ── 2. STAT METRICS GRID (MATCHING RESELLER.HTML) ── */}
      <div className="stat-grid" style={{ marginBottom: '24px' }}>
        <div className="stat-card card-interactive">
          <div className="stat-label">Net Profit Earned</div>
          <div className="stat-val" style={{ color: 'var(--emerald)' }}>
            ₹{(overview?.metrics?.net_profit_earned_inr ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="stat-sub">Cumulative margin across all calls</div>
        </div>

        <div className="stat-card card-interactive">
          <div className="stat-label">Prepaid Partner Balance</div>
          <div className="stat-val" style={{ color: 'var(--cyan)' }}>
            ₹{(overview?.metrics?.reseller_wallet_balance ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="stat-sub">Deducts at wholesale rate only</div>
        </div>

        <div className="stat-card card-interactive">
          <div className="stat-label">Active Sub-Clients</div>
          <div className="stat-val" style={{ color: 'var(--accent)' }}>
            {overview?.metrics?.total_sub_clients ?? clients.length}
          </div>
          <div className="stat-sub">Enterprise tenants onboarded</div>
        </div>

        <div className="stat-card card-interactive">
          <div className="stat-label">Total Client Airtime</div>
          <div className="stat-val">
            {Math.round(overview?.metrics?.total_client_minutes ?? 0)}m
          </div>
          <div className="stat-sub">Minutes processed by client agents</div>
        </div>
      </div>

      {/* ── 3. SUB-CLIENTS PORTFOLIO TABLE ── */}
      <div id="section-reseller-clients" className="card">
        <div className="card-header">
          <div>
            <h3>Onboarded Sub-Client Portfolio</h3>
            <p>Manage enterprise clients buying your AI agents, custom retail rates, and live margin profits.</p>
          </div>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setIsSellAgentModalOpen(true)}
              style={{
                background: 'var(--brand)',
                borderColor: 'var(--brand)',
                color: '#FFFFFF',
                boxShadow: 'none',
              }}
            >
              + Sell AI Agent to Tenant
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={async () => {
                await loadData();
                showToast('Refreshed partner portfolio', 'info');
              }}
            >
              Refresh
            </button>
          </div>
        </div>

        {isLoading && clients.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '36px', color: 'var(--text-muted)' }}>
            Loading sub-clients portfolio...
          </div>
        ) : (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Business Name</th>
                  <th>Tenant UID</th>
                  <th>Assigned DID</th>
                  <th>Plan</th>
                  <th>Retail Price</th>
                  <th>Your Margin</th>
                  <th>Airtime</th>
                  <th>Your Profit</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {clients.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '28px' }}>
                      No sub-clients onboarded yet. Click "+ Sell AI Agent to Tenant" to launch your first customer!
                    </td>
                  </tr>
                ) : (
                  clients.map((cl) => {
                    const retail = Number(cl.retail_rate_per_min || cl.rate_per_min || 5.0);
                    const wholesale = Number(cl.wholesale_rate_per_min || wholesaleRate);
                    const margin = Number(cl.margin_per_min ?? Math.max(0, retail - wholesale));
                    const airtimeMins = Number(cl.total_airtime_minutes ?? 0);
                    const clientProfit = (airtimeMins * margin).toFixed(2);
                    const assignedDidDisplay = cl.assigned_did || 'Unassigned';

                    return (
                      <tr key={cl.tenant_id}>
                        <td>
                          <strong>{cl.name || cl.company_name}</strong>
                          <br />
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{cl.email}</span>
                        </td>
                        <td>
                          <code style={{ color: 'var(--cyan)', fontFamily: 'var(--font-mono)' }}>{cl.tenant_id}</code>
                        </td>
                        <td>
                          <code style={{ fontFamily: 'var(--font-mono)', color: 'var(--brand)' }}>
                            {assignedDidDisplay}
                          </code>
                        </td>
                        <td>
                          <span className="badge badge-indigo" style={{ textTransform: 'capitalize' }}>
                            {cl.plan || 'growth'}
                          </span>
                        </td>
                        <td>
                          <strong>₹{retail.toFixed(2)}/min</strong>
                        </td>
                        <td>
                          <strong style={{ color: 'var(--emerald)' }}>+₹{margin.toFixed(2)}/min</strong>
                        </td>
                        <td>{airtimeMins.toFixed(1)}m</td>
                        <td style={{ color: 'var(--emerald)', fontWeight: 800 }}>
                          ₹{Number(clientProfit).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => handleOpenPriceModal(cl.tenant_id, retail)}
                              style={{ fontSize: '0.74rem', padding: '4px 8px' }}
                              title="Adjust retail price for this tenant"
                            >
                              Price
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => handleOpenTopupModal(cl.tenant_id)}
                              style={{ fontSize: '0.74rem', padding: '4px 8px' }}
                              title="Credit client wallet"
                            >
                              + Credit
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={async () => {
                                const r = await apiClient.sendClientLoginLink(cl.tenant_id, true);
                                if (!r.ok) { showToast(r.message, 'error'); return; }
                                await reportInvite({ sent: !r.link, link: r.link }, cl.email || '');
                              }}
                              style={{ fontSize: '0.74rem', padding: '4px 8px' }}
                              title="Email the client a link to set a new password"
                            >
                              Login link
                            </button>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={async () => {
                                await switchTenant(cl.tenant_id);
                                setRole('tenant');
                                setActiveView('overview');
                                showToast(`Opened workspace for ${cl.name}!`, 'success');
                              }}
                              style={{ fontSize: '0.74rem', padding: '4px 10px', background: 'var(--accent)', color: '#FFFFFF' }}
                            >
                              Workspace →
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
        )}
      </div>

      {/* ── 4. SELL AI AGENT TO TENANT MODAL (MATCHING RESELLER.HTML) ── */}
      {isSellAgentModalOpen && (
        <div
          className="modal-backdrop active"
          style={{ zIndex: 99999, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsSellAgentModalOpen(false);
          }}
        >
          <div className="modal-container" style={{ maxWidth: '640px', width: '92%', maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="modal-header">
              <div className="modal-title-group">
                <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }}>Sell AI Voice Agent to Client Tenant</h3>
                <p style={{ margin: '4px 0 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  Set custom retail price above wholesale cost and calculate your instant pure profit
                </p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setIsSellAgentModalOpen(false)}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSellAgentSubmit}>
              <div className="modal-body" style={{ padding: '20px 24px' }}>
                {/* PROFIT CALCULATOR BOX */}
                <div
                  className="profit-calc-preview"
                  style={{
                    background: 'var(--emerald-bg)',
                    border: '1.5px solid rgba(42, 92, 64, 0.25)',
                    borderRadius: '10px',
                    padding: '12px 16px',
                    marginBottom: '16px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                    fontSize: '0.86rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Fixed Wholesale Cost: <strong>₹{wholesaleRate.toFixed(2)}/min</strong></span>
                    <span>Selling Retail Price: <strong>₹{sellRetailRate.toFixed(2)}/min</strong></span>
                  </div>
                  <div style={{ color: 'var(--emerald)', fontWeight: 800, fontSize: '1.02rem', marginTop: '2px' }}>
                    Your Pure Profit: +₹{currentMargin.toFixed(2)}/min ({currentMarginPercent}% margin)
                  </div>
                </div>

                <div className="form-group" style={{ marginBottom: '14px' }}>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: '6px' }}>
                    Client Company / Brand Name *
                  </label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. Royal Oaks Hotel"
                    value={sellBizName}
                    onChange={(e) => setSellBizName(e.target.value)}
                    required
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px' }}
                  />
                </div>

                <div className="form-group" style={{ marginBottom: '14px' }}>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: '6px' }}>
                    Client Work Email *
                  </label>
                  <input
                    type="email"
                    className="form-control"
                    placeholder="manager@royaloaks.in"
                    value={sellEmail}
                    onChange={(e) => setSellEmail(e.target.value)}
                    required
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px' }}
                  />
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '6px 0 0' }}>
                    We’ll email them a link to set their own password.
                  </p>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '14px' }}>
                  <div className="form-group">
                    <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: '6px' }}>
                      Your Retail Selling Price (INR / min) *
                    </label>
                    <input
                      type="number"
                      className="form-control"
                      value={sellRetailRate}
                      step="any"
                      min="0.01"
                      onChange={(e) => setSellRetailRate(parseFloat(e.target.value) || 0)}
                      required
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px' }}
                    />
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginTop: '4px' }}>
                      Wholesale cost locked at ₹{wholesaleRate.toFixed(2)}/min.
                    </span>
                  </div>

                  <div className="form-group">
                    <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: '6px' }}>
                      SaaS Plan Tier
                    </label>
                    <select
                      className="form-control"
                      value={sellPlan}
                      onChange={(e) => setSellPlan(e.target.value)}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px' }}
                    >
                      <option value="growth">Growth Plan</option>
                      <option value="starter">Starter Plan</option>
                      <option value="enterprise">Enterprise Tier</option>
                    </select>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '14px' }}>
                  <div className="form-group">
                    <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: '6px' }}>
                      AI Advisor Persona Name
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      value={sellAdvisorName}
                      onChange={(e) => setSellAdvisorName(e.target.value)}
                      placeholder="e.g. Aanya"
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px' }}
                    />
                  </div>

                  <div className="form-group">
                    <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: '6px' }}>
                      Initial Client Talktime (INR)
                    </label>
                    <input
                      type="number"
                      className="form-control"
                      value={sellInitialWallet}
                      step="any"
                      min="1"
                      onChange={(e) => setSellInitialWallet(parseFloat(e.target.value) || 0)}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px' }}
                    />
                  </div>
                </div>

                <div className="form-group" style={{ marginBottom: '8px' }}>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, marginBottom: '6px' }}>
                    Human Escalation Number
                  </label>
                  <input
                    type="text"
                    className="form-control"
                    value={sellEscNumber}
                    onChange={(e) => setSellEscNumber(e.target.value)}
                    placeholder="+91XXXXXXXXXX"
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', fontFamily: 'var(--font-mono)' }}
                  />
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginTop: '4px' }}>
                    When a caller asks for a live human, call transfers here.
                  </span>
                </div>
              </div>

              <div style={{ padding: '16px 24px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end', gap: '10px', background: '#FFFFFF' }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setIsSellAgentModalOpen(false)}
                  style={{ padding: '8px 18px' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingSell}
                  className="btn btn-primary"
                  style={{ padding: '9px 20px', background: 'var(--brand)', borderColor: 'var(--brand)', color: '#FFFFFF' }}
                >
                  {isSubmittingSell ? 'Provisioning...' : 'Provision Agent & Keep Margin'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── 5. GENERIC EDIT MODAL (PRICE / TOPUP) ── */}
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
                  style={{ width: '38px', height: '38px', fontSize: '1.15rem', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0, 102, 204, 0.1)', color: 'var(--brand)', borderRadius: '8px' }}
                >
                  ₹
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

            <form onSubmit={handleEditModalSubmit}>
              <div className="modal-body" style={{ padding: '20px 24px' }}>
                <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '8px' }}>
                  {editModal.label}
                </label>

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

                {/* Presets */}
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
                  style={{ padding: '8px 22px', background: 'var(--brand)', borderColor: 'var(--brand)', color: '#FFFFFF' }}
                >
                  Confirm & Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
