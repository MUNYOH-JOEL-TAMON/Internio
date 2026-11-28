import { Building2, LogOut } from 'lucide-react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../app/AuthProvider';
import { PublicLayout, WorkspaceLayout, type NavItem } from '../../components/layout';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/ui';

export function WorkspaceSelectPage() {
  const navigate = useNavigate();
  const { user, memberships, isInitializing, selectCompany, logout } = useAuth();

  if (isInitializing) return null;
  if (!user) return <Navigate to="/login" replace />;

  return (
    <PublicLayout
      headerActions={
        <Button variant="outline" size="sm" onClick={() => void logout()}>
          Sign Out
        </Button>
      }
    >
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <Card>
          <CardHeader>
            <CardTitle>Select Organization Workspace</CardTitle>
            <CardDescription>
              Signed in as {user.firstName} {user.lastName} ({user.email}). Choose a company
              workspace to continue.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {memberships.length === 0 ? (
              <Alert variant="info">
                No active company memberships found for this account yet.
              </Alert>
            ) : (
              memberships.map((m) => (
                <div
                  key={m.membershipId}
                  className="flex items-center justify-between gap-4 rounded-md border border-sage bg-ivory p-4"
                >
                  <div>
                    <p className="font-semibold text-forest">{m.companyName}</p>
                    <p className="text-xs text-muted">
                      Timezone: {m.defaultTimezone} • {m.isOwner ? 'Company Owner' : 'Member'}
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      selectCompany(m.companyId);
                      navigate('/workspace');
                    }}
                  >
                    Open Workspace
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </PublicLayout>
  );
}

export function WorkspaceHomePage({ platformMode = false }: { platformMode?: boolean }) {
  const navigate = useNavigate();
  const { user, memberships, activeCompanyId, isInitializing, logout } = useAuth();

  if (isInitializing) return null;
  if (!user) return <Navigate to="/login" replace />;

  const activeCompany =
    memberships.find((m) => m.companyId === activeCompanyId) ?? memberships[0] ?? null;

  const navItems: NavItem[] = [
    {
      to: platformMode ? '/platform' : '/workspace',
      label: platformMode ? 'Platform Overview' : 'Company Workspace',
      icon: <Building2 className="h-4 w-4" />,
    },
  ];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <WorkspaceLayout
      workspaceName={platformMode ? 'Internio Central' : (activeCompany?.companyName ?? 'Internio')}
      roleLabel={platformMode ? 'Central Admin' : activeCompany?.isOwner ? 'Company Admin' : 'Member'}
      navItems={navItems}
      headerSlot={
        <div className="flex items-center gap-3">
          {memberships.length > 1 && !platformMode && (
            <Button variant="outline" size="sm" onClick={() => navigate('/workspaces')}>
              Switch Company
            </Button>
          )}
          <Badge variant="sage">
            {user.firstName} {user.lastName}
          </Badge>
          <Button variant="outline" size="sm" onClick={() => void handleLogout()}>
            <LogOut className="mr-1 inline h-4 w-4" aria-hidden="true" />
            Sign Out
          </Button>
        </div>
      }
    >
      <div className="mx-auto max-w-4xl space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>
              {platformMode
                ? 'Central Admin Platform Shell'
                : `${activeCompany?.companyName ?? 'Company'} Workspace`}
            </CardTitle>
            <CardDescription>
              Authenticated session active for {user.email}.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Alert variant="success" title="Unified Authentication Verified">
              Session rotation, HTTP-only refresh cookies, and membership resolution are active.
              Tenant-scoped APIs, RBAC, and subscription enforcement follow in Milestones 1.5–1.8.
            </Alert>
          </CardContent>
        </Card>
      </div>
    </WorkspaceLayout>
  );
}
