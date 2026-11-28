import type {
  AuthSessionData,
  AuthUserSummary,
  WorkspaceMembershipSummary,
} from '@internio/shared';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  apiFetch,
  setApiAccessToken,
  setApiActiveCompanyId,
  setApiRefreshHandler,
} from '../lib/apiClient';
import { AuthContext, type AuthContextValue } from './authContext';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUserSummary | null>(null);
  const [memberships, setMemberships] = useState<WorkspaceMembershipSummary[]>([]);
  const [activeCompanyId, setActiveCompanyId] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);

  const applySession = useCallback((session: AuthSessionData) => {
    setApiAccessToken(session.accessToken);
    setApiActiveCompanyId(session.activeCompanyId);
    setUser(session.user);
    setMemberships(session.memberships);
    setActiveCompanyId(session.activeCompanyId);
  }, []);

  const clearSession = useCallback(() => {
    setApiAccessToken(null);
    setApiActiveCompanyId(null);
    setUser(null);
    setMemberships([]);
    setActiveCompanyId(null);
  }, []);

  const refreshAccessToken = useCallback(async (): Promise<string | null> => {
    try {
      const response = await apiFetch<AuthSessionData>('/auth/refresh', {
        method: 'POST',
      });
      applySession(response.data);
      return response.data.accessToken;
    } catch {
      clearSession();
      return null;
    }
  }, [applySession, clearSession]);

  useEffect(() => {
    setApiRefreshHandler(refreshAccessToken);
    void refreshAccessToken().finally(() => {
      setIsInitializing(false);
    });
    return () => setApiRefreshHandler(null);
  }, [refreshAccessToken]);

  const logout = useCallback(async () => {
    try {
      await apiFetch<null>('/auth/logout', { method: 'POST' });
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const selectCompany = useCallback(async (companyId: string) => {
    await apiFetch<{ activeCompanyId: string }>('/auth/switch-workspace', {
      method: 'POST',
      body: JSON.stringify({ companyId }),
    });
    setApiActiveCompanyId(companyId);
    setActiveCompanyId(companyId);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      memberships,
      activeCompanyId,
      isInitializing,
      isAuthenticated: Boolean(user),
      applySession,
      selectCompany,
      logout,
    }),
    [user, memberships, activeCompanyId, isInitializing, applySession, selectCompany, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
