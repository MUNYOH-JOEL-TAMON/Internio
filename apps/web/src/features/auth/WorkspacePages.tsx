import type { CompanyProfileData } from '@internio/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, LogOut } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../app/authContext';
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
  Input,
  Select,
  Skeleton,
} from '../../components/ui';
import { ApiClientError, apiFetch } from '../../lib/apiClient';

const TIMEZONE_OPTIONS = [
  { value: 'Africa/Douala', label: 'Africa/Douala (WAT, UTC+1)' },
  { value: 'Africa/Lagos', label: 'Africa/Lagos (WAT, UTC+1)' },
  { value: 'Europe/London', label: 'Europe/London (GMT/BST)' },
  { value: 'Europe/Paris', label: 'Europe/Paris (CET/CEST)' },
  { value: 'America/New_York', label: 'America/New_York (ET)' },
  { value: 'UTC', label: 'UTC' },
];

export function WorkspaceSelectPage() {
  const navigate = useNavigate();
  const { user, memberships, isInitializing, selectCompany, logout } = useAuth();
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (isInitializing) return null;
  if (!user) return <Navigate to="/login" replace />;

  const handleSelect = async (companyId: string) => {
    setError(null);
    setSwitchingId(companyId);
    try {
      await selectCompany(companyId);
      navigate('/workspace');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to switch workspace.');
    } finally {
      setSwitchingId(null);
    }
  };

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
            {error && <Alert variant="error">{error}</Alert>}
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
                    loading={switchingId === m.companyId}
                    onClick={() => void handleSelect(m.companyId)}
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
  const queryClient = useQueryClient();
  const { user, memberships, activeCompanyId, isInitializing, logout } = useAuth();
  const [nameInput, setNameInput] = useState('');
  const [timezoneInput, setTimezoneInput] = useState('Africa/Douala');
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const activeCompany =
    memberships.find((m) => m.companyId === activeCompanyId) ?? memberships[0] ?? null;

  const companyQuery = useQuery({
    queryKey: ['company', 'current', activeCompanyId],
    enabled: Boolean(user && !platformMode && activeCompany),
    queryFn: async () => {
      const response = await apiFetch<CompanyProfileData>('/companies/current');
      return response.data;
    },
  });

  useEffect(() => {
    if (companyQuery.data) {
      setNameInput(companyQuery.data.name);
      setTimezoneInput(companyQuery.data.defaultTimezone);
    }
  }, [companyQuery.data]);

  const updateMutation = useMutation({
    mutationFn: async () => {
      const response = await apiFetch<CompanyProfileData>('/companies/current', {
        method: 'PATCH',
        body: JSON.stringify({
          name: nameInput,
          defaultTimezone: timezoneInput,
        }),
      });
      return response.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['company', 'current', activeCompanyId], updated);
      setSaveMessage('Company settings updated.');
    },
  });

  if (isInitializing) return null;
  if (!user) return <Navigate to="/login" replace />;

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
      workspaceName={
        platformMode
          ? 'Internio Central'
          : (companyQuery.data?.name ?? activeCompany?.companyName ?? 'Internio')
      }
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
        {platformMode ? (
          <Card>
            <CardHeader>
              <CardTitle>Central Admin Platform Shell</CardTitle>
              <CardDescription>
                Authenticated platform session active for {user.email}.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Alert variant="info" title="Central Admin Dashboard (Milestone 1.8)">
                Platform-wide company, plan, trial, and audit log tools will be wired here in
                Milestone 1.8.
              </Alert>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>
                {companyQuery.data?.name ?? activeCompany?.companyName ?? 'Company'} Workspace
              </CardTitle>
              <CardDescription>
                Tenant-isolated company profile loaded from the backend.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {companyQuery.isLoading && <Skeleton className="h-24 w-full" />}
              {companyQuery.isError && (
                <Alert variant="error">
                  {companyQuery.error instanceof ApiClientError
                    ? companyQuery.error.message
                    : 'Failed to load company workspace.'}
                </Alert>
              )}
              {companyQuery.data && (
                <>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="rounded-md border border-sage bg-ivory p-3">
                      <p className="text-xs uppercase tracking-wider text-muted">Slug</p>
                      <p className="mt-1 text-sm font-medium text-charcoal">
                        {companyQuery.data.slug}
                      </p>
                    </div>
                    <div className="rounded-md border border-sage bg-ivory p-3">
                      <p className="text-xs uppercase tracking-wider text-muted">Status</p>
                      <p className="mt-1 text-sm font-medium text-forest">
                        {companyQuery.data.status}
                      </p>
                    </div>
                    <div className="rounded-md border border-sage bg-ivory p-3">
                      <p className="text-xs uppercase tracking-wider text-muted">Timezone</p>
                      <p className="mt-1 text-sm font-medium text-charcoal">
                        {companyQuery.data.defaultTimezone}
                      </p>
                    </div>
                  </div>

                  {activeCompany?.isOwner && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        setSaveMessage(null);
                        updateMutation.mutate();
                      }}
                      className="space-y-4 border-t border-sage pt-4"
                    >
                      <h3 className="text-sm font-semibold text-forest">
                        Organization Settings
                      </h3>
                      {saveMessage && <Alert variant="success">{saveMessage}</Alert>}
                      {updateMutation.isError && (
                        <Alert variant="error">
                          {updateMutation.error instanceof ApiClientError
                            ? updateMutation.error.message
                            : 'Failed to update company.'}
                        </Alert>
                      )}
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Input
                          label="Company Name"
                          value={nameInput}
                          onChange={(e) => setNameInput(e.target.value)}
                          required
                        />
                        <Select
                          label="Default Timezone"
                          value={timezoneInput}
                          onChange={(e) => setTimezoneInput(e.target.value)}
                          options={TIMEZONE_OPTIONS}
                        />
                      </div>
                      <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        loading={updateMutation.isPending}
                      >
                        Save Company Settings
                      </Button>
                    </form>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </WorkspaceLayout>
  );
}
