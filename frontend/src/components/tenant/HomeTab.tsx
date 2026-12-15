import React, { useEffect, useState } from 'react';
import {
  ArrowRight, ArrowUpRight, BookOpen, Bot, Check, Clock, FlaskConical, Hash, MessageCircle, PhoneCall,
  PhoneIncoming, PhoneOutgoing, Plug, ShieldCheck, Users, Wallet, Workflow,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../services/api';
import type { Agent, AnalyticsMetrics, CallRecord, Lead } from '../../types';
import { VoiceOrb } from '../ui/VoiceOrb';

function parseServerTime(value?: string): Date | null {
  if (!value) return null;
  const iso = value.includes('T') ? value : value.replace(' ', 'T');
  const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`);
  return isNaN(d.getTime()) ? null : d;
}

function timeAgo(value?: string): string {
  const d = parseServerTime(value);
  if (!d) return '';
  const s = Math.max(0, (Date.now() - d.getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function duration(sec: number): string {
  const s = Math.round(sec || 0);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

const OUTCOME: Record<string, { label: string; cls: string }> = {
  completed: { label: 'Completed', cls: 'badge-emerald' },
  completed_graceful_exit: { label: 'Completed', cls: 'badge-emerald' },
  transferred: { label: 'Transferred', cls: 'badge-indigo' },
  escalation_failed_lead_captured: { label: 'Callback', cls: 'badge-amber' },
  ended: { label: 'Ended', cls: 'badge-cyan' },
};

const LEAD_STATUS: Record<string, string> = {
  hot: 'badge-rose', callback: 'badge-amber', warm: 'badge-indigo', cold: 'badge-cyan', converted: 'badge-emerald',
};

export const HomeTab: React.FC = () => {
  const { currentTenant, setActiveView, setIsTestCallModalOpen } = useApp();
  const tid = currentTenant.tenant_id;
  const [metrics, setMetrics] = useState<AnalyticsMetrics | null>(null);
  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [chunks, setChunks] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!tid) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([
      apiClient.getAnalyticsOverview(tid),
      apiClient.getRecentCalls(tid),
      apiClient.getLeads(tid),
      apiClient.getTenantAgents(tid),
      apiClient.getTenantKnowledge(tid),
    ]).then(([m, c, l, a, k]) => {
      if (cancelled) return;
      setMetrics(m);
      setCalls(c);
      setLeads(l);
      setAgents(a);
      setChunks(k.length);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [tid]);

  const numbers = currentTenant.assigned_numbers || [];
  const balance = Number(currentTenant.wallet_balance || 0);
  const mainAgent = agents.find((a) => a.is_default) || agents[0];
  const primaryNumber = numbers[0]?.number || currentTenant.assigned_did;

  const steps = [
    { done: agents.length > 0, title: 'Create your agent', body: 'Name, persona and greeting', view: 'agents', icon: Bot },
    { done: chunks > 0, title: 'Add knowledge', body: 'Upload a PDF or import your website', view: 'knowledge', icon: BookOpen },
    { done: numbers.length > 0, title: 'Get a phone number', body: 'Callers reach your agent here', view: 'telephony', icon: Hash },
    { done: balance >= 10, title: 'Add credits', body: 'Calls need at least 10 credits (1 credit = ₹1)', view: 'credits', icon: Wallet },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const setupComplete = doneCount === steps.length;

  const followUps = [...leads]
    .sort((a, b) => ['callback', 'hot', 'warm', 'cold', 'converted'].indexOf(a.status) - ['callback', 'hot', 'warm', 'cold', 'converted'].indexOf(b.status))
    .slice(0, 6);

  const kpis = [
    { label: 'Calls handled', value: metrics ? metrics.total_calls.toLocaleString('en-IN') : '—', icon: PhoneCall, hint: 'All time' },
    { label: 'Leads captured', value: metrics ? metrics.total_leads.toLocaleString('en-IN') : '—', icon: Users, hint: metrics ? `${metrics.lead_capture_rate}% of calls` : '' },
    { label: 'Resolved by AI', value: metrics ? `${metrics.containment_rate}%` : '—', icon: ShieldCheck, hint: 'No human transfer needed' },
    { label: 'Talk time', value: metrics ? metrics.total_airtime_formatted : '—', icon: Clock, hint: metrics ? `Avg ${duration(metrics.average_handling_time_seconds)} per call` : '' },
  ];

  return (
    <div className="qc-home">
      {/* Hero */}
      <section className="qc-hero qc-home-hero">
        <div className="qc-home-hero-text">
          <span className="qc-eyebrow">{greeting()}</span>
          <h2>{currentTenant.name || 'Your workspace'}</h2>
          <p>
            {mainAgent && primaryNumber
              ? <>Your agent <b>{mainAgent.name}</b> is answering calls on <b className="mono">{primaryNumber}</b>.</>
              : mainAgent
                ? <>Your agent <b>{mainAgent.name}</b> is ready. Add a phone number so callers can reach it.</>
                : <>Set up your first AI agent and it will start answering calls in English, Hindi and Hinglish.</>}
          </p>
          <div className="qc-home-hero-actions">
            <button type="button" className="btn btn-gradient" onClick={() => setIsTestCallModalOpen(true)}>
              <PhoneOutgoing size={16} /> Get a test call
            </button>
            <button type="button" className="btn qc-btn-ghost" onClick={() => setActiveView('livecall')}>
              <FlaskConical size={16} /> Talk in the browser
            </button>
          </div>
        </div>
        <div className="qc-home-hero-orb"><VoiceOrb size={190} state="idle" /></div>
      </section>

      {/* Setup checklist */}
      {!loading && !setupComplete && (
        <section className="card qc-setup">
          <div className="qc-setup-head">
            <div>
              <h3>Finish setting up</h3>
              <p>{doneCount} of {steps.length} done. Your agent goes live once every step is complete.</p>
            </div>
            <div className="qc-progress" aria-label={`${doneCount} of ${steps.length} steps done`}>
              <span style={{ width: `${(doneCount / steps.length) * 100}%` }} />
            </div>
          </div>
          <div className="qc-setup-steps">
            {steps.map((s, i) => {
              const Icon = s.icon;
              return (
                <button key={s.title} type="button" className={`qc-step ${s.done ? 'done' : ''}`} onClick={() => setActiveView(s.view)}>
                  <span className="qc-step-icon">{s.done ? <Check size={16} /> : <Icon size={16} />}</span>
                  <span className="qc-step-text">
                    <b>{i + 1}. {s.title}</b>
                    <span>{s.done ? 'Done' : s.body}</span>
                  </span>
                  {!s.done && <ArrowRight size={15} className="qc-step-go" />}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* KPIs */}
      <section className="qc-kpis">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <div className="qc-kpi" key={k.label}>
              <div className="qc-kpi-top"><span>{k.label}</span><Icon size={16} /></div>
              <div className={`qc-kpi-value ${loading ? 'qc-skeleton' : ''}`}>{loading ? '' : k.value}</div>
              <div className="qc-kpi-hint">{k.hint}</div>
            </div>
          );
        })}
      </section>

      {/* Activity */}
      <section className="qc-home-grid">
        <div className="card qc-list-card">
          <div className="qc-list-head">
            <h3>Recent calls</h3>
            <button type="button" className="qc-link" onClick={() => setActiveView('calls')}>All calls <ArrowUpRight size={14} /></button>
          </div>
          {loading ? (
            <div className="qc-rows">{[0, 1, 2, 3].map((i) => <div key={i} className="qc-row"><div className="qc-skeleton" style={{ height: 34, width: '100%' }} /></div>)}</div>
          ) : calls.length === 0 ? (
            <div className="qc-empty">
              <PhoneCall size={22} />
              <b>No calls yet</b>
              <span>Place a test call to hear your agent and see it here.</span>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setIsTestCallModalOpen(true)}>Place a test call</button>
            </div>
          ) : (
            <div className="qc-rows">
              {calls.slice(0, 6).map((c) => {
                const o = OUTCOME[c.outcome] || { label: c.outcome.replace(/_/g, ' '), cls: 'badge-cyan' };
                const Dir = c.direction === 'outbound' ? PhoneOutgoing : PhoneIncoming;
                return (
                  <button key={c.call_id} type="button" className="qc-row" onClick={() => setActiveView('calls')}>
                    <span className="qc-row-icon"><Dir size={15} /></span>
                    <span className="qc-row-main">
                      <b className="mono">{c.caller_number}</b>
                      <span>{c.summary ? c.summary : `${c.direction === 'outbound' ? 'Outbound' : 'Inbound'} call · ${duration(c.duration_seconds)}`}</span>
                    </span>
                    <span className={`badge ${o.cls}`}>{o.label}</span>
                    <span className="qc-row-time">{timeAgo(c.started_at)}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="card qc-list-card">
          <div className="qc-list-head">
            <h3>Leads to follow up</h3>
            <button type="button" className="qc-link" onClick={() => setActiveView('leads')}>All leads <ArrowUpRight size={14} /></button>
          </div>
          {loading ? (
            <div className="qc-rows">{[0, 1, 2].map((i) => <div key={i} className="qc-row"><div className="qc-skeleton" style={{ height: 34, width: '100%' }} /></div>)}</div>
          ) : followUps.length === 0 ? (
            <div className="qc-empty">
              <Users size={22} />
              <b>No leads yet</b>
              <span>Callers who show interest appear here automatically.</span>
            </div>
          ) : (
            <div className="qc-rows">
              {followUps.map((l) => (
                <button key={l.lead_id} type="button" className="qc-row" onClick={() => setActiveView('leads')}>
                  <span className="qc-row-icon qc-row-avatar">{(l.name || '?').slice(0, 1).toUpperCase()}</span>
                  <span className="qc-row-main">
                    <b>{l.name}</b>
                    <span>{l.reason || l.phone}</span>
                  </span>
                  <span className={`badge ${LEAD_STATUS[l.status] || 'badge-cyan'}`} style={{ textTransform: 'capitalize' }}>{l.status}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Shortcuts */}
      <section className="qc-shortcuts">
        {[
          { icon: Workflow, title: 'Workflows', body: 'Call every new lead and update your CRM automatically', view: 'workflows' },
          { icon: BookOpen, title: 'Knowledge', body: 'Teach your agent your fees, courses and policies', view: 'knowledge' },
          { icon: Plug, title: 'Integrations', body: 'Connect your CRM and see what your plan includes', view: 'integrations' },
          { icon: MessageCircle, title: 'WhatsApp', body: 'Answer chats and send your brochure', view: 'whatsapp' },
        ].map(({ icon: Icon, title, body, view }) => (
          <button key={title} type="button" className="qc-shortcut" onClick={() => setActiveView(view)}>
            <span className="qc-shortcut-icon"><Icon size={18} /></span>
            <b>{title}</b>
            <span>{body}</span>
            <ArrowRight size={15} className="qc-shortcut-go" />
          </button>
        ))}
      </section>
    </div>
  );
};
