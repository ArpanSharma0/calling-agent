import React, { useState, useEffect, useCallback, useRef } from 'react';
import type { LucideIcon } from 'lucide-react';
import { CalendarDays, CalendarRange, Clock, Contact, Database, GitBranch, Hash, Mail, MessageCircle, Phone, PhoneIncoming, Sheet, Webhook, Zap } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getSession } from '../../services/api';

interface FieldSpec {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'number' | 'select' | 'secret' | 'agent';
  default?: any;
  required?: boolean;
  help?: string;
  options?: string[];
}

interface NodeTypeSpec {
  category: string;
  label: string;
  icon: string;
  desc: string;
  outputs: string[];
  output_labels?: Record<string, string>;
  fields: FieldSpec[];
}

interface PaletteItem {
  group: string;
  type: string;
  label: string;
  config?: Record<string, any>;
}

interface WorkflowNode {
  id: string;
  type: string;
  label: string;
  config: Record<string, any>;
  position: { x: number; y: number };
}

interface WorkflowEdge {
  from: string;
  to: string;
  handle: string;
}

interface WorkflowGraph {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

interface WorkflowTemplate {
  key: string;
  name: string;
  desc: string;
  graph: WorkflowGraph;
}

interface WorkflowCatalog {
  node_types: Record<string, NodeTypeSpec>;
  palette: PaletteItem[];
  variables: { key: string; label: string }[];
  secret_mask: string;
  templates: WorkflowTemplate[];
  agents: { agent_id: string; name: string; role?: string }[];
  feature_enabled: boolean;
  google_service_account?: string;
  email_provider?: string;
  whatsapp_provider?: string;
}

interface WorkflowSummary {
  workflow_id: string;
  name: string;
  enabled: boolean;
}

interface WorkflowDetail extends WorkflowSummary {
  graph: WorkflowGraph;
  webhook_url?: string;
  problems?: string[];
}

interface WorkflowRunSummary {
  run_id: string;
  status: string;
  is_test?: boolean;
  call_status?: string;
  created_at?: string;
  lead: { name?: string; phone?: string; email?: string; interest?: string };
}

interface WorkflowRunDetail extends WorkflowRunSummary {
  next_step_at?: string;
  context: {
    lead?: { name?: string; phone?: string; email?: string; interest?: string };
    call?: { status?: string; temperature?: string; summary?: string };
  };
  log: { status: string; label: string; t?: string; detail?: string }[];
}

const STEP_ICONS: Record<string, LucideIcon> = {
  bolt: Zap,
  'phone-in': PhoneIncoming,
  phone: Phone,
  clock: Clock,
  branch: GitBranch,
  webhook: Webhook,
  hubspot: Database,
  crm: Contact,
  sheet: Sheet,
  mail: Mail,
  whatsapp: MessageCircle,
  slack: Hash,
  calendar: CalendarDays,
  notion: CalendarRange,
};

const StepIcon: React.FC<{ name?: string; size?: number }> = ({ name, size = 16 }) => {
  const Icon = STEP_ICONS[name || ''] || Zap;
  return <Icon size={size} strokeWidth={2} />;
};

const CAT_LABEL: Record<string, string> = {
  trigger: 'Trigger',
  calling: 'AI calling',
  logic: 'Logic',
  crm: 'CRM & data',
  calendar: 'Calendar',
  message: 'Message',
};

const CAT_COLOR: Record<string, string> = {
  trigger: 'var(--brown)',
  calling: 'var(--emerald)',
  logic: '#6b6259',
  crm: 'var(--brand)',
  calendar: '#0f766e',
  message: 'var(--amber)',
};

function fmtTime(s?: string) {
  if (!s) return '';
  const d = new Date(s);
  return Number.isNaN(d.getTime())
    ? s
    : d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export const WorkflowsTab: React.FC = () => {
  const { currentTenant, session, showToast, setActiveView } = useApp();
  const tenantId = currentTenant.tenant_id;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cat, setCat] = useState<WorkflowCatalog | null>(null);
  const [list, setList] = useState<WorkflowSummary[]>([]);
  const [wf, setWf] = useState<WorkflowDetail | null>(null);
  const [graph, setGraph] = useState<WorkflowGraph>({ nodes: [], edges: [] });
  const [wfName, setWfName] = useState('');
  const [dirty, setDirty] = useState(false);

  const [subTab, setSubTab] = useState<'builder' | 'templates' | 'runs'>('builder');
  const [pSearch, setPSearch] = useState('');
  const [sel, setSel] = useState<{ kind: 'node'; id: string } | { kind: 'edge'; index: number } | null>(null);
  const [hookFull, setHookFull] = useState<string | null>(null);

  // Modals
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [testModalOpen, setTestModalOpen] = useState(false);
  const [testLead, setTestLead] = useState({ name: '', phone: '', email: '', interest: '' });
  const [testRunning, setTestRunning] = useState(false);

  // Runs
  const [runs, setRuns] = useState<WorkflowRunSummary[]>([]);
  const [selectedRun, setSelectedRun] = useState<WorkflowRunDetail | null>(null);
  const pollRef = useRef<number | null>(null);

  // Canvas view & interaction
  const [view, setView] = useState({ x: 40, y: 20, z: 1 });
  const [tempLine, setTempLine] = useState<string | null>(null);
  const [hotPortNodeId, setHotPortNodeId] = useState<string | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const nodeElsRef = useRef<Record<string, HTMLDivElement | null>>({});
  const dragRef = useRef<
    | { type: 'pan'; sx: number; sy: number; vx: number; vy: number }
    | { type: 'node'; id: string; dx: number; dy: number; moved: boolean }
    | { type: 'connect'; fromId: string; handle: string }
    | null
  >(null);
  const lastFieldRef = useRef<{ el: HTMLInputElement | HTMLTextAreaElement; nodeId: string; key: string } | null>(null);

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
        // ignore
      }
      if (!res.ok) {
        const d = body?.detail || body?.message;
        throw new Error(typeof d === 'string' ? d : `Request failed (${res.status})`);
      }
      return body as T;
    },
    [tenantId, session?.role]
  );

  const spec = useCallback((type: string) => cat?.node_types[type], [cat]);
  const nodeById = useCallback((id: string) => graph.nodes.find((n) => n.id === id), [graph.nodes]);

  const outputLabel = useCallback(
    (type: string, h: string) => {
      const s = spec(type);
      return s?.output_labels?.[h] || h;
    },
    [spec]
  );

  const fitView = useCallback((nodesToFit: WorkflowNode[]) => {
    const el = canvasRef.current;
    if (!el || !nodesToFit.length) {
      setView({ x: 40, y: 20, z: 1 });
      return;
    }
    const r = el.getBoundingClientRect();
    if (!r.width) {
      setView({ x: 40, y: 20, z: 1 });
      return;
    }
    const xs = nodesToFit.map((n) => n.position.x);
    const ys = nodesToFit.map((n) => n.position.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs) + 236;
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys) + 110;
    const z = Math.min(1.05, Math.max(0.72, Math.min((r.width - 60) / (maxX - minX), (r.height - 60) / (maxY - minY))));
    setView({
      z,
      x: (r.width - (maxX - minX) * z) / 2 - minX * z,
      y: Math.max(20, Math.min(40, (r.height - (maxY - minY) * z) / 2 - minY * z)),
    });
  }, []);

  const loadList = useCallback(async () => {
    const r = await apiFetch<{ workflows: WorkflowSummary[] }>('/api/v1/workflows');
    setList(r.workflows || []);
    return r.workflows || [];
  }, [apiFetch]);

  const openWorkflow = useCallback(
    async (id: string) => {
      if (!id) return;
      const detail = await apiFetch<WorkflowDetail>(`/api/v1/workflows/${encodeURIComponent(id)}`);
      setWf(detail);
      const nextGraph = JSON.parse(JSON.stringify(detail.graph || { nodes: [], edges: [] })) as WorkflowGraph;
      setGraph(nextGraph);
      setWfName(detail.name);
      setSel(null);
      setDirty(false);
      setHookFull(null);
      requestAnimationFrame(() => fitView(nextGraph.nodes));
    },
    [apiFetch, fitView]
  );

  const boot = useCallback(async () => {
    if (!tenantId) return;
    setLoading(true);
    setError(null);
    try {
      const catalog = await apiFetch<WorkflowCatalog>('/api/v1/workflows/catalog');
      setCat(catalog);
      if (!catalog.feature_enabled) {
        setLoading(false);
        return;
      }
      const wfs = await loadList();
      if (wfs.length > 0) {
        await openWorkflow(wfs[0].workflow_id);
      } else {
        setWf(null);
        setGraph({ nodes: [], edges: [] });
        setNewModalOpen(true);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load workflows.');
    } finally {
      setLoading(false);
    }
  }, [tenantId, apiFetch, loadList, openWorkflow]);

  useEffect(() => {
    boot();
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, [boot]);

  const saveWorkflow = async (extra: Record<string, any> = {}): Promise<WorkflowDetail | null> => {
    if (!wf) return null;
    try {
      const updated = await apiFetch<WorkflowDetail>(`/api/v1/workflows/${encodeURIComponent(wf.workflow_id)}`, {
        method: 'PUT',
        body: JSON.stringify({ name: wfName.trim() || 'Untitled workflow', graph, ...extra }),
      });
      setWf(updated);
      setGraph(JSON.parse(JSON.stringify(updated.graph)));
      setWfName(updated.name);
      setDirty(false);
      await loadList();
      return updated;
    } catch (err: any) {
      showToast(err?.message || 'Save failed', 'error');
      return null;
    }
  };

  const handleToggleEnabled = async () => {
    if (!wf) return;
    const want = !wf.enabled;
    const res = await saveWorkflow({ enabled: want });
    if (res) {
      showToast(want ? 'Workflow activated & running' : 'Workflow paused & stopped', 'success');
    }
  };

  const handleDeleteWorkflow = async () => {
    if (!wf) return;
    if (!window.confirm(`Delete "${wf.name}"? Runs in progress stop picking up new steps.`)) return;
    try {
      await apiFetch(`/api/v1/workflows/${encodeURIComponent(wf.workflow_id)}`, { method: 'DELETE' });
      setWf(null);
      setDirty(false);
      const wfs = await loadList();
      if (wfs.length > 0) {
        await openWorkflow(wfs[0].workflow_id);
      } else {
        setGraph({ nodes: [], edges: [] });
        setNewModalOpen(true);
      }
      showToast('Workflow deleted', 'info');
    } catch (err: any) {
      showToast(err?.message || 'Delete failed', 'error');
    }
  };

  const createFromTemplate = async (templateKey: string | null) => {
    if (dirty && !window.confirm('Discard unsaved changes?')) return;
    try {
      const created = await apiFetch<WorkflowDetail>('/api/v1/workflows', {
        method: 'POST',
        body: JSON.stringify(templateKey ? { template: templateKey } : { name: 'New workflow' }),
      });
      setNewModalOpen(false);
      await loadList();
      await openWorkflow(created.workflow_id);
      setSubTab('builder');
      showToast('Created. Fill in the highlighted steps, then switch it on.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Could not create workflow', 'error');
    }
  };

  const loadRuns = useCallback(async () => {
    if (!wf) return;
    try {
      const r = await apiFetch<{ runs: WorkflowRunSummary[] }>(
        `/api/v1/workflows/${encodeURIComponent(wf.workflow_id)}/runs`
      );
      setRuns(r.runs || []);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load runs', 'error');
    }
  }, [wf, apiFetch, showToast]);

  const openRun = useCallback(
    async (runId: string) => {
      if (pollRef.current) window.clearInterval(pollRef.current);
      const draw = async () => {
        const r = await apiFetch<WorkflowRunDetail>(`/api/v1/workflows/runs/${encodeURIComponent(runId)}`);
        setSelectedRun(r);
        if (!['running', 'waiting'].includes(r.status)) {
          if (pollRef.current) {
            window.clearInterval(pollRef.current);
            pollRef.current = null;
          }
          loadRuns();
        }
      };
      try {
        await draw();
        pollRef.current = window.setInterval(() => {
          draw().catch(() => {
            if (pollRef.current) window.clearInterval(pollRef.current);
          });
        }, 4000);
      } catch (err: any) {
        showToast(err?.message || 'Failed to load run details', 'error');
      }
    },
    [apiFetch, loadRuns, showToast]
  );

  useEffect(() => {
    if (subTab === 'runs') {
      loadRuns();
    } else if (pollRef.current) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, [subTab, loadRuns]);

  const toWorld = (cx: number, cy: number) => {
    const r = canvasRef.current?.getBoundingClientRect();
    if (!r) return { x: 0, y: 0 };
    return { x: (cx - r.left - view.x) / view.z, y: (cy - r.top - view.y) / view.z };
  };

  const zoomAt = (factor: number, cx?: number, cy?: number) => {
    const r = canvasRef.current?.getBoundingClientRect();
    if (!r) return;
    const px = cx ?? r.left + r.width / 2;
    const py = cy ?? r.top + r.height / 2;
    setView((prev) => {
      const nz = Math.min(1.8, Math.max(0.35, prev.z * factor));
      const wx = (px - r.left - prev.x) / prev.z;
      const wy = (py - r.top - prev.y) / prev.z;
      return { z: nz, x: px - r.left - wx * nz, y: py - r.top - wy * nz };
    });
  };

  const addFromPalette = (paletteItem: PaletteItem, pt: { x: number; y: number }) => {
    if (!wf || !cat) {
      showToast('Create a workflow first', 'info');
      setNewModalOpen(true);
      return;
    }
    const s = spec(paletteItem.type);
    if (!s) return;
    if (s.category === 'trigger' && graph.nodes.some((n) => spec(n.type)?.category === 'trigger')) {
      showToast('A workflow has one trigger. Delete the current one first.', 'error');
      return;
    }
    let idx = graph.nodes.length + 1;
    while (graph.nodes.some((n) => n.id === `n${idx}`)) idx++;
    const cfg: Record<string, any> = {};
    s.fields.forEach((f) => {
      cfg[f.key] = f.default ?? '';
    });
    Object.assign(cfg, paletteItem.config || {});
    const node: WorkflowNode = {
      id: `n${idx}`,
      type: paletteItem.type,
      label: paletteItem.label === s.label ? '' : paletteItem.label,
      config: cfg,
      position: { x: Math.round(pt.x - 118), y: Math.round(pt.y - 30) },
    };
    setGraph((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
    setSel({ kind: 'node', id: node.id });
    setDirty(true);
  };

  const portPos = (n: WorkflowNode, handle: string) => {
    const el = nodeElsRef.current[n.id];
    const s = spec(n.type);
    const w = 236;
    const hgt = el ? el.offsetHeight : 76;
    if (handle === 'in' || !s) return { x: n.position.x + w / 2, y: n.position.y };
    const i = Math.max(0, s.outputs.indexOf(handle));
    return { x: n.position.x + (w * (i + 1)) / (s.outputs.length + 1), y: n.position.y + hgt };
  };

  const curve = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const dy = Math.max(40, Math.abs(b.y - a.y) / 2);
    return `M${a.x},${a.y} C${a.x},${a.y + dy} ${b.x},${b.y - dy} ${b.x},${b.y}`;
  };

  const reaches = (from: string, to: string): boolean => {
    const seen = new Set([from]);
    const st = [from];
    while (st.length) {
      const c = st.pop()!;
      if (c === to) return true;
      graph.edges
        .filter((e) => e.from === c)
        .forEach((e) => {
          if (!seen.has(e.to)) {
            seen.add(e.to);
            st.push(e.to);
          }
        });
    }
    return false;
  };

  const deleteNode = (id: string) => {
    const n = nodeById(id);
    if (!n) return;
    if (spec(n.type)?.category === 'trigger' && !window.confirm("Delete the trigger? The workflow won't start until you add one.")) {
      return;
    }
    setGraph((prev) => ({
      nodes: prev.nodes.filter((x) => x.id !== id),
      edges: prev.edges.filter((e) => e.from !== id && e.to !== id),
    }));
    setSel(null);
    setDirty(true);
  };

  const removeEdge = (index: number) => {
    setGraph((prev) => ({ ...prev, edges: prev.edges.filter((_, i) => i !== index) }));
    setSel(null);
    setDirty(true);
  };

  // Global pointermove / pointerup for canvas drag & connect
  useEffect(() => {
    const onMove = (ev: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      if (d.type === 'pan') {
        setView((prev) => ({ ...prev, x: d.vx + ev.clientX - d.sx, y: d.vy + ev.clientY - d.sy }));
      } else if (d.type === 'node') {
        const p = toWorld(ev.clientX, ev.clientY);
        const x = Math.round((p.x - d.dx) / 6) * 6;
        const y = Math.round((p.y - d.dy) / 6) * 6;
        d.moved = true;
        setGraph((prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) => (n.id === d.id ? { ...n, position: { x, y } } : n)),
        }));
      } else if (d.type === 'connect') {
        const fromNode = nodeById(d.fromId);
        if (!fromNode) return;
        const p = toWorld(ev.clientX, ev.clientY);
        setTempLine(curve(portPos(fromNode, d.handle), p));
        const targetEl = document
          .elementsFromPoint(ev.clientX, ev.clientY)
          .find((el) => el.classList && el.classList.contains('wf-node')) as HTMLElement | undefined;
        setHotPortNodeId(targetEl?.dataset.id || null);
      }
    };

    const onUp = (ev: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      if (d.type === 'node' && d.moved) {
        setDirty(true);
      } else if (d.type === 'connect') {
        const targetEl = document
          .elementsFromPoint(ev.clientX, ev.clientY)
          .find((el) => el.classList && el.classList.contains('wf-node')) as HTMLElement | undefined;
        const targetId = targetEl?.dataset.id;
        const target = targetId ? nodeById(targetId) : undefined;
        if (target && target.id !== d.fromId) {
          if (spec(target.type)?.category === 'trigger') {
            showToast('Nothing can connect into the trigger', 'error');
          } else if (reaches(target.id, d.fromId)) {
            showToast('That would loop back to an earlier step', 'error');
          } else if (graph.edges.some((e) => e.from === d.fromId && e.to === target.id && e.handle === d.handle)) {
            showToast('Already connected', 'info');
          } else {
            setGraph((prev) => ({
              ...prev,
              edges: [...prev.edges, { from: d.fromId, to: target.id, handle: d.handle }],
            }));
            setDirty(true);
          }
        }
        setTempLine(null);
        setHotPortNodeId(null);
      }
      dragRef.current = null;
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  });

  const nodeSummary = (n: WorkflowNode) => {
    const c = n.config || {};
    switch (n.type) {
      case 'trigger.lead_webhook':
        return `Webhook ${wf?.enabled ? 'enabled' : '(workflow off)'}`;
      case 'trigger.call_ended':
        return c.min_duration_seconds ? `Calls over ${c.min_duration_seconds}s` : 'Every inbound call';
      case 'call.ai_call': {
        const a = cat?.agents.find((ag) => ag.agent_id === c.agent_id);
        return `Bot: ${a ? a.name : 'default agent'}${Number(c.delay_minutes) ? ` · after ${c.delay_minutes} min` : ''}`;
      }
      case 'logic.wait':
        return `${c.minutes || 0} minutes`;
      case 'logic.condition':
        return `${c.field || '?'} ${String(c.operator || '').replace(/_/g, ' ')} ${
          ['is_empty', 'is_not_empty'].includes(c.operator) ? '' : c.value || ''
        }`;
      case 'crm.webhook':
        return c.url ? String(c.url).replace(/^https?:\/\//, '') : 'Set webhook URL';
      case 'crm.hubspot':
        return c.token ? 'Connected' : 'Add private app token';
      case 'crm.leadsquared':
        return c.access_key ? c.host : 'Add API keys';
      case 'sheets.append':
        return c.sheet_url ? c.tab || 'Sheet1' : 'Set sheet URL';
      case 'send.email':
        return c.to ? `To ${c.to}` : 'Set recipient';
      case 'send.whatsapp':
        return (c.to ? `To ${c.to}` : 'Set recipient') + (c.template_name ? ` · ${c.template_name}` : '');
      case 'notify.slack':
        return c.webhook_url ? 'Channel connected' : 'Add Slack webhook';
      case 'calendar.google':
        return c.calendar_id ? `Calendar: ${c.calendar_id}` : 'Set Calendar ID';
      case 'calendar.notion':
        return c.database_id ? 'Notion database connected' : 'Add Notion secret & DB ID';
      case 'calendar.calcom':
        return c.event_type_id ? `Event #${c.event_type_id}` : 'Add Cal.com key & Event ID';
      default:
        return '';
    }
  };

  const nodeProblem = (n: WorkflowNode) => {
    const s = spec(n.type);
    if (!s) return false;
    return (
      s.fields.some((f) => f.required && !String(n.config[f.key] ?? '').trim()) ||
      (n.type === 'send.whatsapp' && !n.config.template_name && !n.config.text)
    );
  };

  const updateNodeField = (nodeId: string, key: string, value: any) => {
    setGraph((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, config: { ...n.config, [key]: value } } : n)),
    }));
    setDirty(true);
  };

  const insertVar = (varKey: string) => {
    const token = `{{${varKey}}}`;
    const lf = lastFieldRef.current;
    if (!lf || !document.body.contains(lf.el)) {
      navigator.clipboard?.writeText(token);
      showToast(`Copied ${token}`, 'info');
      return;
    }
    const el = lf.el;
    const s = el.selectionStart ?? el.value.length;
    const e = el.selectionEnd ?? el.value.length;
    const nextVal = el.value.slice(0, s) + token + el.value.slice(e);
    updateNodeField(lf.nodeId, lf.key, nextVal);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + token.length, s + token.length);
    });
  };

  const fetchWebhookSecret = async (rotate = false) => {
    if (!wf) return null;
    const r = await apiFetch<{ webhook_url: string }>(
      `/api/v1/workflows/${encodeURIComponent(wf.workflow_id)}/webhook-secret${rotate ? '?rotate=true' : ''}`,
      { method: 'POST' }
    );
    setHookFull(r.webhook_url);
    return r.webhook_url;
  };

  const handleTestRun = async () => {
    if (!wf) return;
    if (!testLead.phone.trim() && !testLead.email.trim()) {
      showToast('Enter a phone number or email', 'warning');
      return;
    }
    setTestRunning(true);
    try {
      if (dirty) {
        const saved = await saveWorkflow();
        if (!saved) {
          setTestRunning(false);
          return;
        }
      }
      const r = await apiFetch<{ run_id: string }>(`/api/v1/workflows/${encodeURIComponent(wf.workflow_id)}/test`, {
        method: 'POST',
        body: JSON.stringify({ lead: testLead }),
      });
      setTestModalOpen(false);
      showToast('Test run started!', 'success');
      setSubTab('runs');
      await loadRuns();
      await openRun(r.run_id);
    } catch (err: any) {
      showToast(err?.message || 'Test run failed', 'error');
    } finally {
      setTestRunning(false);
    }
  };

  if (loading) {
    return (
      <div className="card" style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
        Loading Workflows…
      </div>
    );
  }

  if (error || !cat) {
    return (
      <div className="card" style={{ padding: '24px' }}>
        <h3 style={{ marginBottom: '8px' }}>Could not load Workflows</h3>
        <p style={{ color: 'var(--rose)', fontSize: '0.9rem', marginBottom: '12px' }}>{error || 'Unknown error'}</p>
        <button type="button" className="btn btn-primary btn-sm" onClick={boot}>
          Retry
        </button>
      </div>
    );
  }

  if (!cat.feature_enabled) {
    return (
      <div className="card" style={{ padding: '32px', textAlign: 'center' }}>
        <div style={{ fontSize: '2.5rem', marginBottom: '10px' }}></div>
        <h3 style={{ marginBottom: '6px' }}>Workflows aren&apos;t enabled on your plan</h3>
        <p style={{ color: 'var(--text-muted)', maxWidth: '480px', margin: '0 auto 18px', fontSize: '0.88rem' }}>
          Automate what happens after a new lead or an inbound call: AI calling, HubSpot, LeadSquared, Google Sheets,
          email, WhatsApp and Slack.
        </p>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={async () => {
            try {
              await apiFetch('/api/v1/tenant/feature-requests', {
                method: 'POST',
                body: JSON.stringify({ feature: 'workflows', note: 'Requested from Workflows tab' }),
              });
              showToast('Request sent to the QwickCall team', 'success');
            } catch (err: any) {
              showToast(err?.message || 'Failed to send request', 'error');
            }
          }}
        >
          Request Workflows
        </button>
      </div>
    );
  }

  const selectedNode = sel?.kind === 'node' ? nodeById(sel.id) : undefined;
  const selectedSpec = selectedNode ? spec(selectedNode.type) : undefined;
  const triggerNode = graph.nodes.find((n) => spec(n.type)?.category === 'trigger');

  const runBadge = (st: string) => {
    if (st === 'completed') return 'badge-emerald';
    if (st === 'running' || st === 'waiting') return 'badge-amber';
    return 'badge-rose';
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* TOOLBAR */}
      <div
        className="card"
        style={{
          padding: '12px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', flex: 1 }}>
          <select
            className="form-control"
            style={{ width: 'auto', minWidth: '210px', maxWidth: '260px' }}
            value={wf?.workflow_id || ''}
            onChange={(e) => {
              if (dirty && !window.confirm('Discard unsaved changes?')) return;
              openWorkflow(e.target.value);
            }}
          >
            {list.length === 0 ? (
              <option value="">No workflows yet</option>
            ) : (
              list.map((w) => (
                <option key={w.workflow_id} value={w.workflow_id}>
                  {w.name}{w.enabled ? ' (on)' : ''}
                </option>
              ))
            )}
          </select>

          <input
            className="form-control"
            style={{ width: 'auto', minWidth: '200px', maxWidth: '280px', fontWeight: 700 }}
            value={wfName}
            onChange={(e) => {
              setWfName(e.target.value);
              setDirty(true);
            }}
            placeholder="Workflow name"
          />

          {dirty && (
            <span className="badge badge-amber" style={{ fontSize: '0.75rem' }}>
              Unsaved changes
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm ${wf?.enabled ? 'btn-primary' : 'btn-outline'}`}
            onClick={handleToggleEnabled}
            disabled={!wf}
            style={
              wf?.enabled
                ? { background: 'var(--emerald)', borderColor: 'var(--emerald)', color: '#fff' }
                : undefined
            }
          >
            {wf?.enabled ? 'On' : 'Off'}
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => saveWorkflow().then((r) => r && showToast('Saved', 'success'))} disabled={!wf}>
            Save
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setTestModalOpen(true)} disabled={!wf}>
            ▶ Test run
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setNewModalOpen(true)}>
            + New
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            style={{ color: 'var(--rose)', borderColor: 'rgba(158, 55, 48, 0.35)' }}
            onClick={handleDeleteWorkflow}
            disabled={!wf}
          >
            Delete
          </button>
        </div>
      </div>

      {/* PROBLEMS BANNER */}
      {wf?.problems && wf.problems.length > 0 && (
        <div
          style={{
            background: 'var(--amber-bg)',
            color: 'var(--amber)',
            border: '1px solid rgba(148, 95, 24, 0.22)',
            borderRadius: '10px',
            padding: '10px 14px',
            fontSize: '0.84rem',
          }}
        >
          <strong>Before switching on:</strong> {wf.problems.slice(0, 6).join(' · ')}
        </div>
      )}

      {/* SUB-TABS */}
      <div style={{ display: 'flex', gap: '8px' }}>
        {(['builder', 'templates', 'runs'] as const).map((t) => (
          <button
            key={t}
            type="button"
            className={`btn btn-sm ${subTab === t ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setSubTab(t)}
          >
            {t === 'builder' ? 'Builder' : t === 'templates' ? 'Templates' : 'Runs'}
          </button>
        ))}
      </div>

      {/* BUILDER VIEW */}
      {subTab === 'builder' && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '230px minmax(0, 1fr) 320px',
            gap: '14px',
            minHeight: '620px',
          }}
        >
          {/* LEFT PALETTE */}
          <div className="card" style={{ padding: '14px', overflowY: 'auto', maxHeight: '660px' }}>
            <input
              className="form-control"
              style={{ marginBottom: '10px', fontSize: '0.82rem' }}
              value={pSearch}
              onChange={(e) => setPSearch(e.target.value)}
              placeholder="Search steps…"
            />
            {(() => {
              let lastGroup = '';
              const items = cat.palette.filter((p) => {
                const s = spec(p.type);
                const q = pSearch.trim().toLowerCase();
                return !q || `${p.label} ${s?.label || ''} ${s?.desc || ''}`.toLowerCase().includes(q);
              });
              if (items.length === 0) {
                return <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>No steps match.</p>;
              }
              return items.map((p, idx) => {
                const s = spec(p.type);
                const showGroup = p.group !== lastGroup;
                lastGroup = p.group;
                return (
                  <React.Fragment key={`${p.type}-${idx}`}>
                    {showGroup && (
                      <div
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 800,
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          color: 'var(--text-muted)',
                          margin: '12px 0 6px',
                        }}
                      >
                        {p.group}
                      </div>
                    )}
                    <button
                      type="button"
                      draggable
                      title={s?.desc}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/json', JSON.stringify(p));
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onClick={() => {
                        const r = canvasRef.current?.getBoundingClientRect();
                        const pt = r ? toWorld(r.left + r.width / 2, r.top + r.height / 3) : { x: 240, y: 120 };
                        addFromPalette(p, pt);
                      }}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '8px 10px',
                        marginBottom: '6px',
                        borderRadius: '9px',
                        border: '1px solid var(--border)',
                        background: 'var(--bg-card)',
                        color: 'var(--text-primary)',
                        fontSize: '0.82rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <span style={{ display: 'inline-flex', color: 'var(--brand)' }}><StepIcon name={s?.icon} /></span>
                      <span>{p.label}</span>
                    </button>
                  </React.Fragment>
                );
              });
            })()}
          </div>

          {/* CENTER CANVAS */}
          <div
            ref={canvasRef}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
            }}
            onDrop={(e) => {
              e.preventDefault();
              const raw = e.dataTransfer.getData('application/json');
              if (!raw) return;
              try {
                const item = JSON.parse(raw) as PaletteItem;
                addFromPalette(item, toWorld(e.clientX, e.clientY));
              } catch {
                // ignore
              }
            }}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              if ((e.target as HTMLElement).closest('.wf-node,.wf-zoom,.wf-elabel')) return;
              setSel(null);
              dragRef.current = { type: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y };
            }}
            onWheel={(e) => {
              e.preventDefault();
              if (e.ctrlKey || e.metaKey) {
                zoomAt(e.deltaY < 0 ? 1.1 : 1 / 1.1, e.clientX, e.clientY);
              } else {
                setView((prev) => ({ ...prev, x: prev.x - e.deltaX, y: prev.y - e.deltaY }));
              }
            }}
            style={{
              position: 'relative',
              overflow: 'hidden',
              borderRadius: '14px',
              border: '1px solid var(--border)',
              backgroundColor: 'var(--bg-card)',
              backgroundImage: 'radial-gradient(var(--border-accent) 1px, transparent 1px)',
              backgroundPosition: `${view.x}px ${view.y}px`,
              backgroundSize: `${18 * view.z}px ${18 * view.z}px`,
              minHeight: '620px',
              userSelect: 'none',
            }}
          >
            {graph.nodes.length === 0 && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--text-muted)',
                  fontSize: '0.9rem',
                  pointerEvents: 'none',
                }}
              >
                Click or drag a step from the left palette to start building.
              </div>
            )}

            <div
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                transformOrigin: '0 0',
                transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})`,
              }}
            >
              {/* SVG EDGES */}
              <svg
                width="4000"
                height="4000"
                style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }}
              >
                {graph.edges.map((e, i) => {
                  const a = nodeById(e.from);
                  const b = nodeById(e.to);
                  if (!a || !b) return null;
                  const d = curve(portPos(a, e.handle), portPos(b, 'in'));
                  const isSel = sel?.kind === 'edge' && sel.index === i;
                  return (
                    <g key={`${e.from}-${e.to}-${e.handle}-${i}`} style={{ pointerEvents: 'auto', cursor: 'pointer' }}>
                      <path
                        d={d}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={14}
                        onPointerDown={(ev) => {
                          ev.stopPropagation();
                          setSel({ kind: 'edge', index: i });
                        }}
                      />
                      <path
                        d={d}
                        fill="none"
                        stroke={isSel ? 'var(--rose)' : 'var(--brown)'}
                        strokeWidth={isSel ? 3 : 2}
                        onPointerDown={(ev) => {
                          ev.stopPropagation();
                          setSel({ kind: 'edge', index: i });
                        }}
                      />
                    </g>
                  );
                })}
                {tempLine && (
                  <path d={tempLine} fill="none" stroke="var(--brown)" strokeWidth={2} strokeDasharray="5 5" />
                )}
              </svg>

              {/* EDGE LABELS */}
              {graph.edges.map((e, i) => {
                const a = nodeById(e.from);
                const b = nodeById(e.to);
                if (!a || !b) return null;
                const sA = spec(a.type);
                const isSel = sel?.kind === 'edge' && sel.index === i;
                if ((sA?.outputs.length || 0) <= 1 && !isSel) return null;
                const p2 = portPos(b, 'in');
                return (
                  <button
                    key={`lbl-${i}`}
                    type="button"
                    className="wf-elabel"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      if (isSel) removeEdge(i);
                      else setSel({ kind: 'edge', index: i });
                    }}
                    style={{
                      position: 'absolute',
                      left: `${p2.x}px`,
                      top: `${p2.y - 20}px`,
                      transform: 'translate(-50%, -50%)',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: '999px',
                      border: `1px solid ${isSel ? 'var(--rose)' : 'var(--border-accent)'}`,
                      background: isSel ? 'var(--rose-bg)' : 'var(--bg-surface)',
                      color: isSel ? 'var(--rose)' : 'var(--text-primary)',
                      cursor: 'pointer',
                    }}
                  >
                    {isSel ? '✕ Remove' : outputLabel(a.type, e.handle)}
                  </button>
                );
              })}

              {/* NODES */}
              {graph.nodes.map((n) => {
                const s = spec(n.type);
                if (!s) return null;
                const isSel = sel?.kind === 'node' && sel.id === n.id;
                const hasProb = nodeProblem(n);
                const catColor = CAT_COLOR[s.category] || 'var(--brown)';
                return (
                  <div
                    key={n.id}
                    ref={(el) => {
                      nodeElsRef.current[n.id] = el;
                    }}
                    data-id={n.id}
                    className="wf-node"
                    onPointerDown={(ev) => {
                      if (ev.button !== 0) return;
                      ev.stopPropagation();
                      const portEl = (ev.target as HTMLElement).closest('.wf-port-out') as HTMLElement | null;
                      if (portEl) {
                        dragRef.current = { type: 'connect', fromId: n.id, handle: portEl.dataset.h || 'out' };
                        return;
                      }
                      if ((ev.target as HTMLElement).closest('.wf-port-in')) return;
                      setSel({ kind: 'node', id: n.id });
                      const start = toWorld(ev.clientX, ev.clientY);
                      dragRef.current = {
                        type: 'node',
                        id: n.id,
                        dx: start.x - n.position.x,
                        dy: start.y - n.position.y,
                        moved: false,
                      };
                    }}
                    style={{
                      position: 'absolute',
                      left: `${n.position.x}px`,
                      top: `${n.position.y}px`,
                      width: '236px',
                      background: 'var(--bg-surface)',
                      border: `2px solid ${isSel ? 'var(--accent)' : hasProb ? 'var(--amber)' : 'var(--border)'}`,
                      borderTop: `4px solid ${catColor}`,
                      borderRadius: '12px',
                      padding: '10px 12px',
                      boxShadow: isSel ? 'var(--shadow-lg)' : 'var(--shadow-sm)',
                      cursor: 'grab',
                    }}
                  >
                    {s.category !== 'trigger' && (
                      <span
                        className="wf-port-in"
                        title="Input"
                        style={{
                          position: 'absolute',
                          top: '-7px',
                          left: '50%',
                          transform: 'translateX(-50%)',
                          width: '12px',
                          height: '12px',
                          borderRadius: '50%',
                          background: hotPortNodeId === n.id ? 'var(--brown)' : 'var(--bg-surface)',
                          border: '2px solid var(--brown)',
                        }}
                      />
                    )}
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                      <span style={{ display: 'inline-flex', color: 'var(--brand)' }}><StepIcon name={s.icon} size={17} /></span>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: '0.68rem', fontWeight: 800, textTransform: 'uppercase', color: catColor }}>
                          {CAT_LABEL[s.category] || s.category}
                        </div>
                        <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)', wordBreak: 'break-word' }}>
                          {n.label || s.label}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px', wordBreak: 'break-word' }}>
                          {nodeSummary(n)}
                        </div>
                      </div>
                    </div>

                    {s.outputs.length > 1 && (
                      <div style={{ display: 'flex', justifyContent: 'space-around', marginTop: '8px', paddingTop: '4px', borderTop: '1px solid var(--border-subtle)' }}>
                        {s.outputs.map((h) => (
                          <span key={h} style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                            {outputLabel(n.type, h)}
                          </span>
                        ))}
                      </div>
                    )}

                    {s.outputs.map((h, i) => (
                      <span
                        key={h}
                        className="wf-port-out"
                        data-h={h}
                        title={`Drag from ${outputLabel(n.type, h)} to another step`}
                        style={{
                          position: 'absolute',
                          bottom: '-7px',
                          left: `${((i + 1) * 100) / (s.outputs.length + 1)}%`,
                          transform: 'translateX(-50%)',
                          width: '12px',
                          height: '12px',
                          borderRadius: '50%',
                          background: 'var(--brown)',
                          border: '2px solid #fff',
                          cursor: 'crosshair',
                        }}
                      />
                    ))}
                  </div>
                );
              })}
            </div>

            {/* ZOOM CONTROLS */}
            <div
              className="wf-zoom"
              style={{
                position: 'absolute',
                right: '12px',
                bottom: '12px',
                display: 'flex',
                gap: '4px',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border)',
                borderRadius: '10px',
                padding: '4px',
                boxShadow: 'var(--shadow-sm)',
              }}
            >
              <button type="button" className="btn btn-outline btn-sm" onClick={() => zoomAt(1.2)}>
                +
              </button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => zoomAt(1 / 1.2)}>
                −
              </button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => fitView(graph.nodes)}>
                Fit
              </button>
            </div>
          </div>

          {/* RIGHT INSPECTOR */}
          <div className="card" style={{ padding: '16px', overflowY: 'auto', maxHeight: '660px' }}>
            {!wf ? (
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Create or pick a workflow.</p>
            ) : !selectedNode || !selectedSpec ? (
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 800, margin: '0 0 8px' }}>{wf.name}</h3>
                <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
                  <span className="badge badge-indigo">{graph.nodes.length} steps</span>
                  <span className={`badge ${wf.enabled ? 'badge-emerald' : 'badge-amber'}`}>
                    {wf.enabled ? 'On' : 'Off'}
                  </span>
                </div>
                <p style={{ fontSize: '0.83rem', color: 'var(--text-muted)', marginBottom: '14px' }}>
                  Click a step on the canvas to edit it. Drag from a step&apos;s bottom dot to connect it to the next
                  step. {triggerNode ? '' : 'Add a trigger from the left to start.'}
                </p>

                {triggerNode?.type === 'trigger.lead_webhook' && (
                  <div
                    style={{
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border)',
                      borderRadius: '10px',
                      padding: '12px',
                      marginBottom: '14px',
                    }}
                  >
                    <h4 style={{ fontSize: '0.85rem', fontWeight: 700, margin: '0 0 6px' }}>Your lead webhook</h4>
                    <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: '0 0 8px' }}>
                      Send JSON or form fields with <b>phone</b>, <b>name</b>, <b>email</b>, and interest.
                    </p>
                    <code
                      style={{
                        display: 'block',
                        padding: '8px',
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border)',
                        borderRadius: '8px',
                        fontSize: '0.74rem',
                        wordBreak: 'break-all',
                      }}
                    >
                      {hookFull || wf.webhook_url || 'Save the workflow first'}
                    </code>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '8px' }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => fetchWebhookSecret(false).catch((e) => showToast(e.message, 'error'))}
                      >
                        Show full URL
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={async () => {
                          try {
                            const u = hookFull || (await fetchWebhookSecret(false));
                            if (u) {
                              await navigator.clipboard.writeText(u);
                              showToast('Webhook URL copied', 'success');
                            }
                          } catch (e: any) {
                            showToast(e.message, 'error');
                          }
                        }}
                      >
                        Copy
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => {
                          if (!window.confirm('Create a new secret? The old URL stops working immediately.')) return;
                          fetchWebhookSecret(true)
                            .then(() => showToast('New URL created', 'success'))
                            .catch((e) => showToast(e.message, 'error'));
                        }}
                      >
                        New secret
                      </button>
                    </div>
                  </div>
                )}

                <h4 style={{ fontSize: '0.85rem', fontWeight: 700, margin: '0 0 6px' }}>How it works</h4>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Each lead runs through the steps from the trigger down. <b>Call the lead</b> waits for the call to
                  finish, then continues on <b>Completed</b> or <b>Not completed</b>, with the call summary available to
                  later steps.
                </p>
              </div>
            ) : (
              <div>
                <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', marginBottom: '12px' }}>
                  <span style={{ display: 'inline-flex', color: 'var(--brand)' }}><StepIcon name={selectedSpec.icon} size={20} /></span>
                  <div>
                    <h3 style={{ fontSize: '0.98rem', fontWeight: 800, margin: 0 }}>{selectedSpec.label}</h3>
                    <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: '3px 0 0' }}>
                      {selectedSpec.desc}
                    </p>
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Step name</label>
                  <input
                    className="form-control"
                    value={selectedNode.label || ''}
                    placeholder={selectedSpec.label}
                    onChange={(e) => {
                      const val = e.target.value.slice(0, 80);
                      setGraph((prev) => ({
                        ...prev,
                        nodes: prev.nodes.map((n) => (n.id === selectedNode.id ? { ...n, label: val } : n)),
                      }));
                      setDirty(true);
                    }}
                  />
                </div>

                {selectedNode.type === 'sheets.append' && (
                  <div
                    style={{
                      padding: '10px',
                      borderRadius: '8px',
                      background: cat.google_service_account ? 'var(--emerald-bg)' : 'var(--amber-bg)',
                      color: cat.google_service_account ? 'var(--emerald)' : 'var(--amber)',
                      fontSize: '0.78rem',
                      marginBottom: '12px',
                    }}
                  >
                    {cat.google_service_account ? (
                      <>
                        Share your sheet (Editor) with:
                        <div style={{ fontFamily: 'var(--font-mono)', wordBreak: 'break-all', marginTop: '4px' }}>
                          {cat.google_service_account}
                        </div>
                      </>
                    ) : (
                      "Google Sheets isn't set up on this QwickCall server yet."
                    )}
                  </div>
                )}

                {selectedNode.type === 'call.ai_call' && (
                  <div
                    style={{
                      padding: '10px',
                      borderRadius: '8px',
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border)',
                      fontSize: '0.78rem',
                      marginBottom: '12px',
                    }}
                  >
                    Calls follow your calling hours, retries, and wallet balance from{' '}
                    <button
                      type="button"
                      onClick={() => setActiveView('integrations')}
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        color: 'var(--brown)',
                        fontWeight: 700,
                        textDecoration: 'underline',
                        cursor: 'pointer',
                      }}
                    >
                      Integrations &amp; Plan
                    </button>
                    .
                  </div>
                )}

                {selectedSpec.fields.map((f) => {
                  const val = selectedNode.config[f.key] ?? '';
                  return (
                    <div key={f.key} className="form-group">
                      <label className="form-label">
                        {f.label}
                        {f.required && <span style={{ color: 'var(--rose)' }}> *</span>}
                      </label>
                      {f.type === 'textarea' ? (
                        <textarea
                          className="form-control"
                          style={{ minHeight: '90px', fontSize: '0.8rem' }}
                          value={val}
                          onFocus={(e) => {
                            lastFieldRef.current = { el: e.currentTarget, nodeId: selectedNode.id, key: f.key };
                          }}
                          onChange={(e) => updateNodeField(selectedNode.id, f.key, e.target.value)}
                        />
                      ) : f.type === 'number' ? (
                        <input
                          type="number"
                          min={0}
                          className="form-control"
                          value={val}
                          onChange={(e) =>
                            updateNodeField(
                              selectedNode.id,
                              f.key,
                              e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value, 10) || 0)
                            )
                          }
                        />
                      ) : f.type === 'select' ? (
                        <select
                          className="form-control"
                          value={val}
                          onChange={(e) => updateNodeField(selectedNode.id, f.key, e.target.value)}
                        >
                          {(f.options || []).map((o) => {
                            const lbl =
                              f.key === 'field'
                                ? cat.variables.find((v) => v.key === o)?.label || o
                                : String(o).replace(/_/g, ' ');
                            return (
                              <option key={o} value={o}>
                                {lbl}
                              </option>
                            );
                          })}
                        </select>
                      ) : f.type === 'agent' ? (
                        <select
                          className="form-control"
                          value={val}
                          onChange={(e) => updateNodeField(selectedNode.id, f.key, e.target.value)}
                        >
                          <option value="">Default agent</option>
                          {cat.agents.map((a) => (
                            <option key={a.agent_id} value={a.agent_id}>
                              {a.name}
                              {a.role ? ` · ${a.role}` : ''}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type={f.type === 'secret' ? 'password' : 'text'}
                          autoComplete="off"
                          className="form-control"
                          value={val}
                          onFocus={(e) => {
                            if (f.type !== 'secret') {
                              lastFieldRef.current = { el: e.currentTarget, nodeId: selectedNode.id, key: f.key };
                            }
                          }}
                          onChange={(e) => updateNodeField(selectedNode.id, f.key, e.target.value)}
                        />
                      )}
                      {f.type === 'secret' && val === cat.secret_mask && (
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                          Saved securely. Type a new value to replace it.
                        </div>
                      )}
                      {f.help && (
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '4px' }}>{f.help}</div>
                      )}
                    </div>
                  );
                })}

                {selectedSpec.category !== 'trigger' &&
                  selectedSpec.category !== 'logic' &&
                  selectedNode.type !== 'call.ai_call' && (
                    <details style={{ margin: '6px 0 14px' }}>
                      <summary style={{ cursor: 'pointer', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                        Insert a variable
                      </summary>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '8px' }}>
                        {cat.variables.map((v) => (
                          <button
                            key={v.key}
                            type="button"
                            className="btn btn-outline btn-sm"
                            style={{ fontSize: '0.72rem', padding: '3px 7px' }}
                            title={v.label}
                            onClick={() => insertVar(v.key)}
                          >
                            {`{{${v.key}}}`}
                          </button>
                        ))}
                      </div>
                    </details>
                  )}

                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ color: 'var(--rose)', borderColor: 'rgba(158, 55, 48, 0.35)', width: '100%' }}
                  onClick={() => deleteNode(selectedNode.id)}
                >
                  Delete step
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TEMPLATES VIEW */}
      {subTab === 'templates' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
          {cat.templates.map((t) => (
            <div key={t.key} className="card" style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <h4 style={{ margin: 0, fontWeight: 800 }}>{t.name}</h4>
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)' }}>{t.desc}</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {t.graph.nodes.map((n) => {
                  const s = spec(n.type);
                  return (
                    <span key={n.id} className="badge badge-indigo" style={{ fontSize: '0.72rem' }}>
                      <span style={{ display: 'inline-flex', verticalAlign: '-3px', marginRight: 6, color: 'var(--brand)' }}><StepIcon name={s?.icon} size={14} /></span>{n.label || s?.label}
                    </span>
                  );
                })}
              </div>
              <div style={{ marginTop: 'auto', paddingTop: '6px' }}>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => createFromTemplate(t.key)}>
                  Use this template →
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* RUNS VIEW */}
      {subTab === 'runs' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.1fr) minmax(0, 0.9fr)', gap: '16px' }}>
          <div className="card" style={{ padding: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800 }}>Recent runs</h3>
              <button type="button" className="btn btn-outline btn-sm" onClick={loadRuns}>
                ↻ Refresh
              </button>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Lead</th>
                    <th>Status</th>
                    <th>Call</th>
                    <th>Started</th>
                  </tr>
                </thead>
                <tbody>
                  {runs.length === 0 ? (
                    <tr>
                      <td colSpan={4} style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '24px' }}>
                        No runs yet. Use &ldquo;Test run&rdquo; or send a lead to the webhook.
                      </td>
                    </tr>
                  ) : (
                    runs.map((r) => (
                      <tr key={r.run_id} onClick={() => openRun(r.run_id)} style={{ cursor: 'pointer' }}>
                        <td>
                          <strong>{r.lead?.name || r.lead?.phone || r.lead?.email || 'Lead'}</strong>
                          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                            {r.lead?.phone || ''} {r.lead?.email || ''}
                          </div>
                        </td>
                        <td>
                          <span className={`badge ${runBadge(r.status)}`}>{r.status}</span>
                          {r.is_test && (
                            <span className="badge badge-indigo" style={{ marginLeft: '4px' }}>
                              test
                            </span>
                          )}
                        </td>
                        <td style={{ fontSize: '0.82rem' }}>{(r.call_status || '').replace(/_/g, ' ')}</td>
                        <td style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{fmtTime(r.created_at)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card" style={{ padding: '18px' }}>
            {!selectedRun ? (
              <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
                Click a run on the left to inspect its step-by-step execution log.
              </div>
            ) : (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800 }}>
                      {selectedRun.context?.lead?.name || selectedRun.context?.lead?.phone || 'Lead'}
                    </h3>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {selectedRun.context?.lead?.phone || ''} {selectedRun.context?.lead?.email || ''}
                      {selectedRun.context?.lead?.interest ? ` · ${selectedRun.context.lead.interest}` : ''}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <span className={`badge ${runBadge(selectedRun.status)}`}>{selectedRun.status}</span>
                    {['running', 'waiting'].includes(selectedRun.status) && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        style={{ color: 'var(--rose)' }}
                        onClick={async () => {
                          if (!window.confirm('Stop this workflow run?')) return;
                          await apiFetch(`/api/v1/workflows/runs/${encodeURIComponent(selectedRun.run_id)}/cancel`, {
                            method: 'POST',
                          });
                          showToast('Workflow run stopped', 'info');
                          await loadRuns();
                          await openRun(selectedRun.run_id);
                        }}
                      >
                        Stop
                      </button>
                    )}
                  </div>
                </div>

                {selectedRun.context?.call?.summary && (
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border)',
                      fontSize: '0.82rem',
                      marginBottom: '12px',
                    }}
                  >
                    <b>Call:</b> {selectedRun.context.call.status} · {selectedRun.context.call.temperature || ''}
                    <br />
                    {selectedRun.context.call.summary}
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {(selectedRun.log || []).map((l, idx) => (
                    <div key={idx} style={{ paddingLeft: '12px', borderLeft: '2px solid var(--border-accent)' }}>
                      <div style={{ fontSize: '0.84rem', fontWeight: 700 }}>
                        {l.label}{' '}
                        <span style={{ fontWeight: 400, fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                          {fmtTime(l.t)}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{l.detail}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* NEW WORKFLOW MODAL */}
      {newModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setNewModalOpen(false);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(28, 24, 21, 0.6)',
            backdropFilter: 'blur(6px)',
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div className="card" style={{ width: '100%', maxWidth: '720px', maxHeight: '85vh', overflowY: 'auto', padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <h3 style={{ margin: 0, fontWeight: 800 }}>Create a workflow</h3>
                <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                  Start from a ready-made template or a blank canvas.
                </p>
              </div>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setNewModalOpen(false)}>
                ✕
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
              {cat.templates.map((t) => (
                <div key={t.key} style={{ border: '1px solid var(--border)', borderRadius: '10px', padding: '14px' }}>
                  <h4 style={{ margin: '0 0 6px', fontWeight: 700 }}>{t.name}</h4>
                  <p style={{ margin: '0 0 12px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>{t.desc}</p>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => createFromTemplate(t.key)}>
                    Use template →
                  </button>
                </div>
              ))}
              <div style={{ border: '1px dashed var(--border-accent)', borderRadius: '10px', padding: '14px' }}>
                <h4 style={{ margin: '0 0 6px', fontWeight: 700 }}>Start from scratch</h4>
                <p style={{ margin: '0 0 12px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  An empty canvas with a &ldquo;New lead&rdquo; trigger.
                </p>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => createFromTemplate(null)}>
                  Blank workflow
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TEST RUN MODAL */}
      {testModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setTestModalOpen(false);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(28, 24, 21, 0.6)',
            backdropFilter: 'blur(6px)',
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div className="card" style={{ width: '100%', maxWidth: '460px', padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h3 style={{ margin: 0, fontWeight: 800 }}>Test this workflow</h3>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setTestModalOpen(false)}>
                ✕
              </button>
            </div>
            <div className="form-group">
              <label className="form-label">Lead name</label>
              <input
                className="form-control"
                value={testLead.name}
                onChange={(e) => setTestLead((p) => ({ ...p, name: e.target.value }))}
                placeholder="Test Lead"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Phone number</label>
              <input
                className="form-control"
                value={testLead.phone}
                onChange={(e) => setTestLead((p) => ({ ...p, phone: e.target.value }))}
                placeholder="+919876543210"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Email</label>
              <input
                className="form-control"
                value={testLead.email}
                onChange={(e) => setTestLead((p) => ({ ...p, email: e.target.value }))}
                placeholder="test@example.com"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Interested in</label>
              <input
                className="form-control"
                value={testLead.interest}
                onChange={(e) => setTestLead((p) => ({ ...p, interest: e.target.value }))}
                placeholder="Product / Course"
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setTestModalOpen(false)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary btn-sm" disabled={testRunning} onClick={handleTestRun}>
                {testRunning ? 'Running test…' : 'Save & run test'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
