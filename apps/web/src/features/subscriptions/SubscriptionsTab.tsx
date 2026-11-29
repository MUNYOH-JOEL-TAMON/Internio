import {
  PERMISSION_CODES,
  type CompanySubscriptionSummaryDto,
  type PlanSummaryDto,
  type SubscriptionStatusDto,
} from '@internio/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard } from 'lucide-react';
import { useState } from 'react';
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
  Select,
  Skeleton,
} from '../../components/ui';
import { ApiClientError, apiFetch } from '../../lib/apiClient';

function getStatusVariant(status: SubscriptionStatusDto) {
  switch (status) {
    case 'ACTIVE':
      return 'success';
    case 'TRIALING':
      return 'terracotta';
    case 'EXPIRED':
    case 'SUSPENDED':
    case 'CANCELLED':
      return 'danger';
    case 'PAST_DUE':
      return 'warning';
    default:
      return 'neutral';
  }
}

export function SubscriptionsTab({
  activeCompanyId,
  permissions,
}: {
  activeCompanyId: string | null;
  permissions: string[];
}) {
  const queryClient = useQueryClient();
  const [selectedPlanByModule, setSelectedPlanByModule] = useState<Record<string, string>>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const subsQuery = useQuery({
    queryKey: ['subscriptions', 'current', activeCompanyId],
    enabled: Boolean(activeCompanyId),
    queryFn: async () => {
      const response = await apiFetch<CompanySubscriptionSummaryDto[]>('/subscriptions/current');
      return response.data;
    },
  });

  const plansQuery = useQuery({
    queryKey: ['subscriptions', 'plans', activeCompanyId],
    enabled: Boolean(activeCompanyId),
    queryFn: async () => {
      const response = await apiFetch<PlanSummaryDto[]>('/subscriptions/plans');
      return response.data;
    },
  });

  const upgradeMutation = useMutation({
    mutationFn: async ({ moduleCode, planId }: { moduleCode: string; planId: string }) => {
      const response = await apiFetch<CompanySubscriptionSummaryDto>(
        `/subscriptions/${moduleCode}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ planId }),
        },
      );
      return response.data;
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['subscriptions', 'current', activeCompanyId] });
      setStatusMessage(
        `${updated.productName} updated to ${updated.planName} (${updated.status}).`,
      );
    },
  });

  if (subsQuery.isLoading || plansQuery.isLoading) {
    return <Skeleton className="h-48 w-full" />;
  }

  if (subsQuery.isError) {
    return (
      <Alert variant="error">
        {subsQuery.error instanceof ApiClientError
          ? subsQuery.error.message
          : 'Unable to load subscriptions.'}
      </Alert>
    );
  }

  const subscriptions = subsQuery.data ?? [];
  const plans = plansQuery.data ?? [];

  return (
    <div className="space-y-4">
      {statusMessage && <Alert variant="success">{statusMessage}</Alert>}
      {upgradeMutation.isError && (
        <Alert variant="error">
          {upgradeMutation.error instanceof ApiClientError
            ? upgradeMutation.error.message
            : 'Failed to update subscription.'}
        </Alert>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {subscriptions.map((sub) => {
          const modulePlans = plans.filter((p) => p.productCode === sub.productCode);
          const selectedPlanId = selectedPlanByModule[sub.productCode] ?? sub.planId;

          return (
            <Card key={sub.id} className="flex flex-col">
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle>{sub.productName}</CardTitle>
                    <CardDescription>{sub.planName}</CardDescription>
                  </div>
                  <Badge variant={getStatusVariant(sub.status)}>{sub.status}</Badge>
                </div>
              </CardHeader>

              <CardContent className="flex-1 space-y-4">
                {sub.status === 'TRIALING' && sub.trialEndsAt && (
                  <p className="text-xs text-muted">
                    Trial ends: {new Date(sub.trialEndsAt).toLocaleDateString()}
                  </p>
                )}
                {sub.status === 'EXPIRED' && (
                  <Alert variant="warning">
                    Trial expired. Historical records remain preserved; select a plan to restore
                    write operations.
                  </Alert>
                )}

                <div className="space-y-1.5 text-xs text-charcoal">
                  {sub.features.map((f) => (
                    <div key={f.featureKey} className="flex justify-between">
                      <span className="text-muted">{f.featureKey}</span>
                      <span className="font-medium">
                        {f.limitValue !== null
                          ? `Limit: ${f.limitValue}`
                          : f.isEnabled
                            ? 'Enabled'
                            : 'Disabled'}
                      </span>
                    </div>
                  ))}
                </div>

                <PermissionGate
                  permissions={permissions}
                  requireAll={[PERMISSION_CODES.SUBSCRIPTIONS_MANAGE]}
                >
                  {modulePlans.length > 0 && (
                    <div className="space-y-2 border-t border-sage pt-3">
                      <Select
                        label="Change / Activate Plan"
                        value={selectedPlanId}
                        onChange={(e) =>
                          setSelectedPlanByModule((prev) => ({
                            ...prev,
                            [sub.productCode]: e.target.value,
                          }))
                        }
                        options={modulePlans.map((p) => ({
                          value: p.id,
                          label: `${p.name} (${p.priceMinor} ${p.currency})`,
                        }))}
                      />
                      <Button
                        variant="primary"
                        size="sm"
                        className="w-full"
                        loading={
                          upgradeMutation.isPending &&
                          upgradeMutation.variables?.moduleCode === sub.productCode
                        }
                        onClick={() =>
                          upgradeMutation.mutate({
                            moduleCode: sub.productCode,
                            planId: selectedPlanId,
                          })
                        }
                      >
                        <CreditCard className="mr-1 inline h-4 w-4" aria-hidden="true" />
                        Apply Plan
                      </Button>
                    </div>
                  )}
                </PermissionGate>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
