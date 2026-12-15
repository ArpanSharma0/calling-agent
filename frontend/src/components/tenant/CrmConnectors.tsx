import React, { useCallback, useEffect, useState } from 'react';

interface ConnectorField {
  key: string;
  label: string;
  secret: boolean;
  help: string;
  placeholder: string;
  default: string;
  options?: { value: string; label: string }[];
}

interface ConnectorInfo {
  key: string;
  name: string;
  region: string;
  two_way: boolean;
  fields: ConnectorField[];
  steps: string[];
}

interface ConnectorState {
  connected: boolean;
  account?: string | null;
  connected_at?: string | null;
  push_results: boolean;
  settings: Record<string, string>;
}

interface Props {
  apiFetch: <T = any>(path: string, opt?: RequestInit) => Promise<T>;
  /** Full webhook URL with the secret, only while it was just generated (shown once). */
  revealedUrl?: string | null;
  hasSecret: boolean;
  onGenerate: () => void;
  onCopy: (text: string) => void;
  showToast: (message: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

const codeBox: React.CSSProperties = {
  flex: 1,
  padding: '10px 12px',
  background: 'var(--bg-card)',
  border: '1px solid var(--border)',
  borderRadius: '10px',
  fontSize: '0.8rem',
  wordBreak: 'break-all',
};

/** Brand logos bundled in public/crm-logos (no requests to third-party sites). */
function logoSrc(key: string): string {
  return `/crm-logos/${key}.${key === 'salesforce' ? 'svg' : 'png'}`;
}

const CrmLogo: React.FC<{ k: string; name: string; size?: number }> = ({ k, name, size = 28 }) => {
  const [broken, setBroken] = useState(false);
  const box: React.CSSProperties = { width: size, height: size, borderRadius: 7, flexShrink: 0 };
  if (broken) {
    return (
      <span style={{ ...box, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-card)', border: '1px solid var(--border)', fontSize: size * 0.45, fontWeight: 700 }}>
        {name.charAt(0)}
      </span>
    );
  }
  return <img src={logoSrc(k)} alt="" width={size} height={size} style={{ ...box, objectFit: 'contain' }} onError={() => setBroken(true)} />;
};

function withCrm(url: string, key: string): string {
  return `${url}${url.includes('?') ? '&' : '?'}crm=${key}`;
}

/** Pick a CRM, connect it once, and get that CRM's own step-by-step webhook setup. */
export const CrmConnectors: React.FC<Props> = ({ apiFetch, revealedUrl, hasSecret, onGenerate, onCopy, showToast }) => {
  const [catalog, setCatalog] = useState<ConnectorInfo[]>([]);
  const [state, setState] = useState<Record<string, ConnectorState>>({});
  const [baseUrl, setBaseUrl] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await apiFetch<{ connectors: ConnectorInfo[]; state: Record<string, ConnectorState>; webhook_url: string }>(
        '/api/v1/crm/connectors'
      );
      setCatalog(r.connectors);
      setState(r.state);
      setBaseUrl(r.webhook_url);
    } catch (e: any) {
      setError(e?.message || 'Could not load CRM list');
    }
  }, [apiFetch]);

  useEffect(() => {
    load();
  }, [load]);

  const info = catalog.find((c) => c.key === selected) || null;
  const st = selected ? state[selected] : undefined;

  const open = (key: string) => {
    if (selected === key) {
      setSelected(null);
      return;
    }
    const c = catalog.find((x) => x.key === key);
    const defaults: Record<string, string> = {};
    c?.fields.forEach((f) => {
      defaults[f.key] = state[key]?.settings?.[f.key] || f.default || '';
    });
    setForm(defaults);
    setError(null);
    setSelected(key);
  };

  const connect = async () => {
    if (!info) return;
    setBusy(true);
    setError(null);
    try {
      const r = await apiFetch<{ account: string }>(`/api/v1/crm/connectors/${info.key}/connect`, {
        method: 'POST',
        body: JSON.stringify({ credentials: form }),
      });
      showToast(`Connected: ${r.account}`, 'success');
      // Don't keep secrets in the page after saving
      setForm((f) => Object.fromEntries(Object.entries(f).filter(([k]) => !info.fields.find((x) => x.key === k)?.secret)));
      await load();
    } catch (e: any) {
      setError(e?.message || 'Could not connect');
    } finally {
      setBusy(false);
    }
  };

  const retest = async () => {
    if (!info) return;
    setBusy(true);
    try {
      const r = await apiFetch<{ account: string }>(`/api/v1/crm/connectors/${info.key}/test`, { method: 'POST' });
      showToast(`Working: ${r.account}`, 'success');
    } catch (e: any) {
      showToast(e?.message || 'Connection check failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const setPush = async (on: boolean) => {
    if (!info) return;
    try {
      await apiFetch(`/api/v1/crm/connectors/${info.key}`, { method: 'PATCH', body: JSON.stringify({ push_results: on }) });
      setState((s) => ({ ...s, [info.key]: { ...s[info.key], push_results: on } }));
    } catch (e: any) {
      showToast(e?.message || 'Could not save', 'error');
    }
  };

  const disconnect = async () => {
    if (!info || !window.confirm(`Disconnect ${info.name}? Call results will stop being written to it.`)) return;
    try {
      await apiFetch(`/api/v1/crm/connectors/${info.key}`, { method: 'DELETE' });
      showToast(`${info.name} disconnected`, 'info');
      await load();
    } catch (e: any) {
      showToast(e?.message || 'Could not disconnect', 'error');
    }
  };

  if (!catalog.length) {
    return error ? <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>{error}</p> : null;
  }

  const leadsUrl = info ? withCrm(revealedUrl || baseUrl, info.key) : '';

  return (
    <div>
      <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '0 0 4px' }}>Choose your CRM</h3>
      <p style={{ fontSize: '0.83rem', color: 'var(--text-muted)', margin: '0 0 12px' }}>
        New leads in your CRM are called by the AI. CRMs marked <strong>Two-way</strong> also get every call&apos;s
        summary written back onto the same lead.
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: '10px' }}>
        {catalog.map((c) => {
          const s = state[c.key];
          const active = selected === c.key;
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => open(c.key)}
              aria-pressed={active}
              style={{
                textAlign: 'left',
                padding: '12px',
                borderRadius: '12px',
                border: `1px solid ${active ? 'var(--brand)' : 'var(--border)'}`,
                background: active ? 'var(--bg-card)' : 'transparent',
                cursor: 'pointer',
                font: 'inherit',
                color: 'inherit',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <CrmLogo k={c.key} name={c.name} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem', lineHeight: 1.25 }}>{c.name}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{c.region}</div>
                </div>
              </div>
              <div style={{ height: 8 }} />
              <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                {s?.connected ? (
                  <span className="badge badge-emerald">Connected</span>
                ) : (
                  <span className="badge">{c.two_way ? 'Two-way' : 'Leads in'}</span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {info && (
        <div style={{ marginTop: '14px', padding: '16px', border: '1px solid var(--border)', borderRadius: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <CrmLogo k={info.key} name={info.name} size={32} />
              <strong style={{ fontSize: '0.95rem' }}>{info.name}</strong>
            </span>
            {st?.connected && (
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Connected to {st.account}</span>
            )}
          </div>

          {info.two_way && (
            <div style={{ marginTop: '12px' }}>
              <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: '6px' }}>
                1. {st?.connected ? 'Connection' : `Connect ${info.name}`}
              </div>
              {st?.connected ? (
                <div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem' }}>
                    <input type="checkbox" checked={st.push_results} onChange={(e) => setPush(e.target.checked)} />
                    Write each call&apos;s result to the lead as a note
                  </label>
                  <div style={{ display: 'flex', gap: '8px', marginTop: '10px', flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-outline btn-sm" onClick={retest} disabled={busy}>
                      Check connection
                    </button>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => setState((s) => ({ ...s, [info.key]: { ...s[info.key], connected: false } }))}>
                      Change credentials
                    </button>
                    <button type="button" className="btn btn-outline btn-sm" onClick={disconnect}>
                      Disconnect
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  {info.fields.map((f) => (
                    <div className="form-group" key={f.key} style={{ marginBottom: '10px' }}>
                      <label className="form-label">{f.label}</label>
                      {f.options ? (
                        <select
                          className="form-control"
                          value={form[f.key] || ''}
                          onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                        >
                          {f.options.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          className="form-control"
                          type={f.secret ? 'password' : 'text'}
                          autoComplete="off"
                          placeholder={f.placeholder || (f.secret && st?.account ? 'Saved; leave blank to keep' : '')}
                          value={form[f.key] || ''}
                          onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                        />
                      )}
                      {f.help && <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '4px' }}>{f.help}</div>}
                    </div>
                  ))}
                  {error && <div style={{ color: 'var(--red, #c0392b)', fontSize: '0.83rem', marginBottom: '8px' }}>{error}</div>}
                  <button type="button" className="btn btn-primary btn-sm" onClick={connect} disabled={busy}>
                    {busy ? 'Checking…' : 'Test and connect'}
                  </button>
                </div>
              )}
            </div>
          )}

          <div style={{ marginTop: '16px' }}>
            <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: '6px' }}>
              {info.two_way ? '2. ' : ''}Send new leads to QwickCall
            </div>
            {hasSecret || revealedUrl ? (
              <>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <code style={codeBox}>{revealedUrl ? leadsUrl : `${leadsUrl}&token=YOUR_SECRET`}</code>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => onCopy(leadsUrl)} disabled={!revealedUrl}>
                    Copy
                  </button>
                </div>
                {!revealedUrl && (
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '6px' }}>
                    Replace YOUR_SECRET with the token from your webhook URL, or generate a new webhook below to copy
                    the full URL (the old one stops working).
                  </p>
                )}
              </>
            ) : (
              <button type="button" className="btn btn-primary btn-sm" onClick={onGenerate}>
                Generate webhook URL
              </button>
            )}
            <ol style={{ margin: '10px 0 0', paddingLeft: '20px', fontSize: '0.84rem', lineHeight: 1.55 }}>
              {info.steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
            {!info.two_way && (
              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '8px' }}>
                Call results are sent to the &quot;Where to send call results&quot; address below.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default CrmConnectors;
