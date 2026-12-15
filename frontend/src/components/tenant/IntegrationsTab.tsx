import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '../../context/AppContext';
import { getSession } from '../../services/api';
import { CrmConnectors } from './CrmConnectors';

interface EntitlementCatalog {
  features: Record<string, { label: string; desc: string }>;
  limits: Record<string, { label: string; desc: string }>;
}

interface EntitlementsData {
  tenant_id: string;
  plan: string;
  plan_label: string;
  limits: Record<string, number | null>;
  usage: Record<string, number>;
  features: Record<string, boolean>;
  catalog: EntitlementCatalog;
}

interface CrmSettings {
  webhook_url: string;
  callback_url: string;
  call_window_start: string;
  call_window_end: string;
  max_attempts: number;
  retry_minutes: number;
  has_secret: boolean;
}

interface CrmRequestRow {
  lead_name?: string;
  phone: string;
  status: string;
  attempts: number;
  max_attempts: number;
  last_error?: string;
  result?: { summary?: string; crm_write_back?: string };
  created_at?: string;
}

interface FeatureRequestRow {
  label: string;
  requested_value?: string | null;
  status: string;
  created_at?: string;
}

interface PreviewLead {
  callable: boolean;
  phone?: string;
  name?: string;
  interest?: string;
  external_id?: string;
  notes?: string;
  opening_line?: string;
}

const DEFAULT_SAMPLE = `{
  "name": "Rahul Sharma",
  "phone": "9876543210",
  "email": "rahul@example.com",
  "course": "Salesforce Developer",
  "lead_id": "CRM-1042"
}`;

export const IntegrationsTab: React.FC = () => {
  const { currentTenant, session, showToast } = useApp();
  const tenantId = currentTenant.tenant_id;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ent, setEnt] = useState<EntitlementsData | null>(null);

  // CRM settings state
  const [crm, setCrm] = useState<CrmSettings | null>(null);
  const [cbUrl, setCbUrl] = useState('');
  const [winStart, setWinStart] = useState('09:00');
  const [winEnd, setWinEnd] = useState('21:00');
  const [maxAtt, setMaxAtt] = useState(3);
  const [retryMin, setRetryMin] = useState(30);
  const [cbStatus, setCbStatus] = useState('');
  const [newSecret, setNewSecret] = useState<{ webhook_url: string; secret: string } | null>(null);

  // Sample lead preview
  const [sampleJson, setSampleJson] = useState(DEFAULT_SAMPLE);
  const [previewLeads, setPreviewLeads] = useState<PreviewLead[] | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  // Tables
  const [crmRequests, setCrmRequests] = useState<CrmRequestRow[]>([]);
  const [myRequests, setMyRequests] = useState<FeatureRequestRow[]>([]);
  const [requestedKeys, setRequestedKeys] = useState<Record<string, boolean>>({});

  const apiFetch = useCallback(
    async <T = any>(path: string, opt: RequestInit = {}): Promise<T> => {
      const token = getSession()?.token || '';
      const sep = path.includes('?') ? '&' : '?';
      const q = tenantId && session?.role !== 'tenant' ? `${sep}tenant_id=${encodeURIComponent(tenantId)}` : '';
      const res = await fetch(`${path}${q}`, {
        ...opt,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...(opt.headers || {}),
        },
      });
      let body: any = null;
      try {
        body = await res.json();
      } catch {
        // ignore non-json
      }
      if (!res.ok) {
        const d = body?.detail;
        throw new Error(typeof d === 'string' ? d : d?.message || body?.message || `Request failed (${res.status})`);
      }
      return body as T;
    },
    [tenantId, session?.role]
  );

  const loadMyRequests = useCallback(async () => {
    try {
      const r = await apiFetch<{ requests: FeatureRequestRow[] }>('/api/v1/tenant/feature-requests');
      setMyRequests(r.requests || []);
    } catch {
      // non-fatal
    }
  }, [apiFetch]);

  const loadCrm = useCallback(async () => {
    const s = await apiFetch<CrmSettings>('/api/v1/crm/settings');
    setCrm(s);
    setCbUrl(s.callback_url || '');
    setWinStart(s.call_window_start || '09:00');
    setWinEnd(s.call_window_end || '21:00');
    setMaxAtt(s.max_attempts || 3);
    setRetryMin(s.retry_minutes || 30);
    try {
      const reqs = await apiFetch<{ requests: CrmRequestRow[] }>('/api/v1/crm/requests?limit=15');
      setCrmRequests(reqs.requests || []);
    } catch {
      // non-fatal
    }
  }, [apiFetch]);

  const loadAll = useCallback(async () => {
    if (!tenantId) return;
    setLoading(true);
    setError(null);
    setNewSecret(null);
    try {
      const e = await apiFetch<EntitlementsData>('/api/v1/tenant/entitlements');
      setEnt(e);
      if (e.features.crm_webhook) {
        await loadCrm();
      } else {
        setCrm(null);
      }
      await loadMyRequests();
    } catch (err: any) {
      setError(err?.message || 'Failed to load plan & integrations.');
    } finally {
      setLoading(false);
    }
  }, [tenantId, apiFetch, loadCrm, loadMyRequests]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast('Copied to clipboard', 'success');
    } catch {
      showToast('Could not copy automatically', 'warning');
    }
  };

  const handleRequestFeature = async (key: string, isLimit = false) => {
    let value: string | null = null;
    if (isLimit) {
      value = window.prompt('How many do you need?');
      if (value === null) return;
    }
    const note = window.prompt('Anything the QwickCall team should know? (optional)') ?? '';
    try {
      const r = await apiFetch<{ duplicate?: boolean }>('/api/v1/tenant/feature-requests', {
        method: 'POST',
        body: JSON.stringify({ feature: key, requested_value: value, note }),
      });
      setRequestedKeys((prev) => ({ ...prev, [key]: true }));
      showToast(
        r.duplicate ? 'The QwickCall team already has your request' : 'Sent to the QwickCall team',
        'success'
      );
      await loadMyRequests();
    } catch (err: any) {
      showToast(err?.message || 'Failed to submit request', 'error');
    }
  };

  const handleRotateSecret = async () => {
    if (
      crm?.has_secret &&
      !window.confirm(
        "Generate a new webhook? The current one will stop working immediately, so you'll need to update your CRM."
      )
    ) {
      return;
    }
    try {
      const r = await apiFetch<{ webhook_url: string; secret: string }>('/api/v1/crm/settings/rotate-secret', {
        method: 'POST',
      });
      setNewSecret(r);
      setCrm((prev) => (prev ? { ...prev, has_secret: true, webhook_url: r.webhook_url.split('?')[0] } : prev));
      showToast('New webhook secret generated. Copy it now!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to generate webhook', 'error');
    }
  };

  const handleSaveCrm = async () => {
    setCbStatus('');
    try {
      await apiFetch('/api/v1/crm/settings', {
        method: 'PUT',
        body: JSON.stringify({
          callback_url: cbUrl.trim(),
          call_window_start: winStart,
          call_window_end: winEnd,
          max_attempts: Number(maxAtt),
          retry_minutes: Number(retryMin),
        }),
      });
      showToast('CRM settings saved', 'success');
    } catch (err: any) {
      setCbStatus(err?.message || 'Save failed');
    }
  };

  const handleTestCallback = async () => {
    setCbStatus('Sending…');
    try {
      const r = await apiFetch<{ delivery: string }>('/api/v1/crm/settings/test-callback', {
        method: 'POST',
      });
      setCbStatus(`Result: ${r.delivery}`);
    } catch (err: any) {
      setCbStatus(err?.message || 'Test failed');
    }
  };

  const handlePreviewSample = async () => {
    setPreviewError(null);
    setPreviewLeads(null);
    let payload: any;
    try {
      payload = JSON.parse(sampleJson);
    } catch {
      setPreviewError("That isn't valid JSON.");
      return;
    }
    try {
      const r = await apiFetch<{ leads: PreviewLead[] }>('/api/v1/crm/preview', {
        method: 'POST',
        body: JSON.stringify({ payload }),
      });
      setPreviewLeads(r.leads || []);
    } catch (err: any) {
      setPreviewError(err?.message || 'Preview failed');
    }
  };

  if (loading) {
    return (
      <div className="card" style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
        Loading plan &amp; integrations…
      </div>
    );
  }

  if (error || !ent) {
    return (
      <div className="card" style={{ padding: '24px' }}>
        <h3 style={{ marginBottom: '8px' }}>Could not load Integrations &amp; Plan</h3>
        <p style={{ color: 'var(--rose)', fontSize: '0.9rem', marginBottom: '12px' }}>{error || 'Unknown error'}</p>
        <button type="button" className="btn btn-primary btn-sm" onClick={loadAll}>
          Retry
        </button>
      </div>
    );
  }

  const fmtLimit = (v: number | null | undefined) => (v === null || v === undefined ? 'Unlimited' : v);
  const statusBadge = (st: string) => {
    if (st === 'completed' || st === 'approved') return 'badge-emerald';
    if (st === 'queued' || st === 'dialing' || st === 'in_progress' || st === 'pending') return 'badge-amber';
    return 'badge-rose';
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '1180px' }}>
      {/* 1. YOUR PLAN */}
      <section className="card" style={{ padding: '22px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
            marginBottom: '16px',
          }}
        >
          <div>
            <h2 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0 }}>Your plan</h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', margin: '4px 0 0' }}>
              What&apos;s included and how much you&apos;ve used for <strong>{ent.tenant_id}</strong>.
            </p>
          </div>
          <span
            className="badge"
            style={{
              background: 'var(--accent)',
              color: '#fff',
              padding: '6px 14px',
              fontSize: '0.8rem',
              fontWeight: 700,
              borderRadius: '999px',
            }}
          >
            {ent.plan_label} plan
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: '12px',
          }}
        >
          {Object.entries(ent.catalog.limits).map(([k, meta]) => {
            const lim = ent.limits[k];
            const used = ent.usage[k] ?? 0;
            const pct = lim ? Math.min(100, Math.round((used / lim) * 100)) : 0;
            const atLimit = lim !== null && lim !== undefined && used >= lim;
            return (
              <div
                key={k}
                style={{
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border)',
                  borderRadius: '12px',
                  padding: '14px',
                }}
              >
                <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>{meta.label}</div>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
                  {used}{' '}
                  <span style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-muted)' }}>
                    / {fmtLimit(lim)}
                  </span>
                </div>
                {lim ? (
                  <div
                    style={{
                      height: '6px',
                      background: 'var(--bg-surface-subtle)',
                      borderRadius: '9px',
                      marginTop: '8px',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        height: '100%',
                        width: `${pct}%`,
                        background: pct >= 100 ? 'var(--rose)' : 'var(--brown)',
                        borderRadius: '9px',
                      }}
                    />
                  </div>
                ) : null}
                {atLimit && (
                  <div style={{ marginTop: '10px' }}>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={!!requestedKeys[k]}
                      onClick={() => handleRequestFeature(k, true)}
                    >
                      {requestedKeys[k] ? 'Request sent' : 'Request more'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. CRM WEBHOOK */}
      <section className="card" style={{ padding: '22px' }}>
        <h2 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0 }}>CRM integrations</h2>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', margin: '4px 0 0' }}>
          Connect Zoho, LeadSquared, Freshsales, HubSpot, Pipedrive, Bitrix24, Salesforce and more. Our AI calls each new
          lead and puts the result back in your CRM.
        </p>

        {!ent.features.crm_webhook ? (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
              flexWrap: 'wrap',
              background: 'var(--bg-card)',
              border: '1px dashed var(--border-accent)',
              borderRadius: '12px',
              padding: '16px',
              marginTop: '16px',
            }}
          >
            <div>
              <strong>Not enabled for your account</strong>
              <div style={{ fontSize: '0.83rem', color: 'var(--text-muted)' }}>
                Contact the QwickCall team for this feature.
              </div>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!!requestedKeys.crm_webhook}
              onClick={() => handleRequestFeature('crm_webhook')}
            >
              {requestedKeys.crm_webhook ? 'Request sent' : 'Contact QwickCall team'}
            </button>
          </div>
        ) : (
          crm && (
            <div style={{ marginTop: '18px' }}>
              <CrmConnectors
                apiFetch={apiFetch}
                revealedUrl={newSecret?.webhook_url}
                hasSecret={crm.has_secret}
                onGenerate={handleRotateSecret}
                onCopy={handleCopy}
                showToast={showToast}
              />

              <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '28px 0 8px' }}>1. Your webhook</h3>

              {newSecret ? (
                <div>
                  <div
                    style={{
                      background: 'var(--amber-bg)',
                      color: 'var(--amber)',
                      border: '1px solid rgba(148, 95, 24, 0.2)',
                      borderRadius: '10px',
                      padding: '12px 14px',
                      fontSize: '0.85rem',
                      marginBottom: '12px',
                    }}
                  >
                    <strong>Copy this now.</strong> The secret is shown only once. Paste the full URL into your
                    CRM&apos;s webhook or automation settings.
                  </div>
                  <label className="form-label">Webhook URL (paste into your CRM)</label>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '10px' }}>
                    <code
                      style={{
                        flex: 1,
                        padding: '10px 12px',
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border)',
                        borderRadius: '10px',
                        fontSize: '0.8rem',
                        wordBreak: 'break-all',
                      }}
                    >
                      {newSecret.webhook_url}
                    </code>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => handleCopy(newSecret.webhook_url)}
                    >
                      Copy
                    </button>
                  </div>
                  <label className="form-label">Secret (use it to verify results we send you)</label>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <code
                      style={{
                        flex: 1,
                        padding: '10px 12px',
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border)',
                        borderRadius: '10px',
                        fontSize: '0.8rem',
                        wordBreak: 'break-all',
                      }}
                    >
                      {newSecret.secret}
                    </code>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => handleCopy(newSecret.secret)}
                    >
                      Copy
                    </button>
                  </div>
                </div>
              ) : crm.has_secret ? (
                <div>
                  <label className="form-label">Webhook address</label>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <code
                      style={{
                        flex: 1,
                        padding: '10px 12px',
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border)',
                        borderRadius: '10px',
                        fontSize: '0.8rem',
                        wordBreak: 'break-all',
                      }}
                    >
                      {crm.webhook_url}
                    </code>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => handleCopy(crm.webhook_url)}
                    >
                      Copy
                    </button>
                  </div>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '6px' }}>
                    Your full URL also contains your secret token, which isn&apos;t shown again. Generate a new one if
                    you&apos;ve lost it (the old one stops working).
                  </p>
                </div>
              ) : (
                <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  You haven&apos;t generated a webhook yet.
                </p>
              )}

              <div style={{ marginTop: '12px' }}>
                <button type="button" className="btn btn-primary btn-sm" onClick={handleRotateSecret}>
                  {crm.has_secret ? 'Generate new webhook' : 'Generate webhook'}
                </button>
              </div>

              {/* 2. Where to send call results */}
              <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '24px 0 10px' }}>
                2. Where to send call results
              </h3>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                  gap: '12px',
                }}
              >
                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <label className="form-label" htmlFor="crmCbUrl">
                    Callback URL (your CRM or automation endpoint, https)
                  </label>
                  <input
                    id="crmCbUrl"
                    className="form-control"
                    value={cbUrl}
                    onChange={(e) => setCbUrl(e.target.value)}
                    placeholder="https://your-crm.example.com/qwickcall-results"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="crmWinStart">
                    Call from (local time)
                  </label>
                  <input
                    id="crmWinStart"
                    type="time"
                    className="form-control"
                    value={winStart}
                    onChange={(e) => setWinStart(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="crmWinEnd">
                    Call until
                  </label>
                  <input
                    id="crmWinEnd"
                    type="time"
                    className="form-control"
                    value={winEnd}
                    onChange={(e) => setWinEnd(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="crmMaxAtt">
                    Attempts if no answer
                  </label>
                  <select
                    id="crmMaxAtt"
                    className="form-control"
                    value={maxAtt}
                    onChange={(e) => setMaxAtt(Number(e.target.value))}
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="crmRetryMin">
                    Minutes between attempts
                  </label>
                  <input
                    id="crmRetryMin"
                    type="number"
                    min={5}
                    max={1440}
                    className="form-control"
                    value={retryMin}
                    onChange={(e) => setRetryMin(Number(e.target.value))}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', marginTop: '4px' }}>
                <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveCrm}>
                  Save settings
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={handleTestCallback}>
                  Send test result
                </button>
                {cbStatus && <span style={{ fontSize: '0.83rem', color: 'var(--text-muted)' }}>{cbStatus}</span>}
              </div>

              {/* 3. Check sample lead */}
              <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '24px 0 6px' }}>
                3. Check a sample lead (no call is placed)
              </h3>
              <p style={{ fontSize: '0.83rem', color: 'var(--text-muted)', marginBottom: '8px' }}>
                Paste a lead exactly as your CRM sends it. You&apos;ll see what we read and how the AI will open the
                call.
              </p>
              <textarea
                className="form-control"
                style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', minHeight: '130px' }}
                value={sampleJson}
                onChange={(e) => setSampleJson(e.target.value)}
              />
              <div style={{ marginTop: '10px' }}>
                <button type="button" className="btn btn-outline btn-sm" onClick={handlePreviewSample}>
                  Check sample
                </button>
              </div>
              {previewError && (
                <div
                  style={{
                    marginTop: '10px',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    background: 'var(--rose-bg)',
                    color: 'var(--rose)',
                    fontSize: '0.85rem',
                  }}
                >
                  {previewError}
                </div>
              )}
              {previewLeads &&
                previewLeads.map((l, idx) => (
                  <div
                    key={idx}
                    style={{
                      marginTop: '10px',
                      padding: '12px 14px',
                      borderRadius: '10px',
                      background: l.callable ? 'var(--emerald-bg)' : 'var(--rose-bg)',
                      color: l.callable ? 'var(--emerald)' : 'var(--rose)',
                      fontSize: '0.85rem',
                    }}
                  >
                    <strong>
                      {l.callable
                        ? `Ready to call ${l.phone}`
                        : "No valid phone number found. Check the phone field, or ask us to map your CRM's field name."}
                    </strong>
                    <div style={{ marginTop: '6px', color: 'var(--text-primary)' }}>
                      Name: {l.name || '—'} · Interest: {l.interest || '—'} · CRM ID: {l.external_id || '—'}
                      {l.notes ? ` · Notes: ${l.notes}` : ''}
                    </div>
                    {l.callable && l.opening_line && (
                      <div style={{ marginTop: '6px', color: 'var(--text-primary)' }}>
                        The AI will open with: <em>&ldquo;{l.opening_line}&rdquo;</em>
                      </div>
                    )}
                  </div>
                ))}

              {/* Recent CRM calls */}
              <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '24px 0 8px' }}>Recent CRM calls</h3>
              <div style={{ overflowX: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Lead</th>
                      <th>Status</th>
                      <th>Attempts</th>
                      <th>Result</th>
                      <th>Requested</th>
                    </tr>
                  </thead>
                  <tbody>
                    {crmRequests.length === 0 ? (
                      <tr>
                        <td colSpan={5} style={{ color: 'var(--text-muted)' }}>
                          No calls yet.
                        </td>
                      </tr>
                    ) : (
                      crmRequests.map((q, i) => (
                        <tr key={i}>
                          <td>
                            <strong>{q.lead_name || '—'}</strong>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{q.phone}</div>
                          </td>
                          <td>
                            <span className={`badge ${statusBadge(q.status)}`}>{q.status.replace('_', ' ')}</span>
                            {q.last_error && q.status !== 'completed' && (
                              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                                {q.last_error}
                              </div>
                            )}
                          </td>
                          <td>
                            {q.attempts}/{q.max_attempts}
                          </td>
                          <td style={{ fontSize: '0.82rem', color: 'var(--text-muted)', maxWidth: '380px' }}>
                            {q.result?.summary || ''}
                            {q.result?.crm_write_back && (
                              <div style={{ fontSize: '0.76rem', marginTop: '4px' }}>{q.result.crm_write_back}</div>
                            )}
                          </td>
                          <td style={{ fontSize: '0.8rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                            {(q.created_at || '').slice(0, 16).replace('T', ' ')}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <details style={{ marginTop: '20px' }}>
                <summary style={{ cursor: 'pointer', fontWeight: 700, fontSize: '0.85rem' }}>
                  For developers: request format and verifying results
                </summary>
                <pre
                  style={{
                    marginTop: '8px',
                    padding: '12px',
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border)',
                    borderRadius: '10px',
                    fontSize: '0.78rem',
                    overflowX: 'auto',
                  }}
                >
                  {`curl -X POST "${crm.webhook_url}?token=YOUR_SECRET" \\\n  -H "Content-Type: application/json" \\\n  -d '{"name":"Rahul Sharma","phone":"9876543210","course":"Salesforce Developer","lead_id":"CRM-1042"}'`}
                </pre>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '8px' }}>
                  Every result we send includes <code>X-QwickCall-Signature: sha256=…</code>, an HMAC-SHA256 of{' '}
                  <code>&quot;&lt;X-QwickCall-Timestamp&gt;.&lt;raw body&gt;&quot;</code> with your secret.
                </p>
                <pre
                  style={{
                    marginTop: '6px',
                    padding: '12px',
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border)',
                    borderRadius: '10px',
                    fontSize: '0.78rem',
                    overflowX: 'auto',
                  }}
                >
                  {`import hmac, hashlib
expected = "sha256=" + hmac.new(SECRET.encode(), f"{timestamp}.".encode() + raw_body, hashlib.sha256).hexdigest()
valid = hmac.compare_digest(expected, request.headers["X-QwickCall-Signature"])`}
                </pre>
              </details>
            </div>
          )
        )}
      </section>

      {/* 3. FEATURES */}
      <section className="card" style={{ padding: '22px' }}>
        <h2 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0 }}>Features</h2>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', margin: '4px 0 12px' }}>
          Need something that isn&apos;t enabled? Contact the QwickCall team from here and we&apos;ll review it.
        </p>
        <div>
          {Object.entries(ent.catalog.features).map(([k, f], idx) => {
            const on = !!ent.features[k];
            return (
              <div
                key={k}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '14px 0',
                  borderTop: idx === 0 ? 'none' : '1px solid var(--border)',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700 }}>{f.label}</div>
                  <div style={{ fontSize: '0.83rem', color: 'var(--text-muted)', marginTop: '2px' }}>{f.desc}</div>
                </div>
                {on ? (
                  <span className="badge badge-emerald">Included</span>
                ) : (
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: '6px' }}>
                      Contact the QwickCall team for this feature
                    </div>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={!!requestedKeys[k]}
                      onClick={() => handleRequestFeature(k)}
                    >
                      {requestedKeys[k] ? 'Request sent' : 'Contact QwickCall team'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. YOUR REQUESTS */}
      <section className="card" style={{ padding: '22px' }}>
        <h2 style={{ fontSize: '1.15rem', fontWeight: 800, margin: '0 0 10px' }}>Your requests</h2>
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Feature</th>
                <th>Status</th>
                <th>Sent</th>
              </tr>
            </thead>
            <tbody>
              {myRequests.length === 0 ? (
                <tr>
                  <td colSpan={3} style={{ color: 'var(--text-muted)' }}>
                    No requests yet.
                  </td>
                </tr>
              ) : (
                myRequests.map((q, i) => (
                  <tr key={i}>
                    <td>
                      {q.label}
                      {q.requested_value ? ` → ${q.requested_value}` : ''}
                    </td>
                    <td>
                      <span className={`badge ${statusBadge(q.status)}`}>{q.status}</span>
                    </td>
                    <td style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      {(q.created_at || '').slice(0, 10)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
