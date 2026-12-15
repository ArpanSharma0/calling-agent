export type UserRole = 'admin' | 'reseller' | 'tenant';

export interface Reseller {
  reseller_id: string;
  name: string;
  company_name: string;
  email: string;
  wholesale_rate_per_min: number;
  wallet_balance: number;
  status: 'active' | 'suspended' | 'terminated';
  created_at?: string;
  sub_clients_count?: number;
  client_count?: number;
}

export interface Tenant {
  tenant_id: string;
  name: string;
  company_name: string;
  email: string;
  phone?: string;
  reseller_id?: string | null;
  reseller_name?: string | null;
  wallet_balance: number;
  rate_per_min: number;
  retail_rate_per_min?: number;
  wholesale_rate_per_min?: number;
  margin_per_min?: number;
  telephony_mode?: 'master_pool' | 'pooled_did' | 'byoc_exotel' | 'byoc' | 'sip_trunk' | 'forwarding';
  assigned_did?: string;
  assigned_numbers?: { number: string; vendor: string; is_active?: boolean; assigned_agent_id?: string; assigned_agent_name?: string }[];
  human_escalation_number?: string;
  status: 'active' | 'suspended' | 'terminated';
  created_at?: string;
  agents_count?: number;
  active_calls?: number;
  total_calls?: number;
  total_airtime_minutes?: number;
  /** The admin may open this client's workspace from the admin console. */
  admin_workspace_access?: boolean;
  plan?: string;
  brochure_url?: string;
  brochure_title?: string;
  sender_email?: string;
  sender_name?: string;
  reply_to_email?: string;
  email_subject?: string;
  has_custom_smtp?: boolean;
  smtp_host?: string;
  smtp_port?: number;
  smtp_user?: string;
}

export interface Agent {
  agent_id: string;
  tenant_id: string;
  name: string;
  role: string;
  role_title?: string;
  language: 'en' | 'hi' | 'hinglish' | string;
  voice_engine: 'sarvam' | 'deepgram' | 'edgetts' | 'elevenlabs' | string;
  voice_id: string;
  system_prompt: string;
  persona?: string;
  welcome_message: string;
  greeting?: string;
  escalation_number?: string;
  assigned_did?: string;
  active: boolean;
  is_active?: boolean;
  is_default?: boolean;
  temperature?: number;
}

export interface TelephonyDID {
  id: string;
  did_number: string;
  provider: 'Asterisk / RP Digital' | 'Exotel' | 'Tata Tele' | 'Airtel' | string;
  status: 'available' | 'assigned' | 'reserved';
  assigned_tenant_id?: string;
  assigned_tenant_name?: string;
  business_name?: string;
  sip_extension?: string;
  monthly_cost?: number;
}

export interface CallRecord {
  call_id: string;
  tenant_id: string;
  caller_number: string;
  agent_name?: string;
  direction?: 'inbound' | 'outbound';
  duration_seconds: number;
  billable_minutes: number;
  cost_inr: number;
  outcome: 'completed' | 'transferred' | 'escalation_failed' | 'dropped' | string;
  sentiment: 'positive' | 'neutral' | 'negative' | 'escalate' | string;
  summary?: string;
  started_at: string;
  transferred_to?: string;
  transferred?: boolean;
}

export interface CallTranscriptTurn {
  turn_index: number;
  speaker: 'agent' | 'caller' | 'user' | string;
  text: string;
  timestamp?: string;
  latency_ms?: number;
}

export interface Lead {
  lead_id: string;
  tenant_id: string;
  name: string;
  phone: string;
  email?: string;
  reason?: string;
  status: 'hot' | 'warm' | 'cold' | 'callback' | 'converted' | string;
  captured_at: string;
  call_id?: string;
}

export interface KnowledgeChunk {
  chunk_id: string;
  source_doc: string;
  chunk_text: string;
  doc_type?: string;
  created_at?: string;
}

export interface AnalyticsMetrics {
  total_calls: number;
  transferred_calls: number;
  containment_rate: number;
  total_leads: number;
  lead_capture_rate: number;
  total_airtime_seconds: number;
  total_airtime_formatted: string;
  average_handling_time_seconds: number;
  estimated_cost_inr: number;
  sentiment_breakdown?: Record<string, number>;
}

export interface FinancialOverview {
  gross_airtime_minutes: number;
  gross_revenue_inr: number;
  infrastructure_cost_inr: number;
  platform_net_profit_inr: number;
  reseller_profit_split_inr: number;
  active_calls_count: number;
  total_calls_today: number;
  total_tenants_active: number;
  total_resellers_active: number;
  base_cost_per_min?: number;
  system_uptime_hours?: number;
  total_dids?: number;
  available_dids?: number;
}

export interface ResellerOverview {
  reseller_id: string;
  company_name: string;
  metrics: {
    wholesale_rate_per_min: number;
    reseller_wallet_balance: number;
    total_sub_clients: number;
    clients_total_wallet_balance: number;
    total_client_minutes: number;
    gross_revenue_inr: number;
    wholesale_cost_inr: number;
    net_profit_earned_inr: number;
    avg_retail_rate_per_min: number;
    avg_margin_per_min: number;
    profit_margin_percent: number;
  };
  branding?: {
    portal_title?: string;
    logo_url?: string;
    support_email?: string;
  };
}

export interface SystemStatus {
  sip_status: 'healthy' | 'degraded' | 'offline';
  sip_latency_ms: number;
  active_tts: 'deepgram' | 'sarvam' | 'edgetts' | string;
  redis_cache_active: boolean;
  cached_faqs_count: number;
  ram_rag_status: 'online' | 'warmup';
  groq_configured?: boolean;
  deepgram_configured?: boolean;
  sarvam_configured?: boolean;
  exotel_configured?: boolean;
  default_escalation_number?: string;
}

export interface DoNotCallList {
  total: number;
  numbers: { phone: string; source: string | null; note: string | null; created_at: string | null }[];
}
