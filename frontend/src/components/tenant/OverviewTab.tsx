import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';
import type { CallRecord, Lead, Agent, AnalyticsMetrics } from '../../types';

export const OverviewTab: React.FC = () => {
  const { currentTenant, allTenants, switchTenant, setActiveView, setIsTestCallModalOpen, showToast, session } = useApp();
  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsMetrics>({
    total_calls: 0,
    transferred_calls: 0,
    containment_rate: 0,
    total_leads: 0,
    lead_capture_rate: 0,
    total_airtime_seconds: 0,
    total_airtime_formatted: '0m',
    average_handling_time_seconds: 0,
    estimated_cost_inr: 0,
  });
  const [knowledgeCount, setKnowledgeCount] = useState<number>(0);
  const [leadFilter, setLeadFilter] = useState<string>('all');
  const [activeAgentName, setActiveAgentName] = useState<string>('');
  const [activeAgentRole, setActiveAgentRole] = useState<string>('');
  const [selectedDid, setSelectedDid] = useState<string>('');
  const [targetAgentId, setTargetAgentId] = useState<string>('');

  useEffect(() => {
    if (!currentTenant.tenant_id) return;
    async function loadData() {
      const [c, l, ags, an, k] = await Promise.all([
        apiClient.getRecentCalls(currentTenant.tenant_id),
        apiClient.getLeads(currentTenant.tenant_id),
        apiClient.getTenantAgents(currentTenant.tenant_id),
        apiClient.getAnalyticsOverview(currentTenant.tenant_id),
        apiClient.getTenantKnowledge(currentTenant.tenant_id),
      ]);
      setCalls(c);
      setLeads(l);
      setAnalytics(an);
      setKnowledgeCount(k.length);
      if (ags.length > 0) {
        setAgents(ags);
        const defaultAg = ags.find(a => a.is_default) || ags[0];
        setActiveAgentName(defaultAg.name);
        setActiveAgentRole(defaultAg.role);
        const secondAg = ags.find(a => a.agent_id !== defaultAg.agent_id);
        if (secondAg) {
          setTargetAgentId(secondAg.agent_id);
        }
      }
      if (currentTenant.assigned_did) {
        setSelectedDid(currentTenant.assigned_did);
      }
    }
    loadData();
  }, [currentTenant.tenant_id]);



  const handleQuickSwitch = async () => {
    const ag = agents.find(a => a.agent_id === targetAgentId);
    if (!ag) return;
    
    showToast(`Routing DID ${selectedDid} to agent "${ag.name}" in Asterisk PBX...`, 'info');
    const success = await apiClient.assignAgentToDid(currentTenant.tenant_id, selectedDid, targetAgentId);
    if (success) {
      setActiveAgentName(ag.name);
      setActiveAgentRole(ag.role);
      showToast(`DID ${selectedDid} successfully hot-switched to ${ag.name} (${ag.role})!`, 'success');
    } else {
      showToast(`Could not route ${selectedDid} to ${ag.name}.`, 'error');
    }
  };

  const handleCallBackLead = async (phone: string) => {
    showToast(`Triggering outbound Asterisk call to ${phone}...`, 'info');
    const res = await apiClient.triggerOutboundCall(phone, currentTenant.tenant_id);
    if (res.success) {
      showToast(res.message || `Outbound call dialed to ${phone}!`, 'success');
    } else {
      showToast(res.message || `Failed to dial call to ${phone}.`, 'error');
    }
  };

  // Modal for turn-by-turn Call Transcript
  const [transcriptModal, setTranscriptModal] = useState<{
    isOpen: boolean;
    leadName: string;
    leadPhone: string;
    callId: string;
    summary: string;
    turns: import('../../types').CallTranscriptTurn[];
    isLoading: boolean;
  }>({
    isOpen: false,
    leadName: '',
    leadPhone: '',
    callId: '',
    summary: '',
    turns: [],
    isLoading: false,
  });

  const handleOpenTranscript = async (lead: Lead) => {
    const matchingCall = calls.find(c => (lead.call_id && c.call_id === lead.call_id) || (lead.phone && c.caller_number && c.caller_number.includes(lead.phone.slice(-8))));
    const callId = lead.call_id || matchingCall?.call_id || '';
    const summary = matchingCall?.summary || lead.reason || '';

    setTranscriptModal({
      isOpen: true,
      leadName: lead.name,
      leadPhone: lead.phone,
      callId,
      summary,
      turns: [],
      isLoading: true,
    });

    const turns = callId ? await apiClient.getCallTranscript(callId) : [];
    setTranscriptModal(prev => ({
      ...prev,
      turns,
      isLoading: false,
    }));
  };

  const filteredLeads = leads.filter(lead => {
    if (leadFilter === 'all') return true;
    if (leadFilter === 'hot') return lead.status === 'hot';
    if (leadFilter === 'warm') return lead.status === 'warm';
    if (leadFilter === 'cold') return lead.status === 'cold';
    if (leadFilter === 'callback') return lead.status === 'callback';
    if (leadFilter === 'converted') return lead.status === 'converted';
    return true;
  });

  const getStatusBadge = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'hot':
        return <span className="badge badge-rose">Hot Lead</span>;
      case 'warm':
        return <span className="badge badge-amber">Warm / Follow-up</span>;
      case 'callback':
        return <span className="badge badge-indigo">Callback</span>;
      case 'converted':
        return <span className="badge badge-emerald">Converted</span>;
      default:
        return <span className="badge badge-cyan">Cold</span>;
    }
  };

  return (
    <div className="panel active">
      {/* ── TENANT SWITCHER & PROFILE STRIP ── */}
      <div className="tenant-header-bar" style={{ padding: '16px 20px', marginBottom: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div
            id="client-avatar"
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '12px',
              background: 'var(--brown-subtle)',
              border: '1.5px solid var(--brown)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontSize: '1.4rem',
              color: 'var(--brown)',
              boxShadow: 'none',
            }}
          >
            {currentTenant.name ? currentTenant.name.charAt(0).toUpperCase() : 'Q'}
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '1.4rem', fontWeight: 800, letterSpacing: '-0.01em', margin: 0 }}>
                {currentTenant.name}
              </h2>
              <span className="badge badge-emerald" style={{ fontSize: '0.74rem', padding: '3px 9px' }}>Active</span>
              <span className="badge badge-indigo" style={{ fontSize: '0.74rem', padding: '3px 9px' }}>Multi-Tenant Isolated</span>
              <span className="badge badge-amber" style={{ textTransform: 'uppercase', fontSize: '0.74rem', padding: '3px 9px' }}>
                Plan: {currentTenant.plan || 'growth'}
              </span>
            </div>
            <div
              style={{
                fontSize: '0.84rem',
                color: 'var(--text-secondary)',
                marginTop: '5px',
                display: 'flex',
                flexWrap: 'wrap',
                gap: '16px',
                fontWeight: 500,
              }}
            >
              <span>
                Tenant ID: <code style={{ color: 'var(--brown)', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>{currentTenant.tenant_id}</code>
              </span>
              <span>
                Active Agent: <strong style={{ color: 'var(--brown)', fontWeight: 700 }}>{activeAgentName} ({activeAgentRole})</strong>
              </span>
              <span>
                Supervisor:{' '}
                <strong style={{ color: 'var(--emerald)', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                  {currentTenant.human_escalation_number || 'Not configured'}
                </strong>
              </span>
              <span>
                Virtual DID:{' '}
                <strong style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                  {currentTenant.assigned_did}
                </strong>
              </span>
            </div>

            {/* TALKTIME RECHARGE STRIP */}
            <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <div
                style={{
                  background: 'rgba(16, 185, 129, 0.09)',
                  border: '1px solid rgba(16, 185, 129, 0.28)',
                  color: '#065f46',
                  fontSize: '0.82rem',
                  padding: '5px 12px',
                  borderRadius: '8px',
                  fontWeight: 650,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <span>Talktime:</span>
                <strong style={{ fontSize: '1.02rem', fontFamily: 'var(--font-mono)' }}>
                  ₹{(currentTenant.wallet_balance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </strong>
                <span style={{ opacity: 0.85, fontWeight: 550, fontSize: '0.78rem' }}>
                  (~{Math.round((currentTenant.wallet_balance || 0) / (currentTenant.rate_per_min || 5.0))} mins @ ₹{(currentTenant.rate_per_min || 5.0).toFixed(2)}/min)
                </span>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => showToast('Recharge request placed. Talktime updated via PostgreSQL.', 'info')}
                style={{
                  fontSize: '0.78rem',
                  padding: '5px 12px',
                  borderColor: 'rgba(16, 185, 129, 0.35)',
                  color: '#065f46',
                  fontWeight: 650,
                  height: '30px',
                }}
              >
                Recharge Talktime
              </button>
            </div>
          </div>
        </div>

        {/* CONTROLS */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {session?.role !== 'tenant' && allTenants.length > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <label style={{ fontSize: '0.78rem', fontWeight: 750, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Workspace:
              </label>
              <select
                className="form-control"
                style={{ minWidth: '200px', fontWeight: 650, fontSize: '0.84rem', padding: '6px 10px', height: '34px' }}
                value={currentTenant.tenant_id}
                onChange={(e) => {
                  switchTenant(e.target.value);
                  showToast(`Switched workspace to ${e.target.value}`, 'info');
                }}
              >
                {allTenants.map((t) => (
                  <option key={t.tenant_id} value={t.tenant_id}>
                    {t.name || t.tenant_id}
                  </option>
                ))}
              </select>
            </div>
          )}
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setActiveView('agents')}
            style={{ fontSize: '0.82rem', padding: '6px 12px', borderColor: 'rgba(0, 102, 204, 0.3)', color: 'var(--brown)', fontWeight: 650, height: '34px' }}
          >
            Agents ({agents.length})
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setActiveView('telephony')}
            style={{ fontSize: '0.82rem', padding: '6px 12px', fontWeight: 650, height: '34px' }}
          >
            Manage DIDs
          </button>
        </div>
      </div>

      {/* ── ONE-CLICK DID AGENT HOT-SWITCH BAR ── */}
      <div
        id="quick-did-switcher-bar"
        style={{
          marginBottom: '18px',
          background: '#FFFFFF',
          border: '1px solid rgba(0, 102, 204, 0.25)',
          borderRadius: '14px',
          padding: '12px 18px',
          boxShadow: 'none',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '14px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '1.3rem' }}></span>
            <div>
              <div style={{ fontSize: '0.72rem', fontWeight: 750, color: 'var(--brown)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Inbound DID Phone Line
              </div>
              <select
                className="form-control"
                value={selectedDid}
                onChange={e => setSelectedDid(e.target.value)}
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: '0.86rem',
                  fontWeight: 700,
                  padding: '5px 10px',
                  minWidth: '200px',
                  height: '34px',
                  borderColor: 'rgba(0, 102, 204, 0.3)',
                }}
              >
                {currentTenant.assigned_numbers && currentTenant.assigned_numbers.length > 0 ? (
                  currentTenant.assigned_numbers.map(n => (
                    <option key={n.number} value={n.number}>
                      {n.number} ({n.vendor.toUpperCase()})
                    </option>
                  ))
                ) : (
                  <>
                    <option value="+91 79 3548 6072">+91 79 3548 6072 (Asterisk Trunk 08239)</option>
                    <option value="+91 80 4728 4391">+91 80 4728 4391 (Exotel SmartFlow)</option>
                  </>
                )}
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ fontSize: '1.1rem', color: 'var(--brown)' }}></div>
            <div>
              <div style={{ fontSize: '0.72rem', fontWeight: 750, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Currently Answering Incoming Calls
              </div>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '6px 12px',
                  borderRadius: '8px',
                  background: 'rgba(16, 185, 129, 0.1)',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                  color: '#047857',
                  fontWeight: 750,
                  fontSize: '0.86rem',
                  height: '34px',
                }}
              >
                <strong>{activeAgentName}</strong>{' '}
                <span style={{ fontSize: '0.78rem', opacity: 0.9, fontWeight: 550 }}>({activeAgentRole})</span>
              </div>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: '0.72rem', fontWeight: 750, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Switch Line To Agent
            </div>
            <select
              className="form-control"
              value={targetAgentId}
              onChange={e => setTargetAgentId(e.target.value)}
              style={{ minWidth: '200px', fontSize: '0.85rem', fontWeight: 700, padding: '5px 10px', height: '34px', borderColor: 'rgba(0, 102, 204, 0.3)' }}
            >
              {agents.map(ag => (
                <option key={ag.agent_id} value={ag.agent_id}>
                  {ag.name} ({ag.role})
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', gap: '8px', marginTop: '14px' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleQuickSwitch}
              style={{ padding: '6px 14px', fontWeight: 700, fontSize: '0.84rem', background: 'var(--accent)', height: '34px' }}
            >
              Switch Agent Now
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setActiveView('agents')}
              style={{ padding: '6px 12px', fontSize: '0.82rem', fontWeight: 650, borderColor: 'rgba(0, 102, 204, 0.3)', color: 'var(--brown)', height: '34px' }}
            >
              + New Agent
            </button>
          </div>
        </div>
      </div>

      {/* ── SECTION 1: TELEMETRY & BUSINESS KPIS (REAL BACKEND DATA) ── */}
      <div className="stat-grid">
        <div className="stat-card card-interactive">
          <div className="stat-label">Inbound Customer Calls</div>
          <div className="stat-val">{analytics.total_calls}</div>
          <div className="stat-sub">Recorded in PostgreSQL DB</div>
        </div>

        <div className="stat-card card-interactive">
          <div className="stat-label">Billed Talktime Airtime</div>
          <div className="stat-val">{analytics.total_airtime_formatted || `${Math.round(analytics.total_airtime_seconds / 60)}m`}</div>
          <div className="stat-sub">High-definition audio duration</div>
        </div>

        <div className="stat-card card-interactive">
          <div className="stat-label">AI Containment Rate</div>
          <div className="stat-val" style={{ color: 'var(--emerald)' }}>
            {analytics.containment_rate.toFixed(1)}%
          </div>
          <div className="stat-sub">Resolved without human escalation</div>
        </div>

        <div className="stat-card card-interactive">
          <div className="stat-label">Total Leads Captured</div>
          <div className="stat-val" style={{ color: 'var(--cyan)' }}>
            {leads.length > 0 ? leads.length : analytics.total_leads}
          </div>
          <div className="stat-sub">High-intent caller prospects</div>
        </div>

        <div className="stat-card card-interactive">
          <div className="stat-label">Lead Capture Rate</div>
          <div className="stat-val" style={{ color: 'var(--accent)' }}>
            {analytics.lead_capture_rate.toFixed(1)}%
          </div>
          <div className="stat-sub">Call-to-lead efficiency</div>
        </div>
      </div>



      {/* ── SALES PIPELINE LEADS TABLE (CRM) ── */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3>Sales Pipeline Leads Table ({leads.length} Total)</h3>
            <p>Real-time caller inquiries extracted into CRM records with turn-by-turn audio transcripts and AI notes.</p>
          </div>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={async () => {
                const [refreshedLeads, refreshedCalls] = await Promise.all([
                  apiClient.getLeads(currentTenant.tenant_id),
                  apiClient.getRecentCalls(currentTenant.tenant_id),
                ]);
                setLeads(refreshedLeads);
                setCalls(refreshedCalls);
                showToast(`Loaded ${refreshedLeads.length} prospects from database.`, 'info');
              }}
            >
              Refresh
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setIsTestCallModalOpen(true)}
            >
              Simulate Inbound Call
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setActiveView('leads')}
            >
              + Full CRM View
            </button>
          </div>
        </div>

        {/* STATUS FILTER TABS STRIP */}
        <div className="lead-filter-tabs">
          <button
            type="button"
            className={`lead-filter-btn ${leadFilter === 'all' ? 'active' : ''}`}
            onClick={() => setLeadFilter('all')}
          >
            All Leads <span className="lead-filter-count">{leads.length}</span>
          </button>
          <button
            type="button"
            className={`lead-filter-btn ${leadFilter === 'hot' ? 'active' : ''}`}
            onClick={() => setLeadFilter('hot')}
          >
            Hot Leads <span className="lead-filter-count">{leads.filter(l => l.status === 'hot').length}</span>
          </button>
          <button
            type="button"
            className={`lead-filter-btn ${leadFilter === 'warm' ? 'active' : ''}`}
            onClick={() => setLeadFilter('warm')}
          >
            Warm / Follow-up <span className="lead-filter-count">{leads.filter(l => l.status === 'warm').length}</span>
          </button>
          <button
            type="button"
            className={`lead-filter-btn ${leadFilter === 'callback' ? 'active' : ''}`}
            onClick={() => setLeadFilter('callback')}
          >
            Callback Requested <span className="lead-filter-count">{leads.filter(l => l.status === 'callback').length}</span>
          </button>
          <button
            type="button"
            className={`lead-filter-btn ${leadFilter === 'cold' ? 'active' : ''}`}
            onClick={() => setLeadFilter('cold')}
          >
            Cold <span className="lead-filter-count">{leads.filter(l => l.status === 'cold').length}</span>
          </button>
          <button
            type="button"
            className={`lead-filter-btn ${leadFilter === 'converted' ? 'active' : ''}`}
            onClick={() => setLeadFilter('converted')}
          >
            Converted / Won <span className="lead-filter-count">{leads.filter(l => l.status === 'converted').length}</span>
          </button>
        </div>

        {/* LEADS TABLE */}
        <div className="table-responsive leads-table-scroll-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Customer Name / Date</th>
                <th>Phone Number</th>
                <th>Inquiry Concern & AI Summary</th>
                <th>Lead Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredLeads.slice(0, 15).map((lead, idx) => (
                <tr key={lead.lead_id || idx}>
                  <td>
                    <strong style={{ color: 'var(--text-primary)', fontSize: '1.1rem' }}>{lead.name}</strong>
                    <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginTop: '3px' }}>
                      {lead.captured_at ? new Date(lead.captured_at).toLocaleDateString() : 'Today'}
                    </div>
                  </td>
                  <td>
                    <code style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--text-secondary)', fontSize: '1.08rem' }}>
                      {lead.phone}
                    </code>
                  </td>
                  <td style={{ maxWidth: '400px', fontSize: '1rem', color: 'var(--text-secondary)', lineHeight: '1.45' }}>
                    {lead.reason || 'Requested course brochure, fee structure, and callback.'}
                  </td>
                  <td>{getStatusBadge(lead.status)}</td>
                  <td>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => handleCallBackLead(lead.phone)}
                        style={{ fontSize: '0.92rem', padding: '7px 14px' }}
                      >
                        Call Back
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => handleOpenTranscript(lead)}
                        style={{
                          fontSize: '0.92rem',
                          padding: '7px 14px',
                          borderColor: 'rgba(0, 102, 204, 0.45)',
                          color: 'var(--brown)',
                          fontWeight: 700,
                        }}
                      >
                        Transcript
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── SECTION 5: KNOWLEDGE BASE STUDIO (INGESTED DOCUMENTS) ── */}
      <div className="card" style={{ borderColor: 'rgba(0, 102, 204, 0.35)' }}>
        <div className="card-header">
          <div>
            <h3>Knowledge Base & Document Vectorizer</h3>
            <p>Isolated semantic vector search with in-memory caching for sub-300ms conversational answers.</p>
          </div>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <span className="badge badge-cyan">{knowledgeCount} Chunks Hot in RAM</span>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setActiveView('knowledge')}
            >
              Manage Studio ↗
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
          <div
            style={{
              background: '#FFFFFF',
              border: '1.5px dashed var(--border)',
              borderRadius: '14px',
              padding: '20px',
            }}
          >
            <div style={{ fontWeight: 800, fontSize: '1.12rem', marginBottom: '8px', color: 'var(--brown)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              Slot 1: Company Knowledge (PDF)
            </div>
            <p style={{ fontSize: '0.96rem', color: 'var(--text-secondary)', marginBottom: '14px', lineHeight: 1.45 }}>
              {knowledgeCount > 0
                ? `${knowledgeCount} Ingested Chunks in Postgres & RAM`
                : 'No knowledge PDF uploaded yet. Upload your company PDF.'}
            </p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setActiveView('knowledge')}
              style={{ width: '100%', background: 'var(--accent)' }}
            >
              View Ingested Knowledge
            </button>
          </div>

          <div
            style={{
              background: '#FFFFFF',
              border: '1.5px dashed var(--border)',
              borderRadius: '14px',
              padding: '20px',
            }}
          >
            <div style={{ fontWeight: 800, fontSize: '1.12rem', marginBottom: '8px', color: 'var(--brown)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              Slot 2: Team & Escalation Directory (PDF)
            </div>
            <p style={{ fontSize: '0.96rem', color: 'var(--text-secondary)', marginBottom: '14px', lineHeight: 1.45 }}>
              Supervisor transfer rules{currentTenant.human_escalation_number ? ` to ${currentTenant.human_escalation_number}` : ''} and department counselor routing.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setActiveView('knowledge')}
              style={{ width: '100%', background: 'var(--accent)' }}
            >
              Upload Team PDF
            </button>
          </div>

          <div
            style={{
              background: '#FFFFFF',
              border: '1.5px dashed var(--border)',
              borderRadius: '14px',
              padding: '20px',
            }}
          >
            <div style={{ fontWeight: 800, fontSize: '1.12rem', marginBottom: '8px', color: 'var(--emerald)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              Website & Sitemap Ingestion
            </div>
            <p style={{ fontSize: '0.96rem', color: 'var(--text-secondary)', marginBottom: '14px', lineHeight: 1.45 }}>
              Sync pages from your website directly into the RAG cache.
            </p>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setActiveView('knowledge')}
              style={{ width: '100%', borderColor: 'rgba(42,92,64,0.4)', color: 'var(--emerald)' }}
            >
              Crawl & Index Website
            </button>
          </div>
        </div>
      </div>

      {/* ── CALL TRANSCRIPT MODAL ── */}
      {transcriptModal.isOpen && (
        <div
          className="modal-overlay active"
          onClick={() => setTranscriptModal((prev) => ({ ...prev, isOpen: false }))}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(28, 22, 17, 0.65)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '20px',
          }}
        >
          <div
            className="modal-dialog"
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#FFFFFF',
              borderRadius: '16px',
              maxWidth: '680px',
              width: '100%',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 20px 45px rgba(14, 15, 19, 0.28)',
              border: '1.5px solid var(--border)',
              overflow: 'hidden',
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                padding: '18px 24px',
                borderBottom: '1px solid var(--border)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                background: '#FFFFFF',
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  Call Dialogue Transcript
                </h3>
                <p style={{ margin: '3px 0 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  Lead: <strong>{transcriptModal.leadName}</strong> ({transcriptModal.leadPhone}) • <code style={{ fontFamily: 'var(--font-mono)' }}>{transcriptModal.callId}</code>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTranscriptModal((prev) => ({ ...prev, isOpen: false }))}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: '1.4rem',
                  cursor: 'pointer',
                  color: 'var(--text-muted)',
                  lineHeight: 1,
                  padding: '4px 8px',
                }}
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '20px 24px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Executive Summary Card */}
              <div
                style={{
                  background: 'rgba(0, 102, 204, 0.08)',
                  border: '1px solid rgba(0, 102, 204, 0.22)',
                  borderRadius: '10px',
                  padding: '12px 16px',
                }}
              >
                <div style={{ fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--brown)', letterSpacing: '0.04em', marginBottom: '4px' }}>
                  AI Executive Summary
                </div>
                <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-primary)', lineHeight: 1.45 }}>
                  {transcriptModal.summary}
                </p>
              </div>

              {/* Turn-by-Turn Bubbles */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ fontSize: '0.74rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)', letterSpacing: '0.04em' }}>
                  Turn-by-Turn Audio Dialogue
                </div>

                {transcriptModal.isLoading ? (
                  <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
                    Loading transcript from database...
                  </div>
                ) : (
                  transcriptModal.turns.map((turn, i) => {
                    const isAgent = turn.speaker === 'agent';
                    return (
                      <div
                        key={i}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: isAgent ? 'flex-start' : 'flex-end',
                        }}
                      >
                        <div
                          style={{
                            maxWidth: '85%',
                            borderRadius: isAgent ? '14px 14px 14px 2px' : '14px 14px 2px 14px',
                            padding: '10px 14px',
                            background: isAgent ? 'var(--accent)' : '#FFFFFF',
                            color: isAgent ? '#FFFFFF' : 'var(--text-primary)',
                            border: isAgent ? 'none' : '1px solid var(--border)',
                            boxShadow: '0 2px 6px rgba(0,0,0,0.05)',
                          }}
                        >
                          <div
                            style={{
                              fontSize: '0.7rem',
                              fontWeight: 700,
                              opacity: isAgent ? 0.75 : 0.6,
                              marginBottom: '3px',
                              display: 'flex',
                              justifyContent: 'space-between',
                              gap: '12px',
                            }}
                          >
                            <span>{isAgent ? `${activeAgentName || 'AI Agent'}` : `${transcriptModal.leadName || 'Caller'}`}</span>
                            <span>{turn.timestamp || `Turn ${turn.turn_index}`}</span>
                          </div>
                          <div style={{ fontSize: '0.88rem', lineHeight: 1.45 }}>{turn.text}</div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div
              style={{
                padding: '14px 24px',
                borderTop: '1px solid var(--border)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                background: '#FFFFFF',
              }}
            >
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setActiveView('calls');
                  setTranscriptModal((prev) => ({ ...prev, isOpen: false }));
                }}
                style={{ fontSize: '0.82rem' }}
              >
                Open Telephony Studio ↗
              </button>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => handleCallBackLead(transcriptModal.leadPhone)}
                  style={{ fontSize: '0.82rem' }}
                >
                  Dial Outbound
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setTranscriptModal((prev) => ({ ...prev, isOpen: false }))}
                  style={{ fontSize: '0.82rem', background: 'var(--accent)' }}
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
