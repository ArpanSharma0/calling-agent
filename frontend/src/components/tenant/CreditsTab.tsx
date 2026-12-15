import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { creditsApi } from '../../services/api';
import type { CreditEntry, CreditSummary } from '../../services/api';

/* 1 credit = ₹1. Calls are charged per second at the client's rate (credits per minute). */

const PRESETS = [500, 1000, 2500, 5000];

const fmt = (n: number, frac = 2) => n.toLocaleString('en-IN', { minimumFractionDigits: frac, maximumFractionDigits: frac });
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');

type RazorpayResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
declare global {
  interface Window { Razorpay?: new (opts: Record<string, unknown>) => { open: () => void; on: (ev: string, cb: (r: { error?: { description?: string } }) => void) => void } }
}

let checkoutScript: Promise<void> | null = null;
const loadCheckout = () => {
  if (window.Razorpay) return Promise.resolve();
  checkoutScript ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve();
    s.onerror = () => { checkoutScript = null; reject(new Error('Could not load the payment window. Check your connection.')); };
    document.body.appendChild(s);
  });
  return checkoutScript;
};

export const CreditsTab: React.FC = () => {
  const { currentTenant, session, showToast, refreshTenantDetails } = useApp();
  const tenantId = currentTenant.tenant_id;
  const [data, setData] = useState<CreditSummary | null>(null);
  const [history, setHistory] = useState<CreditEntry[]>([]);
  const [error, setError] = useState('');
  const [amount, setAmount] = useState<number>(1000);
  const [paying, setPaying] = useState(false);

  const load = useCallback(async () => {
    if (!tenantId) return;
    try {
      const d = await creditsApi.get(tenantId);
      setData(d);
      setHistory(d.history);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [tenantId]);

  useEffect(() => { load(); }, [load]);

  const loadMore = async () => {
    if (!data) return;
    const more = await creditsApi.get(tenantId, history.length);
    setHistory((h) => [...h, ...more.history]);
  };

  const recharge = async () => {
    if (!data) return;
    setPaying(true);
    try {
      await loadCheckout();
      const order = await creditsApi.order(tenantId, amount);
      const rzp = new window.Razorpay!({
        key: order.key_id,
        order_id: order.order_id,
        amount: order.amount_paise,
        currency: order.currency,
        name: 'QwickCall',
        description: `${fmt(order.credits, 0)} credits for ${order.name}`,
        prefill: { email: session?.email || '' },
        theme: { color: '#0066cc' },
        handler: async (r: RazorpayResponse) => {
          try {
            const res = await creditsApi.verify(tenantId, r);
            showToast(`${fmt(res.credits, 0)} credits added. New balance: ${fmt(res.balance)}`, 'success');
          } catch (e) {
            showToast(`Payment received, but we couldn't confirm it yet. Your credits will appear in a few minutes. (${e instanceof Error ? e.message : e})`, 'error');
          }
          setPaying(false);
          await load();
          await refreshTenantDetails();
        },
        modal: { ondismiss: () => setPaying(false) },
      });
      rzp.on('payment.failed', (r) => showToast(r.error?.description || 'Payment failed. You can try again.', 'error'));
      rzp.open();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), 'error');
      setPaying(false);
    }
  };

  if (!tenantId) return <div className="pf-empty">Select a workspace to see its credits.</div>;
  if (error && !data) return <div className="pf-empty">Couldn't load credits: {error}</div>;
  if (!data) return <div className="pf-empty pf-tall">Loading credits…</div>;

  const low = data.balance < data.min_to_call;
  const validAmount = Number.isInteger(amount) && amount >= data.recharge.min && amount <= data.recharge.max;

  return (
    <div className="pf">
      <div className="pf-head">
        <div>
          <h2 className="pf-title">Credits</h2>
          <p className="pf-muted">1 credit = ₹1. Calls use credits by the second at your rate.</p>
        </div>
      </div>

      {data.balance < 0 && (
        <div className="cr-alert" role="alert">
          <b>Your balance is below zero.</b> A call that was already running used more credits than you had. New calls are paused until you recharge.
        </div>
      )}
      {data.balance >= 0 && low && (
        <div className="cr-alert" role="alert">
          <b>Low credits.</b> At least {fmt(data.min_to_call, 0)} credits are needed to start a call. Recharge to keep your agent answering.
        </div>
      )}

      <div className="stat-grid" style={{ marginBottom: 20 }}>
        <div className="stat-card">
          <div className="stat-label">Balance</div>
          <div className="stat-val" style={data.balance < 0 ? { color: 'var(--rose)' } : undefined}>{fmt(data.balance)}</div>
          <div className="stat-sub">credits</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Your rate</div>
          <div className="stat-val">{fmt(data.rate_per_min, data.rate_per_min % 1 ? 2 : 0)}</div>
          <div className="stat-sub">credits per minute of call</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Talk time left</div>
          <div className="stat-val">{data.minutes_left === null ? '—' : `${fmt(data.minutes_left, 0)} min`}</div>
          <div className="stat-sub">at your current rate</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Used in last 30 days</div>
          <div className="stat-val">{fmt(data.used_30d)}</div>
          <div className="stat-sub">{fmt(data.added_30d, 0)} credits added</div>
        </div>
      </div>

      <section className="card">
        <div className="card-header">
          <div>
            <h3>Add credits</h3>
            <p>Pay by UPI, card or net banking. Credits are added as soon as the payment goes through.</p>
          </div>
        </div>
        {data.recharge.enabled ? (
          <div className="cr-recharge">
            <div className="cr-presets" role="group" aria-label="Recharge amount">
              {PRESETS.map((p) => (
                <button key={p} type="button" className={`cr-preset ${amount === p ? 'on' : ''}`} onClick={() => setAmount(p)}>
                  ₹{fmt(p, 0)}
                </button>
              ))}
              <label className="cr-custom">
                <span>₹</span>
                <input
                  type="number" inputMode="numeric" min={data.recharge.min} max={data.recharge.max} step={1}
                  value={amount || ''} onChange={(e) => setAmount(Math.floor(Number(e.target.value) || 0))}
                  aria-label="Other amount in rupees"
                />
              </label>
            </div>
            <div className="cr-summary">
              <div>
                <div className="cr-get">You get <b>{fmt(amount || 0, 0)} credits</b></div>
                <div className="pf-muted pf-small">
                  {validAmount
                    ? `About ${fmt((amount / data.rate_per_min), 0)} minutes of calls at ${fmt(data.rate_per_min, data.rate_per_min % 1 ? 2 : 0)} credits/min`
                    : `Enter between ₹${fmt(data.recharge.min, 0)} and ₹${fmt(data.recharge.max, 0)}`}
                </div>
              </div>
              <button type="button" className="btn btn-primary" disabled={!validAmount || paying} onClick={recharge}>
                {paying ? 'Opening payment…' : `Pay ₹${fmt(amount || 0, 0)}`}
              </button>
            </div>
          </div>
        ) : (
          <div className="pf-empty" style={{ justifyContent: 'flex-start', padding: '4px 0 8px' }}>{data.recharge.reason}</div>
        )}
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h3>Credit history</h3>
            <p>Every recharge, top-up and call charge.</p>
          </div>
        </div>
        {history.length === 0 ? (
          <div className="pf-empty">No credit activity yet.</div>
        ) : (
          <div className="pf-tablewrap">
            <table className="data-table pf-table">
              <thead>
                <tr><th>Date</th><th>Activity</th><th style={{ textAlign: 'right' }}>Credits</th><th style={{ textAlign: 'right' }}>Balance after</th></tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{when(h.at)}</td>
                    <td>
                      <div>{h.label}</div>
                      <div className="pf-muted pf-small" style={{ marginTop: 2 }}>{h.note}{h.reference ? ` · ${h.reference}` : ''}</div>
                    </td>
                    <td className={`cr-amt ${h.credits >= 0 ? 'plus' : 'minus'}`}>{h.credits >= 0 ? '+' : '−'}{fmt(Math.abs(h.credits))}</td>
                    <td className="cr-amt">{fmt(h.balance_after)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {history.length < data.total && (
          <div style={{ textAlign: 'center', marginTop: 14 }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={loadMore}>Show more</button>
          </div>
        )}
      </section>
    </div>
  );
};
