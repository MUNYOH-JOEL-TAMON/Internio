import type { ReactNode } from 'react';
import { hasAllPermissions, hasAnyPermission } from '../../lib/permissions';

export interface PermissionGateProps {
  permissions: readonly string[];
  requireAll?: readonly string[];
  requireAny?: readonly string[];
  fallback?: ReactNode;
  children: ReactNode;
}

export function PermissionGate({
  permissions,
  requireAll,
  requireAny,
  fallback = null,
  children,
}: PermissionGateProps) {
  const passesAll = requireAll ? hasAllPermissions(permissions, requireAll) : true;
  const passesAny = requireAny ? hasAnyPermission(permissions, requireAny) : true;

  if (!passesAll || !passesAny) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}
