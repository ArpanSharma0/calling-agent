import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';
import type { DoNotCallList } from '../../types';

/** Numbers this client's AI agent must never ring. */
export const DoNotCallCard: React.FC = () => {
  const { currentTenant, showToast } = useApp();
  const tenantId = currentTenant.tenant_id;
  const [list, setList] = useState<DoNotCallList | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [input, setInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setList(await apiClient.getDoNotCall(tenantId, search));
      setError('');
    } catch (e: any) {
      setError(e?.message || 'Couldn’t load the Do Not Call list');
    }
  }, [tenantId, search]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    // One per line or separated by commas, so a number may contain spaces
    const phones = input.split(/[\n,;]+/).map((p) => p.trim()).filter(Boolean);
    if (!phones.length) return;
    setIsSaving(true);
    try {
      const res = await apiClient.addDoNotCall(tenantId, phones);
      const parts = [`${res.added} added`];
      if (res.already_listed) parts.push(`${res.already_listed} already on the list`);
      if (res.invalid.length) parts.push(`${res.invalid.length} not valid phone numbers`);
      showToast(parts.join(', '), res.invalid.length ? 'error' : 'success');
      setInput(res.invalid.join('\n'));
      await load();
    } catch (err: any) {
      showToast(err?.message || 'Couldn’t add those numbers', 'error');
    }
    setIsSaving(false);
  };

  const handleRemove = async (phone: string) => {
    if (!window.confirm(`Remove ${phone} from the list? The AI agent will be able to call it again.`)) return;
    try {
      await apiClient.removeDoNotCall(tenantId, phone);
      await load();
    } catch (err: any) {
      showToast(err?.message || 'Couldn’t remove that number', 'error');
    }
  };

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h3>Do Not Call list</h3>
          <p>
            Your AI agent never calls these numbers. People who say “don’t call me again” on a call are added automatically.
          </p>
        </div>
        {list && !search && <span className="badge badge-indigo">{list.total} {list.total === 1 ? 'number' : 'numbers'}</span>}
      </div>

      <form onSubmit={handleAdd} style={{ marginBottom: '16px' }}>
        <label htmlFor="dnc-input" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '6px' }}>
          Add numbers (one per line, or separated by commas)
        </label>
        <textarea
          id="dnc-input"
          className="form-control"
          rows={3}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={'98765 43210\n+91 91234 56789'}
          style={{ width: '100%', marginBottom: '8px' }}
        />
        <button type="submit" className="btn btn-primary btn-sm" disabled={isSaving || !input.trim()}>
          {isSaving ? 'Adding...' : 'Add to list'}
        </button>
      </form>

      <input
        type="search"
        className="form-control"
        aria-label="Search the Do Not Call list"
        placeholder="Search by number"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        style={{ width: '100%', maxWidth: '280px', marginBottom: '8px' }}
      />

      {error ? (
        <p role="alert" style={{ color: 'var(--rose)', fontSize: '0.85rem' }}>{error}</p>
      ) : !list ? (
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Loading...</p>
      ) : list.numbers.length === 0 ? (
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
          {search ? 'No matching numbers.' : 'No numbers on the list yet.'}
        </p>
      ) : (
        <>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, maxHeight: '320px', overflowY: 'auto' }}>
            {list.numbers.map((n) => (
              <li
                key={n.phone}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px',
                  padding: '10px 0', borderBottom: '1px solid var(--border)',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{n.phone}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    {n.source === 'caller_request' ? 'Asked on a call' : 'Added by you'}
                    {n.created_at ? ` · ${new Date(n.created_at).toLocaleDateString()}` : ''}
                  </div>
                </div>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => handleRemove(n.phone)}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
          {list.total > list.numbers.length && (
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginTop: '8px' }}>
              Showing the latest {list.numbers.length} of {list.total}. Search to find others.
            </p>
          )}
        </>
      )}
    </div>
  );
};
