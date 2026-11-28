import type {
  AuthSessionData,
  AuthUserSummary,
  WorkspaceMembershipSummary,
} from '@internio/shared';
import { createContext, useContext } from 'react';

export interface AuthContextValue {
  user: AuthUserSummary | null;
  memberships: WorkspaceMembershipSummary[];
  activeCompanyId: string | null;
  isInitializing: boolean;
  isAuthenticated: boolean;
  applySession: (session: AuthSessionData) => void;
  selectCompany: (companyId: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
