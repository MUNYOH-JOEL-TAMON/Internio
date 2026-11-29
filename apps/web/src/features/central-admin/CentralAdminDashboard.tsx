import type {
  AuditLogEntryDto,
  PlatformCompanySummaryDto,
  PlatformNotificationDto,
  PlatformProductDto,
  PlatformStatsDto,
} from '@internio/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ConfirmDialog } from '../../components/shared';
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
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
} from '../../components/ui';
import { ApiClientError, apiFetch } from '../../lib/apiClient';

export function CentralAdminDashboard() {
  const queryClient = useQueryClient();
  const [confirmCompany, setConfirmCompany] = useState<PlatformCompanySummaryDto | null>(null);
  const [trialDaysDraft, setTrialDaysDraft] = useState<Record<string, number>>({});
  const [feedback, setFeedback] = useState<string | null>(null);

  const statsQuery = useQuery({
    queryKey: ['platform', 'stats'],
    queryFn: async () => (await apiFetch<PlatformStatsDto>('/platform/stats')).data,
  });

  const companiesQuery = useQuery({
    queryKey: ['platform', 'companies'],
    queryFn: async () => (await apiFetch<PlatformCompanySummaryDto[]>('/platform/companies')).data,
  });

  const productsQuery = useQuery({
    queryKey: ['platform', 'products'],
    queryFn: async () => (await apiFetch<PlatformProductDto[]>('/platform/products')).data,
  });

  const auditQuery = useQuery({
    queryKey: ['platform', 'audit-logs'],
    queryFn: async () => (await apiFetch<AuditLogEntryDto[]>('/platform/audit-logs')).data,
  });

  const notificationsQuery = useQuery({
    queryKey: ['platform', 'notifications'],
    queryFn: async () =>
      (await apiFetch<PlatformNotificationDto[]>('/platform/notifications')).data,
  });

  const statusMutation = useMutation({
    mutationFn: async (company: PlatformCompanySummaryDto) => {
      const nextStatus = company.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED';
      return (
        await apiFetch<PlatformCompanySummaryDto>(`/platform/companies/${company.id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        })
      ).data;
    },
    onSuccess: (updated) => {
      setConfirmCompany(null);
      setFeedback(`${updated.name} status updated to ${updated.status}.`);
      void queryClient.invalidateQueries({ queryKey: ['platform'] });
    },
  });

  const trialMutation = useMutation({
    mutationFn: async (product: PlatformProductDto) => {
      const days = trialDaysDraft[product.code] ?? product.trialDays;
      return (
        await apiFetch<PlatformProductDto>(`/platform/products/${product.code}/trial-policy`, {
          method: 'PATCH',
          body: JSON.stringify({
            trialEnabled: product.trialEnabled,
            trialDays: days,
          }),
        })
      ).data;
    },
    onSuccess: (updated) => {
      setFeedback(`${updated.name} trial duration updated to ${updated.trialDays} days.`);
      void queryClient.invalidateQueries({ queryKey: ['platform', 'products'] });
      void queryClient.invalidateQueries({ queryKey: ['platform', 'audit-logs'] });
    },
  });

  const stats = statsQuery.data;

  return (
    <div className="space-y-6">
      {feedback && <Alert variant="success">{feedback}</Alert>}
      {(statusMutation.isError || trialMutation.isError) && (
        <Alert variant="error">
          {(statusMutation.error || trialMutation.error) instanceof ApiClientError
            ? ((statusMutation.error || trialMutation.error) as ApiClientError).message
            : 'Operation failed.'}
        </Alert>
      )}

      <Tabs
        items={[
          {
            id: 'overview',
            label: 'Platform Overview',
            content: (
              <div className="space-y-6">
                {statsQuery.isLoading ? (
                  <Skeleton className="h-28 w-full" />
                ) : (
                  stats && (
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      <Card>
                        <CardContent>
                          <p className="text-xs uppercase tracking-wider text-muted">Companies</p>
                          <p className="mt-1 text-2xl font-bold text-forest">
                            {stats.totalCompanies}
                          </p>
                          <p className="mt-1 text-xs text-muted">
                            {stats.activeCompanies} active • {stats.suspendedCompanies} suspended
                          </p>
                        </CardContent>
                      </Card>
                      <Card>
                        <CardContent>
                          <p className="text-xs uppercase tracking-wider text-muted">
                            Verified Users
                          </p>
                          <p className="mt-1 text-2xl font-bold text-forest">
                            {stats.totalVerifiedUsers}
                          </p>
                        </CardContent>
                      </Card>
                      <Card>
                        <CardContent>
                          <p className="text-xs uppercase tracking-wider text-muted">
                            Active Trials
                          </p>
                          <p className="mt-1 text-2xl font-bold text-terracotta">
                            {stats.trialingSubscriptions}
                          </p>
                        </CardContent>
                      </Card>
                      <Card>
                        <CardContent>
                          <p className="text-xs uppercase tracking-wider text-muted">
                            Paid / Expired
                          </p>
                          <p className="mt-1 text-2xl font-bold text-forest">
                            {stats.activeSubscriptions} / {stats.expiredSubscriptions}
                          </p>
                        </CardContent>
                      </Card>
                    </div>
                  )
                )}

                <Card>
                  <CardHeader>
                    <CardTitle>Recent Platform Notifications</CardTitle>
                    <CardDescription>
                      Automated onboarding and verification alerts.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {notificationsQuery.data && notificationsQuery.data.length === 0 ? (
                      <p className="text-sm text-muted">No platform notifications yet.</p>
                    ) : (
                      <ul className="divide-y divide-sage/70">
                        {notificationsQuery.data?.map((n) => (
                          <li key={n.id} className="py-3">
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
          {
            id: 'companies',
            label: 'Companies',
            content: (
              <Card>
                <CardHeader>
                  <CardTitle>Registered Organizations</CardTitle>
                  <CardDescription>
                    Monitor tenant workspaces and suspend or reactivate access without deleting
                    historical data.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {companiesQuery.isLoading ? (
                    <Skeleton className="h-40 w-full" />
                  ) : (
                    <TableContainer>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Company</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Members</TableHead>
                            <TableHead>Timezone</TableHead>
                            <TableHead>Action</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {companiesQuery.data?.map((company) => (
                            <TableRow key={company.id}>
                              <TableCell className="font-medium">{company.name}</TableCell>
                              <TableCell>
                                <Badge
                                  variant={
                                    company.status === 'ACTIVE'
                                      ? 'success'
                                      : company.status === 'SUSPENDED'
                                        ? 'danger'
                                        : 'warning'
                                  }
                                >
                                  {company.status}
                                </Badge>
                              </TableCell>
                              <TableCell>{company.memberCount}</TableCell>
                              <TableCell className="text-xs text-muted">
                                {company.defaultTimezone}
                              </TableCell>
                              <TableCell>
                                {company.status !== 'PENDING_VERIFICATION' && (
                                  <Button
                                    variant={company.status === 'SUSPENDED' ? 'primary' : 'outline'}
                                    size="sm"
                                    onClick={() => setConfirmCompany(company)}
                                  >
                                    {company.status === 'SUSPENDED' ? 'Reactivate' : 'Suspend'}
                                  </Button>
                                )}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </TableContainer>
                  )}
                </CardContent>
              </Card>
            ),
          },
          {
            id: 'trials',
            label: 'Products & Trials',
            content: (
              <div className="grid gap-4 md:grid-cols-3">
                {productsQuery.data?.map((product) => (
                  <Card key={product.id}>
                    <CardHeader>
                      <CardTitle>{product.name}</CardTitle>
                      <CardDescription>{product.code}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <Input
                        label="Trial Duration (Days)"
                        type="number"
                        min={1}
                        max={365}
                        value={trialDaysDraft[product.code] ?? product.trialDays}
                        onChange={(e) =>
                          setTrialDaysDraft((prev) => ({
                            ...prev,
                            [product.code]: Number(e.target.value),
                          }))
                        }
                      />
                      <Button
                        variant="primary"
                        size="sm"
                        className="w-full"
                        loading={
                          trialMutation.isPending &&
                          trialMutation.variables?.code === product.code
                        }
                        onClick={() => trialMutation.mutate(product)}
                      >
                        Update Trial Policy
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ),
          },
          {
            id: 'audit',
            label: 'Audit Logs',
            content: (
              <Card>
                <CardHeader>
                  <CardTitle>Platform Audit Trail</CardTitle>
                  <CardDescription>
                    Append-only security and administrative event history.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <TableContainer>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Timestamp (UTC)</TableHead>
                          <TableHead>Action</TableHead>
                          <TableHead>Resource</TableHead>
                          <TableHead>Company ID</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {auditQuery.data?.map((log) => (
                          <TableRow key={log.id}>
                            <TableCell className="text-xs text-muted">
                              {new Date(log.createdAt).toISOString()}
                            </TableCell>
                            <TableCell className="font-medium">{log.action}</TableCell>
                            <TableCell>
                              {log.resourceType}
                              {log.resourceId ? ` (${log.resourceId.slice(0, 8)}...)` : ''}
                            </TableCell>
                            <TableCell className="text-xs text-muted">
                              {log.companyId ?? 'Platform'}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </CardContent>
              </Card>
            ),
          },
        ]}
      />

      {confirmCompany && (
        <ConfirmDialog
          open={Boolean(confirmCompany)}
          onClose={() => setConfirmCompany(null)}
          onConfirm={() => statusMutation.mutate(confirmCompany)}
          title={
            confirmCompany.status === 'SUSPENDED'
              ? `Reactivate ${confirmCompany.name}`
              : `Suspend ${confirmCompany.name}`
          }
          description={
            confirmCompany.status === 'SUSPENDED'
              ? 'Restores workspace access for verified company members.'
              : 'Blocks workspace logins while preserving all company historical records.'
          }
          confirmLabel={confirmCompany.status === 'SUSPENDED' ? 'Reactivate' : 'Suspend'}
          variant={confirmCompany.status === 'SUSPENDED' ? 'primary' : 'danger'}
          loading={statusMutation.isPending}
        />
      )}
    </div>
  );
}
