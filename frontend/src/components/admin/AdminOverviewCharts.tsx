import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { adminChartsApi } from '../../services/api';
import type { AdminCharts, AdminChartDay } from '../../services/api';
import type { FinancialOverview, Tenant, TelephonyDID } from '../../types';

/* Chart colours. Slot order is fixed (checked for colour-blind separation):
   brand blue, orange, aqua. Orange and aqua are low contrast on white, so every
   segment also carries a visible text label. */
const C1 = '#0066cc';
const C2 = '#f47230';
const C3 = '#00b894';
const REST = '#d2d2d7'; // "the remainder" (balance left, numbers free): neutral, not a series
const STATUS = { good: '#0aac23', warning: '#fbb315', critical: '#dc3c3d' };

const inr = (n: number, frac = 0) => `₹${n.toLocaleString('en-IN', { minimumFractionDigits: frac, maximumFractionDigits: frac })}`;
const num = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 1 });

type Metric = 'calls' | 'minutes' | 'revenue';
const METRICS: { key: Metric; label: string; fmt: (n: number) => string }[] = [
  { key: 'calls', label: 'Calls', fmt: (n) => num(n) },
  { key: 'minutes', label: 'Minutes', fmt: (n) => `${num(n)} min` },
  { key: 'revenue', label: 'Billed', fmt: (n) => inr(n) },
];

const OUTCOME_LABEL: Record<string, string> = {
  ended: 'Ended normally',
  completed: 'Completed',
  completed_graceful_exit: 'Completed, polite goodbye',
  completed_troll_disconnect: 'Prank caller, hung up',
  transferred: 'Transferred to a person',
  escalation_failed_lead_captured: 'Transfer failed, lead saved',
  test_lab: 'Test Lab call',
  dev_test: 'Developer test (never closed)',
  'Not recorded': 'Not recorded',
};
const humanize = (s: string) => OUTCOME_LABEL[s] || (s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' '));

/* ── Building blocks ──────────────────────────────────────────────────────── */

const Card: React.FC<{ title: string; sub?: string; right?: React.ReactNode; wide?: boolean; children: React.ReactNode }> = ({ title, sub, right, wide, children }) => (
  <section className={`card ov-card ${wide ? 'ov-wide' : ''}`}>
    <div className="ov-card-head">
      <div>
        <h3>{title}</h3>
        {sub && <p>{sub}</p>}
      </div>
      {right}
    </div>
    {children}
  </section>
);

const Segmented = <T extends string | number>({ value, options, onChange, label }: { value: T; options: { key: T; label: string }[]; onChange: (v: T) => void; label: string }) => (
  <div className="qc-segment ov-seg" role="tablist" aria-label={label}>
    {options.map((o) => (
      <button key={String(o.key)} type="button" role="tab" aria-selected={value === o.key} className={value === o.key ? 'on' : ''} onClick={() => onChange(o.key)}>
        {o.label}
      </button>
    ))}
  </div>
);

/** One horizontal bar split into parts, with a legend that names every part. */
const SplitBar: React.FC<{ parts: { label: string; value: number; color: string; display: string }[] }> = ({ parts }) => {
  const total = parts.reduce((s, p) => s + p.value, 0);
  const shown = parts.filter((p) => p.value > 0);
  return (
    <div>
      <div className="ov-split" role="img" aria-label={parts.map((p) => `${p.label} ${p.display}`).join(', ')}>
        {total === 0 ? <span className="ov-split-empty" /> : shown.map((p) => (
          <span key={p.label} style={{ flexGrow: p.value, background: p.color }} title={`${p.label}: ${p.display}`} />
        ))}
      </div>
      <ul className="ov-legend">
        {parts.map((p) => (
          <li key={p.label}>
            <i style={{ background: p.color }} />
            <span className="ov-legend-label">{p.label}</span>
            <b>{p.display}</b>
            <span className="ov-legend-pct">{total ? `${Math.round((p.value / total) * 100)}%` : '–'}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};

type BarRow = { key: string; label: string; sub?: string; parts: { value: number; color: string; name: string }[]; display: string };

/** Ranked horizontal bars: name on the left, bar, value on the right. */
const BarList: React.FC<{ rows: BarRow[]; empty?: string }> = ({ rows, empty = 'No data yet' }) => {
  const max = Math.max(0, ...rows.map((r) => r.parts.reduce((s, p) => s + p.value, 0)));
  if (!rows.length || max === 0) return <div className="ov-empty">{empty}</div>;
  return (
    <ul className="ov-bars">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="ov-bar-name">
            <span title={r.label}>{r.label}</span>
            {r.sub && <small>{r.sub}</small>}
          </div>
          <div className="ov-bar-track" title={r.parts.map((p) => `${p.name}: ${p.value.toLocaleString('en-IN')}`).join(' · ')}>
            {r.parts.filter((p) => p.value > 0).map((p) => (
              <span key={p.name} style={{ width: `${(p.value / max) * 100}%`, background: p.color }} />
            ))}
          </div>
          <div className="ov-bar-val">{r.display}</div>
        </li>
      ))}
    </ul>
  );
};

/* ── Daily activity column chart (SVG, hover tooltip) ─────────────────────── */

const niceMax = (v: number) => {
  if (v <= 0) return 4;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
};

const ActivityChart: React.FC<{ daily: AdminChartDay[]; metric: Metric }> = ({ daily, metric }) => {
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(800);
  const [hover, setHover] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const fmt = METRICS.find((m) => m.key === metric)!.fmt;
  const H = 240, padL = 48, padR = 8, padT = 12, padB = 28;
  const plotW = Math.max(100, w - padL - padR), plotH = H - padT - padB;
  const max = niceMax(Math.max(...daily.map((d) => d[metric])));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const band = plotW / Math.max(1, daily.length);
  const bw = Math.max(2, Math.min(28, band - 2)); // ≥2px gap between bars
  const y = (v: number) => padT + plotH - (v / max) * plotH;
  const labelEvery = Math.ceil(daily.length / Math.max(2, Math.floor(plotW / 64)));
  const day = (iso: string, long = false) => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', long ? { weekday: 'short', day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short' });

  const bar = (x: number, top: number, bottom: number) => {
    const h = bottom - top;
    if (h <= 0) return '';
    const r = Math.min(4, bw / 2, h);
    return `M${x},${bottom}V${top + r}Q${x},${top} ${x + r},${top}H${x + bw - r}Q${x + bw},${top} ${x + bw},${top + r}V${bottom}Z`;
  };
  const h = hover !== null ? daily[hover] : null;

  return (
    <div ref={wrap} className="ov-chart" onMouseLeave={() => setHover(null)}>
      <svg width={w} height={H} role="img" aria-label={`${METRICS.find((m) => m.key === metric)!.label} per day`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={w - padR} y1={y(t)} y2={y(t)} className={t === 0 ? 'ov-axis' : 'ov-grid'} />
            <text x={padL - 8} y={y(t) + 4} textAnchor="end" className="ov-tick">{metric === 'revenue' ? inr(t) : num(t)}</text>
          </g>
        ))}
        {daily.map((d, i) => {
          const x = padL + i * band + (band - bw) / 2;
          return (
            <g key={d.date}>
              <path d={bar(x, y(d[metric]), y(0))} fill={C1} opacity={hover === null || hover === i ? 1 : 0.45} />
              {i % labelEvery === 0 && <text x={x + bw / 2} y={H - 8} textAnchor="middle" className="ov-tick">{day(d.date)}</text>}
              <rect x={padL + i * band} y={padT} width={band} height={plotH} fill="transparent" onMouseEnter={() => setHover(i)} />
            </g>
          );
        })}
      </svg>
      {h && hover !== null && (
        <div className="ov-tip" style={{ left: Math.min(Math.max(padL + hover * band + band / 2, 90), w - 90), top: Math.max(0, y(h[metric]) - 8) }}>
          <b>{day(h.date, true)}</b>
          <span>{num(h.calls)} calls</span>
          <span>{num(h.minutes)} min</span>
          <span>{inr(h.revenue, 2)} billed</span>
          <span className="ov-tip-focus">{METRICS.find((m) => m.key === metric)!.label}: {fmt(h[metric])}</span>
        </div>
      )}
    </div>
  );
};

/* ── The overview ─────────────────────────────────────────────────────────── */

export const AdminOverviewCharts: React.FC<{ overview: FinancialOverview | null; tenants: Tenant[]; pool: TelephonyDID[] }> = ({ overview, tenants, pool }) => {
  const [days, setDays] = useState(30);
  const [metric, setMetric] = useState<Metric>('calls');
  const [data, setData] = useState<AdminCharts | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    adminChartsApi.load(days).then((d) => { if (live) { setData(d); setError(''); } }).catch((e) => live && setError(String(e.message || e)));
    return () => { live = false; };
  }, [days]);

  const totals = useMemo(() => (data?.daily || []).reduce((t, d) => ({ calls: t.calls + d.calls, minutes: t.minutes + d.minutes, revenue: t.revenue + d.revenue }), { calls: 0, minutes: 0, revenue: 0 }), [data]);

  const revenue = overview?.gross_revenue_inr ?? 0;
  const commission = overview?.reseller_profit_split_inr ?? 0;
  const profit = overview?.platform_net_profit_inr ?? 0;
  const cost = Math.max(0, revenue - commission - profit);

  const statusCount = (s: string) => tenants.filter((t) => (t.status || 'active') === s).length;
  const assigned = pool.filter((d) => d.status === 'assigned').length;
  const reserved = pool.filter((d) => d.status === 'reserved').length;
  const free = pool.filter((d) => d.status === 'available').length;

  const clientRows: BarRow[] = (data?.clients || [])
    .slice()
    .sort((a, b) => (b.credit_used + b.wallet_balance) - (a.credit_used + a.wallet_balance))
    .slice(0, 8)
    .map((c) => ({
      key: c.tenant_id,
      label: c.name,
      sub: `${c.reseller_name}${c.status !== 'active' ? ` · ${c.status}` : ''}`,
      parts: [
        { name: 'Credit used', value: c.credit_used, color: C1 },
        { name: 'Balance left', value: c.wallet_balance, color: REST },
      ],
      display: `${inr(c.credit_used)} / ${inr(c.wallet_balance)}`,
    }));

  const partnerRows: BarRow[] = (data?.partners || []).map((p) => ({
    key: p.id,
    label: p.id === 'direct' ? 'Direct clients' : p.name,
    sub: `${p.clients} client${p.clients === 1 ? '' : 's'} · ${num(p.minutes)} min · ${num(p.calls)} calls`,
    parts: [{ name: 'Credit used', value: p.credit_used, color: C1 }],
    display: inr(p.credit_used),
  }));

  const countRows = (list: { label: string; count: number }[]): BarRow[] => list.map((o) => ({
    key: o.label, label: humanize(o.label), parts: [{ name: 'Calls', value: o.count, color: C1 }], display: num(o.count),
  }));

  return (
    <div className="ov">
      <Card
        wide
        title="Platform activity"
        sub={data ? `${num(totals.calls)} calls · ${num(totals.minutes)} min · ${inr(totals.revenue, 2)} billed in the last ${days} days` : 'Loading…'}
        right={
          <div className="ov-controls">
            <Segmented label="Measure" value={metric} onChange={setMetric} options={METRICS.map((m) => ({ key: m.key, label: m.label }))} />
            <Segmented label="Period" value={days} onChange={setDays} options={[{ key: 7, label: '7 days' }, { key: 30, label: '30 days' }, { key: 90, label: '90 days' }]} />
          </div>
        }
      >
        {error ? <div className="ov-empty">Couldn't load the charts: {error}</div>
          : data ? <ActivityChart daily={data.daily} metric={metric} /> : <div className="ov-empty ov-tall">Loading…</div>}
      </Card>

      <Card title="Where client money goes" sub={`${inr(revenue, 2)} billed to clients in total`}>
        <SplitBar parts={[
          { label: 'Calling cost', value: cost, color: C1, display: inr(cost, 2) },
          { label: 'Partner commission', value: commission, color: C2, display: inr(commission, 2) },
          { label: 'Platform profit', value: profit, color: C3, display: inr(profit, 2) },
        ]} />
      </Card>

      <Card title="Usage by partner" sub="Credit used by each partner's clients">
        <BarList rows={partnerRows} empty={data ? 'No partners yet' : 'Loading…'} />
      </Card>

      <Card wide title="Credit by client" sub="Credit used so far against wallet balance left"
        right={<ul className="ov-legend ov-legend-inline"><li><i style={{ background: C1 }} />Credit used</li><li><i style={{ background: REST }} />Balance left</li></ul>}>
        <BarList rows={clientRows} empty={data ? 'No clients yet' : 'Loading…'} />
      </Card>

      <Card title="Clients by status" sub={`${tenants.length} workspaces`}>
        <SplitBar parts={[
          { label: 'Active', value: statusCount('active'), color: STATUS.good, display: String(statusCount('active')) },
          { label: 'Suspended', value: statusCount('suspended'), color: STATUS.warning, display: String(statusCount('suspended')) },
          { label: 'Terminated', value: statusCount('terminated'), color: STATUS.critical, display: String(statusCount('terminated')) },
        ]} />
      </Card>

      <Card title="Number pool" sub={`${pool.length} phone numbers`}>
        <SplitBar parts={[
          { label: 'Assigned to clients', value: assigned, color: C1, display: String(assigned) },
          ...(reserved ? [{ label: 'Reserved', value: reserved, color: C2, display: String(reserved) }] : []),
          { label: 'Free', value: free, color: REST, display: String(free) },
        ]} />
      </Card>

      <Card title="How calls ended" sub="All calls, by outcome">
        <BarList rows={countRows(data?.outcomes || [])} empty={data ? 'No calls yet' : 'Loading…'} />
      </Card>

      <Card title="Caller mood" sub="As judged by the agent after each call">
        <BarList rows={countRows(data?.sentiment || [])} empty={data ? 'No calls yet' : 'Loading…'} />
      </Card>
    </div>
  );
};
