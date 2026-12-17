import { engineOfVoice } from './voices';
import type {
  UserRole,
  Tenant,
  Agent,
  Reseller,
  TelephonyDID,
  CallRecord,
  CallTranscriptTurn,
  Lead,
  FinancialOverview,
  ResellerOverview,
  SystemStatus,
  KnowledgeChunk,
  AnalyticsMetrics,
  DoNotCallList,
} from '../types';

const API_BASE = import.meta.env.VITE_API_URL || '';

// ---------------------------------------------------------------------------
// Session: a single signed JWT. Role and tenant/reseller identity are read from
// its claims; the server re-validates them on every request.
// ---------------------------------------------------------------------------
const TOKEN_KEY = 'qwickcall_token';
const LEGACY_KEYS = [
  'qwickcall_admin_token', 'qwickcall_reseller_token', 'qwickcall_logged_in',
  'qwickcall_active_role', 'qwickcall_role', 'qwickcall_tenant_id',
];
export const UNAUTHORIZED_EVENT = 'qwickcall:unauthorized';

/** Public WebSocket URL Exotel's Voicebot applet streams call audio to. */
export function mediaStreamUrl(): string {
  const origin = API_BASE || window.location.origin;
  return `${origin.replace(/^http/, 'ws').replace(/\/$/, '')}/media-stream`;
}

export interface SessionInfo {
  token: string;
  role: UserRole;
  tenantId?: string;
  resellerId?: string;
  email?: string;
  expiresAt?: number;
  /** Set when a platform admin opened this client workspace from the admin console. */
  openedByAdmin?: string;
}

function decodeJwtPayload(token: string): Record<string, any> | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
    return JSON.parse(atob(b64));
  } catch {
    return null;
  }
}

function sessionFromToken(token: string | null): SessionInfo | null {
  if (!token) return null;
  const claims = decodeJwtPayload(token);
  if (!claims) return null;
  if (typeof claims.exp === 'number' && claims.exp * 1000 <= Date.now()) return null;
  let role: UserRole | null = null;
  if (claims.role === 'superadmin' || claims.role === 'admin') role = 'admin';
  else if (claims.role === 'reseller' && claims.reseller_id) role = 'reseller';
  else if (claims.role === 'tenant' && claims.tenant_id) role = 'tenant';
  if (!role) return null;
  return {
    token,
    role,
    tenantId: claims.tenant_id,
    resellerId: claims.reseller_id,
    email: claims.email,
    expiresAt: typeof claims.exp === 'number' ? claims.exp * 1000 : undefined,
    openedByAdmin: typeof claims.opened_by_admin === 'string' ? claims.opened_by_admin : undefined,
  };
}

function readToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getSession(): SessionInfo | null {
  return sessionFromToken(readToken());
}

function storeToken(token: string, remember: boolean): SessionInfo | null {
  clearSession();
  const session = sessionFromToken(token);
  if (!session) return null;
  try {
    (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
  } catch {
    // Storage unavailable (private mode): the session lasts for this page load only
  }
  memoryToken = token;
  return session;
}

let memoryToken: string | null = null;

export function clearSession(): void {
  memoryToken = null;
  try {
    // A client workspace the admin opened lives only in this tab: signing out of it must not sign the
    // admin out of their own console in the other tab.
    const tabToken = sessionStorage.getItem(TOKEN_KEY);
    if (tabToken && decodeJwtPayload(tabToken)?.opened_by_admin) {
      sessionStorage.removeItem(TOKEN_KEY);
      return;
    }
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    LEGACY_KEYS.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
}

function getAuthHeader(): Record<string, string> {
  const token = readToken() || memoryToken;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const getAdminAuthHeader = getAuthHeader;
const getResellerAuthHeader = getAuthHeader;

/** fetch wrapper for authenticated calls: an expired or revoked session signs the user out. */
async function authFetch(input: string, init?: RequestInit): Promise<Response> {
  const token = readToken() || memoryToken;
  const headers = new Headers(init?.headers);
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const mergedInit: RequestInit = {
    ...init,
    headers,
  };
  const res = await fetch(input, mergedInit);
  if (res.status === 401 && token) {
    const url = typeof input === 'string' ? input : '';
    // Do not log out the user on public/simulator endpoints
    if (!url.includes('/login') && !url.includes('/sim/')) {
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    }
  }
  return res;
}

/** The server's own error text (plan limits, validation, permissions), falling back to a plain message. */
async function errorText(res: Response, fallback: string): Promise<string> {
  const data = await res.json().catch(() => ({} as any));
  const detail = data?.message || data?.detail;
  if (typeof detail === 'string' && detail) return detail;
  if (Array.isArray(data?.errors) && data.errors[0]?.message) return `${data.message || fallback} (${data.errors[0].message})`;
  return `${fallback} (HTTP ${res.status})`;
}

export interface ApiResult {
  success: boolean;
  message?: string;
}

async function login(path: string, body: Record<string, string>, remember: boolean, fallbackError: string): Promise<{ ok: true; session: SessionInfo; data: any } | { ok: false; message: string }> {
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.token) {
      const session = storeToken(data.token, remember);
      if (session) return { ok: true, session, data };
      return { ok: false, message: 'The server returned an unusable session token.' };
    }
    return { ok: false, message: data.message || data.detail || fallbackError };
  } catch (e: any) {
    return { ok: false, message: e?.message || 'Network connection failed' };
  }
}

export const apiClient = {
  // ---------------------------------------------------------------------------
  // Session & Authentication
  // ---------------------------------------------------------------------------
  loginTenant(username: string, password: string, remember = true) {
    return login('/api/v1/tenant/login', { username, password }, remember, 'Invalid tenant credentials');
  },

  /** Sign-up step 1: emails a 6-digit code to this address. */
  async sendSignupCode(email: string): Promise<{ ok: boolean; message: string }> {
    try {
      const res = await fetch(`${API_BASE}/api/v1/tenant/register/code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      if (res.ok) return { ok: true, message: '' };
      return { ok: false, message: await errorText(res, 'Couldn’t send the code') };
    } catch (e: any) {
      return { ok: false, message: e?.message || 'Network connection failed' };
    }
  },

  /** Forgot password step 2: the emailed code becomes a one-time token for the set-password page. */
  async verifyResetCode(email: string, code: string): Promise<{ ok: true; token: string } | { ok: false; message: string }> {
    try {
      const res = await fetch(`${API_BASE}/api/v1/tenant/password/verify-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code }),
      });
      if (res.ok) return { ok: true, token: (await res.json()).token };
      return { ok: false, message: await errorText(res, 'That code is wrong or has expired') };
    } catch (e: any) {
      return { ok: false, message: e?.message || 'Network connection failed' };
    }
  },

  /** Forgot password step 1: emails a code. Always "ok" for a well-formed request, whether or not the email has an account. */
  async forgotPassword(email: string): Promise<{ ok: boolean; message: string }> {
    try {
      const res = await fetch(`${API_BASE}/api/v1/tenant/password/forgot`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      if (res.ok) return { ok: true, message: '' };
      return { ok: false, message: await errorText(res, 'Couldn’t send the code') };
    } catch (e: any) {
      return { ok: false, message: e?.message || 'Network connection failed' };
    }
  },

  /** Who a welcome / reset link is for, if it is still valid. */
  async passwordLinkInfo(token: string): Promise<{ ok: true; data: { purpose: string; business_name: string; email: string } } | { ok: false; message: string }> {
    try {
      const res = await fetch(`${API_BASE}/api/v1/tenant/password/link?token=${encodeURIComponent(token)}`);
      if (res.ok) return { ok: true, data: await res.json() };
      return { ok: false, message: await errorText(res, 'This link has expired or was already used. Ask for a new one.') };
    } catch (e: any) {
      return { ok: false, message: e?.message || 'Network connection failed' };
    }
  },

  /** Set a password from a welcome / reset link; signs the client in. */
  async setPasswordWithLink(token: string, password: string): Promise<{ ok: true; session: SessionInfo; data: any } | { ok: 'saved'; message: string } | { ok: false; message: string }> {
    try {
      const res = await fetch(`${API_BASE}/api/v1/tenant/password/set`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      if (!res.ok) return { ok: false, message: await errorText(res, 'Couldn’t save your password') };
      const data = await res.json();
      if (!data.token) return { ok: 'saved', message: data.message || 'Password saved. Please sign in.' };
      const session = storeToken(data.token, true);
      if (!session) return { ok: false, message: 'The server returned an unusable session token.' };
      return { ok: true, session, data };
    } catch (e: any) {
      return { ok: false, message: e?.message || 'Network connection failed' };
    }
  },

  /** Sign-up step 2: with the right emailed code, creates a trial workspace and signs the new client in. */
  async registerTenant(businessName: string, email: string, password: string, code: string): Promise<{ ok: true; session: SessionInfo; data: any } | { ok: false; message: string }> {
    try {
      const res = await fetch(`${API_BASE}/api/v1/tenant/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ business_name: businessName, email, password, code }),
      });
      if (!res.ok) return { ok: false, message: await errorText(res, 'Couldn’t create your account') };
      return login('/api/v1/tenant/login', { username: email, password }, true, 'Account created. Please sign in.');
    } catch (e: any) {
      return { ok: false, message: e?.message || 'Network connection failed' };
    }
  },

  /** Public website demo chat (no login). Uses VITE_DEMO_TENANT_ID, else the server's DEFAULT_TENANT_ID. */
  async startDemoChat(language = 'en-IN'): Promise<{ session_id: string; greeting: string; agent_name?: string } | null> {
    try {
      const tenant = import.meta.env.VITE_DEMO_TENANT_ID || undefined;
      const res = await fetch(`${API_BASE}/api/v1/chat/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenant_id: tenant, language }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      return { session_id: data.session_id, greeting: data.greeting, agent_name: data.agent_name };
    } catch {
      return null;
    }
  },

  /** Landing page: one in-character reply from a sample counselor (persona and facts live on the server). */
  async personaChat(persona: string, messages: { role: 'user' | 'assistant'; content: string }[], language?: string): Promise<string | null> {
    try {
      const res = await fetch(`${API_BASE}/api/v1/demo/persona-chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ persona, messages: messages.slice(-12).map((m) => ({ role: m.role, content: m.content.slice(0, 500) })), language }),
      });
      if (!res.ok) {
        console.warn(`[QwickCall] persona-chat returned ${res.status}; using the written fallback reply. Is the backend running the latest code?`);
        return null;
      }
      const data = await res.json();
      return typeof data.reply === 'string' && data.reply.trim() ? data.reply.trim() : null;
    } catch (e) {
      console.warn('[QwickCall] persona-chat unreachable; using the written fallback reply.', e);
      return null;
    }
  },

  /**
   * Landing page: the same reply streamed. `onEvent` gets {d} for each piece of text as it is generated and {s} for each
   * finished sentence, which is ready to speak. Resolves true if the reply completed, false if it failed before any text.
   */
  async personaChatStream(
    persona: string,
    messages: { role: 'user' | 'assistant'; content: string }[],
    language: string | undefined,
    onEvent: (ev: { d?: string; s?: string }) => void,
  ): Promise<boolean> {
    let gotText = false;
    try {
      const res = await fetch(`${API_BASE}/api/v1/demo/persona-chat/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ persona, messages: messages.slice(-12).map((m) => ({ role: m.role, content: m.content.slice(0, 500) })), language }),
      });
      if (!res.ok || !res.body) {
        console.warn(`[QwickCall] persona-chat/stream returned ${res.status}. Is the backend running the latest code?`);
        return false;
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (value) buf += dec.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf('\n')) !== -1) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          const ev = JSON.parse(line) as { d?: string; s?: string; done?: boolean; error?: string };
          if (ev.error) return gotText;
          if (ev.d) gotText = true;
          if (ev.d || ev.s) onEvent(ev);
          if (ev.done) return true;
        }
        if (done) return gotText;
      }
    } catch (e) {
      console.warn('[QwickCall] persona-chat/stream failed.', e);
      return gotText;
    }
  },

  /** Test lab: one sentence in the agent's configured voice (Edge, Sarvam, Deepgram or ElevenLabs), streamed for an <audio> element. */
  labVoiceUrl(text: string, voiceId?: string): string {
    return `${API_BASE}/api/sim/voice?${new URLSearchParams({ text: text.slice(0, 300), ...(voiceId ? { voice_id: voiceId } : {}) }).toString()}`;
  },

  /** Landing page: a streamed MP3 of one counselor sentence, for an <audio> element to play as it downloads. */
  counselorVoiceUrl(text: string, lang?: string): string {
    return `${API_BASE}/api/v1/demo/voice?${new URLSearchParams({ text: text.slice(0, 240), ...(lang ? { lang } : {}) }).toString()}`;
  },

  async sendDemoChat(sessionId: string, message: string, language = 'en-IN'): Promise<string | null> {
    try {
      const tenant = import.meta.env.VITE_DEMO_TENANT_ID || undefined;
      const res = await fetch(`${API_BASE}/api/v1/chat/message`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenant_id: tenant, session_id: sessionId, message, language }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data.reply || null;
    } catch {
      return null;
    }
  },

  loginAdmin(email: string, password: string, remember = true) {
    return login('/api/v1/admin/login', { email, password }, remember, 'SuperAdmin authentication failed');
  },

  loginReseller(email: string, password: string, remember = true) {
    return login('/api/v1/reseller/login', { email, password }, remember, 'Partner agency authentication failed');
  },

  // ---------------------------------------------------------------------------
  // System Health & Telephony Status
  // ---------------------------------------------------------------------------
  async getSystemStatus(): Promise<SystemStatus> {
    try {
      const res = await authFetch(`${API_BASE}/api/sim/system-status`);
      if (res.ok) {
        const data = await res.json();
        return {
          sip_status: data.exotel_configured || data.groq_configured ? 'healthy' : 'degraded',
          sip_latency_ms: 0,
          active_tts: data.tts_engine || '',
          redis_cache_active: false,
          cached_faqs_count: 0,
          ram_rag_status: 'online',
          groq_configured: data.groq_configured,
          deepgram_configured: data.deepgram_configured,
          sarvam_configured: data.sarvam_configured,
          exotel_configured: data.exotel_configured,
          default_escalation_number: data.default_escalation_number,
        };
      }
    } catch (e) {
      console.warn('Error fetching system status:', e);
    }
    return {
      sip_status: 'offline',
      sip_latency_ms: 0,
      active_tts: '',
      redis_cache_active: false,
      cached_faqs_count: 0,
      ram_rag_status: 'warmup',
    };
  },

  // ---------------------------------------------------------------------------
  // Analytics Overview (Calls, Containment, Airtime, Leads)
  // ---------------------------------------------------------------------------
  async getAnalyticsOverview(tenantId?: string): Promise<AnalyticsMetrics> {
    try {
      const url = tenantId
        ? `${API_BASE}/api/analytics/overview?tenant_id=${encodeURIComponent(tenantId)}`
        : `${API_BASE}/api/analytics/overview`;
      const res = await authFetch(url, { headers: getAuthHeader() });
      if (res.ok) {
        const json = await res.json();
        if (json.status === 'success' && json.metrics) {
          return json.metrics;
        }
      }
    } catch (e) {
      console.warn('Error fetching analytics overview:', e);
    }
    return {
      total_calls: 0,
      transferred_calls: 0,
      containment_rate: 0,
      total_leads: 0,
      lead_capture_rate: 0,
      total_airtime_seconds: 0,
      total_airtime_formatted: '0m',
      average_handling_time_seconds: 0,
      estimated_cost_inr: 0,
      sentiment_breakdown: {},
    };
  },

  // ---------------------------------------------------------------------------
  // Calls, Logs, & Turn-by-Turn Audio Transcripts
  // ---------------------------------------------------------------------------
  async getRecentCalls(tenantId?: string): Promise<CallRecord[]> {
    try {
      const url = tenantId
        ? `${API_BASE}/api/call/recent?tenant_id=${encodeURIComponent(tenantId)}`
        : `${API_BASE}/api/call/recent`;
      const res = await authFetch(url, { headers: getAuthHeader() });
      if (res.ok) {
        const json = await res.json();
        const rawCalls = Array.isArray(json.calls) ? json.calls : (Array.isArray(json) ? json : []);
        if (rawCalls.length > 0) {
          return rawCalls.map((c: any) => {
            const dur = Math.round(c.duration || 0);
            const billableMin = Math.max(1, Math.ceil(dur / 60));
            return {
              call_id: c.call_id || `call_${Date.now()}`,
              tenant_id: c.tenant_id || tenantId || '',
              caller_number: c.caller_number || c.caller || 'Unknown',
              agent_name: c.agent_name || 'AI Agent',
              direction: c.direction || (c.call_id?.startsWith('sip_out') ? 'outbound' : 'inbound'),
              duration_seconds: dur,
              billable_minutes: billableMin,
              cost_inr: c.cost_inr ?? 0,
              outcome: c.transferred ? 'transferred' : (c.outcome || 'completed'),
              sentiment: c.sentiment || 'neutral',
              summary: c.summary || '',
              started_at: c.start_time || c.started_at || '',
              transferred_to: c.transferred_to || undefined,
              transferred: !!c.transferred,
            };
          });
        }
      }
    } catch (e) {
      console.warn('Error fetching recent calls:', e);
    }
    return [];
  },

  async getActiveCalls(): Promise<CallRecord[]> {
    try {
      const res = await authFetch(`${API_BASE}/api/call/active-calls`, { headers: getAuthHeader() });
      if (res.ok) {
        const json = await res.json();
        return Array.isArray(json.calls) ? json.calls : [];
      }
    } catch (e) {
      console.warn('Error fetching active calls:', e);
    }
    return [];
  },

  async getCallTranscript(callId: string): Promise<CallTranscriptTurn[]> {
    try {
      const res = await authFetch(`${API_BASE}/api/call/${encodeURIComponent(callId)}/transcript`, { headers: getAuthHeader() });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.transcripts)) {
          return json.transcripts.map((t: any, idx: number) => ({
            turn_index: t.turn_index ?? idx + 1,
            speaker: t.speaker || (idx % 2 === 0 ? 'agent' : 'caller'),
            text: t.text || '',
            timestamp: t.timestamp || `Turn ${idx + 1}`,
            latency_ms: t.latency_ms,
          }));
        }
      }
    } catch (e) {
      console.warn('Error fetching call transcript:', e);
    }
    return [];
  },

  async triggerOutboundCall(phoneNumber: string, tenantId: string): Promise<{ success: boolean; call_id?: string; message: string }> {
    try {
      const res = await authFetch(`${API_BASE}/api/call/outbound`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        body: JSON.stringify({
          phone_number: phoneNumber,
          tenant_id: tenantId,
          stream_mode: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        return {
          success: true,
          call_id: data.call_id,
          message: data.message || `Outbound call dialed to ${phoneNumber}!`,
        };
      }
      return {
        success: false,
        message: data.message || data.detail || `Telephony server returned ${res.status}: Call could not be initiated.`,
      };
    } catch (e: any) {
      console.warn('Error placing outbound call:', e);
      return {
        success: false,
        message: e?.message || 'Network connection failed while reaching Asterisk trunk.',
      };
    }
  },

  // ---------------------------------------------------------------------------
  // Leads CRM Pipeline
  // ---------------------------------------------------------------------------
  async getLeads(tenantId?: string): Promise<Lead[]> {
    try {
      const url = tenantId
        ? `${API_BASE}/api/v1/tenant/leads?tenant_id=${encodeURIComponent(tenantId)}`
        : `${API_BASE}/api/v1/tenant/leads`;
      const res = await authFetch(url, { headers: getAuthHeader() });
      if (res.ok) {
        const json = await res.json();
        const rawLeads = Array.isArray(json.leads) ? json.leads : (Array.isArray(json) ? json : []);
        if (rawLeads.length > 0) {
          return rawLeads.map((l: any) => ({
            lead_id: l.lead_id || `ld_${Date.now()}`,
            tenant_id: l.tenant_id || tenantId || '',
            name: l.name || `Caller (${l.phone?.slice(-4) || 'Lead'})`,
            phone: l.phone || '',
            email: l.email,
            reason: l.reason || l.summary || '',
            status: l.status || 'warm',
            captured_at: l.created_at || l.captured_at || '',
            call_id: l.call_id,
          }));
        }
      }
    } catch (e) {
      console.warn('Error fetching leads:', e);
    }
    return [];
  },

  async updateLeadStatus(leadId: string, status: string): Promise<boolean> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/tenant/leads/${encodeURIComponent(leadId)}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        body: JSON.stringify({ status }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async createLead(payload: {
    tenant_id: string;
    name: string;
    phone: string;
    reason?: string;
    status?: string;
  }): Promise<{ success: boolean; lead_id?: string; message?: string }> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/tenant/leads`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        return { success: true, lead_id: json.lead_id, message: json.message };
      }
      return { success: false, message: json.detail || json.message || 'Failed to create lead.' };
    } catch (e: any) {
      return { success: false, message: e?.message || 'Network error creating lead.' };
    }
  },

  // ---------------------------------------------------------------------------
  // AI Agents Configuration & DID Routing
  // ---------------------------------------------------------------------------
  async getTenantAgents(tenantId: string): Promise<Agent[]> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/tenant/${encodeURIComponent(tenantId)}/agents`, {
        headers: getAuthHeader(),
      });
      if (res.ok) {
        const json = await res.json();
        const rawAgents = Array.isArray(json.agents) ? json.agents : (Array.isArray(json) ? json : []);
        if (rawAgents.length > 0) {
          return rawAgents.map((ag: any) => ({
            agent_id: ag.agent_id,
            tenant_id: ag.tenant_id || tenantId,
            name: ag.name,
            role: ag.role_title || ag.role || 'AI Voice Agent',
            role_title: ag.role_title,
            language: ag.language || 'hi-IN',
            voice_engine: ag.voice_engine || engineOfVoice(ag.voice_id),
            voice_id: ag.voice_id && ag.voice_id !== 'default' ? ag.voice_id : 'en-IN-NeerjaNeural',
            system_prompt: ag.persona || ag.system_prompt || '',
            persona: ag.persona,
            welcome_message: ag.greeting || ag.welcome_message || '',
            greeting: ag.greeting,
            assigned_did: ag.assigned_did,
            active: ag.is_active !== undefined ? ag.is_active : true,
            is_active: ag.is_active !== undefined ? ag.is_active : true,
            is_default: !!ag.is_default,
            temperature: ag.temperature ?? 0.3,
            escalation_number: ag.escalation_number || '',
          }));
        }
      }
    } catch (e) {
      console.warn('Error fetching agents:', e);
    }
    return [];
  },

  async saveAgent(agent: Agent): Promise<ApiResult> {
    try {
      const payload = {
        name: agent.name,
        role_title: agent.role || agent.role_title,
        persona: agent.system_prompt || agent.persona,
        greeting: agent.welcome_message || agent.greeting,
        escalation_number: agent.escalation_number,
        voice_id: agent.voice_id,
        language: agent.language,
        is_default: agent.is_default,
      };
      const res = await authFetch(`${API_BASE}/api/v1/tenant/${encodeURIComponent(agent.tenant_id)}/agents/${encodeURIComponent(agent.agent_id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        return { success: true };
      }
      return { success: false, message: await errorText(res, 'Couldn’t save the agent') };
    } catch (e: any) {
      return { success: false, message: e?.message || 'Network error while saving the agent.' };
    }
  },

  async createAgent(agentData: Partial<Agent>): Promise<{ agent: Agent | null; message?: string }> {
    const tenantId = agentData.tenant_id;
    if (!tenantId) return { agent: null, message: 'No workspace selected.' };
    try {
      const payload = {
        name: agentData.name,
        role_title: agentData.role || agentData.role_title || 'AI Agent',
        persona: agentData.system_prompt || agentData.persona || '',
        greeting: agentData.welcome_message || agentData.greeting || '',
        escalation_number: agentData.escalation_number || undefined,
        voice_id: agentData.voice_id || 'en-IN-NeerjaNeural',
        language: agentData.language || 'hi-IN',
        is_default: !!agentData.is_default,
        assign_to_did: agentData.assigned_did,
      };
      const res = await authFetch(`${API_BASE}/api/v1/tenant/${encodeURIComponent(tenantId)}/agents`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const json = await res.json();
        return { agent: { ...(agentData as Agent), agent_id: json.agent_id, tenant_id: tenantId, name: json.name || agentData.name || '' } };
      }
      return { agent: null, message: await errorText(res, 'Couldn’t create the agent') };
    } catch (e: any) {
      return { agent: null, message: e?.message || 'Network error while creating the agent.' };
    }
  },

  // ---------------------------------------------------------------------------
  // Tenant Workspace, Assigned DIDs & Telephony Settings
  // ---------------------------------------------------------------------------
  async getTenantDetails(tenantId: string): Promise<Tenant | null> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/tenant/details/${encodeURIComponent(tenantId)}`, {
        headers: getAuthHeader(),
      });
      if (res.ok) {
        const data = await res.json();
        const primaryNumber = Array.isArray(data.assigned_numbers) && data.assigned_numbers.length > 0
          ? data.assigned_numbers[0].number
          : '';
        return {
          tenant_id: data.tenant_id,
          name: data.business_name || data.tenant_id,
          company_name: data.business_name || data.tenant_id,
          email: data.email || '',
          phone: primaryNumber,
          reseller_id: data.reseller_id ?? null,
          reseller_name: data.reseller_name ?? null,
          wallet_balance: data.wallet_balance ?? 0,
          rate_per_min: data.rate_per_min ?? 0,
          telephony_mode: data.telephony_mode || 'master_pool',
          assigned_did: primaryNumber,
          assigned_numbers: data.assigned_numbers || [],
          human_escalation_number: data.human_escalation_number || '',
          status: data.status || 'active',
          plan: data.plan || 'growth',
          brochure_url: data.brochure_url,
          brochure_title: data.brochure_title,
          sender_email: data.sender_email,
          sender_name: data.sender_name,
          reply_to_email: data.reply_to_email,
          email_subject: data.email_subject,
          has_custom_smtp: data.has_custom_smtp,
          smtp_host: data.smtp_host,
          smtp_port: data.smtp_port,
          smtp_user: data.smtp_user,
        };
      }
    } catch (e) {
      console.warn('Error fetching tenant details:', e);
    }
    return null;
  },

  async getAllTenants(): Promise<Tenant[]> {
    try {
      const res = await authFetch(`${API_BASE}/api/sim/tenants`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.tenants)) {
          return data.tenants.map((t: any) => ({
            tenant_id: t.tenant_id,
            name: t.business_name,
            company_name: t.business_name,
            email: t.email || '',
            wallet_balance: t.wallet_balance ?? 0,
            rate_per_min: t.rate_per_min ?? 0,
            telephony_mode: t.telephony_mode || 'master_pool',
            assigned_did: t.phone_numbers?.[0] || (typeof t.numbers === 'string' ? t.numbers.split(',')[0].trim() : ''),
            status: 'active',
            plan: t.plan || 'starter',
          }));
        }
      }
    } catch (e) {
      console.warn('Error fetching tenants list:', e);
    }
    return [];
  },

  async getAvailableNumbers(): Promise<TelephonyDID[]> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/tenant/available-numbers`, {
        headers: getAuthHeader(),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.numbers)) {
          return data.numbers.map((n: any, idx: number) => ({
            id: `did_${idx}_${n.number}`,
            did_number: n.number,
            provider: n.vendor === 'rpdigital' ? 'Asterisk / RP Digital' : 'Exotel',
            status: 'available',
            sip_extension: n.sip_extension,
          }));
        }
      }
    } catch (e) {
      console.warn('Error fetching available numbers:', e);
    }
    return [];
  },

  async assignNumber(tenantId: string, phoneNumber: string, agentId?: string): Promise<ApiResult> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/tenant/assign-number`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        body: JSON.stringify({
          tenant_id: tenantId,
          phone_number: phoneNumber,
          agent_id: agentId,
        }),
      });
      return res.ok ? { success: true } : { success: false, message: await errorText(res, 'Couldn’t assign that number') };
    } catch (e: any) {
      return { success: false, message: e?.message || 'Network error while assigning the number.' };
    }
  },

  // Do Not Call list: numbers the AI agent must never ring
  async getDoNotCall(tenantId: string, search = ''): Promise<DoNotCallList> {
    const q = new URLSearchParams({ tenant_id: tenantId, search });
    const res = await authFetch(`${API_BASE}/api/v1/tenant/do-not-call?${q}`, { headers: getAuthHeader() });
    if (!res.ok) throw new Error(await errorText(res, 'Couldn’t load the Do Not Call list'));
    return res.json();
  },

  async addDoNotCall(tenantId: string, phones: string[]): Promise<{ added: number; already_listed: number; invalid: string[] }> {
    const res = await authFetch(`${API_BASE}/api/v1/tenant/do-not-call`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
      body: JSON.stringify({ tenant_id: tenantId, phones }),
    });
    if (!res.ok) throw new Error(await errorText(res, 'Couldn’t add those numbers'));
    return res.json();
  },

  async removeDoNotCall(tenantId: string, phone: string): Promise<void> {
    const q = new URLSearchParams({ tenant_id: tenantId, phone });
    const res = await authFetch(`${API_BASE}/api/v1/tenant/do-not-call?${q}`, { method: 'DELETE', headers: getAuthHeader() });
    if (!res.ok) throw new Error(await errorText(res, 'Couldn’t remove that number'));
  },

  async unassignNumber(tenantId: string, phoneNumber: string): Promise<boolean> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/tenant/unassign-number`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        body: JSON.stringify({
          tenant_id: tenantId,
          phone_number: phoneNumber,
        }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async assignAgentToDid(tenantId: string, phoneNumber: string, agentId: string): Promise<boolean> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/tenant/assign-agent-to-did`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        body: JSON.stringify({
          tenant_id: tenantId,
          phone_number: phoneNumber,
          agent_id: agentId,
        }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async updateTelephonySettings(settingsData: {
    tenant_id: string;
    telephony_mode: string;
    exotel_account_sid?: string;
    exotel_api_key?: string;
    exotel_api_token?: string;
    exotel_caller_id?: string;
    escalation_number?: string;
  }): Promise<ApiResult> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/tenant/telephony-settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        body: JSON.stringify(settingsData),
      });
      return res.ok ? { success: true } : { success: false, message: await errorText(res, 'Couldn’t save phone settings') };
    } catch (e: any) {
      return { success: false, message: e?.message || 'Network error while saving phone settings.' };
    }
  },

  // ---------------------------------------------------------------------------
  // Knowledge Base & RAG Vectorizer
  // ---------------------------------------------------------------------------
  async getTenantKnowledge(tenantId: string): Promise<KnowledgeChunk[]> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/tenant/knowledge?tenant_id=${encodeURIComponent(tenantId)}`, {
        headers: getAuthHeader(),
      });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.chunks)) {
          return json.chunks.map((c: any) => ({
            chunk_id: c.chunk_id,
            source_doc: c.source_doc || 'document',
            chunk_text: c.chunk_text || '',
            doc_type: c.doc_type || 'pdf_business_overview',
            created_at: c.created_at,
          }));
        }
      }
    } catch (e) {
      console.warn('Error fetching tenant knowledge:', e);
    }
    return [];
  },

  async uploadTeamPdf(file: File, tenantId: string): Promise<{ success: boolean; message?: string; team_routing?: any[]; primary_escalation_number?: string }> {
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('tenant_id', tenantId);

      const res = await authFetch(`${API_BASE}/api/v1/tenant/upload-team-pdf`, {
        method: 'POST',
        headers: getAuthHeader(),
        body: formData,
      });
      if (res.ok) {
        const json = await res.json();
        return { ...json, success: true };
      }
      return { success: false, message: await errorText(res, 'Team directory upload failed') };
    } catch (e: any) {
      return { success: false, message: e?.message || 'Network error while uploading.' };
    }
  },

  async previewAgentVoice(text: string, voiceEngine?: string, voiceId?: string, language?: string): Promise<string | null> {
    try {
      const params = new URLSearchParams({
        text,
        ...(voiceEngine ? { voice_engine: voiceEngine } : {}),
        ...(voiceId ? { voice_id: voiceId } : {}),
        ...(language ? { language } : {}),
      });
      const res = await fetch(`${API_BASE}/api/sim/preview-tts?${params.toString()}`);
      if (res.ok) {
        const blob = await res.blob();
        return URL.createObjectURL(blob);
      }
    } catch (e) {
      console.warn('Error fetching audio preview:', e);
    }
    return null;
  },

  async uploadKnowledgePdf(file: File, tenantId: string): Promise<{ success: boolean; chunks_count?: number; message?: string }> {
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('tenant_id', tenantId);

      const res = await authFetch(`${API_BASE}/api/v1/tenant/upload-knowledge-pdf`, {
        method: 'POST',
        headers: getAuthHeader(),
        body: formData,
      });
      if (res.ok) {
        const json = await res.json();
        return { success: true, chunks_count: json.chunks_indexed, message: json.message };
      }
      return { success: false, message: await errorText(res, 'PDF upload failed') };
    } catch (e: any) {
      return { success: false, message: e?.message || 'Network error while uploading.' };
    }
  },

  async scrapeWebsite(url: string, tenantId: string): Promise<{ success: boolean; chunks_count?: number; message?: string }> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/tenant/scrape-website`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        // The server reads website_url; sending "url" made every crawl fail validation
        body: JSON.stringify({ website_url: url, tenant_id: tenantId }),
      });
      if (res.ok) {
        const json = await res.json();
        return { success: true, chunks_count: json.chunks_indexed, message: json.message };
      }
      return { success: false, message: await errorText(res, 'Website import failed') };
    } catch (e: any) {
      return { success: false, message: e?.message || 'Network error while importing the website.' };
    }
  },

  async updateMessagingSettings(data: {
    tenant_id: string;
    sender_name?: string;
    sender_email?: string;
    reply_to_email?: string;
    brochure_url?: string;
    brochure_title?: string;
    email_subject?: string;
    smtp_host?: string;
    smtp_port?: number;
    smtp_user?: string;
    smtp_password?: string;
    remove_smtp?: boolean;
  }): Promise<{ success: boolean; message: string; settings?: any }> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/tenant/messaging-settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      return { success: res.ok, message: json.message || json.detail || (res.ok ? 'Settings updated' : 'Failed to save settings'), settings: json.settings };
    } catch (e: any) {
      return { success: false, message: e.message || 'Failed to update messaging settings' };
    }
  },

  async testSmtpConnection(tenantId: string, destinationEmail: string): Promise<{ success: boolean; message: string; details?: any }> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/tenant/test-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        body: JSON.stringify({ tenant_id: tenantId, destination_email: destinationEmail }),
      });
      const json = await res.json();
      return { success: res.ok, message: json.message || json.detail || 'Test email dispatched', details: json.details };
    } catch (e: any) {
      return { success: false, message: e.message || 'Failed to trigger test email' };
    }
  },

  async uploadBrochurePdf(file: File, tenantId: string, title?: string): Promise<{ success: boolean; message: string; brochure_url?: string; brochure_title?: string }> {
    try {
      const formData = new FormData();
      formData.append('tenant_id', tenantId);
      formData.append('file', file);
      if (title) formData.append('title', title);

      const res = await authFetch(`${API_BASE}/api/v1/tenant/upload-brochure`, {
        method: 'POST',
        headers: getAuthHeader(),
        body: formData,
      });
      const json = await res.json();
      return { success: res.ok, message: json.message || 'Brochure uploaded successfully', brochure_url: json.brochure_url, brochure_title: json.brochure_title };
    } catch (e: any) {
      return { success: false, message: e.message || 'Brochure upload failed' };
    }
  },

  // ---------------------------------------------------------------------------
  // Simulator & AI Reasoning Engine
  // ---------------------------------------------------------------------------
  async sendSimulatorTurn(sessionId: string | null, message: string, tenantId: string): Promise<{ ok: boolean; session_id?: string; reply: string; latency_ms?: number; sentiment: string; audio_url?: string }> {
    const started = performance.now();
    try {
      const res = await authFetch(`${API_BASE}/api/v1/simulator/turn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        body: JSON.stringify({
          session_id: sessionId || undefined,
          user_text: message,
          message,
          tenant_id: tenantId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        return {
          ok: true,
          session_id: data.session_id,
          reply: data.reply || data.response || data.agent_response || '',
          latency_ms: data.latency_ms ?? Math.round(performance.now() - started),
          sentiment: data.escalate ? 'escalate' : (data.sentiment || 'neutral'),
          audio_url: data.audio_url,
        };
      }
      return { ok: false, reply: data.message || data.detail || `Simulator returned ${res.status}.`, sentiment: 'neutral' };
    } catch (e: any) {
      console.warn('Error sending simulator turn to backend:', e);
      return { ok: false, reply: e?.message || 'Network connection failed.', sentiment: 'neutral' };
    }
  },

  async startSimulatorSession(tenantId: string): Promise<{ session_id: string; greeting: string; voice_id: string } | null> {
    try {
      const res = await authFetch(`${API_BASE}/api/sim/start?tenant_id=${encodeURIComponent(tenantId)}`, {
        method: 'POST',
        headers: getAuthHeader(),
      });
      if (res.ok) {
        const data = await res.json();
        return { session_id: data.session_id, greeting: data.greeting || '', voice_id: data.voice_id || 'default' };
      }
    } catch (e) {
      console.warn('Error starting simulator session:', e);
    }
    return null;
  },

  async setPlatformTtsEngine(engine: 'deepgram' | 'sarvam'): Promise<{ success: boolean; message: string }> {
    try {
      const res = await authFetch(`${API_BASE}/api/sim/set-tts?engine=${encodeURIComponent(engine)}`, {
        method: 'POST',
        headers: getAuthHeader(),
      });
      const data = await res.json().catch(() => ({}));
      return { success: res.ok, message: data.message || data.detail || (res.ok ? 'Voice engine updated.' : 'Voice engine could not be changed.') };
    } catch (e: any) {
      return { success: false, message: e?.message || 'Network connection failed.' };
    }
  },

  /** Close a Test Lab call so it gets an end time, length and outcome. keepalive lets it finish while the page unloads. */
  endSimulatorSession(sessionId: string): void {
    authFetch(`${API_BASE}/api/sim/end/${encodeURIComponent(sessionId)}`, {
      method: 'POST',
      headers: getAuthHeader(),
      keepalive: true,
    }).catch(() => undefined);
  },

  async summarizeSession(sessionId: string): Promise<string> {
    try {
      const res = await authFetch(`${API_BASE}/api/sim/summarize/${encodeURIComponent(sessionId)}`, {
        method: 'POST',
        headers: getAuthHeader(),
      });
      if (res.ok) {
        const json = await res.json();
        return json.summary || json.executive_brief || '';
      }
    } catch (e) {
      console.warn('Error summarizing session:', e);
    }
    return '';
  },

  async sendBrochure(tenantId: string, destination: string, channel: 'whatsapp' | 'email' = 'whatsapp', customerName?: string): Promise<{ success: boolean; message: string }> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/chat/send-brochure`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        body: JSON.stringify({ tenant_id: tenantId, destination, channel, customer_name: customerName }),
      });
      const data = await res.json().catch(() => ({}));
      return { success: res.ok, message: data.message || data.detail || (res.ok ? 'Brochure sent.' : 'Brochure could not be sent.') };
    } catch (e: any) {
      return { success: false, message: e?.message || 'Network connection failed.' };
    }
  },

  // ---------------------------------------------------------------------------
  // SuperAdmin Portal (Infrastructure, Resellers, Tenants, Pool)
  // ---------------------------------------------------------------------------
  async getAdminOverview(): Promise<FinancialOverview> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/admin/overview`, {
        headers: getAdminAuthHeader(),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.status === 'success' && json.metrics) {
          const m = json.metrics;
          return {
            gross_airtime_minutes: Math.round(m.total_airtime_minutes ?? ((m.total_airtime_seconds || 0) / 60)),
            gross_revenue_inr: m.gross_revenue_inr ?? 0,
            infrastructure_cost_inr: m.base_infra_cost_inr ?? 0,
            platform_net_profit_inr: m.owner_net_profit_inr ?? 0,
            reseller_profit_split_inr: m.reseller_commission_inr ?? 0,
            active_calls_count: m.active_calls_count ?? 0,
            total_calls_today: m.total_calls ?? 0,
            total_tenants_active: m.active_tenants_count ?? 0,
            total_resellers_active: m.active_resellers_count ?? 0,
            base_cost_per_min: m.base_cost_per_min ?? 2.0,
            system_uptime_hours: m.system_uptime_hours ?? 168.0,
            total_dids: m.total_dids ?? 0,
            available_dids: m.available_dids ?? 0,
          };
        }
      }
    } catch (e) {
      console.warn('Error fetching admin overview:', e);
    }
    return {
      gross_airtime_minutes: 0,
      gross_revenue_inr: 0,
      infrastructure_cost_inr: 0,
      platform_net_profit_inr: 0,
      reseller_profit_split_inr: 0,
      active_calls_count: 0,
      total_calls_today: 0,
      total_tenants_active: 0,
      total_resellers_active: 0,
      total_dids: 0,
      available_dids: 0,
    };
  },

  async getAdminResellers(): Promise<Reseller[]> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/admin/resellers`, {
        headers: getAdminAuthHeader(),
      });
      if (res.ok) {
        const json = await res.json();
        return Array.isArray(json.resellers) ? json.resellers : [];
      }
    } catch (e) {
      console.warn('Error fetching admin resellers:', e);
    }
    return [];
  },

  async getAdminTenants(): Promise<Tenant[]> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/admin/tenants`, {
        headers: getAdminAuthHeader(),
      });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.tenants)) {
          return json.tenants.map((t: any) => ({
            tenant_id: t.tenant_id,
            name: t.business_name || t.name,
            company_name: t.business_name || t.company_name,
            email: t.email,
            reseller_id: t.reseller_id,
            reseller_name: t.reseller_name,
            wallet_balance: t.wallet_balance ?? 0,
            rate_per_min: t.rate_per_min ?? 5.0,
            telephony_mode: t.telephony_mode,
            assigned_did: t.assigned_numbers,
            status: t.status || 'active',
            plan: t.plan,
            total_calls: t.total_calls ?? 0,
            total_airtime_minutes: t.total_airtime_minutes ?? 0,
            admin_workspace_access: !!t.admin_workspace_access,
          }));
        }
      }
    } catch (e) {
      console.warn('Error fetching admin tenants:', e);
    }
    return [];
  },

  async getTelephonyPool(): Promise<TelephonyDID[]> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/admin/telephony-pool`, {
        headers: getAdminAuthHeader(),
      });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.pool)) {
          return json.pool.map((p: any, idx: number) => ({
            id: `pool_${idx}_${p.number}`,
            did_number: p.number,
            provider: p.vendor === 'rpdigital' ? 'Asterisk / RP Digital' : 'Exotel',
            status: p.status,
            assigned_tenant_id: p.assigned_tenant_id,
            business_name: p.business_name,
            sip_extension: p.sip_extension,
          }));
        }
      }
    } catch (e) {
      console.warn('Error fetching telephony pool:', e);
    }
    return [];
  },

  async addNumberToPool(number: string, vendor: string = 'rpdigital'): Promise<boolean> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/admin/telephony-pool`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeader() },
        body: JSON.stringify({ did_number: number, vendor }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async updateTenantStatus(
    tenantId: string,
    status: 'active' | 'suspended' | 'terminated'
  ): Promise<{ success: boolean; message: string }> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeader() },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (res.ok) return { success: true, message: data.message || `Client ${status}.` };
      return { success: false, message: data.detail || 'Failed to update client status.' };
    } catch {
      return { success: false, message: 'Network error updating client status.' };
    }
  },

  async topupTenantWallet(tenantId: string, amount: number): Promise<boolean> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/wallet`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeader() },
        body: JSON.stringify({ amount }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  // ---------------------------------------------------------------------------
  // Reseller Partner Portal
  // ---------------------------------------------------------------------------
  async getResellerOverview(): Promise<ResellerOverview | null> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/reseller/overview`, {
        headers: getResellerAuthHeader(),
      });
      if (res.ok) {
        return await res.json();
      }
    } catch (e) {
      console.warn('Error fetching reseller overview:', e);
    }
    return null;
  },

  async getResellerClients(): Promise<Tenant[]> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/reseller/clients`, {
        headers: getResellerAuthHeader(),
      });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.clients)) {
          return json.clients.map((c: any) => ({
            tenant_id: c.tenant_id,
            name: c.business_name || c.name,
            company_name: c.business_name || c.company_name,
            email: c.email,
            wallet_balance: c.wallet_balance ?? 0,
            rate_per_min: c.retail_rate_per_min ?? c.rate_per_min ?? 5.0,
            retail_rate_per_min: c.retail_rate_per_min,
            wholesale_rate_per_min: c.wholesale_rate_per_min,
            margin_per_min: c.margin_per_min,
            telephony_mode: c.telephony_mode,
            assigned_did: c.assigned_numbers,
            status: c.status || 'active',
            plan: c.plan,
            total_calls: c.total_calls ?? 0,
            total_airtime_minutes: c.total_airtime_minutes ?? 0,
          }));
        }
      }
    } catch (e) {
      console.warn('Error fetching reseller clients:', e);
    }
    return [];
  },

  async createReseller(data: { name: string; company_name: string; email: string; password?: string; wholesale_rate_per_min?: number; initial_wallet_balance?: number }): Promise<any> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/admin/resellers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeader() },
        body: JSON.stringify(data),
      });
      return await res.json();
    } catch (e: any) {
      return { status: 'error', message: e.message };
    }
  },

  async updateResellerRate(resellerId: string, wholesaleRate: number): Promise<boolean> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/admin/resellers/${encodeURIComponent(resellerId)}/rate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeader() },
        body: JSON.stringify({ wholesale_rate_per_min: wholesaleRate }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async updateResellerPassword(resellerId: string, password: string): Promise<boolean> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/admin/resellers/${encodeURIComponent(resellerId)}/password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeader() },
        body: JSON.stringify({ password }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async topupReseller(resellerId: string, amount: number, notes: string = 'Admin Topup'): Promise<boolean> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/admin/resellers/${encodeURIComponent(resellerId)}/topup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeader() },
        body: JSON.stringify({ amount, notes }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async enhanceAgentPrompt(
    data: {
      prompt: string;
      business_name?: string;
      agent_name?: string;
      role_title?: string;
      language?: string;
    },
    isAdmin = false
  ): Promise<{ enhanced_prompt: string; suggested_greeting: string } | null> {
    try {
      const endpoint = isAdmin ? `${API_BASE}/api/v1/admin/enhance-prompt` : `${API_BASE}/api/v1/tenant/enhance-prompt`;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(isAdmin ? getAdminAuthHeader() : {}),
      };
      const res = await authFetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(data),
      });
      if (res.ok) return await res.json();
    } catch {
      // ignore
    }
    return null;
  },

  async adminOnboardTenantKnowledge(
    tenantId: string,
    file: File | null,
    websiteUrl: string
  ): Promise<{ success: boolean; chunks_ingested: number; message?: string }> {
    try {
      const form = new FormData();
      if (file) form.append('file', file);
      if (websiteUrl.trim()) form.append('website_url', websiteUrl.trim());
      const res = await authFetch(
        `${API_BASE}/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/onboard-knowledge`,
        {
          method: 'POST',
          headers: { ...getAdminAuthHeader() },
          body: form,
        }
      );
      const data = await res.json();
      if (res.ok) return { success: true, chunks_ingested: data.chunks_ingested || 0 };
      return { success: false, chunks_ingested: 0, message: data.detail || 'Knowledge ingestion failed.' };
    } catch {
      return { success: false, chunks_ingested: 0, message: 'Network error uploading knowledge.' };
    }
  },

  async createAdminTenant(data: {
    business_name: string;
    email: string;
    password?: string;
    reseller_id?: string | null;
    plan?: string;
    rate_per_min?: number;
    initial_wallet_balance?: number;
    advisor_name?: string;
    escalation_number?: string;
    agent_role?: string;
    agent_persona?: string;
    agent_greeting?: string;
    agent_language?: string;
  }): Promise<any> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/admin/tenants`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeader() },
        body: JSON.stringify(data),
      });
      return await res.json();
    } catch (e: any) {
      return { status: 'error', message: e.message };
    }
  },

  async updateTenantRate(tenantId: string, rate: number): Promise<boolean> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/rate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeader() },
        body: JSON.stringify({ rate_per_min: rate }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  /** Email a client a fresh link to set their password (admin or partner). `link` is set only when the email failed. */
  /** Opens a client's workspace in a new tab as that client (only clients the server allows). */
  async openClientWorkspace(tenantId: string): Promise<{ ok: boolean; message: string }> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/workspace-session`, {
        method: 'POST',
        headers: getAdminAuthHeader(),
      });
      if (!res.ok) return { ok: false, message: await errorText(res, 'Couldn’t open the client workspace') };
      const data = await res.json();
      // A tab opened with window.open starts with a copy of this tab's sessionStorage: put the client
      // sign-in there just for the copy, then put this tab's own value back.
      const prev = sessionStorage.getItem(TOKEN_KEY);
      sessionStorage.setItem(TOKEN_KEY, data.token);
      let win: Window | null = null;
      try {
        win = window.open('/app', '_blank');
      } finally {
        if (prev) sessionStorage.setItem(TOKEN_KEY, prev);
        else sessionStorage.removeItem(TOKEN_KEY);
      }
      if (!win) return { ok: false, message: 'Your browser blocked the new tab. Allow pop-ups for this site and try again.' };
      return { ok: true, message: `Opened ${data.business_name || tenantId} in a new tab.` };
    } catch (e: any) {
      return { ok: false, message: e?.message || 'Network connection failed' };
    }
  },

  async sendClientLoginLink(tenantId: string, asPartner = false): Promise<{ ok: boolean; message: string; link?: string | null }> {
    try {
      const base = asPartner ? `${API_BASE}/api/v1/reseller/clients` : `${API_BASE}/api/v1/admin/tenants`;
      const res = await authFetch(`${base}/${encodeURIComponent(tenantId)}/login-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(asPartner ? getResellerAuthHeader() : getAdminAuthHeader()) },
      });
      if (!res.ok) return { ok: false, message: await errorText(res, 'Couldn’t send the password link') };
      const data = await res.json();
      return { ok: true, message: data.message, link: data.link };
    } catch (e: any) {
      return { ok: false, message: e?.message || 'Network connection failed' };
    }
  },

  async updateTenantPassword(tenantId: string, password: string): Promise<boolean> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAdminAuthHeader() },
        body: JSON.stringify({ password }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async resellerSellAgent(data: {
    reseller_id?: string;
    business_name: string;
    email: string;
    password?: string;
    retail_rate_per_min?: number;
    plan?: string;
    initial_wallet_balance?: number;
    advisor_name?: string;
    escalation_number?: string;
  }): Promise<any> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/reseller/clients`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getResellerAuthHeader() },
        body: JSON.stringify(data),
      });
      return await res.json();
    } catch (e: any) {
      return { status: 'error', message: e.message };
    }
  },

  async updateClientRateReseller(tenantId: string, rate: number): Promise<boolean> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/reseller/clients/${encodeURIComponent(tenantId)}/rate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getResellerAuthHeader() },
        body: JSON.stringify({ retail_rate_per_min: rate }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async topupClientReseller(tenantId: string, amount: number, notes: string = 'Partner credit top-up'): Promise<boolean> {
    try {
      const res = await authFetch(`${API_BASE}/api/v1/reseller/clients/${encodeURIComponent(tenantId)}/topup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getResellerAuthHeader() },
        body: JSON.stringify({ amount, notes }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },
};

/* ── Plans & features (admin) ───────────────────────────────────────────────── */
export interface PlanCatalog {
  features: Record<string, { label: string; desc: string }>;
  limits: Record<string, { label: string; desc: string }>;
  plans: Record<string, { label: string; limits: Record<string, number | null>; features: Record<string, boolean> }>;
  assignable_plans: string[];
}
export interface EntitlementClient {
  tenant_id: string; business_name: string; email?: string; status: string; reseller_id?: string | null;
  pending_requests: number; plan: string; plan_label: string; features_on: number; features_total: number;
}
export interface ClientEntitlements {
  tenant_id: string; plan: string; plan_label: string; notes?: string; updated_by?: string;
  overrides: { limits: Record<string, number | null>; features: Record<string, boolean> };
  usage: Record<string, number | null>;
}
export interface FeatureRequest {
  request_id: string; tenant_id: string; business_name?: string; feature: string; label: string;
  requested_value?: string | null; note?: string; status: string; created_at?: string;
}
export interface FeatureAccess {
  feature: string; label: string; desc: string;
  clients: { tenant_id: string; business_name: string; status: string; plan_label: string; enabled: boolean; source: 'custom' | 'plan' }[];
}

async function adminJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await authFetch(`${API_BASE}${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) } });
  if (!res.ok) throw new Error(await errorText(res, 'Request failed'));
  return res.json();
}

export const entitlementsApi = {
  catalog: () => adminJson<PlanCatalog>('/api/v1/admin/entitlements/catalog'),
  clients: async () => (await adminJson<{ clients: EntitlementClient[] }>('/api/v1/admin/entitlements')).clients,
  client: (tid: string) => adminJson<ClientEntitlements>(`/api/v1/admin/entitlements/${encodeURIComponent(tid)}`),
  save: (tid: string, body: { plan: string; limits: Record<string, number | null>; features: Record<string, boolean>; notes: string }) =>
    adminJson<ClientEntitlements>(`/api/v1/admin/entitlements/${encodeURIComponent(tid)}`, { method: 'PUT', body: JSON.stringify(body) }),
  requests: async (status: string) =>
    (await adminJson<{ requests: FeatureRequest[] }>(`/api/v1/admin/feature-requests?status=${encodeURIComponent(status)}`)).requests,
  approve: (id: string, value: string | null) =>
    adminJson(`/api/v1/admin/feature-requests/${encodeURIComponent(id)}/approve`, { method: 'POST', body: JSON.stringify({ value }) }),
  reject: (id: string) => adminJson(`/api/v1/admin/feature-requests/${encodeURIComponent(id)}/reject`, { method: 'POST' }),
  featureAccess: (feature: string) => adminJson<FeatureAccess>(`/api/v1/admin/entitlements/feature/${encodeURIComponent(feature)}`),
  setFeature: (feature: string, tenantIds: string[], value: boolean | null) =>
    adminJson(`/api/v1/admin/entitlements/feature/${encodeURIComponent(feature)}`, { method: 'POST', body: JSON.stringify({ tenant_ids: tenantIds, value }) }),
};

/* ── Admin overview charts ─────────────────────────────────────────────── */
export interface AdminChartDay { date: string; calls: number; minutes: number; revenue: number; profit: number }
export interface AdminChartClient {
  tenant_id: string; name: string; status: string; plan: string; wallet_balance: number;
  reseller_id: string | null; reseller_name: string; credit_used: number; calls: number; minutes: number;
}
export interface AdminChartPartner { id: string; name: string; clients: number; minutes: number; calls: number; credit_used: number }
export interface AdminCharts {
  days: number;
  daily: AdminChartDay[];
  clients: AdminChartClient[];
  partners: AdminChartPartner[];
  outcomes: { label: string; count: number }[];
  sentiment: { label: string; count: number }[];
}
export const adminChartsApi = {
  load: (days: number) => adminJson<AdminCharts>(`/api/v1/admin/overview/charts?days=${days}`),
};

/* ── Client credits (1 credit = ₹1) ────────────────────────────────────── */
export interface CreditEntry {
  id: string; kind: 'recharge' | 'topup' | 'call' | 'adjustment' | 'opening' | string; label: string;
  credits: number; balance_after: number; call_id: string | null; reference: string | null; note: string; at: string | null;
}
export interface CreditSummary {
  tenant_id: string; name: string; status: string; balance: number; rate_per_min: number; minutes_left: number | null;
  min_to_call: number; partner: string | null; used_30d: number; added_30d: number; total: number;
  recharge: { enabled: boolean; reason: string; key_id?: string; min: number; max: number };
  history: CreditEntry[];
}
export interface RechargeOrder { order_id: string; amount_paise: number; currency: string; key_id: string; name: string; credits: number }
export const creditsApi = {
  get: (tenantId: string, offset = 0, limit = 50) =>
    adminJson<CreditSummary>(`/api/v1/tenant/credits?tenant_id=${encodeURIComponent(tenantId)}&offset=${offset}&limit=${limit}`),
  order: (tenantId: string, amount: number) =>
    adminJson<RechargeOrder>('/api/v1/tenant/credits/order', { method: 'POST', body: JSON.stringify({ tenant_id: tenantId, amount }) }),
  verify: (tenantId: string, r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) =>
    adminJson<{ balance: number; credits: number }>('/api/v1/tenant/credits/verify', { method: 'POST', body: JSON.stringify({ tenant_id: tenantId, ...r }) }),
};
