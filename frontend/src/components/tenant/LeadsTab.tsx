import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';
import type { Lead } from '../../types';

export const LeadsTab: React.FC = () => {
  const { currentTenant, showToast } = useApp();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newLead, setNewLead] = useState({ name: '', phone: '', reason: '', status: 'hot' as const });
  const [isLoading, setIsLoading] = useState(false);

  const loadLeads = async () => {
    setIsLoading(true);
    const data = await apiClient.getLeads(currentTenant.tenant_id);
    setLeads(data);
    setIsLoading(false);
  };

  useEffect(() => {
    loadLeads();
  }, [currentTenant.tenant_id]);

  const filteredLeads = leads.filter((l) => {
    const matchesSearch =
      l.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      l.phone.includes(searchQuery) ||
      (l.reason && l.reason.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesStatus = statusFilter === 'all' || l.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const handleAddLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLead.name.trim() || !newLead.phone.trim()) return;

    const res = await apiClient.createLead({
      tenant_id: currentTenant.tenant_id,
      name: newLead.name.trim(),
      phone: newLead.phone.trim(),
      reason: newLead.reason.trim(),
      status: newLead.status,
    });

    if (!res.success) {
      showToast(res.message || 'Failed to save lead to database.', 'error');
      return;
    }

    const created: Lead = {
      lead_id: res.lead_id || `ld_${Date.now()}`,
      tenant_id: currentTenant.tenant_id,
      name: newLead.name.trim(),
      phone: newLead.phone.trim(),
      reason: newLead.reason.trim(),
      status: newLead.status,
      captured_at: new Date().toISOString(),
    };

    setLeads([created, ...leads]);
    setIsAddOpen(false);
    setNewLead({ name: '', phone: '', reason: '', status: 'hot' });
    showToast(`Lead ${created.name} saved to pipeline!`, 'success');
  };

  const handleCallLead = async (phone: string) => {
    showToast(`Dialing ${phone} via Asterisk SIP Trunk...`, 'info');
    const res = await apiClient.triggerOutboundCall(phone, currentTenant.tenant_id);
    if (res.success) {
      showToast(res.message || `Call dialed to ${phone}! Check Call Logs.`, 'success');
    } else {
      showToast(res.message || `Failed to dial call to ${phone}.`, 'error');
    }
  };

  const handleSendWhatsApp = async (phone: string) => {
    showToast(`Sending brochure to ${phone} via WhatsApp...`, 'info');
    const res = await apiClient.sendBrochure(currentTenant.tenant_id, phone, 'whatsapp');
    showToast(res.message, res.success ? 'success' : 'error');
  };

  const handleChangeStatus = async (leadId: string, newStatus: string) => {
    await apiClient.updateLeadStatus(leadId, newStatus);
    setLeads(prev => prev.map(l => l.lead_id === leadId ? { ...l, status: newStatus } : l));
    showToast(`Lead status updated to ${newStatus}.`, 'info');
  };

  const getStatusBadge = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'hot':
        return <span className="badge badge-rose">🔥 Hot Lead</span>;
      case 'warm':
        return <span className="badge badge-amber">⚡ Warm / Follow-up</span>;
      case 'callback':
        return <span className="badge badge-indigo">📞 Callback</span>;
      case 'converted':
        return <span className="badge badge-emerald">✅ Converted</span>;
      default:
        return <span className="badge badge-cyan">❄️ Cold</span>;
    }
  };

  return (
    <div className="panel active">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>🎯</span> Leads CRM Pipeline & Prospects Ledger ({leads.length})
          </h2>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Real-time caller inquiries from PostgreSQL, automated intent extraction, qualification scores, and WhatsApp brochure dispatch.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <span className="badge badge-emerald">{leads.length} Total Prospects</span>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={loadLeads}
          >
            Refresh 🔄
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setIsAddOpen(true)}
          >
            + Add New Lead 📝
          </button>
        </div>
      </div>

      <div className="card">
        {/* Controls row */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '14px', flexWrap: 'wrap', marginBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: '240px' }}>
            <input
              type="text"
              placeholder="Search by caller name, phone number, or intent..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-control"
              style={{ width: '100%', maxWidth: '420px' }}
            />
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            Showing {filteredLeads.length} of {leads.length} leads
          </div>
        </div>

        {/* STATUS FILTER TABS */}
        <div className="lead-filter-tabs">
          <button
            type="button"
            className={`lead-filter-btn ${statusFilter === 'all' ? 'active' : ''}`}
            onClick={() => setStatusFilter('all')}
          >
            All Leads <span className="lead-filter-count">{leads.length}</span>
          </button>
          <button
            type="button"
            className={`lead-filter-btn ${statusFilter === 'hot' ? 'active' : ''}`}
            onClick={() => setStatusFilter('hot')}
          >
            🔥 Hot Leads <span className="lead-filter-count">{leads.filter(l => l.status === 'hot').length}</span>
          </button>
          <button
            type="button"
            className={`lead-filter-btn ${statusFilter === 'warm' ? 'active' : ''}`}
            onClick={() => setStatusFilter('warm')}
          >
            ⚡ Warm / Follow-up <span className="lead-filter-count">{leads.filter(l => l.status === 'warm').length}</span>
          </button>
          <button
            type="button"
            className={`lead-filter-btn ${statusFilter === 'callback' ? 'active' : ''}`}
            onClick={() => setStatusFilter('callback')}
          >
            📞 Callback Requested <span className="lead-filter-count">{leads.filter(l => l.status === 'callback').length}</span>
          </button>
          <button
            type="button"
            className={`lead-filter-btn ${statusFilter === 'cold' ? 'active' : ''}`}
            onClick={() => setStatusFilter('cold')}
          >
            ❄️ Cold <span className="lead-filter-count">{leads.filter(l => l.status === 'cold').length}</span>
          </button>
          <button
            type="button"
            className={`lead-filter-btn ${statusFilter === 'converted' ? 'active' : ''}`}
            onClick={() => setStatusFilter('converted')}
          >
            ✅ Converted / Won <span className="lead-filter-count">{leads.filter(l => l.status === 'converted').length}</span>
          </button>
        </div>

        {/* Data table */}
        <div className="table-responsive leads-table-scroll-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Customer Name / Date</th>
                <th>Phone Number</th>
                <th>Inquiry Concern & Summary</th>
                <th>Lead Status</th>
                <th>Confidence</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                    Loading leads from database... ⏳
                  </td>
                </tr>
              ) : filteredLeads.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                    No leads found matching your criteria.
                  </td>
                </tr>
              ) : (
                filteredLeads.map((lead) => (
                  <tr key={lead.lead_id}>
                    <td>
                      <strong style={{ color: 'var(--text-primary)', fontSize: '0.96rem' }}>{lead.name}</strong>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                        {lead.captured_at ? new Date(lead.captured_at).toLocaleDateString() : 'Today'}
                      </div>
                    </td>
                    <td>
                      <code style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
                        {lead.phone}
                      </code>
                    </td>
                    <td style={{ maxWidth: '360px', fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: '1.4' }}>
                      {lead.reason || 'Inquired about course catalog, fees, and internship details.'}
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <div>{getStatusBadge(lead.status)}</div>
                        <select
                          value={lead.status}
                          onChange={(e) => handleChangeStatus(lead.lead_id, e.target.value)}
                          style={{
                            padding: '3px 6px',
                            borderRadius: '6px',
                            border: '1px solid var(--border)',
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            background: '#FFFFFF',
                            cursor: 'pointer',
                          }}
                        >
                          <option value="hot">Set Hot</option>
                          <option value="warm">Set Warm</option>
                          <option value="callback">Set Callback</option>
                          <option value="cold">Set Cold</option>
                          <option value="converted">Set Converted</option>
                        </select>
                      </div>
                    </td>
                    <td>
                      <span className="badge badge-emerald" style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem' }}>
                        94%
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => handleCallLead(lead.phone)}
                          style={{ fontSize: '0.74rem', padding: '4px 10px' }}
                        >
                          📞 Call
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => handleSendWhatsApp(lead.phone)}
                          style={{ fontSize: '0.74rem', padding: '4px 10px', borderColor: 'rgba(37,211,102,0.4)', color: '#047857' }}
                        >
                          💬 WhatsApp
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Lead Modal */}
      {isAddOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsAddOpen(false);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(35, 25, 15, 0.45)',
            backdropFilter: 'blur(4px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div className="card" style={{ maxWidth: '480px', width: '100%', padding: '24px', boxShadow: 'var(--shadow-lg)' }}>
            <div className="card-header" style={{ marginBottom: '16px', paddingBottom: '12px' }}>
              <h3 style={{ margin: 0 }}>+ Add New Prospect Lead</h3>
              <button
                type="button"
                onClick={() => setIsAddOpen(false)}
                style={{ background: 'transparent', border: 'none', fontSize: '1.2rem', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddLead} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, marginBottom: '6px' }}>
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Vikram Malhotra"
                  value={newLead.name}
                  onChange={(e) => setNewLead({ ...newLead, name: e.target.value })}
                  className="form-control"
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, marginBottom: '6px' }}>
                  Phone Number
                </label>
                <input
                  type="tel"
                  required
                  placeholder="+91 98765 43210"
                  value={newLead.phone}
                  onChange={(e) => setNewLead({ ...newLead, phone: e.target.value })}
                  className="form-control"
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, marginBottom: '6px' }}>
                  Inquiry / Course Interest
                </label>
                <input
                  type="text"
                  placeholder="e.g. Inquired about Data Science Masters fee"
                  value={newLead.reason}
                  onChange={(e) => setNewLead({ ...newLead, reason: e.target.value })}
                  className="form-control"
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, marginBottom: '6px' }}>
                  Priority Status
                </label>
                <select
                  value={newLead.status}
                  onChange={(e) => setNewLead({ ...newLead, status: e.target.value as any })}
                  className="form-control"
                >
                  <option value="hot">🔥 Hot Lead (Immediate follow-up)</option>
                  <option value="warm">⚡ Warm Lead (Interested)</option>
                  <option value="callback">📞 Callback Requested</option>
                  <option value="cold">❄️ Cold (General inquiry)</option>
                </select>
              </div>

              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '10px' }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setIsAddOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                >
                  Save Lead
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
