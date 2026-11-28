import type {
  AuthSessionData,
  AuthUserSummary,
  WorkspaceMembershipSummary,
} from '@internio/shared';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { apiFetch, setApiAccessToken, setApiRefreshHandler } from '../lib/apiClient';

interface AuthContextValue {
  user: AuthUserSummary | null;
  memberships: WorkspaceMembershipSummary[];
  activeCompanyId: string | null;
  isInitializing: boolean;
  isAuthenticated: boolean;
  applySession: (session: AuthSessionData) => void;
  selectCompany: (companyId: string) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUserSummary | null>(null);
  const [memberships, setMemberships] = useState<WorkspaceMembershipSummary[]>([]);
  const [activeCompanyId, setActiveCompanyId] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);

  const applySession = useCallback((session: AuthSessionData) => {
    setApiAccessToken(session.accessToken);
    setUser(session.user);
    setMemberships(session.memberships);
    setActiveCompanyId(session.activeCompanyId);
  }, []);

  const clearSession = useCallback(() => {
    setApiAccessToken(null);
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

  const selectCompany = useCallback((companyId: string) => {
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

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
