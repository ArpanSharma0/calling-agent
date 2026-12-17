import { useEffect, useState } from 'react';
import type { UserRole } from '../../types';

/**
 * Client-side routing. URL map:
 *   /                     landing page; its sections are /#pricing, /#product, /#how-it-works, /#try, /#faq, /#counselors
 *   /login, /signup       authentication
 *   /app[/<screen>]       client workspace
 *   /admin[/<section>]    platform admin console
 *   /partner[/<section>]  reseller console
 */
export const PUBLIC_ROUTE_EVENT = 'qc:route';

export function navigate(path: string, opts: { replace?: boolean; keepScroll?: boolean } = {}) {
  const current = window.location.pathname + window.location.search + window.location.hash;
  if (current !== path) {
    if (opts.replace) window.history.replaceState({}, '', path);
    else window.history.pushState({}, '', path);
  }
  window.dispatchEvent(new Event(PUBLIC_ROUTE_EVENT));
  if (!opts.keepScroll) window.scrollTo({ top: 0 });
}

export function usePathname(): string {
  const [path, setPath] = useState(() => window.location.pathname);
  useEffect(() => {
    const update = () => setPath(window.location.pathname);
    window.addEventListener('popstate', update);
    window.addEventListener(PUBLIC_ROUTE_EVENT, update);
    // Child effects run before this one on mount, so a <Redirect> may already have changed the URL
    update();
    return () => {
      window.removeEventListener('popstate', update);
      window.removeEventListener(PUBLIC_ROUTE_EVENT, update);
    };
  }, []);
  return path;
}

/* ── Client workspace screens ─────────────────────────────────────────────── */
export const VIEW_TO_SLUG: Record<string, string> = {
  overview: '',
  telemetry: 'analytics',
  agents: 'agents',
  knowledge: 'knowledge',
  livecall: 'test-lab',
  calls: 'calls',
  leads: 'leads',
  workflows: 'workflows',
  integrations: 'integrations',
  telephony: 'numbers',
  whatsapp: 'whatsapp',
  simulator: 'simulator',
  credits: 'credits',
};
const SLUG_TO_VIEW: Record<string, string> = Object.fromEntries(Object.entries(VIEW_TO_SLUG).map(([v, s]) => [s, v]));

export function viewPath(view: string): string {
  const slug = VIEW_TO_SLUG[view];
  return slug ? `/app/${slug}` : '/app';
}

export function viewFromPath(path: string): string | null {
  if (path !== '/app' && !path.startsWith('/app/')) return null;
  const slug = path.replace(/^\/app\/?/, '').split('/')[0];
  return SLUG_TO_VIEW[slug] ?? null;
}

/* ── Admin & partner consoles: sections of one page ───────────────────────── */
export const CONSOLE_SECTIONS: Record<string, { section: string; path: string }[]> = {
  admin: [
    { section: 'section-top', path: '/admin' },
    { section: 'section-admin-resellers', path: '/admin/resellers' },
    { section: 'section-admin-tenants', path: '/admin/clients' },
    { section: 'section-admin-pool', path: '/admin/numbers' },
    { section: 'admin-features', path: '/admin/features' },
  ],
  reseller: [
    { section: 'section-top', path: '/partner' },
    { section: 'section-reseller-clients', path: '/partner/clients' },
  ],
};

export function roleBasePath(role: UserRole): string {
  return role === 'admin' ? '/admin' : role === 'reseller' ? '/partner' : '/app';
}

export function roleFromPath(path: string): UserRole | null {
  if (path === '/admin' || path.startsWith('/admin/')) return 'admin';
  if (path === '/partner' || path.startsWith('/partner/')) return 'reseller';
  if (path === '/app' || path.startsWith('/app/')) return 'tenant';
  return null;
}

/** Landing page sections. Each is the element id on the page and the #hash in the URL. */
export const LANDING_SECTIONS = ['counselors', 'how-it-works', 'product', 'try', 'pricing', 'faq'];

/** Old links such as /pricing (the sections used to be paths) → '/#pricing'. */
export function legacySectionPath(path: string): string | null {
  const id = path.slice(1);
  return LANDING_SECTIONS.includes(id) ? `/#${id}` : null;
}

export function isAuthPath(path: string): 'login' | 'signup' | 'forgot' | 'set-password' | null {
  if (path === '/login' || path === '/signin') return 'login';
  if (path === '/signup' || path === '/register') return 'signup';
  if (path === '/forgot-password') return 'forgot';
  if (path === '/set-password') return 'set-password';
  return null;
}
