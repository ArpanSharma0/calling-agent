import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Inbox, RotateCcw, Search, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  entitlementsApi,
  type ClientEntitlements,
  type EntitlementClient,
  type FeatureAccess,
  type FeatureRequest,
  type PlanCatalog,
} from '../../services/api';

/** Limits draft: a number is a custom limit, null is "unlimited", a missing key means "use the plan's value". */
type Draft = { plan: string; limits: Record<string, number | null>; features: Record<string, boolean>; notes: string };

const show = (v: number | null | undefined) => (v === null || v === undefined ? 'Unlimited' : String(v));
const STATUS_BADGE: Record<string, string> = { approved: 'badge-emerald', pending: 'badge-amber', rejected: 'badge-rose' };

/**
 * Admin: each client's plan, limits and feature switches, plus feature requests from clients.
 * Two ways in: by client (one client's whole plan) or by feature (who has it, changed in bulk).
 */
export const AdminFeatures: React.FC = () => {
  const { showToast } = useApp();
  const [catalog, setCatalog] = useState<PlanCatalog | null>(null);
  const [clients, setClients] = useState<EntitlementClient[]>([]);
  const [loadError, setLoadError] = useState('');
  const [tab, setTab] = useState<'client' | 'feature'>('client');

  const loadClients = useCallback(async () => setClients(await entitlementsApi.clients()), []);

  useEffect(() => {
    (async () => {
      try {
        setCatalog(await entitlementsApi.catalog());
        await loadClients();
      } catch (e: any) {
        setLoadError(e?.message || 'Could not load plans and features.');
      }
    })();
  }, [loadClients]);

  if (loadError) {
    return <div className="card"><h2 className="pf-h2">Plans &amp; features</h2><p className="pf-muted">{loadError}</p></div>;
  }
  if (!catalog) return <div className="card pf-muted">Loading plans and features…</div>;

  return (
    <div className="pf">
      <div className="pf-head">
        <div>
          <h2 className="pf-title">Client features &amp; limits</h2>
          <p className="pf-muted">Set each client’s plan, approve feature requests and change limits.</p>
        </div>
      </div>

      <Requests catalog={catalog} onChanged={loadClients} />

      <div className="qc-segment pf-tabs" role="tablist" aria-label="View">
        <button type="button" role="tab" aria-selected={tab === 'client'} className={tab === 'client' ? 'on' : ''} onClick={() => setTab('client')}>By client</button>
        <button type="button" role="tab" aria-selected={tab === 'feature'} className={tab === 'feature' ? 'on' : ''} onClick={() => setTab('feature')}>By feature</button>
      </div>

      {tab === 'client'
        ? <ByClient catalog={catalog} clients={clients} reloadClients={loadClients} toast={showToast} />
        : <ByFeature catalog={catalog} reloadClients={loadClients} toast={showToast} />}
    </div>
  );
};

/* ── Requests waiting for approval ───────────────────────────────────────── */
const Requests: React.FC<{ catalog: PlanCatalog; onChanged: () => Promise<void> }> = ({ catalog, onChanged }) => {
  const { showToast } = useApp();
  const [status, setStatus] = useState('pending');
  const [rows, setRows] = useState<FeatureRequest[]>([]);
  const [grantFor, setGrantFor] = useState<string | null>(null); // a limit request being approved: ask for the value inline
  const [grantValue, setGrantValue] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try { setRows(await entitlementsApi.requests(status)); } catch (e: any) { showToast(e.message, 'error'); }
  }, [status, showToast]);
  useEffect(() => { load(); }, [load]);

  const approve = async (r: FeatureRequest, value: string | null) => {
    setBusy(r.request_id);
    try {
      await entitlementsApi.approve(r.request_id, value);
      showToast(`Approved ${r.label} for ${r.business_name || r.tenant_id}.`, 'success');
      setGrantFor(null);
      await Promise.all([load(), onChanged()]);
    } catch (e: any) { showToast(e.message, 'error'); } finally { setBusy(''); }
  };
  const reject = async (r: FeatureRequest) => {
    if (!window.confirm(`Reject the request for ${r.label} from ${r.business_name || r.tenant_id}?`)) return;
    setBusy(r.request_id);
    try {
      await entitlementsApi.reject(r.request_id);
      showToast('Request rejected.', 'info');
      await Promise.all([load(), onChanged()]);
    } catch (e: any) { showToast(e.message, 'error'); } finally { setBusy(''); }
  };

  return (
    <section className="card">
      <div className="card-header pf-row">
        <div>
          <h3>Requests</h3>
          <p>Clients asking for a feature or a higher limit.</p>
        </div>
        <select className="form-control pf-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Show requests">
          <option value="pending">Waiting for approval</option>
          <option value="">All</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>
      {rows.length === 0 ? (
        <div className="pf-empty"><Inbox size={20} strokeWidth={1.8} /><span>{status === 'pending' ? 'No requests waiting.' : 'No requests.'}</span></div>
      ) : (
        <div className="pf-tablewrap">
          <table className="data-table pf-table">
            <thead><tr><th>Client</th><th>Asked for</th><th>Note</th><th>Sent</th><th /></tr></thead>
            <tbody>
              {rows.map((r) => {
                const isLimit = !!catalog.limits[r.feature];
                return (
                  <tr key={r.request_id}>
                    <td><b>{r.business_name || r.tenant_id}</b><div className="pf-mono">{r.tenant_id}</div></td>
                    <td>{r.label}{r.requested_value ? <> → <b>{r.requested_value}</b></> : null}</td>
                    <td className="pf-muted">{r.note || '—'}</td>
                    <td className="pf-muted">{(r.created_at || '').slice(0, 10)}</td>
                    <td className="pf-actions">
                      {r.status !== 'pending' ? (
                        <span className={`badge ${STATUS_BADGE[r.status] || 'badge-cyan'}`}>{r.status}</span>
                      ) : grantFor === r.request_id ? (
                        <div className="pf-inline">
                          <input className="form-control pf-num" type="number" min={0} value={grantValue} onChange={(e) => setGrantValue(e.target.value)} aria-label="New limit to grant" autoFocus />
                          <button type="button" className="btn btn-primary btn-sm" disabled={busy === r.request_id || grantValue === ''} onClick={() => approve(r, grantValue)}>Grant</button>
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => setGrantFor(null)}>Cancel</button>
                        </div>
                      ) : (
                        <div className="pf-inline">
                          <button type="button" className="btn btn-primary btn-sm" disabled={busy === r.request_id}
                            onClick={() => (isLimit ? (setGrantFor(r.request_id), setGrantValue(r.requested_value || '')) : approve(r, null))}>
                            <Check size={14} /> Approve
                          </button>
                          <button type="button" className="btn btn-outline btn-sm pf-danger" disabled={busy === r.request_id} onClick={() => reject(r)}>
                            <X size={14} /> Reject
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

/* ── By client: one client's plan, limits and switches ───────────────────── */
const ByClient: React.FC<{
  catalog: PlanCatalog; clients: EntitlementClient[]; reloadClients: () => Promise<void>;
  toast: (m: string, t?: any) => void;
}> = ({ catalog, clients, reloadClients, toast }) => {
  const [query, setQuery] = useState('');
  const [current, setCurrent] = useState<(ClientEntitlements & { business_name?: string }) | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [limitText, setLimitText] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const shown = useMemo(() => {
    const q = query.toLowerCase();
    return clients.filter((c) => !q || (c.business_name || '').toLowerCase().includes(q) || c.tenant_id.toLowerCase().includes(q));
  }, [clients, query]);

  const adopt = (e: ClientEntitlements, name?: string) => {
    setCurrent({ ...e, business_name: name });
    setDraft({ plan: e.plan, limits: { ...e.overrides.limits }, features: { ...e.overrides.features }, notes: e.notes || '' });
    setLimitText(Object.fromEntries(Object.entries(e.overrides.limits).map(([k, v]) => [k, v === null ? '' : String(v)])));
  };

  const open = async (c: EntitlementClient) => {
    try { adopt(await entitlementsApi.client(c.tenant_id), c.business_name); } catch (e: any) { toast(e.message, 'error'); }
  };

  /** Fold the typed limit boxes into the draft: empty means the plan's value, unless the limit was made unlimited. */
  const limitsFromInputs = (d: Draft) => {
    const out: Record<string, number | null> = { ...d.limits };
    Object.keys(catalog.limits).forEach((k) => {
      const t = (limitText[k] ?? '').trim();
      if (t === '') { if (out[k] !== null) delete out[k]; }
      else out[k] = Math.max(0, parseInt(t, 10) || 0);
    });
    return out;
  };

  const save = async (reset: boolean) => {
    if (!current || !draft) return;
    if (reset && !window.confirm('Remove all custom limits and switches for this client?')) return;
    setSaving(true);
    try {
      const body = reset
        ? { plan: draft.plan, limits: {}, features: {}, notes: draft.notes }
        : { plan: draft.plan, limits: limitsFromInputs(draft), features: draft.features, notes: draft.notes };
      const e = await entitlementsApi.save(current.tenant_id, body);
      adopt(e, current.business_name);
      await reloadClients();
      toast(reset ? 'Reset to plan defaults.' : 'Saved.', 'success');
    } catch (e: any) { toast(e.message, 'error'); } finally { setSaving(false); }
  };

  const plan = draft ? catalog.plans[draft.plan] : null;

  return (
    <div className="pf-split">
      <aside className="card pf-list">
        <label className="pf-search"><Search size={15} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search clients" aria-label="Search clients" /></label>
        <div className="pf-clients">
          {shown.length === 0 && <p className="pf-muted pf-pad">No clients match.</p>}
          {shown.map((c) => (
            <button type="button" key={c.tenant_id} className={`pf-client ${current?.tenant_id === c.tenant_id ? 'sel' : ''}`} onClick={() => open(c)}>
              <span className="pf-client-name">
                {c.business_name || c.tenant_id}
                {c.pending_requests > 0 && <span className="badge badge-amber">{c.pending_requests} request{c.pending_requests > 1 ? 's' : ''}</span>}
              </span>
              <span className="pf-client-meta">{c.plan_label} · {c.features_on}/{c.features_total} features{c.status !== 'active' ? ` · ${c.status}` : ''}</span>
            </button>
          ))}
        </div>
      </aside>

      <section className="card pf-detail">
        {!current || !draft || !plan ? (
          <div className="pf-empty pf-tall"><span>Choose a client to see and change their plan.</span></div>
        ) : (
          <>
            <div className="pf-row pf-detail-head">
              <div>
                <h3 className="pf-h3">{current.business_name || current.tenant_id}</h3>
                <p className="pf-muted pf-mono">{current.tenant_id}{current.updated_by ? ` · last changed by ${current.updated_by}` : ''}</p>
              </div>
              <span className="badge badge-indigo">{catalog.plans[current.plan]?.label || current.plan}</span>
            </div>

            {current.plan === 'legacy' && (
              <p className="pf-note">This client is on <b>Legacy</b>: everything is allowed with no limits, as before plans existed. Choose a plan to start applying limits.</p>
            )}

            <h4 className="pf-h4">Plan</h4>
            <select className="form-control pf-auto" value={draft.plan} onChange={(e) => setDraft({ ...draft, limits: limitsFromInputs(draft), plan: e.target.value })} aria-label="Plan">
              {catalog.assignable_plans.map((p) => <option key={p} value={p}>{catalog.plans[p]?.label || p}</option>)}
            </select>
            <p className="pf-muted pf-small">Changing the plan keeps any custom limits and switches below.</p>

            <h4 className="pf-h4">Limits</h4>
            <p className="pf-muted pf-small">Leave a box empty to use the plan’s value.</p>
            <div className="pf-limits">
              {Object.entries(catalog.limits).map(([k, m]) => {
                const ov = draft.limits[k];
                const unlimited = ov === null;
                return (
                  <div className="pf-limit" key={k}>
                    <label htmlFor={`lim_${k}`}>{m.label}</label>
                    <input id={`lim_${k}`} className="form-control" type="number" min={0}
                      value={unlimited ? '' : (limitText[k] ?? '')}
                      placeholder={unlimited ? 'Unlimited' : `Plan: ${show(plan.limits[k])}`}
                      disabled={unlimited}
                      onChange={(e) => setLimitText({ ...limitText, [k]: e.target.value })} />
                    <div className="pf-use">Used {current.usage[k] ?? '—'} ·{unlimited ? 'unlimited' : (limitText[k] ?? '') !== '' ? 'custom' : 'plan default'}</div>
                    {unlimited || (limitText[k] ?? '') !== '' ? (
                      <button type="button" className="pf-link" onClick={() => { const l = { ...draft.limits }; delete l[k]; setDraft({ ...draft, limits: l }); setLimitText({ ...limitText, [k]: '' }); }}>Use plan default</button>
                    ) : (
                      <button type="button" className="pf-link" onClick={() => setDraft({ ...draft, limits: { ...draft.limits, [k]: null } })}>Make unlimited</button>
                    )}
                  </div>
                );
              })}
            </div>

            <h4 className="pf-h4">Features</h4>
            <div className="pf-feats">
              {Object.entries(catalog.features).map(([k, f]) => {
                const ov = draft.features[k];
                const def = !!plan.features[k];
                const eff = ov === undefined ? def : ov;
                const set = (v: boolean | undefined) => {
                  const next = { ...draft.features };
                  if (v === undefined) delete next[k]; else next[k] = v;
                  setDraft({ ...draft, features: next });
                };
                return (
                  <div className="pf-feat" key={k}>
                    <div className="pf-feat-text">
                      <div className="pf-feat-name">{f.label} <span className={`badge ${eff ? 'badge-emerald' : 'badge-cyan'}`}>{eff ? 'On' : 'Off'}</span></div>
                      <div className="pf-muted pf-small">{f.desc}{ov !== undefined ? ' · custom' : ''}</div>
                    </div>
                    <div className="qc-segment pf-seg" role="group" aria-label={f.label}>
                      <button type="button" className={ov === undefined ? 'on' : ''} onClick={() => set(undefined)}>Plan ({def ? 'on' : 'off'})</button>
                      <button type="button" className={ov === true ? 'on' : ''} onClick={() => set(true)}>On</button>
                      <button type="button" className={ov === false ? 'on' : ''} onClick={() => set(false)}>Off</button>
                    </div>
                  </div>
                );
              })}
            </div>

            <h4 className="pf-h4">Internal notes</h4>
            <textarea className="form-control" rows={2} value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
              placeholder="e.g. Agreed on call 12 Nov: 5 agents for 3 months" style={{ width: '100%', resize: 'vertical' }} />

            <div className="pf-bar">
              <button type="button" className="btn btn-primary" disabled={saving} onClick={() => save(false)}>{saving ? 'Saving…' : 'Save changes'}</button>
              <button type="button" className="btn btn-outline" disabled={saving} onClick={() => save(true)}><RotateCcw size={14} /> Reset to plan defaults</button>
            </div>
          </>
        )}
      </section>
    </div>
  );
};

/* ── By feature: who has it, changed one by one or in bulk ───────────────── */
const ByFeature: React.FC<{ catalog: PlanCatalog; reloadClients: () => Promise<void>; toast: (m: string, t?: any) => void }> = ({ catalog, reloadClients, toast }) => {
  const featureKeys = Object.keys(catalog.features);
  const [feature, setFeature] = useState(featureKeys[0]);
  const [data, setData] = useState<FeatureAccess | null>(null);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try { setData(await entitlementsApi.featureAccess(feature)); setSelected(new Set()); } catch (e: any) { toast(e.message, 'error'); }
  }, [feature, toast]);
  useEffect(() => { load(); }, [load]);

  const shown = (data?.clients || []).filter((c) => {
    const q = query.toLowerCase();
    return !q || (c.business_name || '').toLowerCase().includes(q) || c.tenant_id.toLowerCase().includes(q);
  });
  const onCount = (data?.clients || []).filter((c) => c.enabled).length;

  const apply = async (ids: string[], value: boolean | null, confirmFirst: boolean) => {
    if (!ids.length) { toast('Select at least one client.', 'info'); return; }
    if (confirmFirst && !window.confirm(`${value === null ? 'Reset' : value ? 'Give access for' : 'Remove access for'} ${ids.length} client${ids.length > 1 ? 's' : ''}?`)) return;
    setBusy(true);
    try {
      await entitlementsApi.setFeature(feature, ids, value);
      toast(value === null ? 'Back to plan default.' : value ? 'Access given.' : 'Access removed.', 'success');
      await Promise.all([load(), reloadClients()]);
    } catch (e: any) { toast(e.message, 'error'); } finally { setBusy(false); }
  };

  const allShownSelected = shown.length > 0 && shown.every((c) => selected.has(c.tenant_id));

  return (
    <section className="card">
      <div className="card-header pf-row">
        <div>
          <h3>Who has this feature</h3>
          <p>{data?.desc || 'Choose a feature to control which clients can use it.'}</p>
        </div>
        <select className="form-control pf-auto" value={feature} onChange={(e) => setFeature(e.target.value)} aria-label="Feature">
          {featureKeys.map((k) => <option key={k} value={k}>{catalog.features[k].label}</option>)}
        </select>
      </div>

      <div className="pf-toolbar">
        <label className="pf-search pf-search-inline"><Search size={15} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search clients" aria-label="Search clients" /></label>
        <label className="pf-check">
          <input type="checkbox" checked={allShownSelected}
            onChange={(e) => setSelected(e.target.checked ? new Set(shown.map((c) => c.tenant_id)) : new Set())} />
          Select all shown
        </label>
        <div className="pf-inline pf-push">
          <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => apply([...selected], true, true)}>Give access</button>
          <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => apply([...selected], false, true)}>Remove access</button>
          <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => apply([...selected], null, true)}>Back to plan</button>
        </div>
      </div>
      <p className="pf-muted pf-small">{onCount} of {data?.clients.length ?? 0} clients have access.</p>

      <div className="pf-fv">
        {shown.length === 0 && <p className="pf-muted pf-pad">No clients match.</p>}
        {shown.map((c) => (
          <div className="pf-fv-row" key={c.tenant_id}>
            <input type="checkbox" checked={selected.has(c.tenant_id)} aria-label={`Select ${c.business_name || c.tenant_id}`}
              onChange={(e) => { const s = new Set(selected); if (e.target.checked) s.add(c.tenant_id); else s.delete(c.tenant_id); setSelected(s); }} />
            <div className="pf-fv-who">
              <div className="pf-client-name">{c.business_name || c.tenant_id}</div>
              <div className="pf-client-meta">{c.tenant_id} · {c.plan_label} · {c.source === 'custom' ? 'custom setting' : 'from plan'}</div>
            </div>
            <span className={`badge ${c.enabled ? 'badge-emerald' : 'badge-cyan'}`}>{c.enabled ? 'On' : 'Off'}</span>
            <button type="button" role="switch" aria-checked={c.enabled} aria-label={`Access for ${c.business_name || c.tenant_id}`}
              className={`pf-switch ${c.enabled ? 'on' : ''}`} disabled={busy} onClick={() => apply([c.tenant_id], !c.enabled, false)} />
          </div>
        ))}
      </div>
    </section>
  );
};
