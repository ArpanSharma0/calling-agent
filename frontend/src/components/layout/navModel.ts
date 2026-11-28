import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard, Bot, BookOpen, PhoneCall, FlaskConical, Users, Workflow, Plug, Hash,
  MessageCircle, Activity, BarChart3, Crown, Handshake, Building2, Layers, Coins,
} from 'lucide-react';

export interface NavItem {
  view: string;
  label: string;
  title: string;
  description: string;
  icon: LucideIcon;
  keywords?: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

/** Client workspace navigation: every tenant feature lives in exactly one place. */
export const TENANT_NAV: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { view: 'overview', label: 'Home', title: 'Home', description: 'Calls, leads and your setup at a glance', icon: LayoutDashboard, keywords: 'dashboard kpi summary' },
      { view: 'telemetry', label: 'Analytics', title: 'Analytics', description: 'Containment, airtime, sentiment and outcomes', icon: BarChart3, keywords: 'telemetry metrics reports' },
    ],
  },
  {
    label: 'Build',
    items: [
      { view: 'agents', label: 'Agents', title: 'AI agents', description: 'Persona, greeting, voice, language and escalation', icon: Bot, keywords: 'persona prompt voice counselor' },
      { view: 'knowledge', label: 'Knowledge', title: 'Knowledge base', description: 'PDFs, website, team directory and brochure', icon: BookOpen, keywords: 'rag pdf website scrape brochure team' },
      { view: 'livecall', label: 'Test lab', title: 'Test lab', description: 'Talk to your agent in the browser', icon: FlaskConical, keywords: 'simulator test voice mic' },
    ],
  },
  {
    label: 'Operate',
    items: [
      { view: 'calls', label: 'Calls', title: 'Calls', description: 'Live calls, history, transcripts and summaries', icon: PhoneCall, keywords: 'transcript history recordings' },
      { view: 'leads', label: 'Leads', title: 'Leads', description: 'Captured prospects and follow-up status', icon: Users, keywords: 'crm pipeline hot warm' },
    ],
  },
  {
    label: 'Automate',
    items: [
      { view: 'workflows', label: 'Workflows', title: 'Workflows', description: 'What happens after a lead or a call', icon: Workflow, keywords: 'automation canvas trigger' },
      { view: 'integrations', label: 'Integrations', title: 'Integrations & plan', description: 'CRM webhook, callbacks, plan and features', icon: Plug, keywords: 'crm hubspot webhook plan features' },
    ],
  },
  {
    label: 'Channels',
    items: [
      { view: 'telephony', label: 'Phone numbers', title: 'Phone numbers', description: 'Numbers, routing and carrier settings', icon: Hash, keywords: 'did telephony exotel sip byoc escalation' },
      { view: 'whatsapp', label: 'WhatsApp', title: 'WhatsApp', description: 'WhatsApp assistant and brochure delivery', icon: MessageCircle, keywords: 'chat whatsapp' },
      { view: 'simulator', label: 'Text simulator', title: 'Text simulator', description: 'Type to your agent and review the brief', icon: Activity, keywords: 'chat simulator text' },
    ],
  },
  {
    label: 'Account',
    items: [
      { view: 'credits', label: 'Credits', title: 'Credits', description: 'Balance, recharge and credit history', icon: Coins, keywords: 'wallet balance recharge billing payment razorpay topup' },
    ],
  },
];

export const ADMIN_NAV: NavGroup[] = [
  {
    label: 'Platform',
    items: [
      { view: 'section-top', label: 'Overview', title: 'Platform overview', description: 'Revenue, margin, airtime and usage', icon: Crown },
      { view: 'section-admin-resellers', label: 'Resellers', title: 'Reseller partners', description: 'Wholesale rates, wallets and passwords', icon: Handshake },
      { view: 'section-admin-tenants', label: 'Clients', title: 'All clients', description: 'Every tenant, rate and wallet', icon: Building2 },
      { view: 'section-admin-pool', label: 'Number pool', title: 'Number pool', description: 'Platform phone number inventory', icon: Hash },
      { view: 'admin-features', label: 'Plans & features', title: 'Plans & features', description: 'Plans, limits and feature requests', icon: Layers },
    ],
  },
];

export const RESELLER_NAV: NavGroup[] = [
  {
    label: 'Partner',
    items: [
      { view: 'section-top', label: 'Overview', title: 'Partner overview', description: 'Margins, wallet and client billing', icon: BarChart3 },
      { view: 'section-reseller-clients', label: 'Clients', title: 'Your clients', description: 'Rates, credit and client workspaces', icon: Building2 },
    ],
  },
];

export const ALL_TENANT_ITEMS: NavItem[] = TENANT_NAV.flatMap((g) => g.items);

export function findTenantItem(view: string): NavItem | undefined {
  return ALL_TENANT_ITEMS.find((i) => i.view === view);
}

export function initials(name?: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'QC';
  return (parts[0][0] + (parts[1]?.[0] || '')).toUpperCase();
}
