import { zodResolver } from '@hookform/resolvers/zod';
import {
  createBranchLocationSchema,
  createBranchSchema,
  PERMISSION_CODES,
  type BranchDashboardDto,
  type BranchSummaryDto,
  type CreateBranchInput,
  type CreateBranchLocationInput,
} from '@internio/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building, MapPin, Plus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { ConfirmDialog, EmptyState, PermissionGate } from '../../components/shared';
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
  Modal,
  Select,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui';
import { ApiClientError, apiFetch } from '../../lib/apiClient';

const TIMEZONE_OPTIONS = [
  { value: '', label: 'Inherit Company Default' },
  { value: 'Africa/Douala', label: 'Africa/Douala (WAT)' },
  { value: 'Africa/Lagos', label: 'Africa/Lagos (WAT)' },
  { value: 'Europe/London', label: 'Europe/London (GMT/BST)' },
  { value: 'Europe/Paris', label: 'Europe/Paris (CET/CEST)' },
  { value: 'America/New_York', label: 'America/New_York (ET)' },
];

export function BranchesTab({
  activeCompanyId,
  permissions,
}: {
  activeCompanyId: string | null;
  permissions: string[];
}) {
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedBranchId, setSelectedBranchId] = useState<string | null>(null);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [toggleTarget, setToggleTarget] = useState<BranchSummaryDto | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const branchesQuery = useQuery({
    queryKey: ['branches', activeCompanyId],
    enabled: Boolean(activeCompanyId),
    queryFn: async () => (await apiFetch<BranchSummaryDto[]>('/branches')).data,
  });

  const dashboardQuery = useQuery({
    queryKey: ['branches', 'dashboard', activeCompanyId, selectedBranchId],
    enabled: Boolean(activeCompanyId && selectedBranchId),
    queryFn: async () =>
      (await apiFetch<BranchDashboardDto>(`/branches/${selectedBranchId}/dashboard`)).data,
  });

  const branchForm = useForm<CreateBranchInput>({
    resolver: zodResolver(createBranchSchema),
  });

  const locationForm = useForm<CreateBranchLocationInput>({
    resolver: zodResolver(createBranchLocationSchema),
    defaultValues: { geofenceRadiusMeters: 100 },
  });

  const createBranchMutation = useMutation({
    mutationFn: async (values: CreateBranchInput) =>
      (
        await apiFetch<BranchSummaryDto>('/branches', {
          method: 'POST',
          body: JSON.stringify({
            ...values,
            timezone: values.timezone || undefined,
          }),
        })
      ).data,
    onSuccess: (created) => {
      setCreateOpen(false);
      branchForm.reset();
      setFeedback(`Branch "${created.name}" (${created.code}) created.`);
      setSelectedBranchId(created.id);
      void queryClient.invalidateQueries({ queryKey: ['branches', activeCompanyId] });
    },
  });

  const createLocationMutation = useMutation({
    mutationFn: async (values: CreateBranchLocationInput) =>
      (
        await apiFetch(`/branches/${selectedBranchId}/locations`, {
          method: 'POST',
          body: JSON.stringify(values),
        })
      ).data,
    onSuccess: () => {
      setLocationModalOpen(false);
      locationForm.reset({ geofenceRadiusMeters: 100 });
      setFeedback('Physical attendance location added.');
      void queryClient.invalidateQueries({
        queryKey: ['branches', 'dashboard', activeCompanyId, selectedBranchId],
      });
      void queryClient.invalidateQueries({ queryKey: ['branches', activeCompanyId] });
    },
  });

  const statusMutation = useMutation({
    mutationFn: async (branch: BranchSummaryDto) => {
      const nextStatus = branch.status === 'ACTIVE' ? 'DEACTIVATED' : 'ACTIVE';
      return (
        await apiFetch<BranchSummaryDto>(`/branches/${branch.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        })
      ).data;
    },
    onSuccess: (updated) => {
      setToggleTarget(null);
      setFeedback(`Branch "${updated.name}" status updated to ${updated.status}.`);
      void queryClient.invalidateQueries({ queryKey: ['branches', activeCompanyId] });
      void queryClient.invalidateQueries({
        queryKey: ['branches', 'dashboard', activeCompanyId, updated.id],
      });
    },
  });

  const branches = branchesQuery.data ?? [];

  return (
    <div className="space-y-6">
      {feedback && <Alert variant="success">{feedback}</Alert>}
      {(createBranchMutation.isError || createLocationMutation.isError || statusMutation.isError) && (
        <Alert variant="error">
          {((createBranchMutation.error ||
            createLocationMutation.error ||
            statusMutation.error) as ApiClientError)?.message ?? 'Operation failed.'}
        </Alert>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle>Company Branches</CardTitle>
            <CardDescription>
              Optional organizational units with local timezones and physical geofence sites.
            </CardDescription>
          </div>
          <PermissionGate
            permissions={permissions}
            requireAll={[PERMISSION_CODES.BRANCHES_MANAGE]}
          >
            <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="mr-1 inline h-4 w-4" aria-hidden="true" />
              Create Branch
            </Button>
          </PermissionGate>
        </CardHeader>

        <CardContent>
          {branchesQuery.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : branches.length === 0 ? (
            <EmptyState
              icon={<Building className="h-5 w-5" />}
              title="No branches configured"
              description="Single-office companies can operate without branches, or create a branch to manage multiple locations."
            />
          ) : (
            <TableContainer>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Branch</TableHead>
                    <TableHead>Code</TableHead>
                    <TableHead>Effective Timezone</TableHead>
                    <TableHead>Locations</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {branches.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell className="font-medium">{b.name}</TableCell>
                      <TableCell className="text-xs text-muted">{b.code}</TableCell>
                      <TableCell className="text-xs text-charcoal">{b.effectiveTimezone}</TableCell>
                      <TableCell>{b.locationCount}</TableCell>
                      <TableCell>
                        <Badge variant={b.status === 'ACTIVE' ? 'success' : 'danger'}>
                          {b.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setSelectedBranchId(b.id)}
                          >
                            View Dashboard
                          </Button>
                          <PermissionGate
                            permissions={permissions}
                            requireAll={[PERMISSION_CODES.BRANCHES_MANAGE]}
                          >
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setToggleTarget(b)}
                            >
                              {b.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                            </Button>
                          </PermissionGate>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>

      {selectedBranchId && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <div>
              <CardTitle>
                {dashboardQuery.data?.branch.name ?? 'Branch'} — Dashboard &amp; Geofences
              </CardTitle>
              <CardDescription>
                {dashboardQuery.data
                  ? `Local time: ${dashboardQuery.data.localTimeFormatted} (${dashboardQuery.data.branch.effectiveTimezone})`
                  : 'Loading branch details...'}
              </CardDescription>
            </div>
            <PermissionGate
              permissions={permissions}
              requireAll={[PERMISSION_CODES.BRANCHES_MANAGE]}
            >
              <Button variant="accent" size="sm" onClick={() => setLocationModalOpen(true)}>
                <MapPin className="mr-1 inline h-4 w-4" aria-hidden="true" />
                Add Location
              </Button>
            </PermissionGate>
          </CardHeader>
          <CardContent>
            {dashboardQuery.isLoading ? (
              <Skeleton className="h-24 w-full" />
            ) : dashboardQuery.data?.locations.length === 0 ? (
              <EmptyState
                icon={<MapPin className="h-5 w-5" />}
                title="No physical locations added"
                description="Add a physical site with latitude, longitude, and geofence radius for attendance verification."
              />
            ) : (
              <TableContainer>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Location</TableHead>
                      <TableHead>Coordinates</TableHead>
                      <TableHead>Radius</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {dashboardQuery.data?.locations.map((loc) => (
                      <TableRow key={loc.id}>
                        <TableCell className="font-medium">{loc.name}</TableCell>
                        <TableCell className="text-xs text-muted">
                          {loc.latitude.toFixed(4)}, {loc.longitude.toFixed(4)}
                        </TableCell>
                        <TableCell>{loc.geofenceRadiusMeters} m</TableCell>
                        <TableCell>
                          <Badge variant={loc.isActive ? 'success' : 'neutral'}>
                            {loc.isActive ? 'Active' : 'Inactive'}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </CardContent>
        </Card>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Branch"
        description="Add an organizational branch under your company."
      >
        <form
          onSubmit={branchForm.handleSubmit((values) => createBranchMutation.mutate(values))}
          className="space-y-4"
          noValidate
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Branch Name"
              placeholder="Buea Office"
              required
              error={branchForm.formState.errors.name?.message}
              {...branchForm.register('name')}
            />
            <Input
              label="Branch Code"
              placeholder="BUE"
              required
              error={branchForm.formState.errors.code?.message}
              {...branchForm.register('code')}
            />
          </div>
          <Select
            label="Branch Timezone Override"
            options={TIMEZONE_OPTIONS}
            error={branchForm.formState.errors.timezone?.message}
            {...branchForm.register('timezone')}
          />
          <Input
            label="Address"
            placeholder="Molyko, Buea"
            error={branchForm.formState.errors.address?.message}
            {...branchForm.register('address')}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={createBranchMutation.isPending}>
              Create Branch
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={locationModalOpen}
        onClose={() => setLocationModalOpen(false)}
        title="Add Physical Location & Geofence"
        description="Configure attendance coordinates and radius in meters."
      >
        <form
          onSubmit={locationForm.handleSubmit((values) => createLocationMutation.mutate(values))}
          className="space-y-4"
          noValidate
        >
          <Input
            label="Location Name"
            placeholder="Molyko Main Campus"
            required
            error={locationForm.formState.errors.name?.message}
            {...locationForm.register('name')}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Latitude"
              type="number"
              step="any"
              placeholder="4.1559"
              required
              error={locationForm.formState.errors.latitude?.message}
              {...locationForm.register('latitude')}
            />
            <Input
              label="Longitude"
              type="number"
              step="any"
              placeholder="9.2632"
              required
              error={locationForm.formState.errors.longitude?.message}
              {...locationForm.register('longitude')}
            />
          </div>
          <Input
            label="Geofence Radius (meters)"
            type="number"
            min={10}
            max={10000}
            required
            error={locationForm.formState.errors.geofenceRadiusMeters?.message}
            {...locationForm.register('geofenceRadiusMeters')}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setLocationModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={createLocationMutation.isPending}>
              Save Location
            </Button>
          </div>
        </form>
      </Modal>

      {toggleTarget && (
        <ConfirmDialog
          open={Boolean(toggleTarget)}
          onClose={() => setToggleTarget(null)}
          onConfirm={() => statusMutation.mutate(toggleTarget)}
          title={
            toggleTarget.status === 'ACTIVE'
              ? `Deactivate ${toggleTarget.name}`
              : `Activate ${toggleTarget.name}`
          }
          description="Historical attendance, internship, and location records are always preserved."
          confirmLabel={toggleTarget.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
          variant={toggleTarget.status === 'ACTIVE' ? 'danger' : 'primary'}
          loading={statusMutation.isPending}
        />
      )}
    </div>
  );
}
