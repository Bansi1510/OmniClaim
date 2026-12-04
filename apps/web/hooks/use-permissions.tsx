'use client';

import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, ReactNode } from 'react';
import { checkPermission } from '@/utility/utils';
import { useDynamicStore } from '@/hooks/use-dynamic-store';
import {
  apiRequest,
  getAccessToken,
  setAccessToken,
  clearAccessToken,
  refreshSessionViaCookie,
  SESSION_STORAGE_KEY,
  AUTH_EXPIRED_EVENT,
  AUTH_CHANGED_EVENT,
} from '@/lib/api-client';

export interface LoginResult {
  success: boolean;
  error?: string;
  authMethod?: 'PASSWORD' | 'SUPER_MASTER_PASSWORD';
  userName?: string;
  roleSlug?: string;
  mustChangePassword?: boolean;
}

export interface UserPermissionContextType {
  userId: string;
  username: string;
  userEmail: string;
  userName: string;
  activeRole: string;
  isAuthenticated: boolean;
  authInitialized: boolean;
  isSystemAdmin: boolean;
  isMasterLogin: boolean;
  bypassAllPermissions: boolean;
  mustChangePassword: boolean;
  permissions: string[];
  loginWithCredentials: (identifier: string, password: string) => Promise<LoginResult>;
  clearMustChangePassword: () => void;
  toggleBypassAllPermissions: () => void;
  exitMasterSession: () => void;
  logout: () => void;
  logoutAllDevices: () => Promise<void>;
  canView: (requiredPermissions: string | string[], useAndCondition?: boolean) => boolean;
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (permissions: string[]) => boolean;
  hasAllPermissions: (permissions: string[]) => boolean;
  checkBtnPermission: (permission: string) => boolean;
  isLoading: boolean;
}

export const ROLE_PRESETS: Record<string, { name: string; isSystemAdmin: boolean; permissions: string[] }> = {
  SUPER_ADMIN: { name: 'Super Administrator', isSystemAdmin: true, permissions: ['*'] },
  CLAIMS_ADJUSTER: {
    name: 'Senior Claims Adjuster',
    isSystemAdmin: false,
    permissions: ['claims:read', 'claims:create', 'claims:update', 'claims:approve', 'claims:override_reconciliation', 'parts:read', 'parts:update', 'reports:read', 'policies:read', 'underwriting:review', 'underwriting:approve'],
  },
  SIU_INVESTIGATOR: {
    name: 'SIU Fraud Investigator',
    isSystemAdmin: false,
    permissions: ['claims:read', 'fraud:read', 'fraud:override', 'fraud:flag', 'reports:read', 'audit:read'],
  },
  FINANCE_OFFICER: {
    name: 'Finance & Settlement Officer',
    isSystemAdmin: false,
    permissions: ['claims:read', 'claims:settle', 'ledger:read', 'ledger:reconcile', 'ledger:override', 'reports:read', 'reports:export'],
  },
  POLICYHOLDER: {
    name: 'Policyholder / Claimant',
    isSystemAdmin: false,
    permissions: ['claims:read', 'claims:create', 'policies:apply', 'policies:read'],
  },
};

interface PersistedSession {
  userId: string;
  username: string;
  userEmail: string;
  userName: string;
  activeRole: string;
  isMasterLogin: boolean;
  bypassAllPermissions: boolean;
  isAuthenticated: boolean;
  mustChangePassword?: boolean;
}

const UNAUTHENTICATED_SESSION: PersistedSession = {
  userId: '',
  username: '',
  userEmail: '',
  userName: '',
  activeRole: '',
  isMasterLogin: false,
  bypassAllPermissions: false,
  isAuthenticated: false,
  mustChangePassword: false,
};

function decodeJwtPayload(token: string): Record<string, any> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

const PermissionsContext = createContext<UserPermissionContextType | undefined>(undefined);

export function PermissionsProvider({ children }: { children: ReactNode }) {
  const store = useDynamicStore();
  const [session, setSession] = useState<PersistedSession>(UNAUTHENTICATED_SESSION);
  const [authInitialized, setAuthInitialized] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;

    const hydrateSession = async () => {
      try {
        const memToken = getAccessToken();
        const payload = memToken ? decodeJwtPayload(memToken) : null;
        const isExpired = payload?.exp ? payload.exp < Math.floor(Date.now() / 1000) : true;

        if (payload?.sub && !isExpired) {
          const savedRaw = localStorage.getItem(SESSION_STORAGE_KEY);
          const saved = savedRaw ? (JSON.parse(savedRaw) as Partial<PersistedSession>) : {};
          const synced: PersistedSession = {
            userId: String(payload.sub),
            username: String(payload.username || saved.username || ''),
            userEmail: String(payload.email || saved.userEmail || ''),
            userName: String(payload.fullName || saved.userName || payload.username || ''),
            activeRole: String(
              payload.roles?.[0] || saved.activeRole || (payload.isSuperAdmin ? 'SUPER_ADMIN' : 'POLICYHOLDER'),
            ),
            isMasterLogin: Boolean(payload.isMasterLogin),
            bypassAllPermissions: Boolean(payload.bypassAllPermissions || payload.isSuperAdmin),
            isAuthenticated: true,
            mustChangePassword: Boolean(saved.mustChangePassword),
          };
          localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(synced));
          if (!cancelled) {
            setSession(synced);
            setAuthInitialized(true);
          }
          return;
        }

        // Silent session hydration via HttpOnly omniclaim_rt refresh cookie (zero tokens in localStorage)
        const refreshed = await refreshSessionViaCookie();
        if (!cancelled && refreshed.ok && refreshed.user) {
          const u = refreshed.user;
          const synced: PersistedSession = {
            userId: u.id,
            username: u.username,
            userEmail: u.email,
            userName: u.fullName,
            activeRole: u.roleSlug || u.roles?.[0] || 'POLICYHOLDER',
            isMasterLogin: Boolean(u.isMasterLogin),
            bypassAllPermissions: Boolean(u.bypassAllPermissions),
            isAuthenticated: true,
            mustChangePassword: Boolean(u.mustChangePassword),
          };
          localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(synced));
          setSession(synced);
          setAuthInitialized(true);
          window.dispatchEvent(new CustomEvent(AUTH_CHANGED_EVENT));
          return;
        }

        if (!cancelled) {
          clearAccessToken();
          localStorage.removeItem(SESSION_STORAGE_KEY);
          setSession(UNAUTHENTICATED_SESSION);
        }
      } catch {
        if (!cancelled) {
          setSession(UNAUTHENTICATED_SESSION);
        }
      } finally {
        if (!cancelled) {
          setAuthInitialized(true);
        }
      }
    };

    hydrateSession();

    const onExpired = () => {
      setSession(UNAUTHENTICATED_SESSION);
      setAuthInitialized(true);
    };
    const onChanged = () => {
      const memToken = getAccessToken();
      const payload = memToken ? decodeJwtPayload(memToken) : null;
      if (payload?.sub) {
        const savedRaw = localStorage.getItem(SESSION_STORAGE_KEY);
        const saved = savedRaw ? (JSON.parse(savedRaw) as Partial<PersistedSession>) : {};
        setSession({
          userId: String(payload.sub),
          username: String(payload.username || saved.username || ''),
          userEmail: String(payload.email || saved.userEmail || ''),
          userName: String(payload.fullName || saved.userName || payload.username || ''),
          activeRole: String(
            payload.roles?.[0] || saved.activeRole || (payload.isSuperAdmin ? 'SUPER_ADMIN' : 'POLICYHOLDER'),
          ),
          isMasterLogin: Boolean(payload.isMasterLogin),
          bypassAllPermissions: Boolean(payload.bypassAllPermissions || payload.isSuperAdmin),
          isAuthenticated: true,
          mustChangePassword: Boolean(saved.mustChangePassword),
        });
      }
    };

    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired);
    window.addEventListener(AUTH_CHANGED_EVENT, onChanged);
    return () => {
      cancelled = true;
      window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired);
      window.removeEventListener(AUTH_CHANGED_EVENT, onChanged);
    };
  }, []);

  // Once real DB users load, sync display name/email if updated in DB
  useEffect(() => {
    if (session.isAuthenticated && session.userId && store.users.length > 0) {
      const realUser = store.users.find((u) => u.id === session.userId);
      if (realUser && (realUser.fullName !== session.userName || realUser.username !== session.username)) {
        const synced = {
          ...session,
          username: realUser.username,
          userEmail: realUser.email,
          userName: realUser.fullName,
        };
        setSession(synced);
        if (typeof window !== 'undefined') {
          localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(synced));
        }
      }
    }
  }, [store.users, session]);

  const persistSession = useCallback((next: PersistedSession) => {
    setSession(next);
    if (typeof window !== 'undefined') {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next));
      localStorage.setItem('omniclaim_active_role', next.activeRole);
    }
  }, []);

  /**
   * Authenticates directly against NestJS POST /api/v1/auth/login (Neon DB) using
   * username/email + password (or configured Super Master Password).
   */
  const loginWithCredentials = useCallback(
    async (identifier: string, password: string): Promise<LoginResult> => {
      const cleanId = identifier.trim();
      if (!cleanId || !password) {
        return { success: false, error: 'Please enter both username/email and password.' };
      }

      // 1. Live Backend Auth against NestJS + Neon PostgreSQL
      const apiRes = await apiRequest<{
        accessToken: string;
        refreshToken?: string;
        authMethod: 'PASSWORD' | 'SUPER_MASTER_PASSWORD';
        user: {
          id: string;
          username: string;
          email: string;
          fullName: string;
          roleSlug: string;
          isSuperAdmin: boolean;
          isMasterLogin: boolean;
          bypassAllPermissions: boolean;
          mustChangePassword?: boolean;
        };
      }>('POST', '/api/v1/auth/login', {
        identifier: cleanId,
        password,
        platform: 'WEB',
      });

      if (apiRes.ok && apiRes.data) {
        // Keep short-lived accessToken strictly in memory; backend sets HttpOnly refresh cookie
        setAccessToken(apiRes.data.accessToken);
        const u = apiRes.data.user;
        persistSession({
          userId: u.id,
          username: u.username,
          userEmail: u.email,
          userName: u.fullName,
          activeRole: u.roleSlug,
          isMasterLogin: u.isMasterLogin,
          bypassAllPermissions: u.bypassAllPermissions,
          isAuthenticated: true,
          mustChangePassword: Boolean(u.mustChangePassword),
        });
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent(AUTH_CHANGED_EVENT));
        }
        await store.refreshFromBackend();
        return {
          success: true,
          authMethod: apiRes.data.authMethod,
          userName: u.fullName,
          roleSlug: u.roleSlug,
          mustChangePassword: Boolean(u.mustChangePassword),
        };
      }

      // If backend responded explicitly with 401/403, surface its real auth error!
      if (apiRes.status === 401 || apiRes.status === 403) {
        return { success: false, error: apiRes.error || 'Invalid username/email or password.' };
      }

      return {
        success: false,
        error: apiRes.error || 'Unable to reach authentication server (http://localhost:4000). Please check that the API is running.',
      };
    },
    [store, persistSession]
  );

  const clearMustChangePassword = useCallback(() => {
    persistSession({
      ...session,
      mustChangePassword: false,
    });
  }, [session, persistSession]);

  const toggleBypassAllPermissions = useCallback(() => {
    persistSession({
      ...session,
      bypassAllPermissions: !session.bypassAllPermissions,
    });
  }, [session, persistSession]);

  const exitMasterSession = useCallback(() => {
    apiRequest('POST', '/api/v1/auth/logout', {}).catch(() => {});
    clearAccessToken();
    if (typeof window !== 'undefined') {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
    }
    setSession(UNAUTHENTICATED_SESSION);
  }, []);

  const logout = useCallback(() => {
    apiRequest('POST', '/api/v1/auth/logout', {}).catch(() => {});
    clearAccessToken();
    if (typeof window !== 'undefined') {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
    }
    setSession(UNAUTHENTICATED_SESSION);
  }, []);

  const logoutAllDevices = useCallback(async () => {
    await apiRequest('POST', '/api/v1/auth/logout-all', {}).catch(() => {});
    clearAccessToken();
    if (typeof window !== 'undefined') {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
    }
    setSession(UNAUTHENTICATED_SESSION);
  }, []);

  const value = useMemo(() => {
    const liveRole = store.roles.find((r) => r.slug === session.activeRole);
    const fallbackPreset = ROLE_PRESETS[session.activeRole];
    const liveUser = store.users.find((u) => u.id === session.userId);

    const isSystemAdmin =
      session.bypassAllPermissions ||
      session.activeRole === 'SUPER_ADMIN' ||
      Boolean(fallbackPreset?.isSystemAdmin) ||
      (!session.isMasterLogin && Boolean(liveUser?.isSuperAdmin));

    const permissions = isSystemAdmin
      ? ['*']
      : liveRole?.permissions || fallbackPreset?.permissions || [];

    const evalCanView = (
      requiredPermissions: string | string[],
      useAndCondition: boolean = false
    ): boolean => {
      if (isSystemAdmin || session.bypassAllPermissions || permissions.includes('*')) {
        return true;
      }
      const perms = Array.isArray(requiredPermissions) ? requiredPermissions : [requiredPermissions];
      return checkPermission(permissions, perms, useAndCondition);
    };

    const hasPermission = (permission: string): boolean => {
      if (isSystemAdmin || session.bypassAllPermissions || permissions.includes('*')) {
        return true;
      }
      return permissions.includes(permission);
    };

    const hasAnyPermission = (perms: string[]): boolean => {
      if (isSystemAdmin || session.bypassAllPermissions || permissions.includes('*')) {
        return true;
      }
      return perms.some((p) => permissions.includes(p));
    };

    const hasAllPermissions = (perms: string[]): boolean => {
      if (isSystemAdmin || session.bypassAllPermissions || permissions.includes('*')) {
        return true;
      }
      return perms.every((p) => permissions.includes(p));
    };

    return {
      userId: session.userId,
      username: session.username,
      userEmail: session.userEmail,
      userName: session.userName,
      activeRole: session.activeRole,
      isAuthenticated: session.isAuthenticated,
      authInitialized,
      isSystemAdmin,
      isMasterLogin: session.isMasterLogin,
      bypassAllPermissions: session.bypassAllPermissions,
      mustChangePassword: Boolean(session.mustChangePassword),
      permissions,
      loginWithCredentials,
      clearMustChangePassword,
      toggleBypassAllPermissions,
      exitMasterSession,
      logout,
      logoutAllDevices,
      canView: evalCanView,
      hasPermission,
      hasAnyPermission,
      hasAllPermissions,
      checkBtnPermission: hasPermission,
      isLoading,
    };
  }, [
    store.roles,
    store.users,
    session,
    authInitialized,
    loginWithCredentials,
    clearMustChangePassword,
    toggleBypassAllPermissions,
    exitMasterSession,
    logout,
    logoutAllDevices,
    isLoading,
  ]);

  return <PermissionsContext.Provider value={value}>{children}</PermissionsContext.Provider>;
}

export function usePermissions(): UserPermissionContextType {
  const context = useContext(PermissionsContext);
  if (!context) {
    throw new Error('usePermissions must be used within a PermissionsProvider');
  }
  return context;
}
