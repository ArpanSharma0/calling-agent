import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { UserRole, Tenant, SystemStatus } from '../types';
import { apiClient, getSession, clearSession, UNAUTHORIZED_EVENT } from '../services/api';
import type { SessionInfo } from '../services/api';

interface Toast {
  id: string;
  type: 'success' | 'info' | 'warning' | 'error';
  message: string;
}

interface AppContextType {
  role: UserRole;
  setRole: (role: UserRole) => void;
  activeView: string;
  setActiveView: (view: string) => void;
  currentTenant: Tenant;
  setCurrentTenant: (tenant: Tenant) => void;
  allTenants: Tenant[];
  switchTenant: (tenantId: string) => Promise<void>;
  refreshTenantDetails: () => Promise<void>;
  systemStatus: SystemStatus;
  refreshSystemStatus: () => Promise<void>;
  toasts: Toast[];
  showToast: (message: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
  removeToast: (id: string) => void;
  
  // Authentication & Session
  isAuthenticated: boolean;
  session: SessionInfo | null;
  /** Portal views the signed-in identity may open (the server enforces the same rules). */
  allowedRoles: UserRole[];
  completeLogin: (session: SessionInfo, tenant?: Partial<Tenant>) => void;
  logout: () => void;

  // Modals
  isWizardOpen: boolean;
  setIsWizardOpen: (open: boolean) => void;
  isTestCallModalOpen: boolean;
  setIsTestCallModalOpen: (open: boolean) => void;
  isSellAgentModalOpen: boolean;
  setIsSellAgentModalOpen: (open: boolean) => void;
  isOnboardResellerModalOpen: boolean;
  setIsOnboardResellerModalOpen: (open: boolean) => void;
  isOnboardTenantModalOpen: boolean;
  setIsOnboardTenantModalOpen: (open: boolean) => void;
  activeTTS: string;
  setActiveTTS: (engine: string) => void;

  // Mobile Drawer State
  isMobileSidebarOpen: boolean;
  setIsMobileSidebarOpen: (open: boolean) => void;
}

// Placeholder until a real workspace is loaded; tenant_id '' means "no workspace selected"
const emptyTenant: Tenant = {
  tenant_id: '',
  name: '',
  company_name: '',
  email: '',
  wallet_balance: 0,
  rate_per_min: 0,
  status: 'active',
};

const defaultSystemStatus: SystemStatus = {
  sip_status: 'offline',
  sip_latency_ms: 0,
  active_tts: '',
  redis_cache_active: false,
  cached_faqs_count: 0,
  ram_rag_status: 'warmup',
};

function rolesFor(session: SessionInfo | null): UserRole[] {
  if (!session) return [];
  if (session.role === 'admin') return ['admin', 'tenant'];
  if (session.role === 'reseller') return ['reseller', 'tenant'];
  return ['tenant'];
}

function tenantFromSession(session: SessionInfo | null): Tenant {
  return session?.role === 'tenant' && session.tenantId
    ? { ...emptyTenant, tenant_id: session.tenantId, name: session.tenantId, company_name: session.tenantId }
    : emptyTenant;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<SessionInfo | null>(() => getSession());
  const [role, setRoleState] = useState<UserRole>(() => getSession()?.role || 'tenant');
  const [activeView, setActiveView] = useState<string>('overview');
  const [currentTenant, setCurrentTenant] = useState<Tenant>(() => tenantFromSession(getSession()));
  const [allTenants, setAllTenants] = useState<Tenant[]>([]);
  const [systemStatus, setSystemStatus] = useState<SystemStatus>(defaultSystemStatus);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [isWizardOpen, setIsWizardOpen] = useState<boolean>(false);
  const [isTestCallModalOpen, setIsTestCallModalOpen] = useState<boolean>(false);
  const [isSellAgentModalOpen, setIsSellAgentModalOpen] = useState<boolean>(false);
  const [isOnboardResellerModalOpen, setIsOnboardResellerModalOpen] = useState<boolean>(false);
  const [isOnboardTenantModalOpen, setIsOnboardTenantModalOpen] = useState<boolean>(false);
  const [activeTTS, setActiveTTS] = useState<string>('⚡ Sarvam Bulbul (Hindi/Eng)');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback((message: string, type: 'success' | 'info' | 'warning' | 'error' = 'info') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => removeToast(id), 4500);
  }, [removeToast]);

  const isAuthenticated = !!session;
  const allowedRoles = rolesFor(session);

  const setRole = useCallback((next: UserRole) => {
    if (!rolesFor(getSession()).includes(next)) {
      showToast('Your account does not have access to that portal.', 'warning');
      return;
    }
    setRoleState(next);
  }, []);

  const completeLogin = useCallback((next: SessionInfo, tenant?: Partial<Tenant>) => {
    setSession(next);
    setRoleState(next.role);
    setActiveView('overview');
    const base = tenantFromSession(next);
    setCurrentTenant(tenant && next.role === 'tenant' ? { ...base, ...tenant } as Tenant : base);
  }, []);

  const endSession = useCallback((message: string, type: 'info' | 'warning') => {
    clearSession();
    setSession(null);
    setRoleState('tenant');
    setCurrentTenant(emptyTenant);
    setAllTenants([]);
    showToast(message, type);
  }, []);

  const logout = useCallback(() => endSession('Signed out successfully. Session ended.', 'info'), [endSession]);

  // Server rejected the token (expired / revoked) or it expired locally: sign out
  useEffect(() => {
    if (!session) return;
    const onUnauthorized = () => endSession('Your session has expired. Please sign in again.', 'warning');
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    const msLeft = session.expiresAt ? session.expiresAt - Date.now() : null;
    const timer = msLeft !== null && msLeft > 5000 ? setTimeout(onUnauthorized, Math.min(msLeft, 2_147_000_000)) : undefined;
    return () => {
      window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
      if (timer) clearTimeout(timer);
    };
  }, [session, endSession]);

  const refreshSystemStatus = useCallback(async () => {
    const status = await apiClient.getSystemStatus();
    setSystemStatus(status);
  }, []);

  const refreshTenantDetails = useCallback(async () => {
    if (!currentTenant.tenant_id) return;
    const details = await apiClient.getTenantDetails(currentTenant.tenant_id);
    if (details) {
      setCurrentTenant(details);
    }
  }, [currentTenant.tenant_id]);

  const switchTenant = useCallback(async (tenantId: string) => {
    // Admins and resellers open client workspaces with their own token; the server checks access
    const details = await apiClient.getTenantDetails(tenantId);
    if (details) {
      setCurrentTenant(details);
    } else {
      const match = allTenants.find(t => t.tenant_id === tenantId);
      if (match) setCurrentTenant(match);
    }
  }, [allTenants]);

  // Initial load: workspace details and the tenants this identity can open
  useEffect(() => {
    if (!session) return;
    let cancelled = false;

    async function init() {
      const tenantId = currentTenant.tenant_id;
      const [status, tenantDetails, tenantList] = await Promise.all([
        apiClient.getSystemStatus(),
        tenantId ? apiClient.getTenantDetails(tenantId) : Promise.resolve(null),
        apiClient.getAllTenants(),
      ]);
      if (cancelled) return;
      setSystemStatus(status);
      if (status.active_tts) {
        setActiveTTS(status.active_tts.toLowerCase().includes('sarvam') ? '⚡ Sarvam Bulbul (Hindi/Eng)' : '⚡ Deepgram Aura');
      }
      if (tenantDetails) {
        setCurrentTenant(tenantDetails);
      }
      setAllTenants(tenantList);
    }
    init();

    const interval = setInterval(refreshSystemStatus, 30000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [session]);


  return (
    <AppContext.Provider
      value={{
        isAuthenticated,
        session,
        allowedRoles,
        completeLogin,
        logout,
        role,
        setRole,
        activeView,
        setActiveView,
        currentTenant,
        setCurrentTenant,
        allTenants,
        switchTenant,
        refreshTenantDetails,
        systemStatus,
        refreshSystemStatus,
        toasts,
        showToast,
        removeToast,
        isWizardOpen,
        setIsWizardOpen,
        isTestCallModalOpen,
        setIsTestCallModalOpen,
        isSellAgentModalOpen,
        setIsSellAgentModalOpen,
        isOnboardResellerModalOpen,
        setIsOnboardResellerModalOpen,
        isOnboardTenantModalOpen,
        setIsOnboardTenantModalOpen,
        activeTTS,
        setActiveTTS,
        isMobileSidebarOpen,
        setIsMobileSidebarOpen,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
