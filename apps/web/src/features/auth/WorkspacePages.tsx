import {
  PERMISSION_CODES,
  type CompanyNotificationDto,
  type CompanyProfileData,
  type EffectiveRbacContextDto,
} from '@internio/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Building2, LogOut } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../app/authContext';
import { PublicLayout, WorkspaceLayout, type NavItem } from '../../components/layout';
import { PermissionGate } from '../../components/shared';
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
  Tabs,
} from '../../components/ui';
import { ApiClientError, apiFetch } from '../../lib/apiClient';
import { AttendanceTab } from '../attendance/AttendanceTab';
import { BranchesTab } from '../branches/BranchesTab';
import { CentralAdminDashboard } from '../central-admin/CentralAdminDashboard';
import { CompanyMembersTab } from '../companies/CompanyMembersTab';
import { CompanyRolesTab } from '../companies/CompanyRolesTab';
import { EmployeesTab } from '../employees/EmployeesTab';
import { InternsTab } from '../interns/InternsTab';
import { NotificationsTab } from '../notifications/NotificationsTab';
import { ReportsTab } from '../reports/ReportsTab';
import { SubscriptionsTab } from '../subscriptions/SubscriptionsTab';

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
  const [taglineInput, setTaglineInput] = useState('');
  const [supportEmailInput, setSupportEmailInput] = useState('');
  const [websiteUrlInput, setWebsiteUrlInput] = useState('');
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const activeCompany =
    memberships.find((m) => m.companyId === activeCompanyId) ?? memberships[0] ?? null;

  const rbacQuery = useQuery({
    queryKey: ['rbac', 'me', activeCompanyId],
    enabled: Boolean(user && !platformMode && activeCompany),
    queryFn: async () => (await apiFetch<EffectiveRbacContextDto>('/roles/me')).data,
  });

  const permissions = rbacQuery.data?.permissions ?? [];
  const canReadRoles = permissions.includes(PERMISSION_CODES.ROLES_READ);
  const canReadUsers = permissions.includes(PERMISSION_CODES.USERS_READ);
  const canReadBranches = permissions.includes(PERMISSION_CODES.BRANCHES_READ);
  const canReadInterns = permissions.includes(PERMISSION_CODES.INTERNS_READ);
  const canReadAttendance = permissions.includes(PERMISSION_CODES.ATTENDANCE_READ);
  const canReadEmployees =
    permissions.includes(PERMISSION_CODES.EMPLOYEES_READ) ||
    permissions.includes(PERMISSION_CODES.LEAVE_READ);
  const canReadReports = permissions.includes(PERMISSION_CODES.REPORTS_READ);
  const canReadSubscriptions = permissions.includes(PERMISSION_CODES.SUBSCRIPTIONS_READ);

  const companyQuery = useQuery({
    queryKey: ['company', 'current', activeCompanyId],
    enabled: Boolean(user && !platformMode && activeCompany),
    queryFn: async () => (await apiFetch<CompanyProfileData>('/companies/current')).data,
  });

  const notificationsQuery = useQuery({
    queryKey: ['company', 'notifications', activeCompanyId],
    enabled: Boolean(user && !platformMode && activeCompany),
    queryFn: async () =>
      (await apiFetch<CompanyNotificationDto[]>('/companies/current/notifications')).data,
  });

  useEffect(() => {
    if (companyQuery.data) {
      setNameInput(companyQuery.data.name);
      setTimezoneInput(companyQuery.data.defaultTimezone);
      setTaglineInput(companyQuery.data.branding?.tagline ?? '');
      setSupportEmailInput(companyQuery.data.branding?.supportEmail ?? '');
      setWebsiteUrlInput(companyQuery.data.branding?.websiteUrl ?? '');
    }
  }, [companyQuery.data]);

  const updateMutation = useMutation({
    mutationFn: async () =>
      (
        await apiFetch<CompanyProfileData>('/companies/current', {
          method: 'PATCH',
          body: JSON.stringify({
            name: nameInput,
            defaultTimezone: timezoneInput,
            branding: {
              tagline: taglineInput,
              supportEmail: supportEmailInput,
              websiteUrl: websiteUrlInput,
            },
          }),
        })
      ).data,
    onSuccess: (updated) => {
      queryClient.setQueryData(['company', 'current', activeCompanyId], updated);
      setSaveMessage('Company settings and branding updated.');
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

  const roleBadgeLabel = platformMode
    ? 'Central Admin'
    : rbacQuery.data?.roles.map((r) => r.name).join(', ') || 'Member';

  return (
    <WorkspaceLayout
      workspaceName={
        platformMode
          ? 'Internio Central'
          : (companyQuery.data?.name ?? activeCompany?.companyName ?? 'Internio')
      }
      roleLabel={roleBadgeLabel}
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
      <div className="mx-auto max-w-5xl space-y-6">
        {platformMode ? (
          user.isPlatformAdmin ? (
            <CentralAdminDashboard />
          ) : (
            <Alert variant="error">Platform administrator privileges are required.</Alert>
          )
        ) : (
          <Tabs
            items={[
              {
                id: 'overview',
                label: 'Company Overview',
                content: (
                  <div className="space-y-6">
                    <Card>
                      <CardHeader>
                        <CardTitle>
                          {companyQuery.data?.name ?? activeCompany?.companyName ?? 'Company'}{' '}
                          Workspace
                        </CardTitle>
                        <CardDescription>
                          {companyQuery.data?.branding?.tagline ||
                            'Role- and tenant-isolated company profile loaded from PostgreSQL.'}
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
                                <p className="text-xs uppercase tracking-wider text-muted">
                                  Status
                                </p>
                                <p className="mt-1 text-sm font-medium text-forest">
                                  {companyQuery.data.status}
                                </p>
                              </div>
                              <div className="rounded-md border border-sage bg-ivory p-3">
                                <p className="text-xs uppercase tracking-wider text-muted">
                                  Timezone
                                </p>
                                <p className="mt-1 text-sm font-medium text-charcoal">
                                  {companyQuery.data.defaultTimezone}
                                </p>
                              </div>
                            </div>

                            <PermissionGate
                              permissions={permissions}
                              requireAll={[PERMISSION_CODES.COMPANY_SETTINGS_UPDATE]}
                              fallback={
                                <Alert variant="info">
                                  Read-only view: your assigned roles do not include{' '}
                                  <code>company.settings.update</code>.
                                </Alert>
                              }
                            >
                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  setSaveMessage(null);
                                  updateMutation.mutate();
                                }}
                                className="space-y-4 border-t border-sage pt-4"
                              >
                                <h3 className="text-sm font-semibold text-forest">
                                  Organization Settings &amp; Branding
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
                                  <Input
                                    label="Company Tagline"
                                    placeholder="Building engineering talent across Africa"
                                    value={taglineInput}
                                    onChange={(e) => setTaglineInput(e.target.value)}
                                  />
                                  <Input
                                    label="Internal Support Email"
                                    type="email"
                                    placeholder="hr@company.com"
                                    value={supportEmailInput}
                                    onChange={(e) => setSupportEmailInput(e.target.value)}
                                  />
                                </div>
                                <Input
                                  label="Website URL"
                                  type="url"
                                  placeholder="https://company.com"
                                  value={websiteUrlInput}
                                  onChange={(e) => setWebsiteUrlInput(e.target.value)}
                                />
                                <Button
                                  type="submit"
                                  variant="primary"
                                  size="sm"
                                  loading={updateMutation.isPending}
                                >
                                  Save Company Settings
                                </Button>
                              </form>
                            </PermissionGate>
                          </>
                        )}
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <Bell className="h-4 w-4 text-terracotta" aria-hidden="true" />
                          <span>Company Notifications</span>
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        {notificationsQuery.data && notificationsQuery.data.length === 0 ? (
                          <p className="text-sm text-muted">No workspace notifications yet.</p>
                        ) : (
                          <ul className="divide-y divide-sage/70">
                            {notificationsQuery.data?.map((n) => (
                              <li key={n.id} className="py-2.5">
                                <p className="text-sm font-medium text-forest">{n.title}</p>
                                <p className="text-xs text-muted">{n.message}</p>
                              </li>
                            ))}
                          </ul>
                        )}
                      </CardContent>
                    </Card>
                  </div>
                ),
              },
              ...(canReadInterns
                ? [
                    {
                      id: 'interns',
                      label: 'Intern Management',
                      content: (
                        <InternsTab
                          activeCompanyId={activeCompanyId}
                          permissions={permissions}
                          currentMembershipId={activeCompany?.membershipId}
                        />
                      ),
                    },
                  ]
                : []),
              ...(canReadAttendance
                ? [
                    {
                      id: 'attendance',
                      label: 'Attendance',
                      content: (
                        <AttendanceTab
                          activeCompanyId={activeCompanyId}
                          permissions={permissions}
                        />
                      ),
                    },
                  ]
                : []),
              ...(canReadEmployees
                ? [
                    {
                      id: 'employees',
                      label: 'Employees & Leave',
                      content: (
                        <EmployeesTab activeCompanyId={activeCompanyId} permissions={permissions} />
                      ),
                    },
                  ]
                : []),
              ...(canReadBranches
                ? [
                    {
                      id: 'branches',
                      label: 'Branches & Locations',
                      content: (
                        <BranchesTab activeCompanyId={activeCompanyId} permissions={permissions} />
                      ),
                    },
                  ]
                : []),
              ...(canReadReports
                ? [
                    {
                      id: 'reports',
                      label: 'Reports & Exports',
                      content: (
                        <ReportsTab activeCompanyId={activeCompanyId} permissions={permissions} />
                      ),
                    },
                  ]
                : []),
              {
                id: 'notifications',
                label: 'Notifications',
                content: <NotificationsTab activeCompanyId={activeCompanyId} />,
              },
              ...(canReadUsers
                ? [
                    {
                      id: 'members',
                      label: 'Team & Access',
                      content: (
                        <CompanyMembersTab
                          activeCompanyId={activeCompanyId}
                          permissions={permissions}
                        />
                      ),
                    },
                  ]
                : []),
              ...(canReadRoles
                ? [
                    {
                      id: 'roles',
                      label: 'Roles & Permissions',
                      content: (
                        <CompanyRolesTab
                          activeCompanyId={activeCompanyId}
                          permissions={permissions}
                        />
                      ),
                    },
                  ]
                : []),
              ...(canReadSubscriptions
                ? [
                    {
                      id: 'subscriptions',
                      label: 'Subscriptions & Modules',
                      content: (
                        <SubscriptionsTab
                          activeCompanyId={activeCompanyId}
                          permissions={permissions}
                        />
                      ),
                    },
                  ]
                : []),
            ]}
          />
        )}
      </div>
    </WorkspaceLayout>
  );
}
